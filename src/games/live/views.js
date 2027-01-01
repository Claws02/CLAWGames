// What each live-room game looks like, on a phone and on the TV. Every painter
// gets (g, s): g the drawing kit, s = { v, b, me, crew, names, colors, big, tv,
// st, held, ui }. s.v is what THIS screen was sent, nothing more (Host.js).
import { INK, CREAM, GOLD, gridFor } from './paint.js';
import { hud, clock } from './hud.js';
import { TEAMS } from './util.js';
import { ROLES } from './BlindCrew.js';

const nm = (s, i) => s.names[i] || (i >= 0 ? 'Bot' : '');
const ini = (s, i) => (nm(s, i)[0] || '').toUpperCase();
/** Their character's picture, when there is one to draw. */
const fc = (s, i) => (i >= 0 && i < s.names.length ? s.face?.(i) || null : null);
const col = (s, i) => (i < s.names.length ? s.colors[i] : '#9a8fb0');
const moving = (s, i) => { const a = s.v.p[i], b = s.was?.[i]; return !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.004; };
const bg = (g, a, b) => { const c = g.ctx, q = c.createLinearGradient(0, 0, 0, g.H); q.addColorStop(0, a); q.addColorStop(1, b); c.fillStyle = q; c.fillRect(0, 0, g.W, g.H); };
/** The field between the HUD and the foot. */
const field = (g, y, foot = 0) => ({ x: 0, y, w: g.W, h: g.bottom - foot - y });
const thumb = g => ({ w: 128 * g.u, h: 84 * g.u, x: g.W - 144 * g.u, y: g.bottom - 108 * g.u });

// ============ FLOOR IS LAVA
const floorislava = {
    low: true,
    how: ['Cracked tiles sink. Keep moving!', 'LEAP clears a gap and shoves whoever you land beside.', 'Your star: only YOUR phone shows a tile that will hold.', "Fall in and you're a lava crab: tap tiles to crack them."],
    say(e, s) {
        const [, k, , , a, b] = e;
        if (k === 'fall') return b >= 0 ? `${nm(s, b)} sank ${nm(s, a)}!` : `${nm(s, a)} fell in!`;
        if (k === 'floorover') return a >= 0 ? `${nm(s, a)} is the last crab standing!` : 'The lava takes them all!';
        return '';
    },
    sound: { leap: 'boost', shove: 'land_bad', fall: 'splash', wave: 'countdown', floorover: 'coin_gain', curse: 'swap' },
    paint(g, s) {
        const v = s.v, c = g.ctx, u = g.u, t = g.calm ? 0 : g.t, me = v.me, mine = s.me >= 0 ? v.p[s.me] : null, ghost = !!mine && mine[3] > 0;
        bg(g, '#7a1420', '#d8401f');
        const y = hud(g, s, { left: `FLOOR ${v.f}/${v.fs}`, mid: v.ph === 'run' ? `${v.left} LEFT` : v.ph === 'ready' ? '' : 'FLOOR OVER' });
        const f = field(g, y, g.big ? 8 * u : ghost ? 96 * u : 0);
        g.clip(f.x, f.y, f.w, f.h, () => {
            if (s.big || ghost || !mine) g.fit(v.C, v.R, f.x + 6 * u, f.y + 8 * u, f.w - 12 * u, f.h - 16 * u);
            else g.follow(v.C, v.R, f.x, f.y, f.w, f.h, mine[0], mine[1], 7.2);
            const k = g.cam.k;
            // slow lava, soft blobs: no flashing
            for (let i = 0; i < 26; i++) { const x = (i * 97.3 % 100) / 100 * (v.C + 6) - 3 + Math.sin(t * 0.3 + i) * 0.4, q = (i * 57.7 % 100) / 100 * (v.R + 8) - 4; c.globalAlpha = 0.35; c.beginPath(); c.arc(g.X(x), g.Y(q), k * (0.35 + 0.18 * Math.sin(t * 0.7 + i * 2)), 0, 6.283); c.fillStyle = i % 2 ? '#ff9a2e' : '#ffcf4a'; c.fill(); }
            c.globalAlpha = 1;
            for (let i = 0; i < v.g.length; i++) {
                const q = v.g[i]; if (q === '#') continue;
                const tx = i % v.C, ty = Math.floor(i / v.C), stage = q === '1' ? 1 : q === '2' ? 2 : q === '3' ? 3 : 0;
                const sh = stage && !g.calm ? Math.sin(t * 22 + i) * 0.012 * stage : 0, sink = stage === 3 ? 0.05 : 0, m = 0.045 + sink;
                const x = g.X(tx + m + sh), z = g.Y(ty + m), w = k * (1 - m * 2);
                const base = stage ? ['', '#c9a77f', '#b57a4e', '#93492f'][stage] : (tx + ty) % 2 ? '#e9dcc3' : '#dccaa8';
                g.box(x, z + k * 0.09, w, w, k * 0.16, '#5a2a35', null);
                g.box(x, z, w, w, k * 0.16, base, INK, Math.max(1.2, k * 0.045) / u);
                if (q === 'h') { c.globalAlpha = 0.5; g.line([[x + w * 0.3, z + w * 0.25], [x + w * 0.45, z + w * 0.5]], INK, k * 0.04); c.globalAlpha = 1; }
                if (stage) {
                    g.line([[x + w * 0.12, z + w * 0.3], [x + w * 0.42, z + w * 0.48], [x + w * 0.36, z + w * 0.8]], INK, k * 0.05);
                    if (stage > 1) g.line([[x + w * 0.42, z + w * 0.48], [x + w * 0.7, z + w * 0.34], [x + w * 0.9, z + w * 0.5]], INK, k * 0.06);
                    if (stage > 2) { g.line([[x + w * 0.42, z + w * 0.48], [x + w * 0.66, z + w * 0.86]], '#ff9a2e', k * 0.08); g.line([[x + w * 0.42, z + w * 0.48], [x + w * 0.22, z + w * 0.06]], '#ff9a2e', k * 0.07); }
                }
            }
            if (me && me.star >= 0) { const x = g.X(me.star % v.C + 0.5), z = g.Y(Math.floor(me.star / v.C) + 0.5); g.star(x, z, k * (0.33 + (g.calm ? 0 : 0.03 * Math.sin(t * 6))), GOLD, INK, 3); }
            const order = v.p.map((_, i) => i).sort((a, b) => v.p[a][1] - v.p[b][1]);
            for (const i of order) {
                const [x, z, d, st, air] = v.p[i];
                if (st === 1) continue;
                g.crab(g.X(x), g.Y(z), k * 0.3 * (st === 2 ? 0.7 : 1), { hex: col(s, i), ini: ini(s, i), face: fc(s, i), dir: d, moving: moving(s, i), me: i === s.me, name: nm(s, i), lift: air, alpha: st === 2 ? 0.5 : 1, dizzy: st === 2 });
            }
            if (mine && !ghost && v.p.length) offscreen(g, s, f, v.p.map((p, i) => (p[3] || i === s.me ? null : [p[0], p[1], col(s, i)])));
        });
        if (v.ph === 'ready') { g.text(`FLOOR ${v.f}`, g.W / 2, f.y + f.h * 0.4, s.big ? 90 : 58); g.text(Math.ceil(v.pt), g.W / 2, f.y + f.h * 0.4 + 74 * u, s.big ? 110 : 80, { color: GOLD }); }
        if (!me || s.st !== 'play') return;
        if (ghost) {
            const ready = me.gh <= 0;
            g.text(ready ? 'TAP A TILE TO CRACK IT' : `LAVA CRAB: NEXT CRACK IN ${Math.ceil(me.gh)}`, g.W / 2, g.bottom - 62 * u, 27, { color: ready ? GOLD : CREAM });
            g.text('Sink somebody for 15 points', g.W / 2, g.bottom - 34 * u, 14, { body: true });
            if (ready) g.hits.push({ t: 'tap', id: 'tile', x: f.x, y: f.y, w: f.w, h: f.h, cam: { ...g.cam } });
        } else {
            const b = thumb(g);
            g.stick(f.x, f.y, f.w, f.h, s.held);
            g.button('leap', b.x, b.y, b.w, b.h, 'LEAP', { fillTo: 1 - me.cd, on: s.down === 'leap', size: 36 });
            if (!s.held) g.text('Drag anywhere to walk', 16 * u, g.bottom - 24 * u, 14, { body: true, align: 'left', alpha: 0.9 });
        }
    },
};
/** Small arrows at the edge for whoever is out of view. */
function offscreen(g, s, f, list) {
    const u = g.u, m = 16 * u;
    for (const q of list) {
        if (!q) continue;
        const x = g.X(q[0]), y = g.Y(q[1]);
        if (x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.h) continue;
        const ex = Math.max(f.x + m, Math.min(f.x + f.w - m, x)), ey = Math.max(f.y + m, Math.min(f.y + f.h - m, y));
        g.arrow(ex, ey, 11 * u, Math.atan2(y - ey, x - ex), q[2]);
    }
}

// ============ CAPTURE THE PEARL
const pearlraid = {
    low: true,
    how: ['Cross over, sit on a clam to open it, bring the pearl home.', 'On your own half you can tag raiders.', 'Only your crew sees which of your clams is real. Guard it, but don\'t give it away!', 'DASH takes four seconds to recharge.'],
    say(e, s) {
        const [, k, , , a, b] = e;
        if (k === 'grab') return `${nm(s, a)} has the ${TEAMS[b].name} pearl!`;
        if (k === 'score') return `${TEAMS[b].name} scores! ${nm(s, a)} brought it home`;
        if (k === 'saved') return `${nm(s, a)} saved the ${TEAMS[b].name} pearl!`;
        if (k === 'snap') return `${nm(s, a)} found an empty clam`;
        if (k === 'sudden') return 'All square: next pearl wins!';
        return '';
    },
    sound: { grab: 'star_fly', score: 'gate_open', saved: 'shield', snap: 'clack', tag: 'land_bad', dash: 'boost', sudden: 'bell', pop: 'land_good' },
    paint(g, s) {
        const v = s.v, c = g.ctx, u = g.u, t = g.calm ? 0 : g.t, me = v.me, mine = s.me >= 0 ? v.p[s.me] : null;
        bg(g, '#0c3b5a', '#0b2746');
        s.crew = me ? me.tm : -1;
        const y = hud(g, s, { mid: v.sd ? `SUDDEN ${clock(v.tl)}` : clock(v.tl), warn: v.tl < 15 || !!v.sd });
        // A phone's top corner of the field is a small map of everyone: the whole reef, even with no TV.
        const mapH = s.big ? 0 : Math.min(104 * u, g.W * 0.6 * v.H / v.W), f = field(g, y + (mapH ? mapH + 10 * u : 0), g.big ? 8 * u : 0);
        const reef = (small) => {
            const k = g.cam.k, X = x => g.X(x), Y = z => g.Y(z);
            [0, 1].forEach(tm => { c.fillStyle = tm ? '#1d6f72' : '#8a4a4a'; c.fillRect(X(tm ? v.W / 2 : 0), Y(0), v.W / 2 * k, v.H * k); });
            if (!small) { c.globalAlpha = 0.16; for (let i = 0; i < 40; i++) { const x = (i * 61.8 % 100) / 100 * v.W, z = (i * 75.5 % 100) / 100 * v.H; c.beginPath(); c.ellipse(X(x), Y(z), k * 0.7, k * 0.2, 0.4 + i, 0, 6.283); c.fillStyle = '#fff3cf'; c.fill(); } c.globalAlpha = 1; }
            g.line([[X(0), Y(0)], [X(v.W), Y(0)], [X(v.W), Y(v.H)], [X(0), Y(v.H)]], INK, small ? 2 : k * 0.12, true);
            c.setLineDash([k * 0.5, k * 0.35]); g.line([[X(v.W / 2), Y(0)], [X(v.W / 2), Y(v.H)]], CREAM, small ? 1.5 : k * 0.09); c.setLineDash([]);
            for (const [x, z, r] of v.rk) { if (small) { g.disc(X(x), Y(z), r * k, '#4b4a63', null); continue; } g.disc(X(x), Y(z) + k * 0.12, r * k, '#23223a', null); g.disc(X(x), Y(z), r * k, '#6d6b8a', INK, 3); g.disc(X(x - r * 0.25), Y(z - r * 0.3), r * k * 0.42, '#8b89a8', null); }
            v.ns.forEach(([x, z], tm) => { if (small) return g.disc(X(x), Y(z), k * 1.1, null, TEAMS[tm].hex, 2); g.disc(X(x), Y(z), k * 1.25, 'rgba(255,248,238,.16)', TEAMS[tm].hex, 5); g.mark(TEAMS[tm].mark, X(x), Y(z), k * 0.5, TEAMS[tm].hex, INK, 3); if (me && tm === me.tm) g.text('HOME', X(x), Y(z) + k * 0.95, 14); });
            v.cl.forEach((list, tm) => list.forEach(([x, z, st], i) => {
                const real = me && me.tm === tm && me.real === i;
                if (small) { g.disc(X(x), Y(z), k * 0.75, st ? '#33284a' : TEAMS[tm].hex, INK, 1); if (real) g.star(X(x), Y(z), k * 1.2, GOLD, INK, 1); return; }
                clam(g, X(x), Y(z), k * 0.72, TEAMS[tm].hex, st);
                if (real && !st) { g.star(X(x), Y(z) - k * 1.25, k * 0.42, GOLD, INK, 2.5); g.text('REAL', X(x), Y(z) - k * 0.72, 13, { color: GOLD }); }
            }));
        };
        g.clip(f.x, f.y, f.w, f.h, () => {
            if (s.big || !mine) g.fit(v.W, v.H, f.x + 8 * u, f.y + 6 * u, f.w - 16 * u, f.h - 12 * u);
            else g.follow(v.W, v.H, f.x, f.y, f.w, f.h, mine[0], mine[1], 10.5);
            reef(false);
            const k = g.cam.k;
            for (const i of v.p.map((_, i) => i).sort((a, b) => v.p[a][1] - v.p[b][1])) {
                const [x, z, d, fl, op] = v.p[i], X = g.X(x), Y = g.Y(z), T = TEAMS[v.tm[i]];
                g.crab(X, Y, k * 0.42, { hex: col(s, i), ini: ini(s, i), face: fc(s, i), dir: d, moving: moving(s, i), me: i === s.me, name: nm(s, i), mark: T.mark, ring: T.hex, carry: !!(fl & 1), dizzy: !!(fl & 4), shut: !!(fl & 16), alpha: fl & 2 ? 0.75 : 1 });
                if (fl & 2) { g.disc(X, Y, k * 0.85, 'rgba(190,235,255,.28)', '#d9f4ff', 3); g.disc(X - k * 0.32, Y - k * 0.36, k * 0.13, 'rgba(255,255,255,.8)', null); }
                if (op > 0) { c.beginPath(); c.arc(X, Y, k * 0.95, -1.571, -1.571 + op * 6.283); c.strokeStyle = GOLD; c.lineWidth = k * 0.16; c.stroke(); }
            }
        });
        if (mapH) {
            const mw = mapH * v.W / v.H, mx = (g.W - mw) / 2, my = y + 4 * u;
            c.fillStyle = 'rgba(20,8,38,.72)'; c.fillRect(0, y - 2, g.W, mapH + 12 * u);
            const keep = g.cam; g.fit(v.W, v.H, mx, my, mw, mapH); reef(true);
            v.p.forEach(([x, z, , fl], i) => { const X = g.X(x), Y = g.Y(z); if (i === s.me) g.disc(X, Y, 7 * u, null, CREAM, 2); g.mark(TEAMS[v.tm[i]].mark, X, Y, 4.2 * u, TEAMS[v.tm[i]].hex, INK, 1.5); if (fl & 1) g.pearl(X, Y - 7 * u, 4 * u); });
            g.cam = keep;
            if (me) { const T = TEAMS[me.tm]; g.mark(T.mark, mx / 2, my + mapH * 0.34, 11 * u, T.hex); g.text('YOU', mx / 2, my + mapH * 0.72, 14); }
        }
        if (!me || s.st !== 'play' || v.w > -2) return;
        const [mxx, , , fl] = mine, home = me.tm ? mxx > v.W / 2 : mxx < v.W / 2;
        const tip = fl & 2 ? 'Tagged! Floating home…' : fl & 1 ? 'You have the pearl: get it HOME!' : fl & 4 ? 'Empty clam! Stuck for a second' : fl & 16 ? 'Claws full for a second' : home ? 'Your half: tag raiders' : 'Their half: open a clam, dodge the guards';
        g.box(g.W / 2 - 150 * u, f.y + 8 * u, 300 * u, 28 * u, 14 * u, 'rgba(20,8,38,.72)', null);
        g.text(tip, g.W / 2, f.y + 22 * u, 14, { body: true, color: fl & 1 ? GOLD : CREAM, max: 290 * u });
        const b = thumb(g);
        g.stick(f.x, f.y, f.w, f.h, s.held);
        g.button('dash', b.x, b.y, b.w, b.h, 'DASH', { fillTo: 1 - me.cd, on: s.down === 'dash', size: 36 });
        if (!s.held) g.text('Drag anywhere to run', 16 * u, g.bottom - 24 * u, 14, { body: true, align: 'left', alpha: 0.9 });
    },
};
function clam(g, x, y, r, hex, st) {
    const c = g.ctx, shell = (up, open) => {
        c.save(); c.translate(x, y); if (up) c.rotate(-open);
        c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(-r * 1.05, up ? -r * 1.05 : r * 0.95, 0, up ? -r * 1.0 : r * 0.85); c.quadraticCurveTo(r * 1.05, up ? -r * 1.05 : r * 0.95, r, 0); c.closePath();
        c.fillStyle = hex; c.fill(); c.strokeStyle = INK; c.lineWidth = r * 0.13; c.stroke();
        for (const q of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(q * r * 0.4, 0); c.lineTo(q * r * 1.2, (up ? -1 : 1) * r * 0.72); c.lineWidth = r * 0.07; c.stroke(); }
        c.restore();
    };
    shell(false, 0);
    if (st) { c.beginPath(); c.ellipse(x, y - r * 0.05, r * 0.85, r * 0.3, 0, 0, 6.283); c.fillStyle = '#33142f'; c.fill(); c.strokeStyle = INK; c.lineWidth = r * 0.1; c.stroke(); g.line([[x - r * 0.22, y - r * 0.2], [x + r * 0.22, y + r * 0.1]], CREAM, r * 0.1); g.line([[x + r * 0.22, y - r * 0.2], [x - r * 0.22, y + r * 0.1]], CREAM, r * 0.1); }
    else shell(true, 0);
}

// ============ BLIND CREW
const CALL_TXT = { left: 'LEFT!', right: 'RIGHT!', go: 'GO!', slow: 'SLOW!', hook: 'HOOK!' }, CALL_ANG = { left: Math.PI, right: 0, go: -Math.PI / 2, slow: Math.PI / 2, hook: Math.PI / 2 };
const JOB = {
    nav: 'You have the map. Talk them round the rocks to the treasure!', wheel: 'You steer. Ask the navigator which way!', engine: 'You set the speed. Slow down over treasure!',
    pilot: 'You steer and set the speed. Listen to your navigator!', hook: 'Hold the hook down over treasure. Call out the sonar!',
};
const blindcrew = {
    how: ['One of you has the map: the NAVIGATOR. Talk!', 'The rest steer, set the speed and drop the hook, blind.', 'Slow down over treasure to lift it. Rocks cost you one.', 'Everyone swaps seats each leg.'],
    say(e, s) {
        const [, k, , , a, b] = e, crew = q => (s.b?.teams?.[q] || {}).name || '';
        if (k === 'crash') return b ? `CRUNCH! ${crew(a)} loses a treasure` : `CRUNCH! ${crew(a)} hits a rock`;
        if (k === 'loot') return b > 1 ? `${crew(a)} lifts the big chest: +3!` : `${crew(a)} lifts a treasure`;
        if (k === 'swap') return 'Swap seats!';
        return '';
    },
    sound: { crash: 'boom', loot: 'coin_gain', bump: 'slam', swap: 'whistle', sail: 'go', call: 'seq_lit' },
    mineOnly: true,
    paint(g, s) {
        const v = s.v, c = g.ctx, u = g.u, me = v.me, nav = me?.role === 'nav';
        bg(g, '#0a3a63', '#0a2547');
        s.crew = me ? me.b : -1; s.sameCrewScore = true;
        const y = hud(g, s, { mid: clock(v.tl), warn: v.tl < 10 });
        if (s.big) {
            const side = Math.min(230 * u, (g.W - 200 * u) / 2 * 0.42), f = field(g, y, 10 * u);
            chart(g, s, side, f.y + 4 * u, g.W - side * 2, f.h - 34 * u);
            const by = b => v.ro.map((r, i) => [i, r[1]]).filter(([i]) => v.ro[i][0] === b);
            v.b.forEach((_, b) => {
                const left = b % 2 === 0, crew = by(b), x = left ? 10 * u : g.W - side + 6 * u, T = s.b.teams[b], h = (46 + Math.max(1, crew.length) * 34) * u, top = b === 2 ? f.y + f.h - h - 10 * u : f.y + 12 * u;
                g.box(x, top, side - 16 * u, h, 14 * u, 'rgba(20,8,38,.6)', T.hex, 4);
                g.mark(T.mark, x + 22 * u, top + 23 * u, 9 * u, T.hex); g.text(T.name, x + 40 * u, top + 24 * u, 26, { align: 'left', max: side - 66 * u });
                crew.forEach(([i, role], k) => { g.text(nm(s, i), x + 14 * u, top + (58 + k * 34) * u, 17, { body: true, align: 'left', max: side * 0.45 }); g.text(ROLES[role], x + side - 28 * u, top + (58 + k * 34) * u, 18, { align: 'right', color: role === 'nav' ? GOLD : CREAM }); });
                if (!crew.length) g.text('Computer', x + 14 * u, top + 58 * u, 17, { body: true, align: 'left' });
            });
            if (v.sw > 0) swapCard(g, s);
            else g.text(`LEG ${v.leg} OF ${v.legs}  ·  ONLY THE NAVIGATORS SEE THE ROCKS`, g.W / 2, g.bottom - 16 * u, 20, { color: CREAM });
            return;
        }
        if (!me) return chart(g, s, 0, y + 8 * u, g.W, g.bottom - y - 16 * u);
        const T = TEAMS[me.b];
        g.box(8 * u, y + 4 * u, g.W - 16 * u, 48 * u, 12 * u, T.hex, INK, 3);
        g.text(ROLES[me.role], 20 * u, y + 28 * u, 32, { align: 'left' });
        g.text(`LEG ${v.leg}/${v.legs}`, g.W - 20 * u, y + 28 * u, 22, { align: 'right' });
        const top = y + 58 * u;
        if (nav) {
            const foot = 158 * u;
            chart(g, s, 4 * u, top, g.W - 8 * u, g.bottom - foot - top);
            if (s.st === 'play' && v.sw <= 0) {
                g.text('Say it out loud, or tap a call:', g.W / 2, g.bottom - foot + 14 * u, 14, { body: true });
                const w = (g.W - 40 * u) / 3, h = 54 * u, y1 = g.bottom - foot + 28 * u;
                [['left', '◀ LEFT'], ['go', '▲ GO'], ['right', 'RIGHT ▶']].forEach(([id, l], k) => g.button(id, 10 * u + k * (w + 10 * u), y1, w, h, l, { on: me.call === id, size: 25 }));
                const w2 = (g.W - 30 * u) / 2; [['slow', 'SLOW DOWN'], ['hook', 'HOOK, NOW!']].forEach(([id, l], k) => g.button(id, 10 * u + k * (w2 + 10 * u), y1 + h + 12 * u, w2, h - 6 * u, l, { on: me.call === id, size: 24, fill: '#ffb199' }));
            }
        } else {
            // The same blind chart the TV shows, small: boats, scores, only the rocks somebody has hit.
            const roomH = g.bottom - top, ch = Math.min(roomH * 0.36, g.W * 0.75);
            chart(g, s, 4 * u, top, g.W - 8 * u, ch);
            const cy = top + ch + 6 * u, ph = g.bottom - cy - 10 * u, play = s.st === 'play' && v.sw <= 0, ui = s.ui;
            g.text(JOB[me.role], g.W / 2, cy + 12 * u, 14, { body: true, max: g.W - 16 * u });
            const y1 = cy + 28 * u, h = ph - 28 * u, sonarH = me.sonar != null ? 44 * u : 0;
            if (sonarH) {
                g.box(12 * u, y1, g.W - 24 * u, 34 * u, 12 * u, 'rgba(20,8,38,.6)', INK, 3);
                g.box(14 * u, y1 + 2 * u, Math.max(8 * u, (g.W - 28 * u) * me.sonar), 30 * u, 10 * u, me.sonar > 0.98 ? GOLD : '#4fb8e8', null);
                g.text(me.sonar > 0.98 ? 'SONAR: TREASURE BELOW!' : 'SONAR: HOW CLOSE IS TREASURE', g.W / 2, y1 + 18 * u, 18);
            }
            const yy = y1 + sonarH, hh = h - sonarH;
            if (play) {
                if (me.role === 'wheel') { g.slider('wheel', 14 * u, yy + hh * 0.22, g.W - 28 * u, Math.min(150 * u, hh * 0.6), ui.wheel ?? 0, { spring: true, lo: '◀', hi: '▶' }); g.text('Slide and hold to turn', g.W / 2, g.bottom - 18 * u, 14, { body: true }); }
                if (me.role === 'engine') { g.slider('gas', g.W * 0.3, yy + 4 * u, g.W * 0.4, hh - 12 * u, ui.gas ?? me.gas, { vert: true, min: -0.45, hi: 'FULL', lo: 'REVERSE' }); g.text(speedo(v.b[me.b][3]), g.W * 0.85, yy + hh * 0.42, 24, { color: GOLD }); g.text('It stays where', g.W * 0.15, yy + hh * 0.42, 13, { body: true }); g.text('you leave it', g.W * 0.15, yy + hh * 0.42 + 17 * u, 13, { body: true }); }
                if (me.role === 'pilot') { g.slider('wheel', 12 * u, yy + hh * 0.3, g.W * 0.62, Math.min(130 * u, hh * 0.5), ui.wheel ?? 0, { spring: true, lo: '◀', hi: '▶' }); g.slider('gas', g.W * 0.72, yy + 4 * u, g.W * 0.25, hh - 12 * u, ui.gas ?? me.gas, { vert: true, min: -0.45, hi: 'FULL', lo: 'BACK' }); g.text('STEER', 12 * u + g.W * 0.31, yy + hh * 0.3 - 18 * u, 22); }
                if (me.role === 'hook') g.button('hook', 20 * u, yy + 8 * u, g.W - 40 * u, hh - 30 * u, s.down === 'hook' ? 'HOOK DOWN' : 'HOLD TO DROP', { hold: true, on: s.down === 'hook', size: 44, sub: me.in ? 'Over treasure! Is the boat slow?' : '' });
            }
            if (me.call && play) { const q = g.W / 2, z = top + ch / 2; g.box(q - 140 * u, z - 52 * u, 280 * u, 104 * u, 20 * u, GOLD, INK, 5); g.arrow(q - 88 * u, z, 34 * u, CALL_ANG[me.call], CREAM); g.text(CALL_TXT[me.call], q + 34 * u, z + 2 * u, 48); }
        }
        if (v.sw > 0) swapCard(g, s);
    },
};
const speedo = v => (v < -0.15 ? 'BACK' : v < 0.3 ? 'STOPPED' : v < 1.9 ? 'SLOW' : 'FAST');
function swapCard(g, s) {
    const u = g.u, v = s.v, me = v.me, w = Math.min(g.W - 24 * u, 460 * u), h = 230 * u, x = (g.W - w) / 2, y = (g.top + g.bottom - h) / 2;
    g.box(x, y, w, h, 22 * u, '#3a1d5c', CREAM, 5);
    g.text('SWAP SEATS!', g.W / 2, y + 42 * u, 44, { color: GOLD });
    if (me) { g.text(`YOU'RE ON ${ROLES[me.role]}`, g.W / 2, y + 94 * u, 36, { max: w - 20 * u }); g.para(JOB[me.role], g.W / 2, y + 132 * u, w - 40 * u, 16); }
    else g.para('New navigators, new hands on the wheel. Look at your phones!', g.W / 2, y + 100 * u, w - 50 * u, 20);
    g.text(Math.ceil(v.sw), g.W / 2, y + h - 34 * u, 46);
}
function chart(g, s, x, y, w, h) {
    const v = s.v, c = g.ctx, u = g.u, nav = v.me?.role === 'nav', t = g.calm ? 0 : g.t;
    g.fit(v.W, v.H, x, y, w, h); const k = g.cam.k;
    g.clip(g.X(0) - 4 * u, g.Y(0) - 4 * u, v.W * k + 8 * u, v.H * k + 8 * u, () => {
        c.fillStyle = nav ? '#1f7fa8' : '#17608a'; c.fillRect(g.X(0), g.Y(0), v.W * k, v.H * k);
        c.globalAlpha = 0.22; for (let i = 0; i < 46; i++) { const X = (i * 61.8 % 100) / 100 * v.W, Y = (i * 75.5 % 100) / 100 * v.H, d = Math.sin(t * 0.8 + i) * 0.12; g.line([[g.X(X - 0.5), g.Y(Y + d)], [g.X(X), g.Y(Y - 0.14 + d)], [g.X(X + 0.5), g.Y(Y + d)]], CREAM, Math.max(1, k * 0.08)); } c.globalAlpha = 1;
        for (const [X, Y, r] of v.rk) { g.disc(g.X(X), g.Y(Y), (r + 0.18) * k, 'rgba(255,248,238,.35)', null); g.disc(g.X(X), g.Y(Y), r * k, '#5f5a72', INK, 2.5); g.poly([[g.X(X - r * 0.5), g.Y(Y + r * 0.3)], [g.X(X - r * 0.1), g.Y(Y - r * 0.55)], [g.X(X + r * 0.45), g.Y(Y + r * 0.25)]], '#8a85a0', INK, 1.5); }
        for (const [X, Y, q] of v.lo || []) { const px = g.X(X), py = g.Y(Y); if (q > 1) { const z = k * 0.62; g.box(px - z, py - z * 0.7, z * 2, z * 1.4, z * 0.3, '#c47a2c', INK, 2.5); g.box(px - z, py - z * 0.12, z * 2, z * 0.3, 0, GOLD, INK, 1.5); g.text('+3', px, py - z * 1.25, 13, { color: GOLD }); } else g.disc(px, py, k * 0.42, GOLD, INK, 2.5); }
        v.b.forEach(([X, Y, a, sp, fl, li], b) => {
            const T = TEAMS[b], px = g.X(X), py = g.Y(Y), r = Math.max(k * 0.62, 9 * u), own = v.me && v.me.b === b;
            c.globalAlpha = 0.35; for (let i = 1; i < 4; i++) g.disc(px - Math.cos(a) * r * (0.9 + i * 0.7) * Math.min(1, Math.abs(sp)), py - Math.sin(a) * r * (0.9 + i * 0.7) * Math.min(1, Math.abs(sp)), r * 0.2 * (4 - i) * 0.6, CREAM, null); c.globalAlpha = 1;
            const at = (fx, sy) => [px + Math.cos(a) * fx * r - Math.sin(a) * sy * r, py + Math.sin(a) * fx * r + Math.cos(a) * sy * r];
            if (own) g.disc(px, py, r * 1.75, null, CREAM, 2.5);
            g.poly([at(1.5, 0), at(0.6, 0.72), at(-1, 0.62), at(-1, -0.62), at(0.6, -0.72)], T.hex, INK, 3);
            const [mx, my] = at(-0.1, 0); g.mark(T.mark, mx, my, r * 0.34, CREAM, INK, 1.5);
            if (fl & 2) { const [hx, hy] = at(0, 1.1); g.disc(hx, hy, r * 0.2, CREAM, INK, 1.5); }
            if (li > 0) { c.beginPath(); c.arc(px, py, r * 1.5, -1.571, -1.571 + li * 6.283); c.strokeStyle = GOLD; c.lineWidth = r * 0.28; c.stroke(); }
            if (fl & 1) g.text('CRUNCH!', px, py - r * 1.7, g.big ? 24 : 16, { color: GOLD });
        });
    });
    g.box(g.X(0) - 2, g.Y(0) - 2, v.W * k + 4, v.H * k + 4, 8 * u, null, INK, 4);
}

// ============ SOMETHING FISHY
const somethingfishy = {
    how: ['Your phone has a secret word. Keep it hidden!', "Everyone's is the same, except the fish's. The fish doesn't know!", 'In turn, say ONE word about yours out loud.', 'Then argue, and vote for whoever sounds fishy.'],
    say(e, s) {
        const [, k, , , a] = e;
        if (k === 'caught') return `${nm(s, a)} is a FISH!`;
        if (k === 'missed') return a >= 0 ? `${nm(s, a)} is innocent!` : 'A tie: nobody goes overboard';
        if (k === 'vote') return `${nm(s, a)} has voted`;
        return '';
    },
    sound: { said: 'land_good', vote: 'seq_lit', caught: 'star_fly', missed: 'mg_lose', tally: 'coin_gain', ph: 'countdown' },
    paint(g, s) {
        const v = s.v, u = g.u, me = v.me, W = g.W, big = s.big;
        bg(g, '#143a6b', '#1b1140');
        const head = { word: 'MEMORISE IT', clue: 'CLUES', talk: 'TALK & VOTE', reveal: 'THE VOTES', guess: 'LAST CHANCE', score: 'THE TRUTH' }[v.ph];
        const y = hud(g, s, { left: `ROUND ${v.r}/${v.rs}`, mid: clock(v.pt), warn: v.pt < 5 });
        const foot = !big && me && v.ph !== 'score' && v.ph !== 'word' ? 66 * u : 0, f = { x: 14 * u, y: y + 8 * u, w: W - 28 * u, h: g.bottom - foot - y - 16 * u }, mid = f.y + f.h / 2;
        g.text(head, W / 2, f.y + 22 * u, big ? 44 : 34, { color: GOLD });
        const fishes = v.nf > 1 ? `${v.nf} FISH` : 'ONE FISH';
        const face = (i, x, yy, r, o = {}) => g.crab(x, yy, r, { hex: s.colors[i], ini: ini(s, i), face: fc(s, i), name: nm(s, i), me: i === s.me, dir: Math.PI / 2, ...o });
        if (v.ph === 'word') {
            if (me) { const h = 170 * u; g.box(f.x, mid - h / 2, f.w, h, 24 * u, CREAM, INK, 5); g.text('YOUR SECRET WORD', W / 2, mid - 48 * u, 22, { flat: true, color: INK }); g.text(me.word.toUpperCase(), W / 2, mid + 14 * u, 62, { flat: true, color: '#c2185b', max: f.w - 20 * u }); g.text('Tilt your phone away from everyone', W / 2, mid + h / 2 + 24 * u, 15, { body: true }); }
            else { ring(g, s, f); g.para(`Look at your phone: your secret word is there. ${v.nf > 1 ? 'Two of you have' : 'One of you has'} a different one, and ${v.nf > 1 ? "don't" : "doesn't"} know it.`, W / 2, mid - 20 * u, f.w * 0.4, 24); }
        } else if (v.ph === 'clue') {
            if (big) { ring(g, s, f, v.up); g.text(nm(s, v.up), W / 2, mid - 34 * u, 84, { color: s.colors[v.up], max: f.w * 0.5 }); g.text('SAY ONE WORD ABOUT YOURS', W / 2, mid + 30 * u, 32); if (v.on >= 0) g.text(`Next: ${nm(s, v.on)}`, W / 2, mid + 72 * u, 20, { body: true }); }
            else {
                const mine = v.up === s.me;
                face(v.up, W / 2, mid - 70 * u, 44 * u, { name: '' });
                g.text(mine ? 'YOUR TURN!' : `${nm(s, v.up)}'S TURN`, W / 2, mid + 14 * u, 48, { color: mine ? GOLD : CREAM, max: f.w });
                g.para(mine ? "Say ONE word about yours out loud. Not the word itself, and don't be too obvious!" : 'Listen hard. Does it fit your word?', W / 2, mid + 52 * u, f.w - 10 * u, 17);
                if (mine) g.button('said', W / 2 - 120 * u, Math.min(f.y + f.h - 78 * u, mid + 118 * u), 240 * u, 66 * u, 'I SAID IT', { size: 36 });
                else g.text(v.on === s.me ? "You're next!" : `Clue ${v.k} of ${v.n}`, W / 2, mid + 118 * u, 18, { body: true, color: v.on === s.me ? GOLD : CREAM });
            }
        } else if (v.ph === 'talk') {
            const inn = v.voted.filter(Boolean).length;
            if (big || !me) { ring(g, s, f, -1, i => (v.voted[i] ? '✓' : '')); g.text('WHO SOUNDS FISHY?', W / 2, mid - 26 * u, 58); g.text(`${fishes} IN THE ROOM  ·  ${inn} OF ${v.n} VOTED`, W / 2, mid + 28 * u, 28, { color: GOLD }); }
            else {
                g.text(`${fishes} IN THE ROOM. TAP WHO SOUNDS FISHY`, W / 2, f.y + 50 * u, 18, { max: f.w });
                const others = s.names.map((_, i) => i).filter(i => i !== s.me), q = gridFor(others.length, f.w, f.h - 66 * u, 1.9), gap = 8 * u, w = Math.min((f.w - gap * (q.c - 1)) / q.c, 250 * u), h = Math.min(92 * u, (f.h - 66 * u - gap * (q.r - 1)) / q.r);
                others.forEach((i, k) => {
                    const x = W / 2 - (q.c * (w + gap) - gap) / 2 + (k % q.c) * (w + gap), yy = f.y + 66 * u + Math.floor(k / q.c) * (h + gap), on = me.vote === i, r = Math.min(h * 0.24, w * 0.16);
                    g.box(x, yy + 4 * u, w, h, 14 * u, INK, INK, 3); g.box(x, yy, w, h, 14 * u, on ? GOLD : '#4a2c66', on ? CREAM : INK, on ? 4 : 3);
                    face(i, x + r * 1.9, yy + h * 0.56, r, { name: '' });
                    g.text(nm(s, i), x + r * 3.9, yy + h * (on || v.voted[i] ? 0.36 : 0.5), 19, { body: true, align: 'left', max: w - r * 4.1, flat: on, color: on ? INK : CREAM });
                    if (on) g.text('YOUR VOTE', x + r * 3.9, yy + h * 0.7, 15, { align: 'left', flat: true, color: INK, max: w - r * 4.1 }); else if (v.voted[i]) g.text('has voted ✓', x + r * 3.9, yy + h * 0.7, 11, { body: true, align: 'left', max: w - r * 4.1 });
                    g.hits.push({ t: 'btn', id: 'v' + i, x, y: yy, w, h });
                });
            }
        } else if (v.ph === 'reveal' || v.ph === 'guess') {
            const c = {}; v.votes.forEach(x => { if (x >= 0) c[x] = (c[x] || 0) + 1; });
            if (v.ph === 'guess' && v.opts) {
                g.para('Caught! Pick the word everyone else had and you still score.', W / 2, f.y + 58 * u, f.w, 17);
                const h = Math.min(66 * u, (f.h - 110 * u) / 6 - 8 * u); v.opts.forEach((o, k) => g.button('g' + k, f.x, f.y + 104 * u + k * (h + 10 * u), f.w, h, o.toUpperCase(), { size: 28 }));
            } else {
                const top = Object.keys(c).map(Number).sort((a, b) => c[b] - c[a]).slice(0, big ? 6 : 4);
                if (v.out >= 0) { face(v.out, W / 2, f.y + f.h * 0.3, (big ? 60 : 44) * u, { name: '', dizzy: !v.caught }); g.text(`${nm(s, v.out)} ${v.caught ? 'IS A FISH!' : 'IS INNOCENT!'}`, W / 2, f.y + f.h * 0.5, big ? 60 : 42, { color: v.caught ? GOLD : CREAM, max: f.w }); }
                else g.text("IT'S A TIE: NOBODY GOES OVERBOARD", W / 2, f.y + f.h * 0.4, big ? 52 : 30, { max: f.w });
                if (v.ph === 'guess') g.para(`${nm(s, v.out)} is picking the word everyone else had…`, W / 2, f.y + f.h * 0.6, f.w, big ? 24 : 17);
                else top.forEach((i, k) => { const bw = Math.min(f.w, 420 * u), yy = f.y + f.h * 0.6 + k * 30 * u; g.box(W / 2 - bw / 2, yy, bw * c[i] / Math.max(...top.map(q => c[q])), 24 * u, 8 * u, s.colors[i], INK, 2); g.text(`${nm(s, i)}  ${c[i]}`, W / 2 - bw / 2 + 10 * u, yy + 12 * u, 15, { body: true, align: 'left' }); });
            }
        } else if (v.ph === 'score') {
            const w = Math.min(f.w, 620 * u), x = W / 2 - w / 2, half = (w - 10 * u) / 2, yy = f.y + 50 * u;
            [['EVERYONE ELSE', v.words[0], CREAM], [v.nf > 1 ? 'THE FISH' : 'THE FISH', v.words[1], GOLD]].forEach(([a, b, hue], k) => { g.box(x + k * (half + 10 * u), yy, half, 78 * u, 16 * u, hue, INK, 4); g.text(a, x + k * (half + 10 * u) + half / 2, yy + 18 * u, 15, { flat: true, color: INK }); g.text(b.toUpperCase(), x + k * (half + 10 * u) + half / 2, yy + 50 * u, big ? 38 : 28, { flat: true, color: INK, max: half - 12 * u }); });
            const who = v.fish.map(i => nm(s, i)).join(' and ');
            g.para(`${who} ${v.fish.length > 1 ? 'were' : 'was'} the fish. ${v.caught ? (v.g === v.words[0] ? 'Caught, but knew the word!' : 'Caught!') : 'Slipped through the net!'}`, W / 2, yy + 104 * u, f.w, big ? 24 : 17);
            const list = v.gain.map((q, i) => [q, i]).sort((a, b) => b[0] - a[0]), cols = big ? 3 : 2, ch = Math.min(38 * u, (g.bottom - yy - 160 * u) / Math.ceil(list.length / cols)), cw = w / cols;
            list.forEach(([q, i], k) => { const cx = x + (k % cols) * cw, cy = yy + 144 * u + Math.floor(k / cols) * ch; g.box(cx + 3 * u, cy, cw - 6 * u, ch - 5 * u, 9 * u, i === s.me ? '#6d3fa0' : '#4a2c66', i === s.me ? CREAM : INK, 2.5); g.text(nm(s, i) + (v.fish.includes(i) ? ' (fish)' : ''), cx + 12 * u, cy + ch / 2 - 2 * u, big ? 18 : 14, { body: true, align: 'left', max: cw - 62 * u }); g.text(q ? `+${q}` : '0', cx + cw - 12 * u, cy + ch / 2 - 1 * u, big ? 26 : 20, { align: 'right', color: q ? GOLD : CREAM }); });
        }
        if (foot) { g.box(f.x, g.bottom - 58 * u, f.w, 46 * u, 14 * u, CREAM, INK, 3); g.text(`YOUR WORD: ${me.word.toUpperCase()}`, W / 2, g.bottom - 34 * u, 26, { flat: true, color: INK, max: f.w - 16 * u }); }
    },
};
/** Everybody round the edge of the TV. */
function ring(g, s, f, up = -1, note = () => '') {
    const n = s.names.length, u = g.u, r = Math.min(30 * u, f.h * 0.07);
    for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2, x = f.x + f.w / 2 + Math.cos(a) * f.w * 0.42, y = f.y + f.h * 0.53 + Math.sin(a) * f.h * 0.37, on = i === up;
        g.crab(x, y, r * (on ? 1.45 : 1), { hex: s.colors[i], ini: (s.names[i][0] || '').toUpperCase(), face: fc(s, i), name: s.names[i], dir: a + Math.PI, moving: on, me: on });
        const q = note(i); if (q) { g.disc(x + r * 1.5, y - r * 1.1, r * 0.55, GOLD, INK, 2.5); g.text(q, x + r * 1.5, y - r * 1.1, 18, { flat: true, color: INK, body: true }); }
    }
}

export const VIEWS = { floorislava, pearlraid, blindcrew, somethingfishy };
