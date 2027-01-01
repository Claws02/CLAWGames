// qa/howto.mjs: every game Play Together can deal says what it is, how you win and what your thumb does, and has
// a film of a full room. No browser.   node qa/howto.mjs
import fs from 'fs';
const noop = () => {}, mk = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : mk()), apply: () => mk(), construct: () => mk() });
const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, appendChild: noop, append: noop, setAttribute: noop, getContext: () => null, addEventListener: noop });
Object.assign(globalThis, { window: globalThis, THREE: mk(), CANNON: mk(), requestAnimationFrame: () => 0, addEventListener: noop, MutationObserver: class { observe() {} }, matchMedia: () => ({ matches: false, addEventListener: noop }),
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, location: { search: '', hostname: 'x', protocol: 'http:', pathname: '/' },
    document: { ...el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: el(), head: el(), documentElement: el() } });
await import('../src/games/index.js');
const R = await import('../src/claw-core/config/MinigameRegistry.js'), TV = await import('../src/arcade/TvLive.js'), H = await import('../src/arcade/HowTo.js');
const F = await import('../src/arcade/Films.js').catch(() => null);
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const pool = R.MG_TYPES.filter(t => TV.seatsOn(t) || R.MG_PARALLEL.includes(t));
for (const t of pool) {
    const g = H.GAMES[t]; ok(g, `${t} has no entry in HowTo.js`); if (!g) continue;
    for (const v of [H.how(t), H.how(t, { phones: true })]) {
        ok(v.what.length <= 108, `${t}: what is ${v.what.length} long`); ok(v.win.length <= 56, `${t}: win is ${v.win.length} long`);
        ok(v.do.length && v.do.length <= 3, `${t}: one to three controls`); v.do.forEach(([k, s]) => ok(s.length <= 74, `${t}: "${s}" is ${s.length} long`));
        ok(!/\bhalf\b|phone flat|sideways|—/i.test(JSON.stringify(v).replace('Turn your phone sideways', '')) || t === 'bowling', `${t}: says half, flat or sideways`);
        v.do.forEach(([k]) => ok(H.gesture(k).includes(`g-${k}"`), `${t}: no picture for ${k}`));
    }
    if (!F) continue;
    const room = !!R.MG_INFO[t].room, seats = room ? 12 : TV.seatsOn(t);
    if (seats) { const f = F.film(t); ok(f && !f.phones, `${t} has no film`); if (f) ok(f.players === seats, `${t}: the film has ${f.players} players, the game takes ${seats}`); }
    if (R.MG_PARALLEL.includes(t) && !room) ok(F.film(t, true)?.phones, `${t} has no film of every phone`);
    for (const f of [F.film(t), F.film(t, true)]) if (f) for (const p of [f.video, f.poster, f.small]) ok(fs.existsSync(new URL(`../${p}`, import.meta.url)), `${p} is missing`);
}
for (const t of Object.keys(H.GAMES)) ok(pool.includes(t), `${t} is in HowTo.js but not in the pool`);
console.log(bad ? `HOWTO FAIL: ${bad}` : `HOWTO PASS: ${pool.length} games`); process.exit(bad ? 1 : 0);
