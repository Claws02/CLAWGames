// ============================================================
// CLAW COUNT: how many people play each game, and nothing about who.
//
//   POST /c             one small message from a game (src/biz/count.js there): { ok: 1 } or { stop: 1 }
//   GET  /numbers       the private page (asks for its key)
//   GET  /numbers.json  the numbers it shows, with the key: daily, per game, and which links brought people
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
    if (request.method !== 'GET') return json({ error: 'not found' }, 404);
    if (url.pathname === '/numbers') return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } });
    if (url.pathname === '/numbers.json') {
        if (!env.NUMBERS_KEY || env.NUMBERS_KEY.length < 16 || !await same((request.headers.get('Authorization') || '').replace(/^Bearer /, ''), env.NUMBERS_KEY)) return json({ error: 'key' }, 401);
        try { return json({ ...await numbers(env, fetchFn), used: await usedToday(env, fetchFn, now).catch(() => null), stopAt: Number(env.STOP_AT || 40000) }); } catch (e) { return json({ error: 'numbers' }, 502); }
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
export async function numbers(env, fetchFn, days = 30) {
    const sums = FIELDS.map((f, i) => `SUM(_sample_interval * double${i + 1}) AS ${f}`).join(', '), from = `FROM claw_counts WHERE timestamp > NOW() - INTERVAL '${days}' DAY`;
    const [daily, links] = await Promise.all([sql(env, fetchFn, `SELECT toDate(timestamp) AS day, blob1 AS game, ${sums} ${from} GROUP BY day, game ORDER BY day DESC, game`), sql(env, fetchFn, `SELECT blob1 AS game, blob2 AS source, SUM(_sample_interval * double1) AS visit ${from} GROUP BY game, source ORDER BY visit DESC LIMIT 200`)]);
    const num = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, FIELDS.includes(k) ? Math.round(Number(v) || 0) : String(v)])); return { days, daily: daily.map(num), links: links.map(num).filter(l => l.visit) };
}

/** Are two words the same, in a time that doesn't tell how much of them is? */
export async function same(a, b) { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)))), [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; }
export function resetForTests() { _use = null; _off = 0; }

export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>Player numbers</title><style>
:root{color-scheme:light dark;--b:#f5f6f8;--c:#fff;--i:#16202b;--m:#51606f;--l:#d9dfe6;--a:#0b5fd0}@media(prefers-color-scheme:dark){:root{--b:#10151d;--c:#1a212c;--i:#f2f5f8;--m:#a9b5c2;--l:#313c4a;--a:#7db4ff}}
*{box-sizing:border-box}body{margin:0;background:var(--b);color:var(--i);font:17px/1.45 system-ui,sans-serif;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}main{max-width:980px;margin:0 auto}h1{font-size:26px;margin:8px 0}h2{font-size:21px;margin:28px 0 8px}p{color:var(--m);margin:6px 0}
section{background:var(--c);border:1px solid var(--l);border-radius:14px;padding:12px 14px;overflow-x:auto;-webkit-overflow-scrolling:touch}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:9px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--l)}th{color:var(--m);font-size:15px;font-weight:600}th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:var(--c)}tr:last-child td{border-bottom:0}tr.sum td{font-weight:700}
input,button{font:inherit;min-height:50px;border-radius:12px;border:1px solid var(--l);padding:0 14px;background:var(--c);color:var(--i)}button{background:var(--a);color:var(--b);border:0;font-weight:700}form{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}input{flex:1 1 220px}</style></head><body><main><h1>Player numbers</h1><p id="say">Type the key to see them.</p><form id="f"><input id="k" type="password" autocomplete="current-password" aria-label="Key" placeholder="Key"><button>Show</button></form><div id="out"></div></main><script>
const $=i=>document.getElementById(i),NAMES={'claw-games':'CLAW Games','hundred-block-dash':'Hundred Block Dash','snarlwood':'Snarlwood','elemental':'ELEMENTAL'},COLS=[['visit','Visits'],['first','Played'],['finish','Finished'],['room','Rooms'],['join','Joined'],['share','Shared'],['back','Came back']];
const cell=(t,x)=>{const e=document.createElement(t);e.textContent=x;return e},row=(t,xs,c)=>{const r=document.createElement('tr');if(c)r.className=c;for(const x of xs)r.append(cell(t,x));return r},n=v=>Number(v||0).toLocaleString();
const table=(heads,rows)=>{const s=document.createElement('section'),t=document.createElement('table');t.append(row('th',heads),...rows);s.append(t);return s};
async function show(key){$('say').textContent='Looking…';let r;try{r=await fetch('numbers.json',{headers:{Authorization:'Bearer '+key}})}catch(e){$('say').textContent='No answer. Try again in a while.';return}
if(r.status===401){sessionStorage.removeItem('k');$('say').textContent="That isn't the key.";return}if(!r.ok){$('say').textContent="The numbers can't be read right now.";return}
sessionStorage.setItem('k',key);const d=await r.json();$('f').hidden=true;$('f').style.display='none';$('say').textContent='The last '+d.days+' days, by UTC day. Workers used today: '+(d.used==null?'unknown':n(d.used))+' of 100,000. Counting stops at '+n(d.stopAt)+'.';const out=$('out');out.replaceChildren();
for(const g of Object.keys(NAMES)){const rows=d.daily.filter(x=>x.game===g);out.append(cell('h2',NAMES[g]));if(!rows.length){out.append(cell('p','Nothing yet.'));continue}
const sum=COLS.map(([k])=>rows.reduce((a,x)=>a+x[k],0));out.append(table(['Day',...COLS.map(c=>c[1])],[row('td',['All',...sum.map(n)],'sum'),...rows.map(x=>row('td',[x.day,...COLS.map(([k])=>n(x[k]))]))]));
const from=d.links.filter(x=>x.game===g);if(from.length){out.append(cell('p','Where visits came from: '+from.slice(0,8).map(x=>x.source+' '+n(x.visit)).join(', ')))}}}
$('f').addEventListener('submit',e=>{e.preventDefault();show($('k').value.trim())});const k=sessionStorage.getItem('k');if(k)show(k)</script></body></html>`;
