// ============================================================
// SCREEN — a live-room game on a real display: the canvas, the frame loop, the
// thumbs. The same class draws a phone (its player's own view, from the updates
// the host sends) and the TV (straight from the host's game).
//
//   new Screen({ type, big, send, parent })   mount it
//   push(d)      an update from the host: { q, t, st, c, in, v, b, end, won }
//   close()      take it down
//
// The host's clock: every update carries the time it was sent, and the least
// delay seen so far says how far this phone's clock is from the host's. The
// 3-2-1 and GO are drawn on the host's clock, so every screen in the room gets
// there together however slow its link; nobody can move before the host starts.
// ============================================================
import { MG_INFO } from '../../claw-core/config/MinigameRegistry.js';
import { sfx, haptic } from '../../claw-core/engine/AudioManager.js';
import * as Room from '../../net/Room.js';
import * as Looks from '../../arcade/Looks.js';
import { G } from './paint.js';
import { VIEWS } from './views.js';
import { frame, blend } from './compose.js';

const LAG_MS = 90, SEND_MS = 55, STALE_MS = 2500;
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

// Every player's face in their own colour, as an image to draw (null until it's ready, or where it can't be drawn).
const _imgs = new Map();
let _slow = 0;
function _face(i) {
    const s = Room.seats()[i]; if (!s?.char) return null;
    const key = s.char + Looks.colorOf(i);
    if (!_imgs.has(key)) {
        // One new picture a beat: twelve at once would be a visible hitch on a phone.
        if (performance.now() < _slow) return null;
        _slow = performance.now() + 60;
        const url = Looks.face(i), img = url ? new Image() : null;
        if (img) img.src = url;
        _imgs.set(key, img);
    }
    const img = _imgs.get(key);
    return img && img.complete && img.naturalWidth ? img : null;
}

export class Screen {
    constructor({ type, big = false, send = () => {}, parent, def }) {
        Object.assign(this, { type, big, send, def, view: VIEWS[type], g: new G(), snaps: [], off: null, heard: 0, seen: 0, ui: {}, ptr: new Map(), held: null, down: null, banner: null, last: performance.now(), startedAt: 0 });
        const root = this.root = document.createElement('div');
        root.className = 'live-screen'; root.id = big ? 'live-tv' : 'live-phone';
        root.style.cssText = `position:${big ? 'fixed' : 'absolute'};inset:0;z-index:${big ? 90 : 5};background:#160a26;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden;`;
        this.cv = document.createElement('canvas'); this.cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
        this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', MG_INFO[type].title);
        // The safe areas, measured: a canvas can't use env().
        this.safe = document.createElement('div'); this.safe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
        // The same calls in words, for a screen reader.
        this.live = document.createElement('div'); this.live.setAttribute('aria-live', 'polite'); this.live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);';
        root.append(this.cv, this.safe, this.live);
        (parent || document.body).appendChild(root);
        // claw-core's status pill sits over the foot of the layer: this screen says it all itself.
        this.pill = big ? null : document.getElementById('mg-neutral'); if (this.pill) this.pill.style.visibility = 'hidden';
        this.ctx = this.cv.getContext('2d');
        if (!big) this._thumbs();
        const loop = () => { if (!this.root) return; this.raf = requestAnimationFrame(loop); try { this._draw(); } catch (e) { if (!this._err) { this._err = e; console.error('[live] draw', e); } } };
        this.raf = requestAnimationFrame(loop);
    }
    close() {
        if (!this.root) return;
        cancelAnimationFrame(this.raf); this._undo?.(); if (this.pill) this.pill.style.visibility = ''; this.root.remove(); this.root = null;
    }
    push(d) {
        const now = performance.now();
        if (this.snaps.length && d.q <= this.snaps[this.snaps.length - 1].q) return;
        const off = now - d.t; this.off = this.off == null ? off : Math.min(this.off + 0.02, off);   // creeps up, so a drifting clock is followed
        this.heard = now; this.snaps.push(d); if (this.snaps.length > 12) this.snaps.shift();
        if (d.st === 'play' && !this.startedAt) this.startedAt = Date.now();
        this._events(d);
    }
    /** Where this screen is, for probes. */
    state() { const d = this.snaps[this.snaps.length - 1]; return d ? { type: this.type, st: d.st, q: d.q, v: d.v, b: d.b, startedAt: this.startedAt, goAt: this.goAt || 0, err: this._err ? String(this._err) : '', hits: this.g.hits?.map(h => ({ t: h.t, id: h.id, x: h.x, y: h.y, w: h.w, h: h.h })) } : null; }

    _events(d) {
        const list = d.v?.ev || [], me = Room.mySeat();
        const s = { v: d.v, b: d.b, me: this.big ? -1 : me, names: Room.seats().map(q => q.name) };
        for (const e of list) {
            if (e[0] <= this.seen) continue;
            const first = !this.seen; this.seen = e[0]; if (first && list.length > 2) continue;   // just joined: not the backlog
            const text = this.view.say(e, s);
            if (text && d.st === 'play') { this.banner = { text, left: 2 }; this.live.textContent = text; }
            // The TV plays the room's sounds; with no TV each phone plays its own player's, and the big ones.
            const mine = d.v.me && (this.view.mineOnly ? e[4] === d.v.me.b : e[4] === me || e[5] === me);
            const name = this.view.sound[e[1]];
            if (name && (this.big || mine || (!Room.isTv() && text))) sfx(name);
            if (mine && ['fall', 'tag', 'crash', 'shove', 'call'].includes(e[1])) haptic([40]);
        }
    }
    _draw() {
        const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
        const W = this.root.clientWidth, H = this.root.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
        if (!W || !H) return;
        if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) { this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr); }
        const cs = getComputedStyle(this.safe), g = this.g;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.begin(this.ctx, W, H, now / 1000, { big: this.big, inset: this.big ? {} : { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 }, calm: calm() });
        const n = this.snaps.length, d = this.snaps[n - 1];
        const s = { type: this.type, title: MG_INFO[this.type].title, big: this.big, me: this.big ? -1 : Room.mySeat(), names: Room.seats().map(q => q.name), colors: Looks.colors(), face: _face, tv: Room.isTv(), st: d?.st, held: this.held, down: this.down, ui: this.ui };
        if (d) {
            // Drawn a moment behind the host, between the two updates either side of that moment.
            const host = now - this.off, at = this.big ? Infinity : host - LAG_MS;
            let k = n - 1; while (k > 0 && this.snaps[k].t > at) k--;
            const A = this.snaps[k], B = this.snaps[Math.min(n - 1, k + 1)];
            const f = A === B ? 1 : Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t || 1)));
            s.v = blend(A.v, B.v, f, this.def.lerp, this.def.angle); s.was = this.was; s.b = d.b;
            this.was = s.v.p;
            s.count = d.st === 'count' ? (d.at - host) / 1000 : 0; s.missing = (d.wait || []).map(i => s.names[i]);
            s.end = d.end; s.won = d.won;
            // GO on the host's clock, even if the update that says "play" is still on its way.
            if (d.st === 'count' && s.count <= 0) s.st = 'play';
            if (s.st === 'play' && !this.goAt) { this.goAt = Date.now(); this.goLeft = d.st === 'count' || (d.up || 0) < 1500 ? 0.8 : 0; if (this.goLeft) sfx('go'); }
            const c = Math.ceil(s.count); if (d.st === 'count' && c !== this.lastC) { this.lastC = c; if (c > 0 && c <= 3) { sfx('countdown'); this.live.textContent = String(c); } }
            this.goLeft = Math.max(0, (this.goLeft || 0) - dt); s.goFor = this.goLeft;
            if (this.banner && (this.banner.left -= dt) <= 0) this.banner = null;
            s.banner = this.banner; s.stale = !this.big && now - this.heard > STALE_MS; s.paused = !!d.paused;
        }
        frame(g, s);
        // A control that went away under a thumb lets go.
        for (const [id, p] of this.ptr) if (p.t !== 'stick' && !g.hits.some(h => h.id === p.id)) this._up(id);
        if (this.held && !g.hits.some(h => h.t === 'stick')) for (const [id, p] of this.ptr) if (p.t === 'stick') this._up(id);
    }

    // ---- thumbs (and a keyboard): whatever the last frame drew is what can be pressed
    _thumbs() {
        const at = e => { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        const down = e => {
            e.preventDefault();
            const [x, y] = at(e), hits = this.g.hits || [];
            let h = null; for (let i = hits.length - 1; i >= 0 && !h; i--) { const q = hits[i]; if (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) h = q; }
            if (!h) return;
            try { this.cv.setPointerCapture(e.pointerId); } catch (er) {}
            const p = { ...h }; this.ptr.set(e.pointerId, p);
            if (h.t === 'btn') { this.down = h.id; this.send({ k: 'b', id: h.id }); haptic([12]); }
            else if (h.t === 'hold') { this.down = h.id; this.send({ k: 'h', id: h.id, d: 1 }); haptic([12]); }
            else if (h.t === 'tap') { this.send({ k: 't', x: (x - h.cam.x) / h.cam.k, y: (y - h.cam.y) / h.cam.k }); haptic([12]); }
            else if (h.t === 'slider') this._slide(p, x, y, true);
            else if (h.t === 'stick' && !this.held) { this.held = { ox: x, oy: y, x: 0, y: 0 }; }
        };
        const move = e => {
            const p = this.ptr.get(e.pointerId); if (!p) return;
            const [x, y] = at(e);
            if (p.t === 'slider') this._slide(p, x, y);
            else if (p.t === 'stick' && this.held) {
                const h = this.held, R = 42 * this.g.u; let dx = (x - h.ox) / R, dy = (y - h.oy) / R; const l = Math.hypot(dx, dy);
                if (l > 1) { dx /= l; dy /= l; if (l > 1.6) { h.ox = x - dx * R * 1.6; h.oy = y - dy * R * 1.6; } }
                h.x = dx; h.y = dy; this._stick();
            }
        };
        const up = e => this._up(e.pointerId);
        const keys = new Set(), key = (e, on) => {
            const k = e.code; if (!/^(Arrow|Key[WASD]$|Space$)/.test(k)) return;
            e.preventDefault();
            if (on && k === 'Space' && !keys.has(k)) { const b = (this.g.hits || []).find(h => h.t === 'btn' || h.t === 'hold'); if (b) this.send(b.t === 'btn' ? { k: 'b', id: b.id } : { k: 'h', id: b.id, d: 1 }); }
            if (!on && k === 'Space') { const b = (this.g.hits || []).find(h => h.t === 'hold'); if (b) this.send({ k: 'h', id: b.id, d: 0 }); }
            if (on) keys.add(k); else keys.delete(k);
            const x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0), y = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
            this.kx = x; this.ky = y; this._stick(true);
            for (const h of this.g.hits || []) if (h.t === 'slider') { const v = h.vert ? (y ? Math.max(h.min, Math.min(1, (this.ui[h.id] ?? 0) - y * 0.12)) : null) : x; if (v != null) { this.ui[h.id] = v; this.send({ k: 's', id: h.id, v }); } }
        };
        const kd = e => key(e, true), ku = e => key(e, false);
        this.cv.addEventListener('pointerdown', down); this.cv.addEventListener('pointermove', move);
        this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
        window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
        // A held stick is said again twice a second, so a lost update can't leave a crab running.
        // A phone that goes to sleep or to another app lets go of everything: its crab stops where it is.
        const hide = () => { if (!document.hidden) return; for (const id of [...this.ptr.keys()]) this._up(id); keys.clear(); this.kx = this.ky = 0; this._stick(true); };
        document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', hide);
        const beat = setInterval(() => { if (this.held || this.kx || this.ky) this._stick(true); }, 500);
        this._undo = () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', hide); clearInterval(beat); };
    }
    _stick(now = false) {
        const t = performance.now(); if (!now && t - (this.sentAt || 0) < SEND_MS) { clearTimeout(this.later); this.later = setTimeout(() => this.root && this._stick(true), SEND_MS); return; }
        this.sentAt = t; const r = v => Math.round(v * 100) / 100;
        this.send({ k: 'm', x: r(this.held ? this.held.x : this.kx || 0), y: r(this.held ? this.held.y : this.ky || 0) });
    }
    _slide(p, x, y, now = false) {
        const f = p.vert ? 1 - (y - p.y - p.pad) / (p.h - p.pad * 2) : (x - p.x - p.pad) / (p.w - p.pad * 2);
        let v = p.min + Math.max(0, Math.min(1, f)) * (1 - p.min); if (Math.abs(v) < 0.08) v = 0;
        this.ui[p.id] = v;
        const t = performance.now(); if (now || t - (p.at || 0) > SEND_MS) { p.at = t; clearTimeout(p.later); this.send({ k: 's', id: p.id, v: Math.round(v * 100) / 100 }); }
        else { clearTimeout(p.later); p.later = setTimeout(() => this.root && this.send({ k: 's', id: p.id, v: Math.round((this.ui[p.id] || 0) * 100) / 100 }), SEND_MS); }
    }
    _up(id) {
        const p = this.ptr.get(id); if (!p) return;
        this.ptr.delete(id);
        if (p.t === 'btn' || p.t === 'hold') { if (this.down === p.id) this.down = null; if (p.t === 'hold') this.send({ k: 'h', id: p.id, d: 0 }); }
        else if (p.t === 'slider') { clearTimeout(p.later); if (p.spring) { this.ui[p.id] = 0; this.send({ k: 's', id: p.id, v: 0 }); } else this.send({ k: 's', id: p.id, v: Math.round((this.ui[p.id] || 0) * 100) / 100 }); }
        else if (p.t === 'stick') { this.held = null; clearTimeout(this.later); this._stick(true); }
    }
}
