// ============================================================
// CLAW COUNT: how many people play each game, and nothing about who.
//
//   POST /c             one small message from a game (src/biz/count.js there): { ok: 1 } or { stop: 1 }
//   GET  /numbers       the private page (page.js). It holds no numbers itself
//   GET  /numbers.json  the numbers it shows, for a device that is signed in
//   POST /in            a sign-in link's word (good for a short while) for a device's own (good for 400 days)
//   POST /link          a signed-in device asks for a link for another one (good for 15 minutes)
//
// Signing in: the words above are a kind, a last moment and a signature made with NUMBERS_KEY, so nothing is stored and
// nobody can make one without it. The key itself never leaves Cloudflare. A new NUMBERS_KEY signs every device out.
//
// Kept: one line a message in Workers Analytics Engine: which game, a word for the
// link, and seven numbers. Never read, kept or logged: the address it came from
// (IP), the browser, a cookie, an id. Request logs are off (wrangler.toml).
//
// Why Analytics Engine and not a Durable Object or D1: those have daily limits
// that ELEMENTAL's rooms need. A counter kept awake all day would alone use about
// 11,000 of the free plan's 13,000 GB-s.
//
// The gate. All CLAW Workers share 100,000 free requests a day, and online play
// needs them. So before keeping anything this looks up what the WHOLE account has
// used today:
//   under STOP_AT   it counts
//   over STOP_AT    it keeps nothing and tells each browser to be quiet until tomorrow
//   over OFF_AT     it takes itself off the internet: Cloudflare then answers without
//                   running a Worker. That matters because a request a Worker refuses
//                   has still been used. At 00:05 UTC its timer puts it back.
// If the use can't be read, it counts nothing (fails closed).
//
// Vars (wrangler.toml): STOP_AT, OFF_AT, ALLOWED_ORIGINS, GAMES
// Secrets (dashboard): ACCOUNT_ID, ANALYTICS_TOKEN (Account Analytics: Read), NUMBERS_KEY (a long random word),
//                      OFF_TOKEN (may edit this one Worker and nothing else)
// ============================================================
import { ICON, PAGE } from './page.js';
const API = 'https://api.cloudflare.com/client/v4', LOOK_MS = 3 * 60 * 1000, NAME = 'claw-count';
const FIELDS = ['visit', 'back', 'first', 'finish', 'room', 'join', 'share'];
let _use = null, _off = 0;                       // { day, used, at } · when it last tried to switch itself off

export default {
    fetch: (request, env, ctx) => handle(request, env, globalThis.fetch.bind(globalThis), Date.now(), ctx),
    scheduled: (event, env) => reopen(env, globalThis.fetch.bind(globalThis)),
};

const list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean), day = now => new Date(now).toISOString().slice(0, 10);

export async function handle(request, env, fetchFn, now, ctx) {
    const url = new URL(request.url), origin = request.headers.get('Origin') || '', ok = list(env.ALLOWED_ORIGINS).includes(origin);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(ok ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) } });
    if (url.pathname === '/c' && request.method === 'POST') {
        if (!ok) return json({ stop: 1 }, 403);
        const m = read(await body(request, 400), list(env.GAMES)); if (!m) return json({ stop: 1 }, 400);
        const used = await usedToday(env, fetchFn, now).catch(() => null);
        if (used === null) return json({ stop: 1 });
        if (used >= Number(env.OFF_AT || 50000)) { const go = switchOff(env, fetchFn, now); if (ctx?.waitUntil) ctx.waitUntil(go); else await go; return json({ stop: 1 }); }
        if (used >= Number(env.STOP_AT || 40000)) return json({ stop: 1 });
        env.COUNTS.writeDataPoint({ indexes: [m.g], blobs: [m.g, m.from], doubles: FIELDS.map(f => m[f]) });
        return json({ ok: 1 });
    }
    const said = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (request.method === 'POST' && url.pathname === '/in') { if (!await good(said, 'in', env, now)) return json({ error: 'link' }, 401); return json({ d: await word('d', now + 400 * DAY, env) }); }
    if (request.method === 'POST' && url.pathname === '/link') { if (!await good(said, 'd', env, now)) return json({ error: 'key' }, 401); return json({ in: await word('in', now + 15 * 60000, env) }); }
    if (request.method !== 'GET') return json({ error: 'not found' }, 404);
    if (url.pathname === '/') return new Response(null, { status: 302, headers: { Location: '/numbers' } });
    if (url.pathname === '/icon.png') return new Response(Uint8Array.from(atob(ICON), c => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } });
    if (url.pathname === '/numbers') return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } });
    if (url.pathname === '/numbers.json') {
        if (!await good(said, 'd', env, now)) return json({ error: 'key' }, 401);
        try { return json({ ...await numbers(env, fetchFn), today: local(now), used: await usedToday(env, fetchFn, now).catch(() => null), stopAt: Number(env.STOP_AT || 40000) }); } catch (e) { return json({ error: 'numbers' }, 502); }
    }
    return json({ error: 'not found' }, 404);
}

/** The text of a request, or '' if it is longer than anything a game sends. */
export async function body(request, most) { if (Number(request.headers.get('Content-Length') || 0) > most) return ''; const t = await request.text(); return t.length > most ? '' : t; }

/** Only what a game can say, and nothing else: anything more, and it isn't kept at all. */
export function read(text, games) {
    let m; try { m = JSON.parse(text); } catch (e) { return null; }
    if (!m || typeof m !== 'object' || m.v !== 1 || !games.includes(m.g) || typeof m.from !== 'string' || !/^[a-z0-9-]{1,20}$/.test(m.from)) return null;
    for (const k of Object.keys(m)) if (!['v', 'g', 'from', ...FIELDS].includes(k)) return null;
    const out = { g: m.g, from: m.from };
    for (const f of FIELDS) { const n = m[f] ?? 0; if (!Number.isInteger(n) || n < 0 || n > (f === 'finish' ? 99 : 1)) return null; out[f] = n; }
    return FIELDS.some(f => out[f]) ? out : null;
}

/** Requests every Worker in the account has had today (UTC), by Cloudflare's own count, looked up at most every 3 minutes here. */
export async function usedToday(env, fetchFn, now) {
    const d = day(now); if (_use && _use.day === d && now - _use.at < LOOK_MS) return ++_use.used;
    const r = await fetchFn(`${API}/graphql`, { method: 'POST', headers: { Authorization: `Bearer ${env.ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'query($a: string!, $d: Date!) { viewer { accounts(filter: { accountTag: $a }) { workersInvocationsAdaptive(limit: 100, filter: { date: $d }) { sum { requests } } } } }', variables: { a: env.ACCOUNT_ID, d } }) });
    if (!r.ok) throw new Error(`use ${r.status}`);
    const b = await r.json(), rows = b?.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive; if (b?.errors?.length || !Array.isArray(rows)) throw new Error('use');
    _use = { day: d, used: rows.reduce((n, x) => n + Number(x?.sum?.requests || 0), 0), at: now }; return _use.used;
}

const _reach = (env, fetchFn, enabled) => fetchFn(`${API}/accounts/${env.ACCOUNT_ID}/workers/scripts/${NAME}/subdomain`, { method: 'POST', headers: { Authorization: `Bearer ${env.OFF_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, previews_enabled: false }) });
/** Off the internet until the timer. */
export async function switchOff(env, fetchFn, now) { if (!env.OFF_TOKEN || now - _off < 60000) return false; _off = now; try { return (await _reach(env, fetchFn, false)).ok; } catch (e) { return false; } }
/** 00:05 UTC, every day: back on. (A timer runs whether or not the address does.) */
export async function reopen(env, fetchFn) { if (!env.OFF_TOKEN) return false; const r = await _reach(env, fetchFn, true); if (!r.ok) throw new Error(`reopen ${r.status}`); return true; }

const sql = async (env, fetchFn, q) => { const r = await fetchFn(`${API}/accounts/${env.ACCOUNT_ID}/analytics_engine/sql`, { method: 'POST', headers: { Authorization: `Bearer ${env.ANALYTICS_TOKEN}` }, body: `${q} FORMAT JSON` }); if (!r.ok) throw new Error(`sql ${r.status}`); return (await r.json()).data || []; };
/** One line for each day (Caleb's, not London's), game and link, for the page to add up. Counts sent from a page opened with ?from=test are marked by that word, and the page leaves them out. */
export async function numbers(env, fetchFn, days = 60) {
    const sums = FIELDS.map((f, i) => `SUM(_sample_interval * double${i + 1}) AS ${f}`).join(', ');
    const rows = await sql(env, fetchFn, `SELECT formatDateTime(timestamp, '%Y-%m-%d', '${ZONE}') AS day, blob1 AS game, blob2 AS source, ${sums} FROM claw_counts WHERE timestamp > NOW() - INTERVAL '${days}' DAY GROUP BY day, game, source ORDER BY day DESC LIMIT 5000`);
    return { days, rows: rows.map(r => Object.fromEntries(['day', 'game', 'source', ...FIELDS].map(k => [k, FIELDS.includes(k) ? Math.round(Number(r[k]) || 0) : String(r[k])]))) };
}
const ZONE = 'America/New_York', DAY = 864e5, local = now => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

// ---- signing in ---------------------------------------------------------------------
const _sign = async (text, env) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.NUMBERS_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function word(kind, until, env) { const t = `${kind}.${Math.floor(until).toString(36)}`; return `${t}.${await _sign(t, env)}`; }
/** Is this a word of that kind, made with our key, and still good? */
export async function good(text, kind, env, now) { if (!env.NUMBERS_KEY || env.NUMBERS_KEY.length < 16 || text.length > 100) return false; const [k, until, sig, more] = text.split('.'); if (k !== kind || !sig || more !== undefined || !(parseInt(until, 36) > now)) return false; return same(sig, await _sign(`${k}.${until}`, env)); }

/** Are two words the same, in a time that doesn't tell how much of them is? */
export async function same(a, b) { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)))), [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; }
export function resetForTests() { _use = null; _off = 0; }
