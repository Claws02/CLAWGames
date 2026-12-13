// ============================================================
// PORTA POTTY RACER: drawing one frame of a run on a canvas.
//   draw(ctx, run, W, H, cam, fx)   cam {x, y, s}: the world point at the
//                                    screen anchor and pixels per metre.
// Screen anchor: 38% across, 56% down. World y is up, screen y is down.
// ============================================================
import * as Sim from './Sim.js';

const AX = 0.38, AY = 0.56;

export function draw(ctx, run, W, H, cam, fx = {}) {
    const st = run.stage, s = cam.s;
    const sx = x => (x - cam.x) * s + W * AX, sy = y => H * AY - (y - cam.y) * s;
    const x0 = cam.x - (W * AX) / s - 2, x1 = cam.x + (W * (1 - AX)) / s + 2;

    // Sky and two far hill bands that move slower than the ground.
    const sk = ctx.createLinearGradient(0, 0, 0, H);
    sk.addColorStop(0, st.sky[0]); sk.addColorStop(1, st.sky[1]);
    ctx.fillStyle = sk; ctx.fillRect(0, 0, W, H);
    if (st.id === 'moon') {
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        for (let i = 0; i < 40; i++) { const px = ((i * 97.3 - cam.x * 2) % W + W) % W, py = (i * 53.7) % (H * 0.5); ctx.fillRect(px, py, 2, 2); }
        ctx.fillStyle = '#6aa5ff'; ctx.beginPath(); ctx.arc(W * 0.8, H * 0.14, 22, 0, 7); ctx.fill();
    } else {
        ctx.fillStyle = st.id === 'volcano' ? 'rgba(255,190,120,.85)' : 'rgba(255,248,214,.9)';
        ctx.beginPath(); ctx.arc(W * 0.8, H * 0.14, 24, 0, 7); ctx.fill();
    }
    _band(ctx, W, H, cam.x * s * 0.15, H * 0.46, 46, 0.006, st.far);
    _band(ctx, W, H, cam.x * s * 0.32, H * 0.56, 38, 0.011, st.hill);

    // The ground.
    ctx.beginPath(); ctx.moveTo(sx(x0), H + 10);
    for (let x = x0; x <= x1; x += 0.5) ctx.lineTo(sx(x), sy(Sim.ground(st, x)));
    ctx.lineTo(sx(x1), H + 10); ctx.closePath();
    ctx.fillStyle = st.ground; ctx.fill();
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 0.5) ctx[x === x0 ? 'moveTo' : 'lineTo'](sx(x), sy(Sim.ground(st, x)) + s * 0.14);
    ctx.lineWidth = s * 0.32; ctx.strokeStyle = st.top; ctx.lineJoin = 'round'; ctx.stroke();

    // Distance posts every 50 m, the finish flag.
    ctx.font = `800 ${Math.max(10, s * 0.38)}px Nunito,system-ui,sans-serif`; ctx.textAlign = 'center';
    for (let m = Math.ceil((x0 - run.x0) / 50) * 50; m + run.x0 <= x1; m += 50) {
        if (m <= 0 || m >= st.len) continue;
        const x = m + run.x0, gy = sy(Sim.ground(st, x));
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(sx(x) - 1.5, gy - s * 1.3, 3, s * 1.3);
        ctx.fillStyle = '#fff'; ctx.fillRect(sx(x) - s * 0.6, gy - s * 1.75, s * 1.2, s * 0.5);
        ctx.fillStyle = '#333'; ctx.fillText(`${m}m`, sx(x), gy - s * 1.38);
    }
    const fxw = run.x0 + st.len;
    if (fxw > x0 && fxw < x1 + 4) {
        const gy = sy(Sim.ground(st, fxw)), px = sx(fxw);
        ctx.fillStyle = '#444'; ctx.fillRect(px - 2, gy - s * 3.2, 4, s * 3.2);
        const c = s * 0.32;
        for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) { ctx.fillStyle = (r + q) % 2 ? '#222' : '#fff'; ctx.fillRect(px + 2 + q * c, gy - s * 3.2 + r * c, c, c); }
    }

    // Fuel cans and coins.
    for (const c of run.cans) {
        if (c.got || c.x < x0 || c.x > x1) continue;
        const px = sx(c.x), py = sy(c.y + Math.sin(run.t * 3 + c.x) * 0.08), u = s * 0.42;
        ctx.fillStyle = '#d93a32'; _rr(ctx, px - u, py - u * 1.2, u * 2, u * 2.4, u * 0.35); ctx.fill();
        ctx.fillStyle = '#ffcf3f'; ctx.fillRect(px - u * 0.55, py - u * 0.2, u * 1.1, u * 0.5);
        ctx.fillStyle = '#7a1f1a'; ctx.fillRect(px + u * 0.2, py - u * 1.55, u * 0.5, u * 0.4);
    }
    for (const c of run.coinsList) {
        if (c.got || c.x < x0 || c.x > x1) continue;
        const px = sx(c.x), py = sy(c.y), r = s * 0.3, sq = Math.abs(Math.cos(run.t * 4 + c.x));
        ctx.fillStyle = '#c8901a'; ctx.beginPath(); ctx.ellipse(px, py, r * Math.max(0.25, sq), r, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.ellipse(px, py, r * 0.72 * Math.max(0.25, sq), r * 0.72, 0, 0, 7); ctx.fill();
    }

    // Toilet paper trail off the roof.
    if (fx.trail && fx.trail.length > 1) {
        ctx.beginPath(); fx.trail.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](sx(x), sy(y)));
        ctx.lineWidth = s * 0.16; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineCap = 'round'; ctx.stroke();
    }

    _cart(ctx, run, sx, sy, s);

    // Floating "+5" coin pops and the big air / flip toasts.
    if (fx.pops) for (const p of fx.pops) {
        const k = p.t / 0.8;
        ctx.globalAlpha = Math.max(0, 1 - k); ctx.fillStyle = p.c || '#ffdf5e'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3;
        ctx.font = `900 ${Math.max(13, s * 0.5)}px Nunito,system-ui,sans-serif`;
        ctx.strokeText(p.text, sx(p.x), sy(p.y) - k * s * 1.4); ctx.fillText(p.text, sx(p.x), sy(p.y) - k * s * 1.4);
        ctx.globalAlpha = 1;
    }
}

function _band(ctx, W, H, off, base, amp, freq, col) {
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) { const u = x + off; ctx.lineTo(x, base - amp * (0.6 * Math.sin(u * freq) + 0.4 * Math.sin(u * freq * 2.3 + 1.7))); }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}

function _rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function _cart(ctx, run, sx, sy, s) {
    const b = run.body, ca = Math.cos(b.a), sa = Math.sin(b.a);
    // Struts from the frame to the wheel hubs.
    ctx.lineWidth = s * 0.13; ctx.strokeStyle = '#596270'; ctx.lineCap = 'round';
    Sim.ANCH.forEach(([lx, ly], i) => {
        const w = run.wheels[i], ax = b.x + lx * ca - ly * sa, ay = b.y + lx * sa + ly * ca;
        ctx.beginPath(); ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(w.x), sy(w.y)); ctx.stroke();
    });
    // Body in its own frame: metres, y up.
    ctx.save(); ctx.translate(sx(b.x), sy(b.y)); ctx.rotate(-b.a); ctx.scale(s, -s);
    if (run.lv.rocket) {   // the rocket under the deck at the back
        ctx.fillStyle = '#c9ced6'; ctx.fillRect(-1.55, -0.42, 0.7, 0.28);
        ctx.fillStyle = '#e04a3a'; ctx.beginPath(); ctx.moveTo(-0.85, -0.42); ctx.lineTo(-0.7, -0.28); ctx.lineTo(-0.85, -0.14); ctx.fill();
        if (run.boosting) {
            const f = 0.7 + Math.random() * 0.5;
            ctx.fillStyle = '#ffb12e'; ctx.beginPath(); ctx.moveTo(-1.55, -0.4); ctx.lineTo(-1.55 - f, -0.28); ctx.lineTo(-1.55, -0.16); ctx.fill();
            ctx.fillStyle = '#fff3a8'; ctx.beginPath(); ctx.moveTo(-1.55, -0.34); ctx.lineTo(-1.55 - f * 0.5, -0.28); ctx.lineTo(-1.55, -0.22); ctx.fill();
        }
    }
    ctx.fillStyle = '#3d4450'; _rr(ctx, -1.25, -0.5, 2.5, 0.4, 0.1); ctx.fill();          // the cart deck
    ctx.fillStyle = '#f2b632'; ctx.fillRect(-1.25, -0.2, 2.5, 0.08);                         // hazard stripe
    ctx.fillStyle = '#2f78d0'; _rr(ctx, -0.6, -0.12, 1.2, 1.6, 0.08); ctx.fill();          // the potty
    ctx.fillStyle = '#1f5ea8'; ctx.fillRect(-0.6, -0.12, 0.12, 1.6); ctx.fillRect(0.48, -0.12, 0.12, 1.6);
    ctx.fillStyle = '#58a2f0'; ctx.beginPath(); ctx.moveTo(-0.7, 1.46); ctx.lineTo(0.7, 1.46); ctx.lineTo(0.5, 1.7); ctx.lineTo(-0.5, 1.7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a6cbd'; _rr(ctx, -0.36, -0.04, 0.72, 1.34, 0.05); ctx.fill();       // the door
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(0, 1.08, 0.13, 0, 7); ctx.fill();   // moon vent
    ctx.fillStyle = '#2a6cbd'; ctx.beginPath(); ctx.arc(0.06, 1.11, 0.12, 0, 7); ctx.fill();
    ctx.fillStyle = '#d7e7f8'; ctx.fillRect(0.2, 0.5, 0.08, 0.22);                           // handle
    // The driver peeks out of the side window.
    ctx.fillStyle = '#ffd2a8'; ctx.beginPath(); ctx.arc(0.62, 0.92, 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(0.7, 0.97, 0.04, 0, 7); ctx.fill();
    ctx.fillStyle = '#e0453a'; ctx.fillRect(0.46, 1.06, 0.34, 0.08);                         // headband
    ctx.restore();
    // Wheels: tyre, rim, three spokes that turn.
    for (const w of run.wheels) {
        const px = sx(w.x), py = sy(w.y), r = Sim.R * s;
        ctx.fillStyle = '#1f2228'; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#b8c0cc'; ctx.beginPath(); ctx.arc(px, py, r * 0.55, 0, 7); ctx.fill();
        ctx.strokeStyle = '#5b6370'; ctx.lineWidth = Math.max(2, r * 0.14);
        for (let k = 0; k < 3; k++) {
            const a = w.ang + (k * Math.PI * 2) / 3;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * r * 0.55, py + Math.sin(a) * r * 0.55); ctx.stroke();
        }
    }
}
