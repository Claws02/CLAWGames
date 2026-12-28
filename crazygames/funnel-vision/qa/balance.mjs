// Plays whole careers and prints what they earn. node qa/balance.mjs
import { createRun, step } from '../src/sim.js';
import { REGIONS } from '../src/data.js';
import { driver, DRIVERS } from './drivers.mjs';
const play = (o, D) => { const run = createRun(o), f = driver(D); let n = 0; while (run.phase !== 'over' && n++ < 60 * 200) step(run, f(run)); return run; };
const lv = n => ({ engine: n, tires: n, armor: n, camera: n, uplink: n, probe: n });
for (const [reg, l, tr] of [['prairie', 0, 'hatch'], ['prairie', 2, 'hatch'], ['prairie', 4, 'pickup'], ['mesa', 4, 'pickup'], ['pines', 5, 'van'], ['midnight', 7, 'buggy'], ['frost', 8, 'rig'], ['ember', 10, 'tank']]) {
    console.log(`\n${reg} upgrades ${l} ${tr}`);
    for (const [name, D] of Object.entries(DRIVERS)) {
        const R = []; for (let s = 1; s <= 24; s++) R.push(play({ region: reg, levels: lv(l), truck: tr, seed: s * 977 }, D));
        const av = f => R.reduce((a, r) => a + f(r), 0) / R.length;
        console.log(name.padEnd(9), 'earned', String(Math.round(av(r => r.stats.banked))).padStart(7), ' time', av(r => r.t).toFixed(0).padStart(3), ' outlasted', (av(r => r.stats.survived) * 100).toFixed(0).padStart(3) + '%', ' uploads', av(r => r.stats.banks).toFixed(1), ' probes', av(r => r.stats.probes).toFixed(1), ' x4', av(r => r.stats.t4).toFixed(0), ' x8', av(r => r.stats.t8).toFixed(0), ' hits', av(r => r.stats.hits).toFixed(1), ' dodges', av(r => r.stats.dodges).toFixed(0), ' cows', av(r => r.stats.cows).toFixed(1), ' air', av(r => r.stats.air).toFixed(0));
    }
}
