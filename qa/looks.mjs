// qa/looks.mjs: who looks like what in an online room, with no browser. Every "phone" is a thread of its own with the
// real Room.js, talking over the loopback transport, as thirteen tabs would.
//   No two players ever share a character or a colour: everybody asks for the same one, a shared phone brings three,
//   twelve are in, somebody leaves and somebody new comes, the host reloads, two ask for one colour at once.
//   A taken look is refused, a free one is given, and nothing changes mid-round.
// Run: node qa/looks.mjs
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';

if (!isMainThread) {
    const kept = new Map(), store = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
    if (workerData.kept) Object.entries(workerData.kept).forEach(([k, v]) => kept.set(k, v));
    Object.assign(globalThis, { window: globalThis, localStorage: store, sessionStorage: store, location: new URL('http://x/index.html?net=local'), matchMedia: () => ({ matches: false }),
        document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, documentElement: { dataset: {} }, body: null, hidden: false }, addEventListener() {}, removeEventListener() {} });
    const Room = await import('../src/net/Room.js');
    const CAST = (await import('fs')).readFileSync(new URL('../src/claw-core/engine/CharacterModels.js', import.meta.url), 'utf8').match(/CAST = \[([\s\S]*?)\];/)[1].match(/id: '(\w+)'/g).map(x => x.slice(5, -1));
    Room.setCast(CAST);
    const ops = {
        host: a => Room.host(a.names, a.opts || {}), join: a => Room.join(a.code, a.names, a.opts || {}), look: a => Room.setLook(a.i, a.look),
        seats: () => ({ code: Room.code(), status: Room.status(), mine: Room.mySeats(), seats: Room.seats() }), leave: () => Room.leave(), remove: a => Room.remove(a.i),
        start: () => Room.startLive('tag'), snap: () => store.getItem('claw.room'), resume: () => Room.host([], { resume: Room.resumable() }), cast: () => CAST,
    };
    parentPort.on('message', async ({ id, op, a }) => { try { parentPort.postMessage({ id, r: await ops[op](a || {}) }); } catch (e) { parentPort.postMessage({ id, e: String(e.stack || e) }); } });
    parentPort.postMessage({ up: true });
} else {
    let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
    const all = [];
    const phone = kept => new Promise((res, rej) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { kept } }), wait = new Map(); let n = 0;
        const p = (op, a) => new Promise((y, no) => { const id = ++n; wait.set(id, [y, no]); w.postMessage({ id, op, a }); });
        p.stop = () => w.terminate(); all.push(p);
        w.on('error', rej); w.on('message', m => { if (m.up) return res(p); const [y, no] = wait.get(m.id); wait.delete(m.id); m.e ? no(new Error(m.e)) : y(m.r); });
    });
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const until = async (f, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(60); } };
    const distinct = s => new Set(s.map(x => x.char)).size === s.length && new Set(s.map(x => x.hue)).size === s.length && s.every(x => x.char && Number.isInteger(x.hue));
    const say = s => s.map(x => `${x.name}:${x.char}/${x.hue}`).join(' ');
    try {
        const tv = await phone(); await tv('host', { names: [], opts: { tv: true } }); const code = (await tv('seats')).code;
        // Everybody wants to be the red frog.
        const want = k => ({ chars: Array(k).fill('frog'), hues: Array(k).fill(0) });
        const ps = await Promise.all(Array.from({ length: 10 }, () => phone()));
        for (const [i, p] of ps.entries()) await p('join', { code, names: i ? [`P${i}`] : ['Ann', 'Bo', 'Cy'], opts: want(i ? 1 : 3) });
        let s = await until(async () => { const x = await tv('seats'); return x.seats.length === 12 && x; });
        ok(s && distinct(s.seats), `twelve players on ten phones, all asking for the red frog: no two alike (${s ? say(s.seats) : 'not all in'})`);
        ok(s && s.seats.filter(x => x.char === 'frog').length === 1 && s.seats.filter(x => x.hue === 0).length === 1, 'and one of them is the red frog');
        const same = async m => { const t = say((await tv('seats')).seats); return !!await until(async () => (await Promise.all(ps.map(p => p('seats')))).every(x => say(x.seats) === t), 4000) && m; };
        ok(await same('y'), 'every phone shows the same twelve');
        // A full room has nothing free: asking for somebody's look changes nothing.
        await ps[3]('look', { i: (await ps[3]('seats')).mine[0], look: { char: 'frog', hue: 0 } }); await sleep(400);
        ok(say((await tv('seats')).seats) === say(s.seats), 'a taken look stays whose it is');
        // Somebody goes: their look is free, and the one who asks for it gets it.
        const gone = s.seats[11]; await ps[9]('leave');
        await until(async () => (await tv('seats')).seats.length === 11);
        const i4 = (await ps[4]('seats')).mine[0]; await ps[4]('look', { i: i4, look: { char: gone.char, hue: gone.hue } });
        ok(await until(async () => { const x = (await tv('seats')).seats[i4]; return x.char === gone.char && x.hue === gone.hue; }), 'the look of somebody who left can be picked');
        // Two ask for the freed colour at the same moment.
        const now = (await tv('seats')).seats, free = [...Array(12).keys()].find(h => !now.some(x => x.hue === h));
        const [a, b] = [(await ps[5]('seats')).mine[0], (await ps[6]('seats')).mine[0]];
        await Promise.all([ps[5]('look', { i: a, look: { char: now[a].char, hue: free } }), ps[6]('look', { i: b, look: { char: now[b].char, hue: free } })]); await sleep(500);
        s = await tv('seats');
        ok(distinct(s.seats) && s.seats.filter(x => x.hue === free).length === 1, 'two asking for one colour at once: one gets it, the other keeps theirs');
        // Another phone can't dress somebody else, and rubbish is ignored.
        const before = say(s.seats); await ps[7]('look', { i: 0, look: { char: 'ufo', hue: 3 } }); await ps[7]('look', { i: (await ps[7]('seats')).mine[0], look: { char: '<b>', hue: 99 } }); await sleep(400);
        ok(say((await tv('seats')).seats) === before, "nobody can change another phone's player, or pick something that isn't there");
        // Somebody new, asking for a taken look.
        const nu = await phone(); await nu('join', { code, names: ['New'], opts: want(1) });
        s = await until(async () => { const x = await tv('seats'); return x.seats.length === 12 && x; });
        ok(s && distinct(s.seats), 'a late joiner gets a free look');
        // The TV reloads: everybody comes back as they were.
        const snap = await tv('snap'), was = say(s.seats); await tv.stop();
        const tv2 = await phone({ 'claw.room': snap }); await tv2('resume');
        ok(say((await tv2('seats')).seats) === was, 'the host reloads: everybody looks as they did');
        await until(async () => (await tv2('seats')).seats.every(x => !x.away), 15000);
        // Mid-game nothing changes.
        await ps[8]('leave'); await until(async () => (await tv2('seats')).seats.length === 11);
        const q = (await tv2('seats')).seats, open = [...Array(12).keys()].find(h => !q.some(x => x.hue === h));
        const live = await tv2('start'), m2 = (await ps[2]('seats')).mine[0];
        await ps[2]('look', { i: m2, look: { char: q[m2].char, hue: open } }); await sleep(400);
        ok(live && (await tv2('seats')).seats[m2].hue === q[m2].hue, `mid-game a colour stays put (game on: ${!!live})`);
        // A room with no TV: the host's own phone picks too.
        const h = await phone(); await h('host', { names: ['Hal', 'Ida'], opts: { chars: ['cat', 'cat'], hues: [5, 5] } });
        s = await h('seats'); ok(distinct(s.seats) && s.seats[0].char === 'cat' && s.seats[0].hue === 5, `a phone host with two players: ${say(s.seats)}`);
        await h('look', { i: 1, look: { char: 'ufo', hue: 9 } }); s = await h('seats'); ok(s.seats[1].char === 'ufo' && s.seats[1].hue === 9, "and it can change its own players' looks");
    } catch (e) { ok(false, String(e.stack || e)); }
    await Promise.all(all.map(p => p.stop()));
    console.log(fails ? `LOOKS FAIL: ${fails}` : 'LOOKS PASS'); process.exit(fails ? 1 : 0);
}
