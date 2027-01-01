// The live-room games' drawing kit: one canvas, the same pieces on a phone and
// on the TV. Pure canvas 2D, no DOM (qa/live-shots.mjs draws every screen in Node).
import { inkOn } from '../../claw-core/engine/Ink.js';
export const INK = '#2b1240', CREAM = '#fff8ee', GOLD = '#ffd23f';
const HEAD = '"Bebas Neue", Impact, sans-serif', BODY = 'Nunito, system-ui, sans-serif';

export class G {
    /** big: the TV (or a watching host). inset: { top, bottom } safe areas in CSS px. */
    begin(ctx, W, H, t, { big = false, inset = {}, calm = false } = {}) {
        Object.assign(this, { ctx, W, H, t, big, calm, hits: [], top: (inset.top || 0), bottom: H - (inset.bottom || 0) });
        this.u = big ? (H > W ? W / 700 : Math.min(H / 720, W / 1180)) : Math.min(1.35, Math.min(W, H) / 390);
        this.tall = H > W;
        ctx.lineJoin = ctx.lineCap = 'round';
    }
    // ---- text and boxes
    text(s, x, y, size, o = {}) {
        const c = this.ctx, px = size * this.u;
        c.font = `${o.body ? 800 : 400} ${px}px ${o.body ? BODY : HEAD}`;
        c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
        let str = String(s);
        if (o.max) { let k = str.length; while (k > 1 && c.measureText(str).width > o.max) str = str.slice(0, --k); }
        c.globalAlpha = o.alpha ?? 1;
        if (o.stroke !== false && !o.flat) { c.lineWidth = Math.max(2, px * (o.sw || 0.2)); c.strokeStyle = o.stroke || INK; c.strokeText(str, x, y); }
        c.fillStyle = o.color || CREAM; c.fillText(str, x, y);
        c.globalAlpha = 1;
        return c.measureText(str).width;
    }
    /** Text over several lines, centred; returns the height used. */
    para(s, x, y, w, size, o = {}) {
        const c = this.ctx, px = size * this.u; c.font = `${o.body === false ? 400 : 800} ${px}px ${o.body === false ? HEAD : BODY}`;
        const lines = []; let cur = '';
        for (const word of String(s).split(' ')) { const next = cur ? cur + ' ' + word : word; if (cur && c.measureText(next).width > w) { lines.push(cur); cur = word; } else cur = next; }
        if (cur) lines.push(cur);
        lines.forEach((l, i) => this.text(l, x, y + i * px * 1.22, size, { body: o.body !== false, ...o }));
        return lines.length * px * 1.22;
    }
    box(x, y, w, h, r, fill, line = INK, lw = 3) {
        const c = this.ctx; c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (line && lw) { c.strokeStyle = line; c.lineWidth = lw * this.u; c.stroke(); }
    }
    disc(x, y, r, fill, line = INK, lw = 3) {
        const c = this.ctx; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 6.2832);
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (line && lw) { c.strokeStyle = line; c.lineWidth = lw * this.u; c.stroke(); }
    }
    line(pts, color, lw, close = false) {
        const c = this.ctx; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath();
        c.strokeStyle = color; c.lineWidth = lw; c.stroke();
    }
    poly(pts, fill, line = INK, lw = 3) {
        const c = this.ctx; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (line) { c.strokeStyle = line; c.lineWidth = lw * this.u; c.stroke(); }
    }
    /** A crew's own shape, so a crew is never told by colour alone. */
    mark(kind, x, y, r, fill, line = INK, lw = 2) {
        if (kind === 'square') return this.box(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.2, fill, line, lw);
        if (kind === 'tri') return this.poly([[x, y - r * 1.15], [x + r * 1.1, y + r * 0.8], [x - r * 1.1, y + r * 0.8]], fill, line, lw);
        return this.disc(x, y, r, fill, line, lw);
    }
    star(x, y, r, fill, line = INK, lw = 2.5) {
        const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.46 : r; pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
        this.poly(pts, fill, line, lw);
    }
    // ---- the world: cam maps tiles/metres to pixels
    /** Show the whole W×H world in a box. */
    fit(w, h, x, y, bw, bh) { const k = Math.min(bw / w, bh / h); this.cam = { k, x: x + (bw - w * k) / 2, y: y + (bh - h * k) / 2 }; return this.cam; }
    /** Follow a point, `span` units across the box, without leaving the world by more than `pad`. */
    follow(w, h, x, y, bw, bh, px, py, span, pad = 0.6) {
        const k = Math.min(bw / span, Math.max(bw / span * 0.6, bh / Math.min(h + pad * 2, span * 1.7)));
        const lim = (p, size, view) => (view >= size + pad * 2 ? size / 2 : Math.max(view / 2 - pad, Math.min(size + pad - view / 2, p)));
        const cx = lim(px, w, bw / k), cy = lim(py, h, bh / k);
        this.cam = { k, x: x + bw / 2 - cx * k, y: y + bh / 2 - cy * k }; return this.cam;
    }
    X(x) { return this.cam.x + x * this.cam.k; }
    Y(y) { return this.cam.y + y * this.cam.k; }
    clip(x, y, w, h, fn) { const c = this.ctx; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); try { fn(); } finally { c.restore(); } }

    /** A player's name on a block of their own colour, centred on x, its top at y. Returns its height. */
    plate(name, x, y, size, hex, { me = false, alpha = 1 } = {}) {
        const c = this.ctx, px = size * this.u, h = px * 1.18, str = String(name).slice(0, 10).toUpperCase();
        c.font = `400 ${px}px ${HEAD}`;
        const w = c.measureText(str).width + px * 0.7, cx = Math.max(w / 2 + 2, Math.min(this.W - w / 2 - 2, x));
        c.globalAlpha = alpha;
        this.box(cx - w / 2, y, w, h, px * 0.34, hex, me ? CREAM : INK, me ? 3 : 2);
        c.globalAlpha = 1;
        this.text(str, cx, y + h * 0.54, size, { flat: true, color: inkOn(hex), alpha });
        return h;
    }
    /** A player's face: their character's picture in a disc, or their initial on their colour. */
    face(img, x, y, r, hex, ini = '', line = INK) {
        const c = this.ctx;
        this.disc(x, y, r, img ? '#fff3d6' : hex, line, 1.5);
        if (!img) { this.text(ini, x, y + 0.5, r * 1.15 / this.u, { sw: 0.24 }); return; }
        c.save(); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.clip(); c.drawImage(img, x - r * 1.12, y - r * 1.12, r * 2.24, r * 2.24); c.restore();
    }
    // ---- the crab: every player's piece. With a picture of their character (face), that's who is riding in the shell.
    crab(x, y, r, { hex, ini = '', dir = 0, moving = false, mark = null, ring = null, alpha = 1, carry = false, shut = false, dizzy = false, name = '', me = false, lift = 0, face = null } = {}) {
        const c = this.ctx, t = this.t, s = moving && !this.calm ? Math.sin(t * 16) : 0;
        c.globalAlpha = 0.28 * alpha; c.beginPath(); c.ellipse(x, y + r * 0.72, r * (1.05 - lift * 0.25), r * 0.4, 0, 0, 6.2832); c.fillStyle = '#000'; c.fill();
        y -= lift * r * 1.7;
        c.globalAlpha = alpha;
        if (ring) this.mark(mark || 'circle', x, y + r * 0.1, r * 1.42, null, ring, 3.4);
        // legs
        for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
            const a = 0.25 + i * 0.42, k = s * (i % 2 ? 1 : -1) * r * 0.13, ex = x + side * r * (1.28 - i * 0.1), ey = y + r * (0.12 + a * 0.62) + k;
            this.line([[x + side * r * 0.6, y + r * 0.2], [x + side * r * 1.1, y + r * (a * 0.5) + k * 0.5], [ex, ey]], INK, r * 0.24);
        }
        // claws
        for (const side of [-1, 1]) {
            const cx = x + side * r * 1.05, cy = y - r * 0.62;
            this.line([[x + side * r * 0.62, y - r * 0.1], [cx, cy]], INK, r * 0.3);
            c.beginPath(); const g = shut ? 0.08 : 0.42, up = -Math.PI / 2; c.moveTo(cx, cy); c.arc(cx, cy, r * 0.4, up + g, up - g + 6.2832); c.closePath();
            c.fillStyle = hex; c.fill(); c.strokeStyle = INK; c.lineWidth = r * 0.14; c.stroke();
        }
        // body
        c.beginPath(); c.ellipse(x, y, r * 0.95, r * 0.78, 0, 0, 6.2832); c.fillStyle = hex; c.fill(); c.strokeStyle = me ? CREAM : INK; c.lineWidth = r * (me ? 0.24 : 0.16); c.stroke();
        if (me) { c.beginPath(); c.ellipse(x, y, r * 1.09, r * 0.92, 0, 0, 6.2832); c.strokeStyle = INK; c.lineWidth = r * 0.1; c.stroke(); }
        // Their own character sits in the shell, and the claws are still theirs.
        if (face) { const k = r * (dizzy ? 1.3 : 1.42); c.save(); c.translate(x, y - r * 0.42); if (dizzy) c.rotate(Math.sin(t * 9) * 0.35); c.drawImage(face, -k, -k, k * 2, k * 2); c.restore(); }
        // eyes look where it's going
        else {
        const lx = Math.cos(dir) * r * 0.08, ly = Math.sin(dir) * r * 0.08;
        for (const side of [-1, 1]) {
            const ex = x + side * r * 0.36, ey = y - r * 0.82;
            this.line([[ex, y - r * 0.5], [ex, ey]], INK, r * 0.16);
            c.beginPath(); c.arc(ex, ey, r * 0.25, 0, 6.2832); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = INK; c.lineWidth = r * 0.1; c.stroke();
            if (dizzy) { this.line([[ex - r * 0.1, ey - r * 0.1], [ex + r * 0.1, ey + r * 0.1]], INK, r * 0.08); this.line([[ex + r * 0.1, ey - r * 0.1], [ex - r * 0.1, ey + r * 0.1]], INK, r * 0.08); }
            else { c.beginPath(); c.arc(ex + lx, ey + ly, r * 0.12, 0, 6.2832); c.fillStyle = INK; c.fill(); }
        }
        if (ini) { c.font = `400 ${r * 0.98}px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = r * 0.2; c.strokeStyle = INK; c.strokeText(ini, x, y + r * 0.12); c.fillStyle = CREAM; c.fillText(ini, x, y + r * 0.12); }
        }
        if (carry) this.pearl(x, y - r * 1.55, r * 0.48);
        c.globalAlpha = 1;
        if (name) this.plate(name, x, y + r * 1.02 + lift * r * 1.7, this.big ? 22 : me ? 16 : 14, hex, { me, alpha });
    }
    pearl(x, y, r) {
        this.disc(x, y, r, '#fff4fb', INK, 2);
        this.ctx.beginPath(); this.ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.28, 0, 6.2832); this.ctx.fillStyle = '#ffc9ee'; this.ctx.fill();
    }
    arrow(x, y, r, ang, fill) {
        const p = (a, d) => [x + Math.cos(ang + a) * d * r, y + Math.sin(ang + a) * d * r];
        const side = (f, w) => [x + Math.cos(ang) * f * r - Math.sin(ang) * w * r, y + Math.sin(ang) * f * r + Math.cos(ang) * w * r];
        this.poly([p(0, 1), side(0.1, 0.85), side(0.1, 0.36), side(-0.9, 0.36), side(-0.9, -0.36), side(0.1, -0.36), side(0.1, -0.85)], fill, INK, 3);
    }

    // ---- what a thumb can press: drawn and registered in one go (Screen.js reads hits)
    button(id, x, y, w, h, label, { fill = GOLD, on = false, off = false, hold = false, fillTo = 1, size = 26, sub = '', color = INK } = {}) {
        const d = on ? 3 * this.u : 0, u = this.u;
        this.box(x, y + 5 * u, w, h, 18 * u, INK, INK, 3);
        this.box(x, y + d, w, h, 18 * u, off ? '#6b5a80' : fill, null);
        if (fillTo < 1) this.clip(x, y + d + h * 0, w * fillTo, h, () => this.box(x, y + d, w, h, 18 * u, fill, null)), this.clip(x + w * fillTo, y + d, w * (1 - fillTo), h, () => this.box(x, y + d, w, h, 18 * u, '#6b5a80', null));
        this.box(x, y + d, w, h, 18 * u, null, on ? CREAM : INK, on ? 4 : 3);
        this.text(label, x + w / 2, y + h / 2 + d - (sub ? 7 * u : 0), size, { color: off || fillTo < 1 ? CREAM : color, flat: !(off || fillTo < 1), max: w - 10 * u });
        if (sub) this.text(sub, x + w / 2, y + h / 2 + d + size * 0.62 * u, 12, { body: true, color: off || fillTo < 1 ? CREAM : color, flat: !(off || fillTo < 1), max: w - 8 * u });
        if (!off) this.hits.push({ t: hold ? 'hold' : 'btn', id, x, y, w, h: h + 6 * u });
    }
    /** A lever (vert) or a wheel strip. val −1…1; spring: lets go back to 0. */
    slider(id, x, y, w, h, val, { vert = false, spring = false, fill = GOLD, min = -1, lo = '', hi = '', knob = '' } = {}) {
        const u = this.u;
        this.box(x, y, w, h, 24 * u, 'rgba(20,8,38,.55)', INK, 3);
        const z = vert ? y + h - (0 - min) / (1 - min) * h : x + (0 - min) / (1 - min) * w;
        if (vert) this.line([[x + 12 * u, z], [x + w - 12 * u, z]], 'rgba(255,248,238,.5)', 3 * u); else this.line([[z, y + 12 * u], [z, y + h - 12 * u]], 'rgba(255,248,238,.5)', 3 * u);
        const r = Math.min(w, h) * 0.4, f = (Math.max(min, Math.min(1, val)) - min) / (1 - min);
        const kx = vert ? x + w / 2 : x + r + f * (w - r * 2), ky = vert ? y + h - r - f * (h - r * 2) : y + h / 2;
        if (hi) this.text(hi, vert ? x + w / 2 : x + w - 26 * u, vert ? y + 18 * u : y + h / 2, 15, { body: true, alpha: 0.9 });
        if (lo) this.text(lo, vert ? x + w / 2 : x + 26 * u, vert ? y + h - 16 * u : y + h / 2, 15, { body: true, alpha: 0.9 });
        this.disc(kx, ky + 4 * u, r, INK, INK, 3); this.disc(kx, ky, r, fill, INK, 3.5);
        if (knob) this.text(knob, kx, ky, 20, { color: INK, flat: true });
        this.hits.push({ t: 'slider', id, x, y, w, h, vert, spring, min, pad: r });
    }
    stick(x, y, w, h, held) {
        this.hits.unshift({ t: 'stick', id: 'stick', x, y, w, h });
        const u = this.u;
        if (held) { this.disc(held.ox, held.oy, 52 * u, 'rgba(20,8,38,.28)', 'rgba(255,248,238,.7)', 3); this.disc(held.ox + held.x * 40 * u, held.oy + held.y * 40 * u, 25 * u, 'rgba(255,248,238,.92)', INK, 3); }
    }
}
/** How long a circle of `n` things needs: rows and columns for a grid that fits. */
export function gridFor(n, w, h, aspect = 2.4) {
    let best = { c: 1, r: n, s: 0 };
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), s = Math.min(w / c, (h / r) * aspect); if (s > best.s) best = { c, r, s }; }
    return best;
}
