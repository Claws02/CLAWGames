// Copies the shipped app into www/, the folder Capacitor packages. Same shape
// as HundredBlockDash's: the repo root IS the web build (no bundler), so this
// is a copy that leaves dev-only folders behind and then proves nothing
// shipped imports something that was left behind.
// usage: node scripts/build-web.js   (run `npm run setup` first)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'www');
// Not here on purpose: play/ (web links), terms.html and refunds.html (web sales), and pass.html with what sells the Host
// Pass. Apple and Google have rules of their own for selling inside an app: docs/HOST_PASS.md. qa/biz.mjs checks the build.
const SHIP = ['index.html', 'privacy.html', 'credits.html', 'css', 'src', 'vendor', 'assets'];
const SKIP = [/\/archived(\/|$)/, /\/\./, /\.md$/, /_template(3d)?\.js$/, /\/biz\/passpage\.js$/, /\/assets\/share\/tall(\/|$)/];

// `git pull` doesn't move submodules: bring src/claw-core to the commit this
// checkout records, so a build never ships an older claw-core than main has.
// (CLAW_KEEP_CORE=1 skips it, for building against a claw-core you're editing.)
if (!process.env.CLAW_KEEP_CORE) {
    try {
        const st = require('child_process').execFileSync('git', ['submodule', 'status', 'src/claw-core'], { cwd: ROOT, encoding: 'utf8' });
        if (/^[-+]/.test(st)) {
            console.log('src/claw-core is not at the recorded commit — updating it (git submodule update --init).');
            require('child_process').execFileSync('git', ['submodule', 'update', '--init', 'src/claw-core'], { cwd: ROOT, stdio: 'inherit' });
        }
    } catch (e) { console.warn('could not check src/claw-core:', e.message); }
}
if (!fs.existsSync(path.join(ROOT, 'src/claw-core/minigames/MinigameManager.js'))) {
    console.error('src/claw-core is empty: run `git submodule update --init` (or `npm run setup`).');
    process.exit(1);
}
fs.rmSync(OUT, { recursive: true, force: true });
let files = 0, bytes = 0;
function copy(rel) {
    const src = path.join(ROOT, rel);
    if (!fs.existsSync(src) || SKIP.some(r => r.test('/' + rel))) return;
    const st = fs.statSync(src);
    if (st.isDirectory()) { fs.readdirSync(src).forEach(f => copy(path.join(rel, f))); return; }
    const dst = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    files++; bytes += st.size;
}
SHIP.forEach(copy);

const bad = [];
(function scan(dir) {
    for (const f of fs.readdirSync(dir)) {
        const p = path.join(dir, f);
        if (fs.statSync(p).isDirectory()) { scan(p); continue; }
        if (!p.endsWith('.js')) continue;
        const src = fs.readFileSync(p, 'utf8');
        for (const m of src.matchAll(/(?:import\s[^'"]*?from\s*|import\(\s*)['"](\.[^'"]+)['"]/g)) {
            const target = path.resolve(path.dirname(p), m[1]);
            if (!fs.existsSync(target)) bad.push(`${path.relative(OUT, p)} → ${m[1]}`);
        }
    }
})(path.join(OUT, 'src'));
if (bad.length) {
    console.error('Imports that point outside the build:\n  ' + bad.join('\n  '));
    process.exit(1);
}
console.log(`www/: ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
