// A drawing surface without a browser, for the listing pictures and videos.
// Needs `gl` (headless-gl 10, WebGL2) and `pngjs` in NODE_MODULES, and a display (xvfb-run).
import { createRequire } from 'node:module'; import path from 'node:path';
const req = createRequire(path.join(process.env.NODE_MODULES || 'node_modules', 'x.js'));
const createGL = req('gl'); export const { PNG } = req('pngjs');
import { createView } from '../../src/view.js';
export function stage(W, H) {
    const gl = createGL(W, H, { antialias: true }, { contextType: 'webgl2' });
    const canvas = { width: W, height: H, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
    const view = createView(canvas, { context: gl, quality: 'high' }); view.resize(W, H, 1);
    const draw = view.gl.render.bind(view.gl); let on = true;
    view.gl.render = (s, c) => { if (on) draw(s, c); };
    const px = new Uint8Array(W * H * 4), out = Buffer.alloc(W * H * 4);
    return {
        view, quiet: q => { on = !q; },
        pixels() { gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let y = 0; y < H; y++) out.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < out.length; i += 4) out[i] = 255; return out; },
        png() { const p = new PNG({ width: W, height: H }); p.data.set(this.pixels()); return PNG.sync.write(p); },
    };
}
