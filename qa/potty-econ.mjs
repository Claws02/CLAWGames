// ============================================================
// PORTA POTTY RACER: the economy, played out. No browser.
//
// A fresh save, played by the game's pilot (Sim.pilotInput): run a stage, bank what the run pays (the same sums as
// HubGame's _bank: coins picked up + distance pay + the flag bonus), then spend the bank on upgrades the way a player
// might (the cheapest next level among the ones that help most), and go again until the flag. Then the next stage.
// Prints how many runs each stage took, and the upgrade levels it took them to finish.
//
// Caleb wants a long grind: about 8 to 10 runs a stage. `--check` exits 1 if any stage is outside 6 to 13.
//
// usage: node qa/potty-econ.mjs [--check] [--log] [--simple]      (--simple: the game's own driver instead of the look-ahead one)
// ============================================================
import * as S from '../src/games/potty/Sim.js';

const CHECK = process.argv.includes('--check'), LOG = process.argv.includes('--log'), DRIVER = process.argv.includes('--simple') ? 'simple' : 'smart';
const DT = 1 / 60, MAX_T = 400, MAX_RUNS = 60;
// What a player buys first: the flying upgrades (the game is about flight), then fuel, then the rest.
const PRIORITY = ['wings', 'engine', 'fuel', 'rocket', 'wheels', 'susp'];

// The driver: Sim.pilotInput (it looks ahead in the air and before a gap), or with --simple the cruder Sim.botInput.
export function play(si, lv) {
    const run = S.createRun(si, lv);
    const drive = DRIVER === 'simple' ? S.botInput : S.pilotInput;
    for (let t = 0; t < MAX_T && !run.over; t += DT) S.step(run, DT, drive(run));
    if (!run.over) run.over = 'quit';
    const pay = run.coins + S.distancePay(run) + (run.over === 'finish' ? S.flagBonus(si) : 0);
    return { run, pay };
}
function shop(save) {
    // wings whenever affordable (the game tells you wings clear the gaps); otherwise the cheapest affordable level, ties to priority
    for (;;) {
        const opts = PRIORITY.map((id, k) => ({ id, k, c: S.cost(id, save.lv[id] | 0) })).filter(o => o.c != null && o.c <= save.coins);
        if (!opts.length) return;
        const best = opts.find(o => o.id === 'wings') || opts.sort((a, b) => (a.c - b.c) || (a.k - b.k))[0];      // (wings first whenever it can afford them)
        save.coins -= best.c; save.lv[best.id] = (save.lv[best.id] | 0) + 1;
    }
}
export function career() {
    const save = { coins: 0, lv: Object.fromEntries(S.UPGRADES.map(u => [u.id, 0])) }, out = [];
    for (let si = 0; si < S.STAGES.length; si++) {
        let runs = 0, done = false, best = 0, flights = 0;
        while (!done && runs < MAX_RUNS) {
            const { run, pay } = play(si, save.lv); runs++;
            save.coins += pay; best = Math.max(best, Math.round(run.dist)); flights = Math.max(flights, Math.round(run.longest));
            if (LOG) console.log(`   ${S.STAGES[si].name} run ${runs}: ${run.over} at ${Math.round(run.dist)} m, longest flight ${Math.round(run.longest)} m, +${pay} coins`);
            done = run.over === 'finish';
            if (!done) shop(save);
        }
        out.push({ stage: S.STAGES[si].name, runs, done, best, flights, lv: { ...save.lv } });
        if (!done) break;
    }
    return out;
}

if (process.argv[1] && process.argv[1].endsWith('potty-econ.mjs')) {
    const res = career();
    let bad = 0;
    for (const r of res) {
        const ok = r.done && r.runs >= 6 && r.runs <= 13; if (!ok) bad++;
        console.log(`${ok ? 'OK  ' : 'FAIL'} ${r.stage.padEnd(17)} ${r.done ? `finished on run ${r.runs}` : `NOT finished after ${r.runs} runs (best ${r.best} m)`} · longest flight ${r.flights} m · upgrades ${Object.entries(r.lv).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    }
    if (res.length < S.STAGES.length) bad++;
    console.log(bad ? `\nPOTTY ECONOMY ${CHECK ? 'FAIL' : 'OFF TARGET'} (${bad})` : '\nPOTTY ECONOMY PASS');
    if (CHECK && bad) process.exit(1);
}
