// Test drivers for the simulation, from timid to greedy.
import { nearest, pullAt } from '../src/sim.js';
const dodge = (run, inp) => {
    for (const f of run.falling) {
        if (!f.danger) continue;
        const T = f.T - f.t, px = run.x + run.vx * T, pz = run.z + run.vz * T, d = Math.hypot(px - f.x, pz - f.z);
        if (d < f.danger + 2) { inp.x = inp.x > 0 ? 1 : -1; inp.y *= 0.4; }
    }
    return inp;
};
// target: how close to get (m). hold: how long to stay (s). skill: does it dodge and read surges?
export const driver = ({ target = 30, hold = 8, skill = 1, margin = 1.25 } = {}) => {
    let mode = 'in', t = 0, side = 1, last = 0;
    return run => {
        const { v, d } = nearest(run), inp = { x: 0, y: 0, probe: false };
        const safe = 14 * Math.log(Math.max(1, 34 * v.s * margin / (run.st.accel * run.st.grip)));
        const tgt = Math.max(target, skill ? safe : 0);
        if (run.held < 1 && mode === 'out') { mode = 'in'; t = 0; side = -side; }
        if (mode === 'in') {
            if (d < 62) t += 1 / 60;
            inp.y = d > tgt + 6 ? 1 : d < tgt - 2 ? -0.8 : 0.1; inp.x = d < tgt + 25 ? 0.75 * side : 0.15 * side;
            const hurtBad = run.hp < run.st.hp * 0.45 && run.held > 30;
            if (t > hold || hurtBad || (skill && run.surgeWarn > 0 && d < 24 && run.st.grip < 1.6)) mode = 'out';
        }
        if (mode === 'out') { inp.y = -1; inp.x = 0.12 * side; if (run.life < 9 && d > 35) inp.y = -0.5; }
        if (skill && run.probesLeft > 0 && d < 42 && run.t - last > 6) {
            // ahead of the storm?
            const a = Math.atan2(run.x - v.x, run.z - v.z) - v.h;
            if (Math.cos(a) > 0.93) { inp.probe = true; last = run.t; }
        }
        return skill ? dodge(run, inp) : inp;
    };
};
export const DRIVERS = {
    timid: { target: 55, hold: 10, skill: 1 },
    normal: { target: 30, hold: 9, skill: 1 },
    greedy: { target: 14, hold: 12, skill: 1 },
    newbie: { target: 24, hold: 14, skill: 0 },
    reckless: { target: 0, hold: 60, skill: 0 },
};
