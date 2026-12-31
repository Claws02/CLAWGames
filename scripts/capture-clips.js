// ============================================================
// CAPTURE CLIPS — records a short loop of real play for every game card:
// party games with bots on both seats, solo games driven by a script that
// plays them properly. Each becomes assets/clips/<id>.mp4 (square, silent,
// H.264 so iPhones play it inline) and assets/clips/<id>.jpg (its poster),
// and src/arcade/Clips.js lists which games have one.
//
// usage: (static server on :8140)   node scripts/capture-clips.js [id,id,…]
//   --tall      1080x1920 clips for social posts, into clips-tall/ (not in the repo, not in any build). The game's
//               clock is stepped a frame at a time and each frame is a sharp screenshot, so a slow computer
//               makes a smooth clip, just later. TALL_SECS=8 for longer.
//   --preview   the 1200x630 pictures link previews and shared results use: assets/share/<id>.jpg, and home.jpg
// needs ffmpeg on the PATH (not for --preview).
// ============================================================
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html';
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'assets', 'clips'), TMP = path.join(require('os').tmpdir(), 'claw-clips');
const TALL = process.argv.includes('--tall'), PREVIEW = process.argv.includes('--preview');
const SIZE = 320, SECS = 3.6, FPS = 20, VW = TALL ? 432 : 412, VH = TALL ? 768 : 892;
const TALL_OUT = path.join(ROOT, 'clips-tall'), SHARE_OUT = path.join(ROOT, 'assets', 'share'), TALL_SECS = +(process.env.TALL_SECS || 6), TALL_FPS = 30, SHOTS = {};

// ---- party games: where the action is (the middle of the square, as a fraction of the
// screen's height; split-screen games read best from player 1's half, the bottom) and how long
// into play to start (pieces on the board) -----------------------------------------------
const BOTTOM = 0.75;
const PARTY = {
    snapstrike: { y: BOTTOM }, steadyhand: { y: BOTTOM }, sortrush: { y: BOTTOM }, gridrecall: { y: BOTTOM }, rhythmforge: { y: BOTTOM },
    lootcatch: { y: BOTTOM }, clearout: { y: BOTTOM }, orbdeflect: { y: BOTTOM, delay: 6 }, bowling: { y: BOTTOM }, penalty: { y: 0.78 },
    animalstack: { y: 0.62, delay: 9 }, brainrot: { y: 0.3 }, fourinarow: { y: 0.5, delay: 3, human: true }, memorymatch: { y: 0.3, delay: 12 }, shutbox: { y: 0.45, delay: 5, human: true }, pig: { y: 0.45, delay: 16, human: true }, dotsboxes: { y: 0.5, delay: 10, human: true }, mancala: { y: 0.45, delay: 6, human: true }, liarsdice: { y: 0.45, delay: 5, human: true },
    tidelines: { y: 0.5, delay: 7, human: true }, biggrid: { y: 0.52, delay: 10, human: true }, hotdice: { y: 0.45, delay: 6, human: true }, clawrace: { y: 0.5, delay: 10, human: true }, kelpmaze: { y: 0.5, delay: 12, human: true },
    codebreaker: { y: 0.5, delay: 14, human: true }, chompchamps: { y: 0.5, delay: 6 },
    holecity: { y: BOTTOM, delay: 6 },
};

// ---- solo games: how to get each one moving (runs in the page; `wait` is a sleep) ----
// Each returns once the interesting bit has started; recording goes on from there.
const SOLO = {
    hole: { open: 'hole', sel: '.hc-wrap', play: async () => {
        // the hole driving itself (the bot's steering) through a few blocks of the city
        window.__holeAutoplay = true; document.querySelector('.hc-wrap .hc-go').click(); await wait(7000);
    } },
    parkour: { open: 'parkour', sel: '.ppk', play: async () => {
        // Bounce House on the checker's ★★★ route: the sponges, the bounce shaft, the big drop
        window.__ppkAutoplay = true; window.__ppkCampaign.play('c1'); await wait(1500);
    } },
    potty: { open: 'potty', sel: '.pr-wrap', play: async () => {
        // the dunes with a fitted rocket: the bot drives, coins pop, the TP streams
        const s = window.__potty.save(); s.lv = { engine: 3, wheels: 2, susp: 3, fuel: 2, rocket: 2 };
        window.__pottyAutoplay = true; window.__potty.start(1); await wait(2500);
    } },
    shelf: { open: 'shelf', sel: '#ps-cv', prep: async () => {
        const M = await import('/src/arcade/PrizeShelf.js'), c = M._debug().pile.find(x => x.tier === 'gold'); M._setRnd(() => 0.97); window.__gold = c;
    }, play: async () => {
        // glide the claw over to the gold capsule, drop, carry it to the chute
        const M = await import('/src/arcade/PrizeShelf.js'), d = M._debug(), c = window.__gold;
        for (let k = 1; k <= 12; k++) { M.steerTo(d.x + (c.x - d.x) * k / 12, d.z + (c.z - d.z) * k / 12); await wait(40); }
        M.drop(); await wait(3300); document.querySelector('#ps-cap')?.click();
    } },
    critter: { open: 'critter', sel: '#scr-critter .cs-board, #scr-critter [class*=board]', play: async () => {
        const M = await import('/src/arcade/CritterSquare.js'); M.start('easy'); await wait(300);
        const d = M._debug(), sol = d.p.solution || d.p.sol;
        for (let k = 0; k < sol.length; k++) if (d.grid[k] == null || d.grid[k] < 0 || d.grid[k] === 0 && !d.p.given?.includes(k)) { M.pick(k); await wait(120); M.place(sol[k]); await wait(220); }
    } },
    rebound: { open: 'rebound', sel: '#rb-cv', prep: async () => {
        const R = await import('/src/arcade/Rebound.js'), L = await import('/src/arcade/ReboundLogic.js'); R.play(12);
        window.__path = (L.solve(L.LEVELS[12], { maxDepth: L.LEVELS[12].par, angles: 72, powers: [0.4, 0.7, 1], beam: 4 }) || { path: [[-1.4, 0.8]] }).path;
    }, play: async () => {
        const R = await import('/src/arcade/Rebound.js');
        for (const [a, p] of window.__path) { R.shoot(a, p); await wait(200); while (R._debug().moving) await wait(80); await wait(250); }
    } },
    orbit: { open: 'orbit', sel: '#ag-cv', prep: async () => {
        const G = await import('/src/arcade/Orbit.js'), L = await import('/src/arcade/OrbitLogic.js'), A = await import('/src/arcade/AimSearch.js'); G.play(11);
        window.__path = A.solve(L, L.LEVELS[11], { maxDepth: L.LEVELS[11].par, ...L.SEARCH }).path;
    }, play: async () => {
        const G = await import('/src/arcade/Orbit.js');
        await wait(300);
        for (const [a, p] of window.__path) { G.shoot(a, p); await wait(150); while (G._debug().moving) await wait(80); await wait(300); }
    } },
    reefdrop: { open: 'reefdrop', sel: '#ag-cv', prep: async () => { (await import('/src/arcade/ReefDrop.js')).play(29); }, play: async () => {
        const G = await import('/src/arcade/ReefDrop.js'), L = await import('/src/arcade/ReefDropLogic.js');
        for (let n = 0; n < 3; n++) {
            const s = G._debug().state, lv = L.LEVELS[29]; let best = null;
            for (let a = 0; a < 40; a++) for (const pw of [0.3, 0.6, 1]) { const c = L.copy(s), ang = 0.05 + (a / 40) * (Math.PI - 0.1); L.shot(lv, c, ang, pw); L.settle(lv, c); const sc = L.score(lv, c); if (!best || sc > best.sc) best = { sc, ang, pw }; }
            G.shoot(best.ang, best.pw); await wait(150); while (G._debug().moving) await wait(80); await wait(200);
        }
    } },
    mirror: { open: 'mirror', sel: '#ml-board', play: async () => {
        const M = await import('/src/arcade/Mirror.js'); M.play(14); await wait(500);
        const d = M._debug();
        for (const k of Object.keys(d.lv.solution)) for (let n = (d.lv.solution[k] - d.mirrors[k] + 4) % 4; n > 0; n--) { M.turn(+k); await wait(260); }
    } },
    icefloe: { open: 'icefloe', sel: '#if-board', play: async () => {
        const I = await import('/src/arcade/IceFloe.js'), G = await import('/src/arcade/IceFloeLogic.js'); I.start('medium'); await wait(400);
        const d = I._debug(); for (const dir of G.route(d.p, d.p.grid, d.p.start, d.p.fish)) { I.move(dir); await wait(520); }
    } },
    paths: { open: 'paths', sel: '#pp-board', play: async () => {
        const M = await import('/src/arcade/Paths.js'); M.start('medium'); await wait(400);
        for (const path of M._debug().p.solution) { M.begin(path[0]); for (const k of path.slice(1)) { await wait(60); M.extend(k); } M.end(); await wait(150); }
    } },
    treasure: { open: 'treasure', sel: '.td-beach', play: async () => {
        const T = await import('/src/arcade/TreasureDig.js'); const d = T._debug();
        const others = [...Array(49).keys()].filter(k => !d.chests.includes(k));
        for (const k of [others[24], others[8], others[30]]) { T.dig(k); await wait(420); }
        for (const k of d.chests) { T.dig(k); await wait(520); }
    } },
    lighthouse: { open: 'lighthouse', sel: '#lh-board', play: async () => {
        const M = await import('/src/arcade/Lighthouse.js'); M.start('medium'); await wait(400);
        for (const k of M._debug().p.solution) { M.toggle(k); await wait(380); }
    } },
    coral: { open: 'coral', sel: '#sg-body canvas', prep: async () => {
        const C = await import('/src/arcade/Coral.js'); for (let i = 0; i < 9; i++) { C.dropHere(1 + ((i * 2.9) % 5)); await new Promise(r => setTimeout(r, 380)); }
    }, play: async () => {
        const C = await import('/src/arcade/Coral.js'); for (let i = 0; i < 14; i++) { C.dropHere(1.2 + ((i * 2.3) % 4.6)); await wait(330); }
    } },
    planet: { open: 'planet', sel: '#tp-wrap', prep: async () => {
        const M = await import('/src/arcade/Planet.js'); document.querySelector('#btn-tp-play').click(); document.querySelector('#tp-tip').style.opacity = 0; M._game().shells = 40; M._game().nuts = 12; M._pilot(true, 8);
        for (let i = 0; i < 80 && !(M._debug().phase === 'day' && M._debug().pop >= 4 && M._game().pt > 22); i++) await new Promise(r => setTimeout(r, 200));
        M._pilot(true, 1);
    }, play: async () => { await wait(9000); } },
    kite: { open: 'kite', sel: '#kt-cv', play: async () => {
        document.querySelector('#btn-kt-go').click(); const K = await import('/src/arcade/Kite.js');
        for (let i = 0; i < 70; i++) { const d = K._debug(); if (d.over) break; if (d.y > 0.42) K.tug(); if (i === 20 || i === 40) K._place('ring', -0.02); await wait(90); }
    } },
    pearl: { open: 'pearl', sel: '#pd-cv', play: async () => {
        document.querySelector('#btn-pd-go').click(); const M = await import('/src/arcade/PearlDiver.js');
        const cv = document.querySelector('#pd-cv'), r = cv.getBoundingClientRect(), at = { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true };
        for (let i = 0; i < 6; i++) { cv.dispatchEvent(new PointerEvent('pointerdown', at)); if (i === 1 || i === 3) M._place('pearl', 0.04); await wait(520); window.dispatchEvent(new PointerEvent('pointerup', at)); await wait(420); }
    } },
};

async function record(browser, id, kind) {
    const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, hasTouch: true, ...(TALL ? { deviceScaleFactor: 2.5 } : PREVIEW ? { deviceScaleFactor: 2 } : { recordVideo: { dir: TMP, size: { width: VW, height: VH } } }) });
    const p = await ctx.newPage();
    if (TALL) await p.clock.install();
    // The seconds of play worth keeping: filmed as they pass, or (tall) stepped through frame by frame, or (preview) one moment of them.
    const keep = async ms => {
        if (TALL) {
            const dir = path.join(TMP, `tall-${id}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
            await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 50));
            for (let i = 0; i < TALL_SECS * TALL_FPS; i++) { await p.clock.runFor(1000 / TALL_FPS); await p.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 }); }
        } else if (PREVIEW && kind === 'party') {
            // the busiest moment of each half: the picture with the most in it
            const best = [null, null]; for (let i = 0; i < 16; i++) { await p.waitForTimeout(700); const b = await p.screenshot({ type: 'jpeg', quality: 80 }), h = i < 8 ? 0 : 1; if (!best[h] || b.length > best[h].length) best[h] = b; if (!await p.evaluate(() => window.__claw.state.mgActive)) break; }
            SHOTS[id] = { all: best[1] || best[0], two: best[1] && await p.evaluate(() => !document.querySelector('.bt')) ? best : null };
        } else if (PREVIEW) { await p.waitForTimeout(ms * 0.55); SHOTS[id] = { all: await p.screenshot({ type: 'jpeg', quality: 90 }) }; } else await p.waitForTimeout(ms);
    };
    const t0 = Date.now();
    await p.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('claw.solo', JSON.stringify({ tokens: 9 })); } catch (e) {} });
    await p.goto(BASE); await p.waitForFunction(() => !!window.__claw);
    let start = 0, box = null;
    if (kind === 'party') {
        const o = PARTY[id] || {};
        // (a game whose bots wait for a person gets one who taps at random in their zone, like qa/smoke.js)
        await p.evaluate(([type, human]) => { const c = window.__claw; c.seats.count = 2; c.seats.bots = [!human, true, true, true]; c.show('grid'); c.play(type); }, [id, !!o.human]);
        const tapper = o.human ? setInterval(() => p.evaluate(() => {
            // A table game says what a sensible player would tap (board/Tabletop.js); anything else gets random taps.
            const bt = document.querySelector('.bt');
            if (bt && window.__clawProbe) { const sel = window.__clawProbe(); if (sel) bt.querySelector(sel)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); return; }
            const layer = document.getElementById('minigame-layer'); if (!layer) return;
            const r = layer.getBoundingClientRect(), x = r.left + Math.random() * r.width, y = r.top + r.height * (0.55 + Math.random() * 0.4), el = document.elementFromPoint(x, y);
            if (el) for (const t of ['pointerdown', 'pointerup', 'click']) el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }));
        }).catch(() => {}), 250) : null;
        for (let i = 0; i < 120; i++) {
            const on = await p.evaluate(() => {
                for (const b of ['btn-mg-intro-next', 'btn-mg-launch', 'mg-ready-1', 'mg-ready-0']) { const e = document.getElementById(b); if (e && e.offsetParent) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }
                return window.__claw.state.mgActive;
            });
            if (on) break;
            await p.waitForTimeout(150);
        }
        await p.waitForTimeout((o.delay || 2.5) * 1000);   // past the countdown, into the action
        start = (Date.now() - t0) / 1000;
        await keep((SECS + 0.6) * 1000);
        if (tapper) clearInterval(tapper);
        const cy = (o.y ?? 0.5) * VH;
        box = [0, Math.max(0, Math.min(VH - VW, cy - VW / 2)), VW, VW];
    } else if (kind === 'arcade') {
        await p.click('[data-go="solo"]'); await p.waitForSelector('#scr-solo:not([hidden])');
        await p.$eval(`#solo-list [data-game="${id}"]`, e => e.scrollIntoView({ block: 'center' }));
        await p.click(`#solo-list [data-game="${id}"]`); await p.click('#pv-play');
        await p.waitForTimeout(1800);
        const tap = setInterval(() => p.evaluate(() => {
            const btns = [...document.querySelectorAll('button, [role=button]')].filter(b => b.offsetParent && b.getBoundingClientRect().height > 30 && !b.closest('#arcade'));
            const b = btns[Math.floor(Math.random() * btns.length)];
            if (b) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); b.click(); }
            else { const x = 60 + Math.random() * 290, y = 300 + Math.random() * 400, el = document.elementFromPoint(x, y); if (el) for (const t of ['pointerdown', 'pointerup', 'click']) el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y })); }
        }).catch(() => {}), 700);
        start = (Date.now() - t0) / 1000;
        await keep((SECS + 0.6) * 1000);
        clearInterval(tap);
        box = [0, (VH - VW) / 2, VW, VW];
    } else {
        const S = SOLO[id];
        await p.click('[data-go="solo"]'); await p.waitForSelector('#scr-solo:not([hidden])');
        await p.click(`#solo-list [data-game="${S.open}"]`); await p.click("#pv-play"); await p.waitForTimeout(600);
        await p.evaluate(() => { window.wait = ms => new Promise(r => setTimeout(r, ms)); });
        if (S.prep) { await p.evaluate(`(${S.prep.toString()})()`); await p.waitForTimeout(400); }
        const run = p.evaluate(`(${S.play.toString()})()`).catch(e => console.log('   (drive)', id, e.message.slice(0, 120)));
        await p.waitForTimeout(250);
        start = (Date.now() - t0) / 1000;
        box = await p.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, S.sel);
        if (TALL || PREVIEW) await keep((SECS + 0.6) * 1000);
        else {
            await Promise.race([run, p.waitForTimeout((SECS + 0.8) * 1000)]);
            await p.waitForTimeout(Math.max(0, (SECS + 0.6) * 1000 - ((Date.now() - t0) / 1000 - start) * 1000));
        }
        if (box) { const s = Math.min(box[2], box[3]); box = [box[0] + (box[2] - s) / 2, box[1] + (S.top ? 0 : (box[3] - s) / 2), s, s]; }
        else box = [0, (VH - VW) / 2, VW, VW];
    }
    if (PREVIEW) { SHOTS[id].box = box; await ctx.close(); return SHOTS[id].all.length; }
    if (TALL) {
        await ctx.close(); fs.mkdirSync(TALL_OUT, { recursive: true }); const dir = path.join(TMP, `tall-${id}`), out = path.join(TALL_OUT, `${id}.mp4`);
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(TALL_FPS), '-i', path.join(dir, '%04d.jpg'), '-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '19', '-preset', 'medium', '-movflags', '+faststart', out]);
        fs.rmSync(dir, { recursive: true, force: true }); return fs.statSync(out).size;
    }
    const vid = await p.video().path();
    await ctx.close();
    // crop the square, trim, scale, encode: H.264 baseline-ish, no sound, starts fast
    const [x, y, w] = box.map(v => Math.max(0, Math.round(v)));
    const crop = `crop=${Math.min(w, VW - x)}:${Math.min(w, VH - y)}:${x}:${y},scale=${SIZE}:${SIZE}:flags=lanczos,fps=${FPS}`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(start), '-t', String(SECS), '-i', vid, '-vf', crop, '-an', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', path.join(OUT, `${id}.mp4`)]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(start + SECS * 0.6), '-i', vid, '-frames:v', '1', '-vf', crop.replace(`,fps=${FPS}`, ''), '-q:v', '6', path.join(OUT, `${id}.jpg`)]);
    fs.unlinkSync(vid);
    return fs.statSync(path.join(OUT, `${id}.mp4`)).size;
}

// ---- the live-room games (src/games/live/), for their previews: a TV and five phones in one room, as qa/liverooms.js does it
async function room(browser, type) {
    const ctx = await browser.newContext({ hasTouch: true }), url = `${BASE}?net=local`, phones = [];
    const open = async (w, h, u = url) => { const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); await p.goto(u); await p.waitForFunction(() => !!window.__claw); return p; };
    const tv = await open(1280, 720); await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent)); const code = await tv.textContent('#tv-code');
    for (const name of ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay']) { const p = await open(390, 844, url.replace('?net=local', `?join=${code}&net=local`)); await p.fill('#net-name', name); await p.click('#btn-net-join'); phones.push(p); }
    await tv.waitForFunction(() => import('./src/net/Room.js').then(R => R.seats().length === 6), null, { timeout: 30000, polling: 250 });
    await Promise.all(phones.map(p => p.waitForSelector('#scr-room:not([hidden])', { timeout: 60000 }))); await tv.waitForTimeout(1500);      // everybody has been told they're in
    const dealt = await tv.evaluate(t => { window.__clawQuick = true; return import('./src/net/Room.js').then(async R => { for (let k = 0; k < 40; k++) { if (R.startRound(t)) return 'dealt'; await new Promise(r => setTimeout(r, 500)); } return `not dealt: ${R.roomNeeds(t) || 'a round is on'}`; }); }, type);
    await Promise.all(phones.map((p, i) => p.waitForSelector('#scr-netcard:not([hidden])', { timeout: 60000 }).catch(async e => { throw new Error(`phone ${i + 1} shows ${await p.evaluate(() => [...document.querySelectorAll('.screen')].filter(s => !s.hidden).map(s => s.dataset.screen).join() + ' | ' + (document.getElementById('room-hint')?.textContent || ''))}; the TV says ${dealt}`); }))); for (const p of phones) await p.click('#btn-nc-ready');
    await tv.waitForSelector('#live-tv', { timeout: 30000 });
    await tv.waitForFunction(() => import('./src/games/live/Host.js').then(H => { const g = H.running(); return !!g && g.st !== 'count' && g.st !== 'wait'; }), null, { timeout: 40000, polling: 200 }).catch(() => {});
    await tv.waitForTimeout(6000); SHOTS[type] = { all: await tv.screenshot({ type: 'jpeg', quality: 90 }), box: [280, 0, 720, 720], w: 1280 }; await ctx.close(); return SHOTS[type].all.length;
}

// ---- link previews: the game's name beside a real moment of it, 1200x630 ------------
// Games held sideways, and how a game's own two moments share the square: side by side, or (sideways) one above the other.
const WIDE = ['balloonpump', 'balloontoss', 'barrage', 'blockparty', 'express', 'highnoon', 'pancakes', 'rooftop', 'sackrace'];
const HOME = ['bowling', 'planet', 'minigolf', 'parkour', 'kartgp', 'sumospheres'];
async function previews(browser, names) {
    fs.mkdirSync(SHARE_OUT, { recursive: true });
    const p = await (await browser.newContext({ viewport: { width: 1200, height: 630 } })).newPage();
    const font = f => `data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'assets', 'fonts', f)).toString('base64')}`, esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const crop = (s, w, h) => { const [x, y, side] = [s.box[0], s.box[1], s.box[2]], k = Math.max(w, h) / side; return `<div style="width:${w}px;height:${h}px;overflow:hidden;position:relative"><img src="data:image/jpeg;base64,${s.all.toString('base64')}" style="position:absolute;width:${(s.w || VW) * k}px;left:${-x * k - (Math.max(w, h) - w) / 2}px;top:${-y * k - (Math.max(w, h) - h) / 2}px"></div>`; };
    const img = b => `data:image/jpeg;base64,${b.toString('base64')}`, pair = (id, s) => WIDE.includes(id)
        ? s.two.map(b => `<div style="width:630px;height:315px;overflow:hidden;position:relative"><img src="${img(b)}" style="position:absolute;left:${(630 - 315 * VH / VW) / 2}px;top:315px;width:315px;transform-origin:0 0;transform:rotate(-90deg)"></div>`).join('')
        : `<div style="display:flex">${s.two.map(b => `<div style="width:315px;height:630px;overflow:hidden;position:relative"><img src="${img(b)}" style="position:absolute;left:0;top:${(630 - 315 * VH / VW) / 2}px;width:315px"></div>`).join('')}</div>`;
    const css = `@font-face{font-family:B;src:url(${font('BebasNeue-Regular.woff2')})}@font-face{font-family:N;font-weight:200 1000;src:url(${font('Nunito-Variable.woff2')})}*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;display:flex;color:#fff;font-family:N;background:linear-gradient(160deg,#ffd23f,#ff9f1c 30%,#ff5fa2 65%,#8b5cf6)}.l{flex:1;padding:52px 40px 48px 56px;display:flex;flex-direction:column;justify-content:center;gap:18px}.i{font-size:104px;line-height:1}.t{font-family:B;line-height:.95;-webkit-text-stroke:12px #2b1240;paint-order:stroke fill;letter-spacing:.02em}.s{align-self:flex-start;font:900 30px N;color:#ffd23f;background:#2b1240;border-radius:16px;padding:8px 20px}.r{border-left:12px solid #2b1240}`;
    const shoot = async (file, html) => { await p.setContent(`<style>${css}</style>${html}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(80); for (const q of [84, 72, 60]) { await p.screenshot({ path: file, type: 'jpeg', quality: q }); if (fs.statSync(file).size < 290 * 1024) break; } };
    for (const [id, s] of Object.entries(SHOTS)) {
        const g = names.find(n => n.id === id); if (!g || !s.box) continue; const longest = Math.max(...g.title.split(' ').map(w => w.length)), size = Math.min(132, Math.floor(1000 / Math.max(longest, 6)), g.title.length > 16 ? 104 : 132);
        await shoot(path.join(SHARE_OUT, `${id}.jpg`), `<div class="l"><div class="i">${g.icon}</div><div class="t" style="font-size:${size}px">${esc(g.title)}</div><div class="s">CLAW Games · free to play</div></div><div class="r" style="background:#2b1240">${s.two ? pair(id, s) : crop(s, 630, 630)}</div>`);
    }
    if (HOME.every(id => SHOTS[id]?.box)) await shoot(path.join(SHARE_OUT, 'home.jpg'), `<div class="l"><div class="t" style="font-size:148px">CLAW<br><span style="color:#ffd23f">Games</span></div><div class="s">Party games for one phone or twelve</div></div><div class="r" style="display:grid;grid-template-columns:repeat(2,315px);gap:0">${HOME.map(id => crop(SHOTS[id], 315, 210)).join('')}</div>`);
}

(async () => {
    fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
    const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
    const probe = await browser.newPage(); await probe.goto(BASE); await probe.waitForFunction(() => !!window.__claw);
    const party = await probe.evaluate(async () => (await import('/src/arcade/Catalog.js')).allTypes(false));
    const arcade = await probe.evaluate(async () => (await import('/src/arcade/Solo.js')).GAMES);
    const names = await probe.evaluate(async () => (await import('/src/arcade/PlayLinks.js')).list().map(g => ({ id: g.id, icon: g.icon, title: g.title })));
    await probe.close();
    const ids = process.argv.slice(2).find(a => !a.startsWith('--')), only = ids ? ids.split(',') : null;
    const jobs = [...Object.keys(SOLO).map(id => [id, 'solo']), ...party.map(id => [id, 'party']), ...arcade.filter(id => !party.includes(id)).map(id => [id, 'arcade'])].filter(([id]) => !only || only.includes(id));
    if (PREVIEW) for (const id of await (async () => { const q = await browser.newPage(); await q.goto(BASE); await q.waitForFunction(() => !!window.__claw); const r = await q.evaluate(async () => (await import('/src/arcade/PlayLinks.js')).list().filter(g => g.kind === 'room').map(g => g.id)); await q.close(); return r; })()) if (!only || only.includes(id)) jobs.push([id, 'room']);
    // --shard=1/4: a quarter of them (the six on the front picture always together, in the first)
    const sh = /--shard=(\d+)\/(\d+)/.exec(process.argv.join(' ')); if (sh) { let k = 0; const mine = jobs.filter(([id]) => (HOME.includes(id) ? 1 : 1 + (k++ % +sh[2])) === +sh[1]); jobs.length = 0; jobs.push(...mine); }
    for (const [id, kind] of jobs) {
        try { const b = await Promise.race([kind === 'room' ? room(browser, id) : record(browser, id, kind), new Promise((_, no) => setTimeout(() => no(new Error('took too long')), TALL ? 1800e3 : 240e3))]); console.log(`ok   ${id.padEnd(13)} ${kind}  ${Math.round(b / 1024)} KB`); }
        catch (e) { console.log(`FAIL ${id} ${e.message.slice(0, 160)}`); }
    }
    if (PREVIEW) await previews(browser, names);
    await browser.close();
    if (PREVIEW || TALL) return;
    const have = fs.readdirSync(OUT).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4)).sort();
    fs.writeFileSync(path.join(ROOT, 'src', 'arcade', 'Clips.js'), `// ============================================================
// CLIPS — which games have a gameplay clip (assets/clips/<id>.mp4 and .jpg).
// Made by scripts/capture-clips.js; don't edit by hand.
// ============================================================
export const HAVE = new Set(${JSON.stringify(have)});
export const clip = id => (HAVE.has(id) ? { video: \`assets/clips/\${id}.mp4\`, poster: \`assets/clips/\${id}.jpg\` } : null);
`);
    console.log(`${have.length} clips; wrote src/arcade/Clips.js`);
})();
