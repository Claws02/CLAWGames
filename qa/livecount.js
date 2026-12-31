// One real test count from each game to the real counting server. By hand only: a push to a claude/business branch whose message
// says [live count] (business.yml), because it writes to Cloudflare. It arrives as ?from=test, which the numbers page leaves out.
//   node qa/livecount.js <a game's folder> [more folders]
// Each game's own code runs in a browser at its own address; the files come from the folder, only the count goes out.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const SERVER = 'https://claw-count.calebtlawson.workers.dev', TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
(async () => {
    let bad = 0; const ok = (yes, what) => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}`); if (!yes) bad++; };
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const dir of process.argv.slice(2)) {
        const { SITE } = await import(pathToFileURL(path.resolve(dir, 'src/site.js')).href), c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), p = await c.newPage(), said = [];
        p.on('console', m => { if (m.type() === 'error') said.push(m.text().slice(0, 200)); });
        await p.route(`${SITE.home}**`, async r => {
            let f = path.join(dir, decodeURIComponent(new URL(r.request().url()).pathname.slice(new URL(SITE.home).pathname.length)) || 'index.html');
            if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
            let body = fs.readFileSync(f); if (f.endsWith(path.join('src', 'site.js'))) body = body.toString().replace(/counts: ''/, `counts: '${SERVER}'`);
            return r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body });
        });
        const answer = p.waitForResponse(r => r.url() === `${SERVER}/c`, { timeout: 90000 }).catch(() => null);
        await p.goto(`${SITE.home}?from=test`, { waitUntil: 'domcontentloaded' });
        await p.waitForFunction(async u => (await import(u))._state().on, `${SITE.home}src/biz/count.js`, { timeout: 60000, polling: 1000 }).catch(() => ok(false, `${SITE.game}: counting never started`));
        await p.evaluate(async u => { const C = await import(u); C.mark('first'); C.mark('finish'); }, `${SITE.home}src/biz/count.js`);
        const r = await answer, h = r ? await r.request().allHeaders() : {};
        ok(!!r && r.status() === 200 && (await r.json()).ok === 1, `${SITE.game}: the server kept it (${r ? `${r.status()} ${await r.text().catch(() => '')}` : 'no answer'})${r ? '' : ` ${said.slice(0, 3).join(' | ')}`}`);
        if (r) { console.log(`     sent: ${r.request().postData()}`); ok(!h.cookie && !h.referer && !(await r.allHeaders())['set-cookie'], `${SITE.game}: no cookie either way, and no address of the page`); }
        await c.close();
    }
    await b.close();
    const good = '{"v":1,"g":"claw-games","from":"test","visit":1}', ask = (p, o) => fetch(SERVER + p, o);
    ok((await ask('/c', { method: 'POST', body: good })).status === 403, 'a message from nowhere is refused');
    ok((await ask('/c', { method: 'POST', body: good, headers: { Origin: 'https://example.com' } })).status === 403, 'a message from another site is refused');
    ok((await ask('/c', { method: 'POST', body: good.replace('}', ',"name":"x"}'), headers: { Origin: 'https://claws02.github.io' } })).status === 400, 'a message with anything extra in it is refused');
    ok((await ask('/numbers.json')).status === 401 && (await ask('/link', { method: 'POST' })).status === 401 && (await ask('/in', { method: 'POST' })).status === 401, 'the numbers, and links to them, need a sign-in');
    console.log(bad ? `FAIL live count: ${bad}` : 'ok   live count'); process.exitCode = bad ? 1 : 0;
})();
