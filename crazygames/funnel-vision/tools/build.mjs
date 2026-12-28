// node tools/build.mjs            -> dist/ (what gets zipped for CrazyGames) and dist/funnel-vision.zip
// node tools/build.mjs vendor     -> vendor/three.min.js from the npm package (needs three and esbuild)
// node tools/build.mjs single F   -> one HTML file at F, for a private preview
// esbuild and three are looked up in NODE_MODULES (a folder outside the repo is fine).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), nm = process.env.NODE_MODULES || path.join(root, 'node_modules');
const esbuild = createRequire(path.join(nm, 'x.js'))('esbuild');
const mode = process.argv[2] || 'dist';
if (mode === 'vendor') {
    await esbuild.build({ entryPoints: [path.join(root, 'tools/three-entry.js')], bundle: true, minify: true, format: 'esm', outfile: path.join(root, 'vendor/three.min.js'), nodePaths: [nm], legalComments: 'none', banner: { js: '/* three.js, MIT License, Copyright 2010-2026 three.js authors. See vendor/THREE-LICENSE. */' } });
    fs.copyFileSync(path.join(nm, 'three/LICENSE'), path.join(root, 'vendor/THREE-LICENSE'));
    console.log('vendor/three.min.js', (fs.statSync(path.join(root, 'vendor/three.min.js')).size / 1024).toFixed(0), 'KB');
    process.exit();
}
const js = (await esbuild.build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020' })).outputFiles[0].text;
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tag = /<script type="module" src="src\/main\.js"><\/script>/, link = /<link rel="stylesheet" href="style\.css">/;
if (!tag.test(html) || !link.test(html)) throw new Error('index.html changed: the build no longer finds its script or stylesheet');
if (mode === 'single') {
    const out = process.argv[3]; if (!out) throw new Error('give an output file');
    const css1 = css.replace(/url\((fonts\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(root, f)).toString('base64')})`);
    fs.writeFileSync(out, html.replace(link, () => `<style>${css1}</style>`).replace(tag, () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`));
    console.log(out, (fs.statSync(out).size / 1024).toFixed(0), 'KB');
} else {
    const d = path.join(root, 'dist'); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'index.html'), html.replace(tag, '<script defer src="game.js"></script>'));
    fs.writeFileSync(path.join(d, 'style.css'), css); fs.writeFileSync(path.join(d, 'game.js'), js);
    fs.copyFileSync(path.join(root, 'CREDITS.md'), path.join(d, 'CREDITS.md'));
    fs.cpSync(path.join(root, 'fonts'), path.join(d, 'fonts'), { recursive: true }); fs.copyFileSync(path.join(root, 'vendor/THREE-LICENSE'), path.join(d, 'THREE-LICENSE'));
    const zip = path.join(d, 'funnel-vision.zip'); if (fs.existsSync(zip)) fs.unlinkSync(zip);
    execFileSync('zip', ['-q', '-9', '-r', zip, 'index.html', 'style.css', 'game.js', 'fonts', 'CREDITS.md', 'THREE-LICENSE'], { cwd: d });
    for (const f of fs.readdirSync(d)) console.log(f.padEnd(22), (fs.statSync(path.join(d, f)).size / 1024).toFixed(0), 'KB');
}
