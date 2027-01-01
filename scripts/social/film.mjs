// ============================================================
// FILM — takes for short, upright videos (TikTok, Reels, Shorts): the real game, its own sound, 1080x1920
// ============================================================
//   node scripts/social/film.mjs <take> [out folder]      with the game's folder served at BASE (default http://127.0.0.1:8150/)
//   LOOK=1    a quick look: small, 8 pictures a second          SECS=12   longer or shorter than the take says        SEED=3   other luck
// A take (takes/<name>.mjs) says which game it is, gets it to the moment, and moves the fingers. Nothing here makes a picture the game
// wouldn't draw: what can be hidden is the game's own buttons and labels. Whoever plays is a script or the game's own bot: never say it's a person.
// Makes <take>.mp4 (with sound) and <take>.txt (what was logged). Runs in GitHub Actions: .github/workflows/social.yml.
// ============================================================
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process';
const [, , spec, outDir = 'out'] = process.argv, [name, ...args] = spec.split(':'), LOOK = process.env.LOOK === '1', BASE = process.env.BASE || 'http://127.0.0.1:8150/', here = path.dirname(new URL(import.meta.url).pathname);
const take = (await import(`./takes/${name}.mjs`)).default, FPS = LOOK ? 10 : take.fps || 30, W = 540, H = 960, secs = +(process.env.SECS || take.secs), id = [name, ...args].join('-') + (LOOK ? '-look' : '');
fs.mkdirSync(outDir, { recursive: true }); const log = []; const say = s => { console.log(s); log.push(s); };
const DPR = LOOK ? 0.75 : 2, browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); page.setDefaultTimeout(120000);
// (A picture is taken at the sharpness its own session asked for, and the page is left at that: so this one asks too.)
await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: true });
page.on('console', m => { if (m.type() === 'error') say('console: ' + m.text().slice(0, 300)); }); page.on('pageerror', e => say('page: ' + String(e.stack || e).slice(0, 500)));
// (Two picture points to one on the quick look too: some games choose how they draw by it.)
await ctx.addInitScript({ content: `window.__seed = ${+(process.env.SEED || 7)};` + fs.readFileSync(path.join(here, 'kit.js'), 'utf8') });
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 1]) => ({ x, y, id })) });
const c = {
    page, W, H, FPS, LOOK, args, say, ev: (f, a) => page.evaluate(f, a), css: s => page.addStyleTag({ content: s }),
    wait: (f, a) => page.waitForFunction(f, a, { polling: 100 }),
    hold: () => page.evaluate(() => window.film.hold()),
    /** On by some seconds of the game's time, unseen. */
    ff: async s => { for (let left = s; left > 0; left -= 0.5) await page.evaluate(ms => window.film.step(ms, Math.max(1, Math.round(ms / (1000 / 60))), false), Math.min(left, 0.5) * 1000); },
    down: async (x, y) => { c.at = [x, y]; await touch('touchStart', [[x, y]]); await page.evaluate(([x, y]) => window.film.thumb(x, y, true), [x, y]); },
    move: async (x, y) => { c.at = [x, y]; await touch('touchMove', [[x, y]]); await page.evaluate(([x, y]) => window.film.thumb(x, y, true), [x, y]); },
    up: async () => { await touch('touchEnd', []); await page.evaluate(([x, y]) => window.film.thumb(x, y, false), c.at); },
};
/** How wide and high a JPEG is. */
const jpeg = b => { for (let i = 2; i < b.length;) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return [0, 0]; };
const t0 = Date.now(), clock = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
let bad = 0;
try {
    await page.goto(BASE + (typeof take.url === 'function' ? take.url(args) : take.url || ''), { waitUntil: 'domcontentloaded' });
    await take.setup(c); await c.hold(); await take.ready?.(c); say(`ready after ${clock()}`);
    const file = path.join(outDir, `${id}.mp4`), raw = path.join(outDir, `${id}.v.mp4`), ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', LOOK ? 'veryfast' : 'slow', '-crf', LOOK ? '24' : '15', '-pix_fmt', 'yuv420p', raw], { stdio: ['pipe', 'inherit', 'inherit'] });
    await page.evaluate(() => window.film.from()); const sub = Math.max(1, Math.round(60 / FPS)); let n = 0;
    for (; n < secs * FPS; n++) {
        if (await take.frame?.(c, n / FPS, n) === 'cut') break;
        await page.evaluate(([ms, k]) => window.film.step(ms, k, true), [1000 / FPS, sub]);
        const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: LOOK ? 80 : 95, optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
        if (!n) { const size = jpeg(Buffer.from(shot.data, 'base64')), want = W * DPR; say(`pictures ${size}, the game draws ${await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio, ...[...document.querySelectorAll('canvas')].slice(0, 3).map(c => c.width + 'x' + c.height)].join(' '))}`); if (size[0] !== want) throw Error(`pictures are ${size}, not ${want} wide`); }
        if (!ff.stdin.write(Buffer.from(shot.data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
        if (n % FPS === 0) say(`${n / FPS} s of it after ${clock()} ${take.note ? JSON.stringify(await take.note(c)) : ''}`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
    const a = await page.evaluate(s => window.film.heard(s), n / FPS), pcm = path.join(outDir, `${id}.pcm`); fs.writeFileSync(pcm, Buffer.from(a.pcm, 'base64')); say(`loudest ${a.top.toFixed(3)}`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', pcm, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', file]); fs.unlinkSync(raw); fs.unlinkSync(pcm);
} catch (e) { bad = 1; fs.rmSync(path.join(outDir, `${id}.v.mp4`), { force: true }); say('STOPPED ' + String(e.stack || e).slice(0, 900)); await page.screenshot({ path: path.join(outDir, `${id}-stopped.png`) }).catch(() => {}); }
for (const e of await page.evaluate(() => window.film.errors).catch(() => [])) say('in the game: ' + e);
say(`done after ${clock()}`); fs.writeFileSync(path.join(outDir, `${id}.txt`), log.join('\n') + '\n'); await browser.close(); process.exit(bad);
