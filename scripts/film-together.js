// ============================================================
// FILM TOGETHER — the videos Play Together shows before each game: the real
// game, on the real big screen, with as many players as it really takes.
//
//   tv      the game as the big screen runs it (TvLive): claw-core's screen
//           mode, one seat per player, played by the game's own bots (or, for a
//           board game, by what its probe says a sensible player would tap; a
//           quiz is answered by twelve made-up phones)
//   room    the live-room games (src/games/live/): a real room of twelve phones
//   phones  the games every phone can play at once: twelve phones side by side,
//           each really playing its own copy of the same challenge
//
// The games' clock is stepped one video frame at a time and each frame is a
// sharp screenshot, so a slow computer makes a smooth film, just later.
//
// usage: (static server on :8140)
//   node scripts/film-together.js [--shard=1/8] [--only=tag,trivia:phones]
//   node scripts/film-together.js --list        write src/arcade/Films.js from what's there
// Makes assets/films/<id>.mp4 and .jpg (and <id>-phones.*). Needs ffmpeg.
// ============================================================
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const HANDS = require('./film-hands.js');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'assets', 'films'), TMP = path.join(require('os').tmpdir(), 'claw-films');
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html';
const W = 1280, H = 720, FPS = 20, SECS = +(process.env.FILM_SECS || 7);
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || '';
// White lettering on the dark colours, as the game does (claw-core's Ink.js).
const ink = c => { const [r, g, b] = [1, 3, 5].map(k => (parseInt(c.slice(k, k + 2), 16) / 255) ** 2.2); return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18 ? ';color:#fff' : ''; };
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];

// How long into play the film starts (seconds of the game's own time). Most games: 2.5.
const DELAY = { fourinarow: 9, memorymatch: 5, animalstack: 14, brainrot: 8, yatzy: 4, rhythmforge: 4, tankclash: 0.4 };
// Boards drawn at a set size, lost in the middle of a big picture: film the middle of it.
const CLOSE = { pig: 0.72, mancala: 0.6, liarsdice: 0.72, codebreaker: 0.7 };
// Games held sideways, also by a phone on its own.
const WIDE = new Set(['balloonpump', 'pancakes']);

function list() {
    const have = fs.readdirSync(OUT).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4)).sort();
    for (const f of have) if (!fs.existsSync(path.join(OUT, 'small', `${f}.jpg`))) { try { small(f); } catch (e) { fs.mkdirSync(path.join(OUT, 'small'), { recursive: true }); fs.copyFileSync(path.join(OUT, `${f}.jpg`), path.join(OUT, 'small', `${f}.jpg`)); } }   // no ffmpeg here: the full one will do
    const meta = fs.existsSync(path.join(OUT, 'players.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'players.json'), 'utf8')) : {};
    fs.writeFileSync(path.join(ROOT, 'src', 'arcade', 'Films.js'), `// ============================================================
// FILMS — the videos Play Together shows before a game (assets/films/), and how
// many players are in each. Made by scripts/film-together.js; don't edit by hand.
// ============================================================
export const PLAYERS = ${JSON.stringify(Object.fromEntries(have.map(f => [f, meta[f] || 2])))};
/** The film of \`id\`: on the big screen, or (phones) on every phone at once. Null if there isn't one. */
export function film(id, phones = false) {
    const f = phones && PLAYERS[id + '-phones'] ? id + '-phones' : PLAYERS[id] ? id : PLAYERS[id + '-phones'] ? id + '-phones' : '';
    return f ? { video: \`assets/films/\${f}.mp4\`, poster: \`assets/films/\${f}.jpg\`, small: \`assets/films/small/\${f}.jpg\`, players: PLAYERS[f], phones: f.endsWith('-phones') } : null;
}
`);
    const size = have.reduce((n, f) => n + fs.statSync(path.join(OUT, f + '.mp4')).size + fs.statSync(path.join(OUT, f + '.jpg')).size + fs.statSync(path.join(OUT, 'small', f + '.jpg')).size, 0);
    console.log(`${have.length} films, ${(size / 1048576).toFixed(1)} MB; wrote src/arcade/Films.js`);
}
if (process.argv.includes('--list')) { list(); process.exit(0); }

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

// In the page: CSS animations run on the browser's clock, not the game's. Hold them, and move them a frame at a time.
const HOLD = ms => { for (const a of document.getAnimations()) { try { if (a.playState === 'running') a.pause(); a.currentTime = (+a.currentTime || 0) + ms; } catch (e) {} } };

// The captain's list shows sixty-odd games at once: a small copy of each still.
function small(name) {
    fs.mkdirSync(path.join(OUT, 'small'), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(OUT, `${name}.jpg`), '-vf', 'scale=384:216:flags=lanczos', '-q:v', '6', path.join(OUT, 'small', `${name}.jpg`)]);
}

async function shootFilm(ctx, page, name, players, z = 1) {
    const dir = path.join(TMP, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const step = 1000 / FPS; let best = { n: 0, size: 0 };
    for (let i = 0; i < SECS * FPS; i++) {
        await ctx.clock.runFor(step);
        for (const f of page.frames()) await f.evaluate(HOLD, step).catch(() => {});
        const b = await page.screenshot({ type: 'jpeg', quality: 92, ...(z < 1 ? { clip: { x: W * (1 - z) / 2, y: H * (1 - z) / 2, width: W * z, height: H * z } } : {}) });
        fs.writeFileSync(path.join(dir, `${String(i).padStart(4, '0')}.jpg`), b);
        if (i > FPS && b.length > best.size) best = { n: i, size: b.length };
    }
    fs.mkdirSync(OUT, { recursive: true });
    const out = path.join(OUT, `${name}.mp4`), vf = 'scale=960:540:flags=lanczos';
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-vf', vf, '-an', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', '29', '-maxrate', '520k', '-bufsize', '1040k', '-preset', 'veryslow', '-movflags', '+faststart', out]);
    // The still: the frame with the most going on.
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, `${String(best.n).padStart(4, '0')}.jpg`), '-vf', vf, '-q:v', '6', path.join(OUT, `${name}.jpg`)]);
    small(name);
    fs.writeFileSync(path.join(OUT, `${name}.players`), String(players));
    fs.rmSync(dir, { recursive: true, force: true });
    return fs.statSync(out).size;
}
// Stop the clock. A page twelve games deep can take a second to answer, and the clock can't be stopped in the past.
const hold = async (ctx, p) => { for (const late of [60, 1200, 6000]) { try { return await ctx.clock.pauseAt(await p.evaluate(() => Date.now()) + late); } catch (e) { if (late > 5000) throw e; } } };
const settle = async (ctx, ms) => { for (let t = 0; t < ms; t += 100) await ctx.clock.runFor(100); };
const boot = async (ctx, url, w = W, h = H) => { const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.waitForFunction(() => !!window.__claw); return p; };

// ---- the big screen ---------------------------------------------------------------
async function tv(browser, type, n) {
    const z = CLOSE[type] || 1, ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 / z });
    await ctx.clock.install();
    await ctx.route('**/src/**/*.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: HANDS.tv(r.request().url(), await res.text()) }); });
    const p = await boot(ctx, BASE);
    await p.evaluate(async ([type, n, names, self]) => {
        const at = f => import(`/src/${f}`);
        const [Layout, AS, MM, Chars, Together, Modes, Secret] = await Promise.all(['claw-core/config/MinigameLayout.js', 'host/ArcadeState.js', 'claw-core/minigames/MinigameManager.js', 'arcade/Characters.js', 'arcade/Together.js', 'arcade/TvModes.js', 'games/board/Secret.js'].map(at));
        const board = Modes.BOARD.has(type);
        Layout.setScreen(true); AS.setPlayerCount(n, 12);
        for (let i = 0; i < n; i++) { const q = AS.state.players[i], c = Together.NET_COLORS[i]; q.name = names[i]; q.charType = Chars.CHARS[(i * 5) % Chars.CHARS.length].id; q.hex = c; q.color = parseInt(c.slice(1), 16); }
        AS.state.botDifficulty = 'medium';
        if (Modes.SECRET.has(type) || Modes.QUIZ.has(type)) Secret.attach((g, card) => {
            if (!card.ask) return;
            const k = card.ask.choices.length, late = 500 + ((g * 617) % 2600);
            setTimeout(() => Secret.answered(g, card.ask.id, Math.floor(Math.random() * k)), late);
        }, () => 0, () => false);
        document.body.classList.add('tv', 'tv-live'); document.getElementById('arcade').hidden = true;
        const bots = !board || self;
        MM.triggerStandalone(type, bots, n, { bots: names.slice(0, n).map(() => bots), onComplete: () => { window.__over = true; } });
        // A board game: whoever is up taps what a sensible player would.
        if (!bots) setInterval(() => { const sel = window.__clawProbe && window.__clawProbe(), el = sel && document.querySelector(sel); if (!el) return; const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 7100, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('click', o)); }, 650);
    }, [type, n, NAMES, HANDS.SELF.has(type)]);
    for (let i = 0; i < 200; i++) {
        const on = await p.evaluate(() => {
            for (const b of ['btn-mg-intro-next', 'btn-mg-launch']) { const e = document.getElementById(b); if (e && e.offsetParent) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }
            document.querySelectorAll('.mg-ready-btn:not(.ready)').forEach(e => { if (e.offsetParent) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
            return window.__claw.state.mgActive;
        });
        if (on) break;
        await p.waitForTimeout(100);
    }
    if (!await p.evaluate(() => window.__claw.state.mgActive)) throw new Error('never started');
    await hold(ctx, p);
    await settle(ctx, (DELAY[type] ?? 2.5) * 1000);
    const size = await shootFilm(ctx, p, type, n, z);
    await ctx.close();
    return size;
}

// ---- every phone at once: twelve phones on one page, each playing for itself ---------
async function phones(browser, type) {
    const n = 12, ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.clock.install();
    // Twelve 3D games on one page: each draws only the pixels this wall of phones shows.
    await ctx.addInitScript(() => Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.5 }));
    // The games' own bots play here, also those that sit out when a phone plays alone.
    await ctx.route('**/src/**/*.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: HANDS.phone(r.request().url(), await res.text()) }); });
    const p = await ctx.newPage(); await p.setViewportSize({ width: W, height: H });
    await p.goto(BASE.replace(/index\.html.*/, 'robots.txt')).catch(() => {});
    const wide = WIDE.has(type), PW = wide ? 780 : 390, PH = wide ? 390 : 780, k = wide ? 0.37 : 0.42, colors = ['#ff4d6d', '#3b9dff', '#2fd67b', '#ffc928', '#8b5cf6', '#ff9f1c', '#2ec4b6', '#ff5fa2', '#a3e635', '#38bdf8', '#b45309', '#e2e8f0'];
    await p.setContent(`<style>body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:linear-gradient(160deg,#ffd23f,#ff9f1c 30%,#ff5fa2 65%,#8b5cf6);display:grid;grid-template-columns:repeat(${wide ? 4 : 6},auto);justify-content:center;align-content:center;gap:${wide ? '48px 12px' : '10px 30px'}}
        div{width:${PW * k}px;height:${PH * k}px;border:5px solid #2b1240;border-radius:20px;overflow:hidden;background:#2b1240;position:relative;box-sizing:content-box}
        iframe{border:0;width:${PW}px;height:${PH}px;transform:scale(${k});transform-origin:0 0}
        b{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);padding:1px 12px;border-radius:99px;border:3px solid #2b1240;font:900 17px Nunito,sans-serif;color:#2b1240}</style>` +
        NAMES.map((m, i) => `<div><iframe src="${BASE}"></iframe><b style="background:${colors[i]}${ink(colors[i])}">${m}</b></div>`).join(''));
    const kids = () => p.frames().filter(f => f !== p.mainFrame());
    for (const f of kids()) await f.waitForFunction(() => !!window.__claw, null, { timeout: 90000 });
    await hold(ctx, p);
    await Promise.all(kids().map((f, i) => f.evaluate(async ([type, i, names]) => {
        const at = f => import(`/src/${f}`);
        const [Solo, AS, Chars, Together] = await Promise.all(['claw-core/minigames/SoloArena.js', 'host/ArcadeState.js', 'arcade/Characters.js', 'arcade/Together.js'].map(at));
        const q = AS.state.players[0], c = Together.NET_COLORS[i];
        q.name = names[i]; q.isBot = true; q.charType = Chars.CHARS[(i * 5) % Chars.CHARS.length].id; q.hex = c; q.color = parseInt(c.slice(1), 16);
        document.getElementById('arcade').hidden = true;
        // Out early, or done early: another go, so no phone in the film is blank.
        const go = s => Solo.play(type, 20270101 + s, () => setTimeout(() => go(s + 1), 500), 90000); go(0);
        // Thumbs for a game with no bot in it: a press where there's something to press, now and then.
        // Little Big City has no bot when a phone plays alone: a thumb that holds a way for a while, then another.
        if (type === 'holecity') {
            let a = i * 2.4, down = false;
            return setInterval(() => {
                const cv = document.querySelector('#minigame-layer canvas'); if (!cv) return;
                const r = cv.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.7, o = (dx, dy) => ({ bubbles: true, cancelable: true, pointerId: 3, clientX: x + dx, clientY: y + dy });
                if (!down) { cv.dispatchEvent(new PointerEvent('pointerdown', o(0, 0))); down = true; }
                a += Math.random() < 0.12 ? 1.2 + Math.random() * 2 : 0.05;
                cv.dispatchEvent(new PointerEvent('pointermove', o(Math.cos(a) * 90, Math.sin(a) * 90)));
            }, 120), 0;
        }
        // Higher or Lower: call it the way the card says, and be wrong now and then.
        if (type === 'higherlower') return setInterval(() => {
            const L = document.getElementById('minigame-layer'), m = L?.textContent.match(/lower than (\w+)\?/), bs = [...(L?.querySelectorAll('button') || [])].filter(b => !b.disabled && /HIGHER|LOWER/.test(b.textContent));
            if (!m || bs.length < 2 || Math.random() < 0.8) return;
            const up = ['2', '3', '4', '5', '6', '7'].includes(m[1]) || (m[1] === '8' && i % 2), b = bs.find(x => x.textContent.includes(up ? 'HIGHER' : 'LOWER')), r = b.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 3, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
            for (const e of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(e, o)); b.click();
        }, 300), 0;
        if (type === 'shellgame') return;      // its bot plays
        let t = i * 90;
        setInterval(() => { if ((t += 120) % (700 + i * 40) > 120) return; const L = document.getElementById('minigame-layer'); if (!L) return; const bs = [...L.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled); const el = bs.length ? bs[Math.floor(Math.random() * bs.length)] : null; if (!el) return; const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 3, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; for (const e of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(e, o)); el.click(); }, 120);
    }, [type, i, NAMES])));
    for (let i = 0; i < 40; i++) { await ctx.clock.runFor(100); await p.waitForTimeout(60); }
    await settle(ctx, (DELAY[`${type}-phones`] ?? 2) * 1000);
    const size = await shootFilm(ctx, p, `${type}-phones`, n);
    await ctx.close();
    return size;
}

// ---- a live-room game: a big screen and twelve phones in one room --------------------
async function room(browser, type) {
    const ctx = await browser.newContext({ hasTouch: true }), url = `${BASE}?net=local`, ps = [];
    await ctx.clock.install();
    const tv = await boot(ctx, url);
    await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent)); const code = await tv.textContent('#tv-code');
    for (const name of NAMES) { const p = await boot(ctx, url.replace('?net=local', `?join=${code}&net=local`), 390, 844); await p.fill('#net-name', name); await p.click('#btn-net-join'); ps.push(p); }
    await tv.waitForFunction(() => import('./src/net/Room.js').then(R => R.seats().length === 12), null, { timeout: 60000, polling: 250 });
    await tv.waitForFunction(() => !document.querySelector('[data-face]'), null, { timeout: 90000, polling: 500 }).catch(() => {});   // everybody's face is drawn
    await tv.waitForTimeout(1500);
    await tv.evaluate(t => import('./src/net/Room.js').then(R => R.startRound(t) && R.startNow()), type);
    await tv.waitForSelector('#live-tv', { timeout: 30000 });
    // The game's own hands for everyone (as qa/live-shots.mjs plays them).
    await tv.evaluate(type => import('./src/games/live/Host.js').then(H => {
        const g = H.running(), sim = g.sim, n = g.seats, wander = {};
        if (type === 'pearlraid') { for (let s = 0; s < n; s++) { sim.away(s, true); g.away[s] = true; } sim.away = () => {}; }
        const step = sim.step.bind(sim);
        sim.step = dt => {
            for (let s = 0; s < n; s++) {
                if (type === 'floorislava' && !sim._.P[s].out) sim._.think(sim._.P[s], dt);
                if (type === 'blindcrew') { const q = sim._.boats[sim._.crewOf[s]], a = sim._.auto(q, 0), role = sim._.roleOf(s); if (role === 'wheel') sim.input(s, { k: 's', id: 'wheel', v: a.wheel }); if (role === 'engine') sim.input(s, { k: 's', id: 'gas', v: a.gas }); if (role === 'hook') sim.input(s, { k: 'h', id: 'hook', d: a.hook ? 1 : 0 }); }
                if (type === 'somethingfishy') { if (sim._.ph === 'clue' && Math.random() < 0.012) sim.input(s, { k: 'b', id: 'said' }); if (sim._.ph === 'talk' && Math.random() < 0.004) sim.input(s, { k: 'b', id: 'v' + (Math.random() < 0.6 ? sim._.fish[0] : Math.floor(Math.random() * n)) }); }
            }
            return step(dt);
        };
    }), type);
    await tv.waitForFunction(() => import('./src/games/live/Host.js').then(H => H.running()?.st === 'play'), null, { timeout: 60000, polling: 200 });
    for (const p of ps) await p.close();    // the big screen carries on; the seats go away one by one, after the film's done with them
    await hold(ctx, tv);
    await settle(ctx, (DELAY[type] ?? 6) * 1000);
    const size = await shootFilm(ctx, tv, type, 12);
    await ctx.close();
    return size;
}

(async () => {
    fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
    const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
    const q = await browser.newPage(); await q.goto(BASE); await q.waitForFunction(() => !!window.__claw);
    const games = await q.evaluate(async () => {
        const R = await import('/src/claw-core/config/MinigameRegistry.js'), T = await import('/src/arcade/TvLive.js');
        return R.MG_TYPES.map(t => ({ t, tv: T.seatsOn(t), room: !!R.MG_INFO[t].room, par: R.MG_PARALLEL.includes(t) }));
    });
    await q.close();
    let jobs = [];
    for (const g of games) {
        if (g.room) jobs.push([g.t, 'room', 12]); else if (g.tv) jobs.push([g.t, 'tv', g.tv]);
        if (g.par && !g.room) jobs.push([g.t, 'phones', 12]);
    }
    const only = arg('only').split(',').filter(Boolean);
    if (only.length) jobs = jobs.filter(([t, k]) => only.includes(`${t}:${k}`) || (only.includes(t) && k !== 'phones'));
    const [i, n] = (arg('shard') || '1/1').split('/').map(Number);
    jobs = jobs.filter((_, k) => k % n === i - 1);
    console.log(`${jobs.length} films to make`);
    let bad = 0;
    for (const [t, kind, seats] of jobs) {
        const t0 = Date.now(), run = () => Promise.race([kind === 'tv' ? tv(browser, t, seats) : kind === 'room' ? room(browser, t) : phones(browser, t), new Promise((_, no) => setTimeout(() => no(new Error('took too long')), 900e3))]);
        try { const b = await run().catch(e => { console.log(`again ${t} ${kind}: ${e.message.split('\n')[0].slice(0, 160)}`); return run(); }); console.log(`ok   ${t.padEnd(14)} ${kind.padEnd(6)} ${seats} players  ${Math.round(b / 1024)} KB  ${Math.round((Date.now() - t0) / 1000)} s`); }
        catch (e) { bad++; console.log(`FAIL ${t} ${kind} ${e.message.slice(0, 200)}`); }
    }
    await browser.close();
    process.exit(bad ? 1 : 0);
})();
