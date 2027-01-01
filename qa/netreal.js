// ============================================================
// NETREAL — two browsers, a real room, over the relay ALONE.
//
// Not the loopback: real Trystero, real public Nostr relays (NOSTR_RELAYS) to
// find each other, and a local TURN server (coturn) that this script starts.
// ?ice=relay forbids direct links, so every byte goes through the relay: the
// path a phone on mobile data or guest Wi-Fi takes.
//   1. host opens a room, guest joins by code over real signaling
//   2. both links really are relayed (getStats: the selected pair is 'relay')
//   3. a round plays and both phones see the same result
//   4. the relay dies for DROP_MS (coturn killed): links go down; when it's back
//      the guest finds the host again by itself, same seat, same points
//   5. a second round plays over the new links
//
// Needs: a real network, `turnserver` (coturn) on PATH, Playwright, and the
// static server: npm run serve (port 8140). CI: .github/workflows/online.yml.
// usage: node qa/netreal.js
// ============================================================
const fs = require('fs');
const { spawn } = require('child_process');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const TURN_PORT = Number(process.env.TURN_PORT || 3478);
// LIVE_ICE=<the relay Worker's /ice address>: use Cloudflare's real TURN relay
// instead of a local coturn, with credentials from the live Worker (asked as
// the website, claws02.github.io). Steps 1-3 only: Cloudflare's relay can't be
// switched off from here, so there is no drop step.
const LIVE_ICE = process.env.LIVE_ICE || '';
let TURN = `turn:127.0.0.1:${TURN_PORT}?transport=udp`;
let BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + `?ice=relay&turn=${encodeURIComponent(TURN)}`;
async function liveTurn() {
    const r = await fetch(LIVE_ICE, { headers: { Origin: 'https://claws02.github.io' } });
    const body = await r.json();
    if (body.relay !== 'on') throw new Error(`relay Worker says ${JSON.stringify({ relay: body.relay, why: body.why })}`);
    const s = body.iceServers.find(x => [].concat(x.urls).some(u => /^turn:.*transport=udp/.test(u)));
    if (!s) throw new Error('no UDP TURN address in the Worker answer');
    TURN = [].concat(s.urls).find(u => /^turn:.*transport=udp/.test(u));
    // Credentials last a few hours and anyone on the website can get them; still kept out of the log.
    BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + `?ice=relay&turn=${encodeURIComponent(TURN)}&turnuser=${encodeURIComponent(s.username)}&turnpass=${encodeURIComponent(s.credential)}`;
}
const DROP_MS = Number(process.env.DROP_MS || 15000);

let turn = null; const turnErrs = [];
function startTurn() {
    turn = spawn('turnserver', ['-n', '--no-cli', '--no-tls', '--no-dtls', '--listening-ip=127.0.0.1', '--relay-ip=127.0.0.1',
        `--listening-port=${TURN_PORT}`, '--lt-cred-mech', '--user=claw:claw', '--realm=claw', '--allow-loopback-peers',
        // A wide relay-port range and no quotas, like a real TURN service (each Trystero join pre-makes
        // 20 offers, and each one holds a relay port).
        '--min-port=49152', '--max-port=49900', '--total-quota=0', '--user-quota=0', '--log-file=stdout', '--simple-log'],
        { stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = d => String(d).split('\n').filter(l => /error|cannot|fail|quota|no available|exceed/i.test(l))
        .forEach(l => { turnErrs.push(l.trim()); if (turnErrs.length > 40) turnErrs.shift(); });
    turn.stdout.on('data', keep); turn.stderr.on('data', keep);
    return new Promise(r => setTimeout(r, 1500));
}
function stopTurn() { if (turn) { turn.kill('SIGKILL'); turn = null; } return new Promise(r => setTimeout(r, 300)); }

// Every RTCPeerConnection the page makes, so the test can read its stats.
const RECORD = () => {
    const Real = window.RTCPeerConnection; window.__pcs = [];
    window.RTCPeerConnection = function (...a) {
        const pc = new Real(...a), i = window.__pcs.push(pc) - 1;
        const say = () => console.log(`[pc] #${i} ${pc.connectionState}/${pc.iceConnectionState} sig=${pc.signalingState}`);
        pc.addEventListener('connectionstatechange', say);
        pc.addEventListener('signalingstatechange', say);
        // What each link gathered, and why a TURN allocation failed, for a failed rejoin.
        const got = {};
        pc.addEventListener('icecandidate', e => { if (e.candidate) got[e.candidate.type] = (got[e.candidate.type] || 0) + 1; });
        pc.addEventListener('icegatheringstatechange', () => console.log(`[ice] #${i} ${pc.iceGatheringState} ${JSON.stringify(got)}`));
        pc.addEventListener('icecandidateerror', e => console.log(`[iceerr] #${i} ${e.errorCode} ${e.errorText} ${e.url}`));
        return pc;
    };
    window.RTCPeerConnection.prototype = Real.prototype;
    Object.setPrototypeOf(window.RTCPeerConnection, Real);
};

(async () => {
    const fail = [], errs = [], netlog = [], T0 = Date.now();
    const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); };
    if (LIVE_ICE) { await liveTurn(); check(true, `Cloudflare relay credentials from the live Worker (${TURN})`); }
    else { await startTurn(); check(!!turn && turn.exitCode === null, `local TURN server on ${TURN}`); }

    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.addInitScript(RECORD);
    const open = async who => {
        const p = await ctx.newPage();
        p.on('pageerror', e => errs.push(`${who} PAGEERROR ${e.message}`));
        p.on('console', m => { const t = m.text(); if (/Trystero|\[net\]|\[room\]|\[relay\]|\[pc\]|\[ice/.test(t) && !/ gathering \{\}/.test(t)) netlog.push(`${((Date.now() - T0) / 1000).toFixed(1)}s ${who} ${t.slice(0, 220)}`); });
        await p.goto(BASE); await p.waitForFunction(() => !!window.__claw);
        await p.evaluate(() => import('/src/claw-core/net/NetTransport.js').then(T => T.onError(e => console.log('[net] join error: ' + (e && (e.error || e.message || JSON.stringify(e)))))));
        await p.click('[data-go="together"]');
        await p.fill('#net-name', who);
        return p;
    };
    const room = (p, expr) => p.evaluate(e => import('/src/net/Room.js').then(R => (new Function('R', 'return ' + e))(R)), expr);
    const end = (p, s) => p.evaluate(s => import('/src/claw-core/minigames/SoloArena.js').then(S => S.forceEnd(s)), s);
    const until = async (p, fn, arg, ms) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { return false; } };
    // The local candidate type of every connected link's selected pair.
    const pathTypes = p => p.evaluate(async () => {
        const out = [];
        for (const pc of window.__pcs) {
            if (pc.connectionState !== 'connected') continue;
            const st = await pc.getStats(); let pair = null;
            st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
            if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
            const local = pair && st.get(pair.localCandidateId);
            out.push(local ? local.candidateType : 'unknown');
        }
        return out;
    });

    const [ann, bob] = [await open('Ann'), await open('Bob')];
    const all = [ann, bob];
    await ann.click('#btn-net-host'); await ann.click('.look-done');   // (pick your player: the one it came with)
    await ann.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
    const code = await ann.textContent('#room-code');
    const sig = await room(ann, 'R.signal()');
    check(sig.strategy === 'nostr' && sig.open > 0, `host signals over ${sig.strategy}, ${sig.open} of ${sig.total} relays open`);
    const t0 = Date.now();
    await bob.fill('#net-code', code); await bob.click('#btn-net-join');
    const met = await until(ann, () => document.querySelectorAll('#room-seats .st-row').length === 2, null, 90000);
    check(met, `1. room ${code}: guest seated over real signaling in ${Math.round((Date.now() - t0) / 1000)} s`);
    if (!met) return done();
    await bob.click('.look-done');

    const types = [...await pathTypes(ann), ...await pathTypes(bob)];
    check(types.length >= 2 && types.every(t => t === 'relay'), `2. every link goes through the relay: ${JSON.stringify(types)}`);

    const round = async (scores, label) => {
        await ann.click('#room-games .card[data-type="snapstrike"]');
        await Promise.all(all.map(p => p.waitForFunction(() => !document.getElementById('scr-netcard').hidden && !document.getElementById('btn-nc-ready').disabled, null, { timeout: 30000 })));
        for (const p of all) await p.click('#btn-nc-ready');
        await Promise.all(all.map(p => p.waitForFunction(() => document.getElementById('arcade').hidden, null, { timeout: 30000 })));
        await Promise.all(all.map((p, i) => end(p, scores[i])));
        const ok = (await Promise.all(all.map(p => until(p, () => !document.getElementById('scr-netresult').hidden && document.querySelectorAll('#nr-rows .st-row').length === 2, null, 60000)))).every(Boolean);
        const pts = await Promise.all(all.map(p => p.evaluate(() => [...document.querySelectorAll('#nr-rows .st-pts')].map(e => e.textContent))));
        check(ok && JSON.stringify(pts[0]) === JSON.stringify(pts[1]), `${label}: both phones see the same result ${JSON.stringify(pts[0])}`);
        await ann.click('#btn-nr-next');
        await ann.waitForFunction(() => !document.getElementById('scr-room').hidden, null, { timeout: 10000 });
    };
    await round([2, 7], '3. round over the relay');
    if (LIVE_ICE) return done();
    const before = await room(ann, 'R.totals()');

    // 4. The relay goes away and comes back.
    await stopTurn();
    const lost = await until(ann, () => document.querySelector('#room-seats .st-row.away'), null, 60000);
    check(lost, '4. relay down: the host marks the guest away');
    await new Promise(r => setTimeout(r, DROP_MS));
    await startTurn();
    const t1 = Date.now();
    const back = await until(ann, () => document.querySelectorAll('#room-seats .st-row').length === 2 && !document.querySelector('#room-seats .st-row.away'), null, 200000)
        && await until(bob, () => !document.getElementById('net-banner'), null, 30000);
    const after = await room(ann, 'R.totals()');
    if (!back) {
        for (const [who, p] of [['Ann', ann], ['Bob', bob]]) {
            const d = await p.evaluate(async () => {
                const T = await import('/src/claw-core/net/NetTransport.js'), R = await import('/src/net/Room.js');
                const st = {}; (window.__pcs || []).forEach(pc => { st[pc.connectionState + '/' + pc.iceConnectionState] = (st[pc.connectionState + '/' + pc.iceConnectionState] || 0) + 1; });
                return { role: R.role(), status: R.status(), reconnecting: R.reconnecting(), peers: T.peerIds(), self: T.selfId(), sig: T.signal(), pcs: st, rejoins: window.__clawRejoins || 0 };
            }).catch(e => ({ err: e.message }));
            console.log(`  DIAG ${who} ${JSON.stringify(d)}`);
        }
        const refused = netlog.filter(l => /relay failure/.test(l)).length;
        console.log(`  NETLOG (${refused} relay refusals left out):\n    ` + netlog.filter(l => !/relay failure/.test(l) && !/Bob \[(pc|ice)\] #\d+ new\/new sig=have-local-offer/.test(l)).slice(-400).join('\n    '));
        if (turnErrs.length) console.log(`  TURN server errors (last ${turnErrs.length}):\n    ` + turnErrs.join("\n    "));
    }
    check(back && JSON.stringify(after) === JSON.stringify(before), `   relay back: guest rejoins by itself in ${Math.round((Date.now() - t1) / 1000)} s, same seat, totals ${JSON.stringify(after)}`);
    const types2 = [...await pathTypes(ann), ...await pathTypes(bob)];
    check(types2.length >= 2 && types2.every(t => t === 'relay'), `   new links relayed too: ${JSON.stringify(types2)}`);
    if (back) await round([5, 1], '5. round after the drop');

    return done();
    async function done() {
        check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
        await browser.close(); await stopTurn();
        if (fail.length) { console.log(`NETREAL FAIL — ${fail.length} checks`); process.exit(1); }
        console.log('NETREAL PASS'); process.exit(0);
    }
})().catch(async e => { console.log('NETREAL ERROR', e && e.stack || e); await stopTurn(); process.exit(1); });
