// qa/potty-garage.mjs: Porta Potty Racer's garage with the nine stages and the vehicles, in jsdom.
//   1. An old save (v2: no vehicles) loads: coins and levels kept, the Classic Potty owned and driven.
//   2. Nine stage cards, eight locked on a new save; four vehicle cards: the Classic DRIVING, the rest locked behind stages.
//   3. With the stages open and coins in the bank: buying the Turbo Throne spends its price, owns it and drives it;
//      a race starts on it; DRIVE swaps back to the Classic; it all survives a reload.
//   4. A vehicle can't be bought twice, without the coins, or before its stage is open.
//   5. The meters change with the vehicle (the Sky Loo's Glide beats the Classic's; the Turbo's Speed beats both).
// Run: node qa/potty-garage.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>', { url: 'https://claws02.github.io/CLAWGames/', pretendToBeVisual: true });
const { window } = dom;
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
window.HTMLCanvasElement.prototype.getContext = () => ctx;   // no real canvas in jsdom: drawing is a no-op
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, Image: window.Image, Node: window.Node,
    matchMedia: window.matchMedia,
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window) });
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errs = []; window.addEventListener('error', e => errs.push(e.message)); process.on('uncaughtException', e => errs.push(String(e)));

const P = await import('../src/games/potty/HubGame.js');
const Sim = await import('../src/games/potty/Sim.js');
const host = window.document.getElementById('host');
const $ = s => window.document.querySelector(s), $$ = s => [...window.document.querySelectorAll(s)];
const saved = () => JSON.parse(window.localStorage.getItem('claw.potty'));
const meter = n => { const el = $$('.pr-stat').find(e => e.querySelector('.l').textContent === n); return parseFloat(el.querySelector('.v').textContent); };

// 1. an old v2 save
window.localStorage.setItem('claw.potty', JSON.stringify({ v: 2, coins: 777, tut: true, lv: { engine: 3, wings: 2 }, open: 1 }));
P.mount(host); await wait(30);
let sv = window.__potty.save();
ok(sv.coins === 777 && sv.lv.engine === 3 && sv.lv.wings === 2 && sv.veh === 'classic' && sv.own.join() === 'classic', 'a v2 save keeps its coins and levels and drives the Classic Potty');

// 2. the garage on a fresh-ish save
ok($$('.pr-stage').length === Sim.STAGES.length && Sim.STAGES.length === 9 && $$('.pr-stage.lock').length === 8, `nine stages, eight locked (${$$('.pr-stage').length}, ${$$('.pr-stage.lock').length})`);
ok($$('.pr-veh').length === 4, `four vehicle cards (${$$('.pr-veh').length})`);
ok(/DRIVING/.test($('[data-vcard="classic"]').textContent) && $$('.pr-veh.lock').length === 3, 'the Classic is DRIVING; the other three are locked behind stages');
ok(/Desert Dunes/.test($('[data-vcard="turbo"] .pr-buy').textContent), 'the Turbo Throne card says which stage opens it');
const names = $$('.pr-stage .n').map(e => e.textContent).join(' | ');
ok(/Boardwalk Beach/.test(names) && /Jungle Canopy/.test(names) && /Neon Rooftops/.test(names) && /Sky Islands/.test(names), 'the four new stages are listed');
P.unmount();

// 3. buy and drive
window.localStorage.setItem('claw.potty', JSON.stringify({ v: 3, coins: 50000, tut: true, lv: { engine: 4, wings: 4 }, open: 9 }));
P.mount(host); await wait(30);
const speed0 = meter('Speed'), glide0 = meter('Glide');
ok($$('.pr-veh.lock').length === 0 && $$('.pr-stage.lock').length === 0, 'all stages open: no locked vehicles or stages');
ok(P.buyVehicle('turbo') === true, 'buying the Turbo Throne works');
sv = saved();
ok(sv.coins === 50000 - Sim.vehicle('turbo').cost && sv.own.includes('turbo') && sv.veh === 'turbo', `it costs ${Sim.vehicle('turbo').cost}, is owned and driven (bank ${sv.coins})`);
ok(/DRIVING/.test($('[data-vcard="turbo"]').textContent) && /DRIVE/.test($('[data-vcard="classic"]').textContent), 'its card says DRIVING; the Classic offers DRIVE');
ok(meter('Speed') > speed0, `the Speed meter goes up on the Turbo (${speed0} → ${meter('Speed')})`);
$('.pr-go').click(); await wait(60);
ok(window.__potty.run() && window.__potty.run().veh === 'turbo' && window.__potty.run().s.vmax > Sim.stats(sv.lv).vmax, 'a race starts on the Turbo Throne, with its top speed');
window.__potty.stop(); await wait(1200);
$('.pr-result [data-a=garage]')?.click(); await wait(30);
ok(P.buyVehicle('turbo') === false, 'the Turbo can\'t be bought twice');
ok(P.drive('classic') === true && saved().veh === 'classic', 'DRIVE swaps back to the Classic Potty');
ok(P.buyVehicle('glider') === true && saved().veh === 'glider', 'buying the Sky Loo drives it');
ok(meter('Glide') > glide0 && meter('Speed') < speed0, `the Sky Loo glides more and is slower (Glide ${glide0} → ${meter('Glide')}, Speed ${speed0} → ${meter('Speed')})`);
P.unmount();
P.mount(host); await wait(30);
sv = window.__potty.save();
ok(sv.veh === 'glider' && ['classic', 'turbo', 'glider'].every(id => sv.own.includes(id)), 'after a reload: three vehicles owned, the Sky Loo driven');

// 4. refusals
ok(P.buyVehicle('monster') === (sv.coins >= Sim.vehicle('monster').cost), 'the Monster Dunny is bought only if the bank covers it');
P.unmount();
window.localStorage.setItem('claw.potty', JSON.stringify({ v: 3, coins: 99999, tut: true, lv: {}, open: 2 }));
P.mount(host); await wait(30);
ok(P.buyVehicle('monster') === false && saved().coins === 99999, 'the Monster Dunny can\'t be bought before Snowy Slopes is open');
ok(P.buyVehicle('nope') === false && P.drive('glider') === false, 'an unknown or unowned vehicle does nothing');
// a save that names a vehicle it doesn't own drives the Classic
P.unmount();
window.localStorage.setItem('claw.potty', JSON.stringify({ v: 3, coins: 0, lv: {}, open: 1, veh: 'glider', own: ['bogus'] }));
P.mount(host); await wait(30);
sv = window.__potty.save();
ok(sv.veh === 'classic' && sv.own.join() === 'classic', 'a save that names a vehicle it does not own drives the Classic');
P.unmount();
ok(!errs.length, `no errors (${errs.join('; ')})`);

console.log(fails ? `\nPOTTY GARAGE FAIL (${fails})` : '\nPOTTY GARAGE PASS');
process.exit(fails ? 1 : 0);
