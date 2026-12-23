// ============================================================
// RELAY — the Cloudflare TURN Worker and the page's side of it, no network.
//
// 1. cloudflare/turn-worker/worker.js with Cloudflare's APIs faked: origin
//    check, the monthly cap, failing closed, credential cleanup, usage caching.
// 2. src/net/Relay.js against a fake Worker: credentials passed to the room,
//    cached until close to expiry, 'cap' and errors fall back to direct links.
//
// usage: node qa/relay.mjs
// ============================================================
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; const fails = [];
const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); ok ? pass++ : fails.push(msg); };

// ---- 1. the Worker ----------------------------------------------------------------
const W = await import(pathToFileURL(join(repo, 'cloudflare/turn-worker/worker.js')).href);
const env = { ACCOUNT_ID: 'acct', TURN_KEY_ID: 'key1', TURN_KEY_API_TOKEN: 'secret', ANALYTICS_TOKEN: 'atok', CAP_GB: '900', TTL_S: '21600',
    ALLOWED_ORIGINS: 'https://claws02.github.io,capacitor://localhost' };
const GB = 1e9;
function fakeCf({ usedBytes = 0, analyticsFails = false, groups, mintFails = false, byIdent } = {}) {
    const calls = { analytics: 0, mint: 0, bodies: [] };
    const fn = async (url, init) => {
        if (url.includes('/graphql')) {
            calls.analytics++; calls.bodies.push(JSON.parse(init.body));
            if (analyticsFails) return new Response('nope', { status: 500 });
            const id = JSON.parse(init.body).variables.ident || '';
            const g = byIdent ? (id in byIdent ? [{ sum: { egressBytes: byIdent[id] } }] : []) : groups ?? [{ sum: { egressBytes: usedBytes } }];
            return Response.json({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: g }] } } });
        }
        if (url.includes('/generate-ice-servers')) {
            calls.mint++; calls.mintAuth = init.headers.Authorization; calls.mintBody = JSON.parse(init.body);
            if (mintFails) return new Response('bad', { status: 401 });
            return Response.json({ iceServers: [
                { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
                { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
            ] }, { status: 201 });
        }
        throw new Error('unexpected fetch ' + url);
    };
    return { fn, calls };
}
const req = (origin, path = '/ice', method = 'GET') => new Request('https://claw-turn.example.workers.dev' + path, { method, headers: origin ? { Origin: origin } : {} });
const NOW = Date.UTC(2026, 11, 19, 18, 0);

W.resetForTests();
let cf = fakeCf({ usedBytes: 12 * GB });
let res = await W.handle(req('https://claws02.github.io'), env, cf.fn, NOW);
let body = await res.json();
check(res.status === 200 && body.relay === 'on', 'under the cap: relay on');
check(res.headers.get('Access-Control-Allow-Origin') === 'https://claws02.github.io', 'CORS answers the allowed origin');
check(body.iceServers.flatMap(s => s.urls).every(u => !/:53(\?|$)/.test(u)), 'port-53 URLs dropped');
check(body.iceServers[1].username === 'u' && body.iceServers[1].credential === 'c', 'TURN username and credential passed on');
check(body.expiresAt === NOW + 21600 * 1000, 'expiresAt = now + TTL_S');
check(cf.calls.mintAuth === 'Bearer secret' && cf.calls.mintBody.ttl === 21600, 'mints with the secret token and TTL');
check(cf.calls.bodies[0].variables.from === '2026-12-01' && cf.calls.bodies[0].variables.to === '2026-12-19' && cf.calls.bodies[0].variables.account === 'acct', 'usage asked for this month so far, this account');

res = await W.handle(req('https://claws02.github.io'), env, cf.fn, NOW + 60_000);
check(cf.calls.analytics === 1, 'usage cached: second request within 10 min makes no analytics call');
await W.handle(req('https://claws02.github.io'), env, cf.fn, NOW + 11 * 60_000);
check(cf.calls.analytics === 2, 'usage looked up again after 10 min');

W.resetForTests();
cf = fakeCf({ usedBytes: 900 * GB });
body = await (await W.handle(req('capacitor://localhost'), env, cf.fn, NOW)).json();
check(body.relay === 'cap' && body.iceServers.length === 0 && cf.calls.mint === 0, 'at the cap: no credentials minted, relay "cap"');

W.resetForTests();
cf = fakeCf({ usedBytes: 1 * GB });
body = await (await W.handle(req('capacitor://localhost'), { ...env, CAP_GB: '0.5' }, cf.fn, NOW)).json();
check(body.relay === 'cap', 'CAP_GB is read from the environment');

W.resetForTests();
cf = fakeCf({ analyticsFails: true });
body = await (await W.handle(req('https://claws02.github.io'), env, cf.fn, NOW)).json();
check(body.relay === 'error' && cf.calls.mint === 0, 'usage check failing: fails closed, nothing minted');

W.resetForTests();
cf = fakeCf({ groups: [] });
body = await (await W.handle(req('https://claws02.github.io'), env, cf.fn, NOW)).json();
check(body.relay === 'on', 'no relay use yet this month (no groups) counts as 0');

W.resetForTests();
cf = fakeCf({ mintFails: true });
body = await (await W.handle(req('https://claws02.github.io'), env, cf.fn, NOW)).json();
check(body.relay === 'error', 'Cloudflare refusing to mint: relay "error"');

W.resetForTests();
cf = fakeCf();
res = await W.handle(req('https://evil.example'), env, cf.fn, NOW);
check(res.status === 403 && !res.headers.get('Access-Control-Allow-Origin') && cf.calls.analytics === 0, 'other origins refused before any Cloudflare call');
res = await W.handle(req(''), env, cf.fn, NOW);
check(res.status === 403, 'no Origin refused');
res = await W.handle(req('https://claws02.github.io', '/other'), env, cf.fn, NOW);
check(res.status === 404, 'unknown path 404');
res = await W.handle(req('https://claws02.github.io', '/ice', 'OPTIONS'), env, cf.fn, NOW);
check(res.status === 204, 'CORS preflight answered');
check(W.monthStart(Date.UTC(2027, 0, 1, 0, 5)) === '2027-01-01', 'a new month starts the count again');

// Each game's share of the cap (GAMES), Caleb's Dec 23 split: 450 GB each, 900 together.
const genv = { ...env, GAMES: 'claw-games:450,hundred-block-dash:450' };
check(JSON.stringify(W.parseGames(genv.GAMES)) === '[{"id":"claw-games","gb":450},{"id":"hundred-block-dash","gb":450}]', 'GAMES parsed: two games, 450 GB each');
const greq = (game, origin = 'https://claws02.github.io') => req(origin, game ? `/ice?game=${game}` : '/ice');
W.resetForTests();
cf = fakeCf({ byIdent: { '': 300 * GB, 'claw-games': 200 * GB, 'hundred-block-dash': 100 * GB } });
body = await (await W.handle(greq('hundred-block-dash'), genv, cf.fn, NOW)).json();
check(body.relay === 'on' && cf.calls.mintBody.customIdentifier === 'hundred-block-dash', 'a game under its share: relay on, credentials tagged with the game');
check(cf.calls.bodies.some(b => b.variables.ident === 'hundred-block-dash' && /customIdentifier: \$ident/.test(b.query)), "the game's use is read by its own identifier");
body = await (await W.handle(greq(''), genv, cf.fn, NOW)).json();
check(body.relay === 'on' && cf.calls.mintBody.customIdentifier === 'claw-games', 'no ?game counts as the first game (CLAWGames builds already out)');
W.resetForTests();
cf = fakeCf({ byIdent: { '': 460 * GB, 'claw-games': 455 * GB, 'hundred-block-dash': 5 * GB } });
body = await (await W.handle(greq('claw-games'), genv, cf.fn, NOW)).json();
check(body.relay === 'cap' && body.game === 'claw-games' && cf.calls.mint === 0, 'a game at its 450 GB: that game stops');
body = await (await W.handle(greq('hundred-block-dash'), genv, cf.fn, NOW)).json();
check(body.relay === 'on', '...and the other game keeps its relay');
W.resetForTests();
cf = fakeCf({ byIdent: { '': 900 * GB, 'claw-games': 300 * GB, 'hundred-block-dash': 300 * GB } });
body = await (await W.handle(greq('hundred-block-dash'), genv, cf.fn, NOW)).json();
check(body.relay === 'cap' && cf.calls.mint === 0, 'all games together at CAP_GB (older untagged use too): everything stops');
W.resetForTests();
cf = fakeCf();
res = await W.handle(greq('somebody-else'), genv, cf.fn, NOW);
check(res.status === 400 && cf.calls.analytics === 0, 'a game not in GAMES is refused');

// ---- 2. the page side (Relay.js) ---------------------------------------------------
const root = mkdtempSync(join(tmpdir(), 'relay-'));
mkdirSync(join(root, 'src/net'), { recursive: true });
copyFileSync(join(repo, 'src/net/Relay.js'), join(root, 'src/net/Relay.js'));
writeFileSync(join(root, 'src/AppHost.js'), 'export const RELEASE = globalThis.__RELEASE;\n');
globalThis.location = { hostname: 'claws02.github.io', search: '' };
globalThis.__RELEASE = { turnCredentialsUrl: 'https://claw-turn.example.workers.dev/ice' };
const R = await import(pathToFileURL(join(root, 'src/net/Relay.js')).href);

let t = Date.now(), hits = 0;
const worker = answer => async () => { hits++; return { json: async () => (typeof answer === 'function' ? answer() : answer) }; };
const on = { relay: 'on', expiresAt: t + 6 * 3600e3, iceServers: [{ urls: ['turn:turn.cloudflare.com:3478', 'turn:turn.cloudflare.com:53'], username: 'u', credential: 'c' }] };

R.resetForTests(); hits = 0;
let o = await R.connectOpts(worker(on));
check(R.state() === 'on' && o.rtcConfig.iceServers.length === 2, 'relay on: STUN + relay in the room config');
check(o.rtcConfig.iceServers[0].urls.some(u => u.startsWith('stun:')), 'public STUN stays first');
check(o.rtcConfig.iceServers[1].urls.length === 1, 'page drops port-53 URLs too');
await R.connectOpts(worker(on));
check(hits === 1, 'credentials cached for the next join');

R.resetForTests(); hits = 0;
await R.connectOpts(worker({ ...on, expiresAt: Date.now() + 5 * 60e3 }));
await R.connectOpts(worker(on));
check(hits === 2, 'credentials within 10 min of expiry are fetched again');

R.resetForTests(); hits = 0;
o = await R.connectOpts(worker({ relay: 'cap', iceServers: [] }));
check(R.state() === 'cap' && !o.rtcConfig, 'cap: direct links only, state "cap"');
await R.connectOpts(worker(on));
check(hits === 1, 'after a cap or failure, no new ask for a minute');

R.resetForTests();
o = await R.connectOpts(async () => { throw new Error('offline'); });
check(R.state() === 'error' && !o.rtcConfig, 'Worker unreachable: direct links only');

R.resetForTests();
o = await R.connectOpts(worker({ relay: 'on', iceServers: [{ urls: 'javascript:alert(1)' }] }));
check(R.state() === 'error' && !o.rtcConfig, 'junk servers are not used');

globalThis.__RELEASE.turnCredentialsUrl = '';
R.resetForTests(); hits = 0;
o = await R.connectOpts(worker(on));
check(R.state() === 'off' && hits === 0 && !o.rtcConfig, 'no Worker set up: state "off", nothing fetched');

globalThis.location = { hostname: '127.0.0.1', search: '?turn=turn:127.0.0.1:3478&ice=relay' };
o = await R.connectOpts(worker(on));
check(o.rtcConfig.iceTransportPolicy === 'relay' && o.rtcConfig.iceServers[0].urls[0] === 'turn:127.0.0.1:3478', 'QA: ?turn & ice=relay on localhost force the local relay');
globalThis.location = { hostname: 'claws02.github.io', search: '?turn=turn:evil.example:3478&ice=relay' };
o = await R.connectOpts(worker(on));
check(!o.rtcConfig || o.rtcConfig.iceTransportPolicy !== 'relay', 'QA params ignored on the real site');

// The vendored Trystero bundles carry a patch (vendor/README-trystero.md): a rebuild must not drop it.
{
    const { readFileSync } = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    for (const b of ['trystero-nostr.min.js', 'trystero-torrent.min.js']) {
        const src = readFileSync(join(root, 'vendor', b), 'utf8');
        check(src.startsWith('/* CLAW patch') && src.includes('Date.now()-t.created>15e3){t.destroy();continue}') && src.includes('return;e.destroy();if(!1){'),
            `${b}: stale ready-made offers are thrown away, never reused`);
    }
}

console.log(`\nrelay: ${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
