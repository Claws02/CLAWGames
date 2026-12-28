// One whole career with an ordinary driver: how fast do upgrades and regions come?
import { createRun, step } from '../src/sim.js';
import { REGIONS, TRUCKS, UPGRADES, rankOf, upgradeCost } from '../src/data.js';
import { buy, buyTruck, clean, isOpen, settle } from '../src/career.js';
import { driver } from './drivers.mjs';
const sv = clean({}), N = +process.argv[2] || 70; let mins = 0;
for (let n = 1; n <= N; n++) {
    const reg = [...REGIONS].reverse().find(r => isOpen(sv, r) && (sv.best[r.id] || Object.values(sv.lv).reduce((a, b) => a + b, 0) >= REGIONS.indexOf(r) * 8)) || REGIONS[0];
    const D = [{ target: 32, hold: 9, skill: n > 5 ? 1 : 0 }, { target: 16, hold: 9, skill: 1 }, { target: 40, hold: 8, skill: 1 }][n % 3];
    const run = createRun({ region: reg.id, levels: sv.lv, truck: sv.truck, seed: n * 31, first: n === 1 }), f = driver(D);
    while (run.phase !== 'over') step(run, f(run));
    const r = settle(sv, run); mins += run.t / 60 + 0.4;
    let bought = [];
    for (let go = true; go;) {
        go = false;
        const t = TRUCKS.find(t => !sv.own.includes(t.id)); if (t && sv.cash >= t.cost * 1.1) { buyTruck(sv, t.id); bought.push(t.name); go = true; continue; }
        const u = UPGRADES.map(u => [u.id, upgradeCost(u.id, sv.lv[u.id])]).sort((a, b) => a[1] - b[1])[0]; if (buy(sv, u[0])) { bought.push(u[0]); go = true; }
    }
    if (n <= 12 || n % 5 === 0 || r.opened.length) console.log(String(n).padStart(3), mins.toFixed(0).padStart(3) + ' min', reg.id.padEnd(9), run.end.padEnd(8), '$' + String(r.earned).padEnd(8), 'rank', rankOf(sv.done), 'done', sv.done, 'lv', Object.values(sv.lv).join(''), sv.truck, r.opened.map(o => 'OPENED ' + o.name).join(' '), bought.length > 4 ? bought.length + ' buys' : bought.join(' '));
}
