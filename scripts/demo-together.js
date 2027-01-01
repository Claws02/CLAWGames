// ============================================================
// DEMO — a short film of a night on the big screen: the iPad on the left, the
// captain's phone on the right, twelve phones in the room. The real app over
// the loopback transport, stepped a frame at a time so it plays smoothly.
//
// usage: node scripts/demo-together.js   (static server on :8140, ffmpeg) → out/demo/together.mp4
// ============================================================
const fs = require('fs'), { execFileSync } = require('child_process'), { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8140/index.html?net=local', FPS = 12, OUT = 'out/demo', GAME = process.env.GAME || 'tag';
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Maximilian'];
(async () => {
    fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(`${OUT}/f`, { recursive: true });
    const args = ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'];
    const b = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }));    // Chrome plays H.264; the test Chromium doesn't
    const ctx = await b.newContext({ hasTouch: true });
    await ctx.clock.install();
    const open = async (w, h, url) => { const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.waitForFunction(() => !!window.__claw); return p; };
    const tv = await open(1180, 820, BASE);
    await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent));
    const code = await tv.textContent('#tv-code'), phones = [];
    const join = async name => { const p = await open(390, 820, BASE.replace('?net=local', `?join=${code}&net=local`)); await p.fill('#net-name', name); phones.push(p); return p; };
    for (const n of NAMES) await join(n);
    const ann = phones[0];
    // A dot where the captain's thumb goes.
    await ann.evaluate(() => { const d = document.createElement('div'); d.id = 'thumb'; d.style.cssText = 'position:fixed;z-index:9999;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(255,95,162,.55);border:3px solid #2b1240;pointer-events:none;opacity:0'; document.body.append(d); });
    await ctx.clock.pauseAt(await tv.evaluate(() => Date.now()) + 50);
    let n = 0;
    const HOLD = ms => { for (const a of document.getAnimations()) try { if (a.playState === 'running') a.pause(); a.currentTime = (+a.currentTime || 0) + ms; } catch (e) {} };
    const FILM = ms => { const v = document.querySelector('.in-film video'); if (!v || !v.duration) return; v.pause(); window.__ft = ((window.__ft || 0) + ms / 1000) % v.duration; return new Promise(r => { v.onseeked = r; v.currentTime = window.__ft; setTimeout(r, 400); }); };
    const frame = async () => {
        const ms = 1000 / FPS; await ctx.clock.runFor(ms);
        await Promise.all([tv, ann].map(p => p.evaluate(HOLD, ms).catch(() => {}))); await tv.evaluate(FILM, ms).catch(() => {});
        const id = String(n++).padStart(4, '0');
        await tv.screenshot({ path: `${OUT}/f/tv${id}.jpg`, type: 'jpeg', quality: 88 }); await ann.screenshot({ path: `${OUT}/f/ph${id}.jpg`, type: 'jpeg', quality: 88 });
    };
    const roll = async (secs, each) => { for (let i = 0; i < secs * FPS; i++) { if (each) await each(i); await frame(); } };
    const pass = async ms => { for (let t = 0; t < ms; t += 200) { await ctx.clock.runFor(200); await new Promise(r => setTimeout(r, 15)); } };
    const tap = async sel => {
        const at = await ann.evaluate(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), d = document.getElementById('thumb'); d.style.left = `${r.left + r.width / 2}px`; d.style.top = `${r.top + r.height / 2}px`; d.style.opacity = 1; return true; }, sel);
        await roll(0.5); if (at) await ann.evaluate(s => document.querySelector(s).click(), sel); await roll(0.4); await ann.evaluate(() => { document.getElementById('thumb').style.opacity = 0; });
    };
    const ready = p => p.evaluate(() => { const r = document.getElementById('btn-nc-ready'); if (r && !r.hidden && !r.disabled && !document.getElementById('scr-netcard').hidden) r.click(); });
    // Everybody joins, one after another.
    await ann.click('#btn-net-join', { force: true }); await roll(0.8);
    for (const p of phones.slice(1)) { await p.evaluate(() => document.getElementById('btn-net-join').click()); await roll(0.25); }
    await roll(1.2);
    await ann.evaluate(() => { const s = document.getElementById('scr-room'); window.__sc = s; }); await roll(1.2, () => ann.evaluate(() => { window.__sc.scrollTop += 42; }));
    await tap(`#room-games .card[data-type="${GAME}"]`);
    await roll(4.5); let k = 11; await roll(2.4, async i => { if (i % 2 === 0 && k > 0) await ready(phones[k--]); });
    await tap('#btn-nc-ready');
    // Thumbs on the pads: everybody runs about.
    const drive = async i => { if (i % 4) return; await Promise.all(phones.map((p, s) => p.evaluate(([a, first]) => { const el = document.querySelector('#pad-wrap .pad'); if (!el) return; const r = el.getBoundingClientRect(), o = q => ({ bubbles: true, cancelable: true, pointerId: 5, clientX: r.left + r.width * (0.5 + 0.3 * q * Math.cos(a)), clientY: r.top + r.height * (0.5 + 0.2 * q * Math.sin(a)) }); if (first) el.dispatchEvent(new PointerEvent('pointerdown', o(0))); el.dispatchEvent(new PointerEvent('pointermove', o(1))); }, [s * 1.9 + Math.floor(i / 10) * (1.3 + s * 0.21), i === 0]).catch(() => {}))); };
    await pass(1500); await roll(9, drive);
    await tap('#btn-cap'); await roll(1.5); await tap('#cap-sheet [data-op="x"]'); await roll(1, drive);
    for (let t = 0; t < 90 && !await tv.evaluate(() => !document.getElementById('scr-tvresult').hidden); t++) { await drive(0); await pass(1000); }
    await roll(3.5); await tap('#btn-cap-surprise'); await roll(3.5);
    await b.close();
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${OUT}/f/tv%04d.jpg`, '-framerate', String(FPS), '-i', `${OUT}/f/ph%04d.jpg`, '-filter_complex', '[0]scale=1180:820,pad=1220:860:20:20:0x2b1240[a];[1]scale=390:820,pad=410:860:0:20:0x2b1240[b];[a][b]hstack,pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', `${OUT}/together.mp4`]);
    fs.rmSync(`${OUT}/f`, { recursive: true, force: true });
    console.log(`demo: ${n} frames, ${Math.round(fs.statSync(`${OUT}/together.mp4`).size / 1024)} KB`);
})().catch(e => { console.error('DEMO FAIL', e.message); process.exit(1); });
