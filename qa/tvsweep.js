// ============================================================
// TVSWEEP — every multiplayer game, run on the TV the way Sumo Spheres is
// (TvLive: the TV runs the game, each phone is a touchpad for its seat), over
// the loopback transport (?net=local). A survey, not a pass/fail gate: it
// writes one line per game and seat count to a JSON report, and a TV picture
// taken mid-game, so a person can see whether every seat reads upright.
//
// For each game and seat count: a TV room, n phones, TvLive.play(type). Then:
//   started   the phones turned into pads and the game came up on the TV
//   relayed   pad touches reached the game's layer on the TV, seat by seat
//   ended     the game finished by itself inside the cap (else it is ended)
//   errors    page errors on any page, or a NaN/undefined in the game's own words
// The phones touch at random (taps, short drags, long holds) for the whole
// round, the same for every game. Board games won't finish that way; that's
// expected, and "ended" says so.
//
// usage: node qa/tvsweep.js                    every game at 2, live games at 4 too
//        QA_ONLY=snowball,pig node qa/tvsweep.js
//        QA_SHARD=1/4 QA_CAP=70 QA_OUT=out node qa/tvsweep.js
// (static server on :8140; QA_OUT gets report-<shard>.json and the pictures)
// ============================================================
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const OUT = process.env.QA_OUT || 'tvsweep-out';
const CAP_S = +(process.env.QA_CAP || 70);
const [SHARD, SHARDS] = (process.env.QA_SHARD || '1/1').split('/').map(Number);
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });

    // The roster, read from a page (CLAWGames' own games join claw-core's at startup).
    const ctx0 = await browser.newContext();
    const p0 = await ctx0.newPage();
    await p0.goto(BASE); await p0.waitForFunction(() => !!window.__claw);
    const roster = await p0.evaluate(async () => {
        const R = await import('./src/claw-core/config/MinigameRegistry.js');
        const TV = await import('./src/arcade/TvLive.js');
        return R.MG_TYPES.map(t => ({ type: t, screen: TV.SCREEN?.[t] || 0, title: R.MG_INFO[t]?.title || t, seats: R.MG_PROFILE[t]?.seats || [2, 2],
            live: !!R.MG_PROFILE[t]?.live, net: R.MG_NET[t], shape: R.MG_SHAPE[t] }));
    });
    await ctx0.close();
    const only = (process.env.QA_ONLY || '').split(',').filter(Boolean);
    const runs = [];
    roster.filter(g => !only.length || only.includes(g.type)).forEach(g => {
        runs.push({ ...g, n: 2 });
        if (g.seats[1] >= 4 && process.env.QA_FOUR !== '0') runs.push({ ...g, n: 4 });
        // Games built for twelve on a TV (TvLive.SCREEN) also run with twelve phones.
        if (g.screen >= 12 && process.env.QA_TWELVE !== '0') runs.push({ ...g, n: 12 });
    });
    const mine = runs.filter((_, i) => i % SHARDS === SHARD - 1);
    console.log(`tvsweep shard ${SHARD}/${SHARDS}: ${mine.length} of ${runs.length} runs`);

    const report = [];
    for (const run of mine) {
        const r = await one(browser, run).catch(e => ({ ...run, fatal: String(e.message || e).slice(0, 300) }));
        report.push(r);
        console.log(`${r.type.padEnd(14)} n=${r.n} started=${!!r.started} relayed=${r.relayed || '-'} playing=${r.playing || "-"} ended=${r.ended || "-"} ` +
            `errors=${(r.errors || []).length}${r.fatal ? ' FATAL ' + r.fatal : ''}`);
        fs.writeFileSync(path.join(OUT, `report-${SHARD}.json`), JSON.stringify(report, null, 1));
    }
    await browser.close();
    console.log('TVSWEEP DONE');
})();

async function one(browser, run) {
    const errors = [];
    const watch = (p, who) => {
        p.on('pageerror', e => errors.push(`${who} PAGEERROR ${e.message}`.slice(0, 240)));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall/.test(m.text())) errors.push(`${who} CONSOLE ${m.text()}`.slice(0, 240)); });
    };
    const ctx = await browser.newContext({ hasTouch: true });
    const res = { type: run.type, title: run.title, n: run.n, seats: run.seats, live: run.live, net: run.net, shape: run.shape, errors };
    try {
        const tv = await ctx.newPage(); watch(tv, 'TV');
        await tv.setViewportSize({ width: 1280, height: 720 });
        await tv.goto(BASE); await tv.waitForFunction(() => !!window.__claw);
        await tv.click('[data-go="together"]');
        await tv.click('#btn-net-tv');
        await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent), null, { timeout: 15000 });
        const code = await tv.textContent('#tv-code');
        const phones = [];
        for (const name of NAMES.slice(0, run.n)) {
            const p = await ctx.newPage(); watch(p, name);
            await p.setViewportSize({ width: 390, height: 844 });
            await p.goto(BASE.replace('?net=local', `?join=${code}&net=local`)); await p.waitForFunction(() => !!window.__claw);
            await p.fill('#net-name', name);
            await p.click('#btn-net-join');
            phones.push(p);
            if (run.n > 4) await tv.waitForTimeout(120);
        }
        await tv.waitForFunction(n => document.querySelectorAll('#tv-seats .st-row').length === n, run.n, { timeout: 30000 });
        await tv.waitForTimeout(400);

        // Count the relayed touches that land inside the game's layer, by seat.
        await tv.evaluate(() => {
            window.__hits = {}; window.__miss = {};
            document.addEventListener('pointerdown', e => {
                if (e.pointerId < 7100 || e.pointerId > 7120) return;
                const s = e.pointerId - 7100, inside = !!(e.target.closest && e.target.closest('#minigame-layer'));
                (inside ? window.__hits : window.__miss)[s] = ((inside ? window.__hits : window.__miss)[s] || 0) + 1;
            }, true);
        });
        await tv.evaluate(t => { window.__liveDone = undefined; window.__liveStarted = window.__claw.tvLive.play(t, r => { window.__liveDone = r || null; }, { force: true }); }, run.type);
        const ok = await Promise.all(phones.map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 12000 }).then(() => true, () => false)));
        res.started = ok.every(Boolean) && await tv.evaluate(() => !!window.__liveStarted && document.getElementById('arcade').hidden);
        if (!res.started) return res;
        for (const p of phones) await p.evaluate(() => document.querySelectorAll('#pad-wrap .pad-ready').forEach(b => b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))));

        // Random touches on every pad until the game ends or the cap.
        const t0 = Date.now();
        // The picture: 8 s into play (past the rules, the READYs and the countdown,
        // which take longer with twelve phones), or at 30 s whatever is up.
        let shotTaken = false, k = 0, playAt = 0, late = run.n > 4, finalShot = false;   // a full room gets a second picture, 15 s later
        while (Date.now() - t0 < CAP_S * 1000) {
            const st = await tv.evaluate(() => ({ done: window.__liveDone !== undefined, on: !!window.__claw.state.mgActive, final: !!document.querySelector('.mg-final-screen'),
                bad: /[^.!?]*\b(NaN|undefined)\b[^.!?]*/i.exec(document.getElementById('minigame-layer')?.textContent || '')?.[0].slice(0, 80) }));
            if (st.bad && !res.garbled) errors.push(`TV GARBLED ${res.garbled = st.bad}`);   // "0-0-0-0-------NaN": a tally with too few seats
            if (st.done) break;
            if (st.final && !finalShot && run.n > 4) { finalShot = true; await picture(tv, run, '-final'); }
            if (st.on && !playAt) playAt = Date.now();
            await Promise.all(phones.map((p, i) => touch(p, (k + i) % 3)));
            k++;
            if (!shotTaken && ((playAt && Date.now() - playAt > 8000) || Date.now() - t0 > 30000)) { shotTaken = true; await picture(tv, run); }
            if (late && playAt && Date.now() - playAt > 23000) { late = false; await picture(tv, run, '-late'); }
        }
        res.playing = playAt ? `${Math.round((playAt - t0) / 1000)}s` : 'never';
        const secs = Math.round((Date.now() - t0) / 1000);
        const done = await tv.evaluate(() => window.__liveDone);
        res.ended = done !== undefined ? `${secs}s${done ? '' : ' (no result)'}` : `no (cap ${CAP_S}s)`;
        res.result = done ? { winner: done.winner, pay: done.pay } : null;
        if (!shotTaken) await picture(tv, run).catch(() => {});
        const hm = await tv.evaluate(() => ({ hits: window.__hits, miss: window.__miss }));
        res.hits = hm.hits; res.miss = hm.miss;
        res.relayed = Array.from({ length: run.n }, (_, s) => `${hm.hits[s] || 0}/${(hm.hits[s] || 0) + (hm.miss[s] || 0)}`).join(' ');
        // Phones agree on the result, where there is one.
        if (done) {
            await Promise.all(phones.map(p => p.waitForFunction(() => !document.getElementById('scr-netresult').hidden, null, { timeout: 10000 }).catch(() => {})));
            res.padsDown = (await Promise.all(phones.map(p => p.$('#pad-wrap')))).every(x => !x);
        }
    } finally {
        await ctx.close();
    }
    return res;
}

// The TV mid-game, saved and (QA_LOG_PICS=1) printed into the log as a small
// JPEG, for runners whose uploads can't be fetched: "PIC <type>-<n> <base64>".
async function picture(tv, run, tag = '') {
    const buf = await tv.screenshot({ type: 'jpeg', quality: 45 });
    fs.writeFileSync(path.join(OUT, `${run.type}-${run.n}${tag}.jpg`), buf);
    if (process.env.QA_LOG_PICS === '1') console.log(`PIC ${run.type}-${run.n}${tag} ${buf.toString('base64')}`);
}

// One gesture on a phone's pad: 0 a tap, 1 a drag, 2 a hold. Positions are random.
async function touch(p, kind) {
    await p.evaluate(kind => new Promise(done => {
        const el = document.querySelector('#pad-wrap .pad');
        if (!el) return done();
        const r = el.getBoundingClientRect(), id = 11 + Math.floor(Math.random() * 1000);
        const at = (x, y) => ({ bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: true, clientX: r.left + x * r.width, clientY: r.top + y * r.height });
        let x = 0.15 + Math.random() * 0.7, y = 0.15 + Math.random() * 0.7;
        el.dispatchEvent(new PointerEvent('pointerdown', at(x, y)));
        if (kind === 0) { setTimeout(() => { el.dispatchEvent(new PointerEvent('pointerup', at(x, y))); setTimeout(done, 250); }, 60); return; }
        const dx = (Math.random() - 0.5) * 0.5, dy = (Math.random() - 0.5) * 0.5, steps = kind === 1 ? 6 : 14;
        let i = 0;
        const step = () => {
            if (++i > steps) { el.dispatchEvent(new PointerEvent('pointerup', at(x, y))); return setTimeout(done, 150); }
            x = Math.max(0.02, Math.min(0.98, x + dx / steps)); y = Math.max(0.02, Math.min(0.98, y + dy / steps));
            el.dispatchEvent(new PointerEvent('pointermove', at(x, y)));
            setTimeout(step, 50);
        };
        step();
    }), kind).catch(() => {});
}
