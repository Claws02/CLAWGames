// ============================================================
// PORTA POTTY RACER in the SOLO hub (src/arcade/SoloHub.js contract):
//   meta · mount(el) · unmount() · bestText()
//
// Garage → race → result → garage. Coins from every run go in the bank and buy
// upgrades (Sim.UPGRADES, seven levels each) and vehicles (Sim.VEHICLES: bought once, opened
// by reaching stages; the upgrades carry over to whichever you drive). Reaching a stage's flag opens the
// next stage; each stage also has two more stars (a long flight, a coin haul).
//
// Controls: hold the RIGHT half of the screen for gas, the LEFT half for the brake
// (any number of fingers; sliding across switches). In the air, gas spins the cart
// counter-clockwise (nose up, and the propeller) and brake clockwise (nose down). Keys: →/D/W gas, ←/A/S brake,
// Space/Shift rocket, P/Esc pause.
//
// Everything is kept on this device under Store key 'potty' (save version SAVE_V):
//   { v, coins, lv: {engine, fuel, wings, wheels, susp, rocket}, open: n,
//     best: {stageId: m}, stars: {stageId: [flag, fly, coins]}, tut: bool, egg: bool,
//     veh: vehicle id (the one you drive), own: [vehicle ids bought] }
// The best distance in metres, all stages added up, is SoloStats 'potty'.
//
// QA hooks: window.__pottyAutoplay (the bot drives: the card clip and the probe),
// window.__potty { run(), save(), stop(), start(si), pause(), resume(), paused(), input() }; buy(id), buyVehicle(id), drive(id) are exported.
// ============================================================
// Namespaces, not named imports: a phone with an older cached module still boots.
import * as SoloStats from '../../arcade/SoloStats.js';
import * as Store from '../../arcade/Store.js';
import * as Share from '../../arcade/Share.js';
import * as Audio from '../../claw-core/engine/AudioManager.js';
import * as Sim from './Sim.js';
import * as Draw from './Draw.js';

export const meta = {
    id: 'potty', icon: '🚽', title: 'Porta Potty Racer',
    blurb: 'A porta potty with wings, a lot of hills and not much fuel. Hold the right side of the screen for gas and the left side to brake. Hit the ramps and fly over the gaps (fall in and the run is over): let go and the wings glide, gas lifts the nose, brake tips it down. The best coins and fuel are up in the sky. Grab coins and fuel cans, land on your wheels, and spend your coins on a bigger engine, fuel tank, wings, tyres, suspension and a rocket, or on a new ride: the Turbo Throne is fastest on the ground, the Monster Dunny grips anything and the Sky Loo glides furthest. Nine stages, from the fairground to the Sky Islands, and three stars on every one.',
};

const KEY = 'potty', SAVE_V = 3;
const sfx = n => { try { Audio.sfx(n); } catch (e) {} };
const haptic = p => { try { Audio.haptic?.(p); } catch (e) {} };
const calm = () => { try { return document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

let _wrap = null, _save = null, _si = 0, _raf = 0, _run = null, _cv = null, _ctx = null;
let _inp = { gas: false, brake: false, rocket: false }, _keys = null, _cam = null, _fx = null, _acc = 0, _last = 0, _hud = null;
let _ptrs = new Map(), _paused = false, _tutor = false, _flyShown = 0, _calm = false, _egg = null;

// ---- save ---------------------------------------------------------------------------
const _blankLv = () => ({ engine: 0, fuel: 0, wings: 0, wheels: 0, susp: 0, rocket: 0 });
const _load = () => {
    const s = Store.load(KEY, null) || {};
    const lv = _blankLv();
    for (const k of Object.keys(lv)) lv[k] = Math.max(0, Math.min(Sim.maxLevel(k), (s.lv && s.lv[k]) | 0));
    const stars = {};
    for (const st of Sim.STAGES) { const a = (s.stars && s.stars[st.id]) || []; stars[st.id] = [!!a[0], !!a[1], !!a[2]]; }
    // Older saves (v1) had no wings, no stars and no tutorial flag; v2 had no vehicles: they keep their coins and levels.
    const own = ['classic', ...(Array.isArray(s.own) ? s.own : []).filter(id => id !== 'classic' && Sim.VEHICLES.some(v => v.id === id))];
    const veh = own.includes(s.veh) ? s.veh : 'classic';
    return { v: SAVE_V, coins: Math.max(0, s.coins | 0), lv, open: Math.max(1, Math.min(Sim.STAGES.length, s.open | 0)), best: { ...(s.best || {}) }, stars, tut: !!s.tut, egg: !!s.egg, veh, own: [...new Set(own)] };
};
const _store = () => { try { Store.save(KEY, _save); } catch (e) {} };
const _total = sv => Sim.STAGES.reduce((a, st) => a + Math.round(sv.best[st.id] || 0), 0);
const _starCount = sv => Sim.STAGES.reduce((a, st) => a + sv.stars[st.id].filter(Boolean).length, 0);

export function bestText() {
    const s = _load();
    if (!s.coins && !Object.keys(s.best).length) return '';
    return `stage ${s.open}/${Sim.STAGES.length} · ★ ${_starCount(s)}/${Sim.STAGES.length * 3} · ${s.coins} coins`;
}

// ---- tiny DOM helper: text always goes in as textContent ------------------------------
function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (k === 'style') e.style.cssText = v;
        else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
}
const coinTxt = n => `🪙 ${Math.round(n).toLocaleString('en-US')}`;

const CSS = `
.pr-wrap{position:fixed;left:0;right:0;bottom:0;z-index:50;background:#0e1628;overflow:hidden;font-family:Nunito,system-ui,sans-serif;color:#f4f7ff;user-select:none;-webkit-user-select:none;touch-action:none;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}
.pr-wrap button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pr-wrap canvas.pr-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.pr-bb{font-family:'Bebas Neue',Nunito,system-ui,sans-serif;font-weight:400;letter-spacing:.02em}

/* garage */
.pr-gar{position:absolute;inset:0;overflow-y:auto;touch-action:pan-y;overscroll-behavior:contain;background:radial-gradient(120% 60% at 50% 0%,#24386a 0%,#14203a 55%,#0e1628 100%);padding:14px 14px calc(96px + env(safe-area-inset-bottom));padding-left:max(14px,env(safe-area-inset-left));padding-right:max(14px,env(safe-area-inset-right))}
.pr-head{display:flex;align-items:center;justify-content:space-between;gap:10px;max-width:1100px;margin:0 auto 10px}
.pr-logo{font-size:30px;line-height:.9;color:#ffd23f;text-shadow:0 3px 0 #b5820f,0 6px 14px rgba(0,0,0,.4)}
.pr-logo small{display:block;font-size:17px;color:#fff;text-shadow:0 2px 0 #2f78d0}
.pr-bank{display:flex;flex-direction:column;align-items:flex-end;gap:2px}
.pr-bank b{background:#ffd23f;color:#3a2a00;border-radius:999px;padding:6px 14px;font-size:20px;box-shadow:0 3px 0 #b5820f}
.pr-bank span{font-size:14px;font-weight:800;color:#9fb0d0}
.pr-cols{display:grid;gap:14px;max-width:1100px;margin:0 auto}
@media (min-width:760px){.pr-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.pr-show{position:relative;border-radius:22px;overflow:hidden;aspect-ratio:16/8;background:#1e2c4a;box-shadow:0 6px 0 #0a1020,inset 0 0 0 2px rgba(255,255,255,.06)}
.pr-show canvas{position:absolute;inset:0;width:100%;height:100%}
.pr-show .t{position:absolute;left:12px;bottom:10px;font-size:26px;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.45)}
.pr-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px}
.pr-stat{background:#1e2c4a;border-radius:14px;padding:8px 9px;box-shadow:inset 0 0 0 1px #2d3f66}
.pr-stat .l{font-size:13px;font-weight:800;color:#9fb0d0}
.pr-stat .v{font-size:20px;line-height:1.1}
.pr-meter{height:6px;border-radius:3px;background:#0e1628;margin-top:4px;overflow:hidden}
.pr-meter i{display:block;height:100%;background:linear-gradient(90deg,#2fc27a,#ffd23f);border-radius:3px}
.pr-h{font-size:22px;color:#ffd23f;margin:14px 2px 8px;display:flex;justify-content:space-between;align-items:baseline}
.pr-h span{font-family:Nunito,system-ui,sans-serif;font-size:14px;font-weight:800;color:#9fb0d0}
.pr-stages{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;padding:2px 2px 8px}
.pr-stage{min-width:0;border:3px solid transparent;border-radius:18px;background:#1e2c4a;padding:0 0 9px;text-align:left;color:inherit;overflow:hidden;box-shadow:0 4px 0 #0a1020;min-height:44px}
.pr-stage canvas{display:block;width:100%;height:86px}
.pr-stage .n{font-size:20px;line-height:1;margin:7px 9px 2px}
.pr-stage .b{font-size:13px;font-weight:800;color:#9fb0d0;margin:0 9px}
.pr-stage .s{margin:3px 9px 0;font-size:16px;letter-spacing:2px;color:#ffd23f}
.pr-stage .s .o{color:#3b4d75}
.pr-stage .p{height:5px;margin:5px 9px 0;border-radius:3px;background:#0e1628;overflow:hidden}
.pr-stage .p i{display:block;height:100%;background:#2fc27a}
.pr-stage.on{border-color:#ffd23f}
.pr-stage.lock canvas{filter:grayscale(1) brightness(.45)}
.pr-stage.lock .n,.pr-stage.lock .s{opacity:.55}
.pr-goals{display:grid;gap:6px}
.pr-goal{display:flex;align-items:center;gap:10px;background:#1e2c4a;border-radius:14px;padding:9px 12px;font-weight:800;font-size:15px;box-shadow:inset 0 0 0 1px #2d3f66}
.pr-goal .k{font-size:22px;color:#3b4d75;width:22px;text-align:center}
.pr-goal.got .k{color:#ffd23f}
.pr-goal .r{margin-left:auto;color:#ffd23f;white-space:nowrap}
.pr-goal.got .r{color:#2fc27a}
.pr-ups{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.pr-up{position:relative;background:#1e2c4a;border-radius:18px;padding:10px;box-shadow:0 4px 0 #0a1020,inset 0 0 0 1px #2d3f66;display:flex;flex-direction:column;gap:4px}
.pr-up .top{display:flex;align-items:center;gap:8px}
.pr-up .top>div:last-child{flex:1}
.pr-up .i{font-size:28px;width:40px;height:40px;display:grid;place-items:center;background:#14203a;border-radius:12px}
.pr-up .n{font-size:21px;line-height:1;margin-bottom:4px}
.pr-up .w{font-size:13px;font-weight:700;color:#9fb0d0;line-height:1.25;min-height:32px}
.pr-up .st{font-size:14px;font-weight:900;color:#d8e2f5}
.pr-up .st em{font-style:normal;color:#2fc27a}
.pr-pips{display:flex;gap:4px}
.pr-pips i{flex:1;height:7px;border-radius:4px;background:#0e1628}
.pr-pips i.f{background:#ffd23f}
.pr-buy{margin-top:auto;border:0;border-radius:12px;background:#ffd23f;color:#3a2a00;font-weight:900;font-size:16px;padding:9px 10px;min-height:44px;box-shadow:0 3px 0 #b5820f}
.pr-buy.no{background:#2d3f66;color:#9fb0d0;box-shadow:0 3px 0 #1a2643}
.pr-buy.max{background:#2fc27a;color:#062a16;box-shadow:0 3px 0 #17703f}
.pr-buy.drive{background:#6ab8ff;color:#0a2440;box-shadow:0 3px 0 #2f6fae}
.pr-vehs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.pr-veh canvas{width:100%;aspect-ratio:16/9;border-radius:12px;background:linear-gradient(180deg,#2a4272,#14203a)}
.pr-veh.on{box-shadow:0 4px 0 #0a1020,inset 0 0 0 3px #2fc27a}
.pr-veh.lock canvas{filter:grayscale(1) brightness(.6)}
.pr-veh .w b{color:#d8e2f5}
.pr-buy:active{transform:translateY(2px);box-shadow:0 1px 0 #b5820f}
.pr-up.pop{animation:prpop .35s ease-out}
@keyframes prpop{40%{transform:scale(1.05)}}
.pr-gobar{position:absolute;left:0;right:0;bottom:0;padding:10px 14px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(14,22,40,0),rgba(14,22,40,.95) 40%);display:flex;justify-content:center;pointer-events:none}
.pr-go{pointer-events:auto;width:min(560px,100%);border:0;border-radius:20px;background:linear-gradient(180deg,#36d487,#22a862);color:#fff;font-size:30px;padding:12px 16px 10px;min-height:60px;box-shadow:0 6px 0 #127a42,0 10px 24px rgba(0,0,0,.35);text-shadow:0 2px 0 rgba(0,0,0,.25)}
.pr-go small{display:block;font-family:Nunito,system-ui,sans-serif;font-size:14px;font-weight:800;opacity:.9;text-shadow:none}
.pr-go:active{transform:translateY(3px);box-shadow:0 3px 0 #127a42}

/* race */
.pr-touch{position:absolute;inset:0;z-index:1;touch-action:none}
.pr-hud{position:absolute;left:0;right:0;top:0;z-index:2;pointer-events:none;padding:8px max(10px,env(safe-area-inset-right)) 0 max(10px,env(safe-area-inset-left));display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:start}
.pr-pill{background:rgba(14,22,40,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);border-radius:999px;padding:5px 12px;font-weight:900;font-size:16px;color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);white-space:nowrap}
.pr-fuel{display:flex;align-items:center;gap:7px;min-width:120px}
.pr-fuel .bar{flex:1;height:11px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden;min-width:64px}
.pr-fuel .bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#2fc27a,#9be36a);border-radius:6px;transform-origin:left}
.pr-fuel.low .bar i{background:#ff5d5d}
.pr-fuel.low{animation:prblink .7s steps(2) infinite}
@keyframes prblink{50%{background:rgba(160,30,30,.8)}}
.pr-track{position:relative;height:30px;margin-top:2px}
.pr-track .rail{position:absolute;left:0;right:16px;top:12px;height:6px;border-radius:3px;background:rgba(14,22,40,.55);box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)}
.pr-track .fill{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:#fff}
.pr-track .rp{position:absolute;top:-3px;width:4px;height:12px;margin-left:-2px;border-radius:2px;background:#f2b632}
.pr-track .bm{position:absolute;top:-6px;width:3px;height:18px;margin-left:-1px;background:#ffd23f}
.pr-track .me{position:absolute;top:-8px;margin-left:-11px;font-size:18px;line-height:1}
.pr-track .fl{position:absolute;right:-4px;top:2px;font-size:18px}
.pr-right{display:flex;gap:8px;align-items:flex-start}
.pr-pause{pointer-events:auto;width:48px;height:48px;border:0;border-radius:14px;background:rgba(14,22,40,.72);color:#fff;font-size:22px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)}
.pr-dist{position:absolute;z-index:2;left:50%;top:52px;transform:translateX(-50%);pointer-events:none;font-size:24px;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.45)}
.pr-fly{position:absolute;z-index:2;left:50%;top:78px;transform:translateX(-50%) scale(.8);pointer-events:none;opacity:0;transition:opacity .2s,transform .2s;font-size:36px;color:#9fd2ff;text-shadow:0 3px 0 #16365e}
.pr-fly.on{opacity:1;transform:translateX(-50%) scale(1)}
.pr-zone{position:absolute;z-index:2;bottom:calc(12px + env(safe-area-inset-bottom));width:min(30vw,190px);height:min(22vh,120px);border-radius:24px;pointer-events:none;display:grid;place-items:center;text-align:center;font-size:30px;line-height:.95;color:rgba(255,255,255,.92);text-shadow:0 2px 0 rgba(0,0,0,.35);border:3px solid rgba(255,255,255,.35);transition:background .08s,transform .08s}
.pr-zone small{display:block;font-family:Nunito,system-ui,sans-serif;font-size:13px;font-weight:800;opacity:.85;text-shadow:none}
.pr-zone.l{left:max(12px,env(safe-area-inset-left));background:rgba(210,60,52,.32)}
.pr-zone.r{right:max(12px,env(safe-area-inset-right));background:rgba(40,170,95,.32)}
.pr-zone.on{transform:scale(.95)}
.pr-key{display:none}
body.desk .pr-key{display:block;margin-top:4px;font:900 12px Nunito,system-ui,sans-serif;letter-spacing:.04em;opacity:.9;text-shadow:none}
body.desk .pr-tut .pr-key{font-size:16px;margin-top:8px}
body.desk .pr-rkt .pr-key{position:absolute;left:0;right:0;top:-22px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.pr-zone.l.on{background:rgba(230,70,60,.8);border-color:#fff}
.pr-zone.r.on{background:rgba(47,194,122,.8);border-color:#fff}
.pr-rkt{position:absolute;z-index:3;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));margin-left:-40px;width:80px;height:80px;border-radius:50%;border:0;background:radial-gradient(circle at 40% 35%,#ffe58a,#f2b632);font-size:34px;box-shadow:0 5px 0 #b5820f,0 8px 18px rgba(0,0,0,.3);touch-action:none}
.pr-rkt.on{transform:translateY(3px);box-shadow:0 2px 0 #b5820f}
.pr-rkt:disabled{background:#56627a;box-shadow:0 5px 0 #2d3548}
.pr-rkt .m{position:absolute;left:14px;right:14px;bottom:11px;height:6px;border-radius:3px;background:rgba(0,0,0,.25);overflow:hidden}
.pr-rkt .m i{display:block;height:100%;background:#fff;transform-origin:left}
.pr-tut{position:absolute;inset:0;z-index:4;display:grid;grid-template-columns:1fr 1fr;pointer-events:none}
.pr-tut>div{display:grid;place-content:center;text-align:center;padding:20px;font-size:40px;line-height:.95;color:#fff;text-shadow:0 3px 0 rgba(0,0,0,.35)}
.pr-tut>div span{display:block;font-size:30px;margin-top:6px}
.pr-tut>div small{display:block;margin-top:8px;font-family:Nunito,system-ui,sans-serif;font-size:16px;font-weight:800;text-shadow:none}
.pr-tut .l{background:linear-gradient(90deg,rgba(210,60,52,.6),rgba(210,60,52,.15))}
.pr-tut .r{background:linear-gradient(270deg,rgba(40,170,95,.6),rgba(40,170,95,.15))}
.pr-tut p{position:absolute;left:50%;top:92px;transform:translateX(-50%);margin:0;width:min(440px,86%);background:rgba(14,22,40,.85);border-radius:16px;padding:10px 14px;font-weight:800;font-size:16px;text-align:center}
.pr-banner{position:absolute;z-index:3;left:50%;top:38%;transform:translate(-50%,-50%);font-size:72px;color:#ffd23f;text-shadow:0 5px 0 #b5820f,0 10px 30px rgba(0,0,0,.35);pointer-events:none;animation:prgo .9s ease-out forwards}
@keyframes prgo{0%{transform:translate(-50%,-50%) scale(.4);opacity:0}25%{transform:translate(-50%,-50%) scale(1.1);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}

/* overlays */
.pr-over{position:absolute;inset:0;z-index:5;display:grid;place-items:center;padding:16px;background:rgba(8,12,24,.6);overflow-y:auto}
.pr-card{width:min(420px,100%);background:linear-gradient(180deg,#1e2c4a,#14203a);border-radius:26px;padding:20px 18px 16px;text-align:center;box-shadow:0 24px 70px rgba(0,0,0,.45),inset 0 0 0 2px #2d3f66;animation:prin .3s ease-out}
@keyframes prin{from{transform:translateY(16px) scale(.96);opacity:0}}
.pr-card h2{margin:0;font-size:44px;line-height:1;color:#ffd23f;text-shadow:0 3px 0 #b5820f}
.pr-card .sub{margin:4px 0 10px;font-weight:800;font-size:16px;color:#9fb0d0}
.pr-card .big{font-size:30px;color:#fff;margin:4px 0 6px}
.pr-run{position:relative;height:10px;border-radius:5px;background:#0e1628;margin:0 4px 12px}
.pr-run i{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:#2fc27a}
.pr-run b{position:absolute;top:-4px;width:3px;height:18px;background:#ffd23f}
.pr-tally{display:grid;gap:4px;text-align:left;background:#0e1628;border-radius:16px;padding:10px 12px}
.pr-tally div{display:flex;justify-content:space-between;gap:10px;font-weight:800;font-size:16px;color:#d8e2f5}
.pr-tally div.star{color:#ffd23f}
.pr-tally div.tot{border-top:1px solid #2d3f66;padding-top:6px;margin-top:2px;font-size:20px;color:#fff}
.pr-note{margin:10px 0 0;font-weight:800;font-size:15px;color:#9fb0d0}
.pr-note.good{color:#2fc27a}
.pr-row{display:flex;gap:10px;margin-top:14px}
.pr-row button{flex:1;border:0;border-radius:16px;font-weight:900;font-size:17px;padding:12px;min-height:52px;color:#fff}
.pr-row .a{background:linear-gradient(180deg,#36d487,#22a862);box-shadow:0 4px 0 #127a42}
.pr-row .b{background:#2d3f66;box-shadow:0 4px 0 #1a2643}
.pr-row button:active{transform:translateY(2px)}
.pr-col{display:grid;gap:10px;margin-top:12px}
.pr-col button{border:0;border-radius:16px;font-weight:900;font-size:18px;padding:12px;min-height:52px;background:#2d3f66;color:#fff;box-shadow:0 4px 0 #1a2643}
.pr-col button.a{background:linear-gradient(180deg,#36d487,#22a862);box-shadow:0 4px 0 #127a42}
.pr-egg{position:absolute;z-index:3;left:50%;top:max(84px,16%);transform:translateX(-50%);width:min(340px,82vw);pointer-events:none;text-align:center;background:rgba(14,22,40,.86);border-radius:24px;padding:10px 14px 12px;box-shadow:0 10px 30px rgba(0,0,0,.35),inset 0 0 0 2px #ffd23f;animation:prin .3s ease-out}
.pr-egg .stg{position:relative;height:66px;font-size:46px;line-height:66px}
.pr-egg .pt{display:inline-block;animation:preggbob 1.1s ease-in-out infinite}
.pr-egg .wv{display:inline-block;font-size:34px;margin-left:2px;transform-origin:70% 85%;animation:preggwave .9s ease-in-out infinite}
.pr-egg .hs{position:absolute;inset:0;overflow:hidden}
.pr-egg .hs i{position:absolute;bottom:-6px;font-style:normal;font-size:20px;line-height:1;opacity:0;animation:preggheart 2.6s ease-out infinite}
.pr-egg .ty{font-size:25px;line-height:1.05;color:#ffd23f;text-shadow:0 2px 0 #b5820f}
.pr-egg .ty span{display:inline-block;animation:preggpop .45s ease-out both}
.pr-egg .bar{height:8px;border-radius:4px;background:#0e1628;margin:10px 4px 6px;overflow:hidden}
.pr-egg .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff7ab6,#ffd23f);transform-origin:left;transform:scaleX(0)}
.pr-egg .sub{font-weight:800;font-size:15px;color:#d8e2f5}
.pr-egg .amt{display:none;font-size:34px;line-height:1.1;color:#fff;margin-top:6px;text-shadow:0 3px 0 #b5820f}
.pr-egg.won .amt{display:block;animation:preggwin .6s ease-out}
.pr-egg.won .bar{display:none}
.pr-egg.won .pt{animation:preggjump .7s ease-in-out infinite}
@keyframes preggbob{50%{transform:translateY(-6px) rotate(-4deg)}}
@keyframes preggwave{0%,100%{transform:rotate(0)}25%{transform:rotate(-18deg)}75%{transform:rotate(18deg)}}
@keyframes preggheart{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translateY(-70px) scale(1.15);opacity:0}}
@keyframes preggpop{0%{transform:translateY(8px) scale(.3);opacity:0}70%{transform:translateY(-2px) scale(1.15);opacity:1}100%{transform:none;opacity:1}}
@keyframes preggwin{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:scale(1)}}
@keyframes preggjump{50%{transform:translateY(-12px)}}
.pr-egg.calm,.pr-egg.calm *{animation:none!important}
.pr-egg.calm .hs i{opacity:.85;bottom:6px}
@media (prefers-reduced-motion: reduce){.pr-fuel.low,.pr-banner,.pr-card,.pr-up.pop,.pr-egg,.pr-egg *{animation:none}.pr-banner{opacity:0}.pr-egg .hs i{opacity:.85;bottom:6px}}
`;

// ---- the garage ----------------------------------------------------------------
function _canvas(cls, draw) {
    const c = h('canvas', { class: cls || null, 'aria-hidden': 'true' });
    // Size after layout so the backing store matches the CSS box.
    requestAnimationFrame(() => {
        if (!c.isConnected) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1), r = c.getBoundingClientRect();
        if (!r.width || !r.height) return;
        c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
        const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        try { draw(ctx, r.width, r.height); } catch (e) {}
    });
    return c;
}

// The garage's four meters. Glide counts the wing's lift and its span (longer wings glide further); each meter's
// range runs from the weakest vehicle with no upgrades to the strongest maxed.
const _glide = s => s.wing * 100 * (s.span / 0.7);
const _statFns = [
    ['Speed', s => s.vmax, 'm/s'], ['Fuel', s => s.tank, 's'], ['Glide', _glide, ''], ['Grip', s => s.grip * 100, '%'],
];
const _statDefs = _statFns.map(([n, f, unit]) => {
    const all = Sim.VEHICLES.flatMap(v => [f(Sim.stats({}, v.id)), f(Sim.stats(Object.fromEntries(Sim.UPGRADES.map(u => [u.id, Sim.MAX_LEVEL])), v.id))]);
    return [n, (lv, veh) => f(Sim.stats(lv, veh)), unit, Math.min(...all), Math.max(...all)];
});
// What the next level of an upgrade changes, in numbers a player can feel.
function _upLine(id, l) {
    const a = Sim.stats({ ...(_save.lv), [id]: l }, _save.veh), b = Sim.stats({ ...(_save.lv), [id]: l + 1 }, _save.veh);
    const f = {
        engine: s => `${s.vmax.toFixed(1)} m/s`, fuel: s => `${s.tank.toFixed(0)} s`, wings: s => `${Math.round(s.wing * 100)} lift`,
        wheels: s => `${Math.round(s.grip * 100)}% grip`, susp: s => `${Math.round(s.k)} spring`, rocket: s => `${s.boost.toFixed(1)} s boost`,
    }[id];
    if (l >= Sim.maxLevel(id)) return [f(a), null];
    if (id === 'rocket' && !l) return ['not fitted', f(b)];
    return [f(a), f(b)];
}

function _garage() {
    _stopRun();
    if (!_wrap) return;
    _wrap.textContent = '';
    const sv = _save, st = Sim.STAGES[_si];
    const g = h('div', { class: 'pr-gar' });

    const head = h('div', { class: 'pr-head' },
        h('div', { class: 'pr-logo pr-bb' }, 'PORTA POTTY', h('small', { text: 'RACER' })),
        h('div', { class: 'pr-bank' }, h('b', { class: 'pr-bb', id: 'pr-bank', text: coinTxt(sv.coins) }), h('span', { text: `★ ${_starCount(sv)} / ${Sim.STAGES.length * 3} stars` })));

    // Left column: the cart on the chosen stage, its numbers, the stage picker and its stars.
    const show = h('div', { class: 'pr-show' },
        _canvas(null, (ctx, W, H) => {
            Draw.drawThumb(ctx, _si, W, H, { cart: false });
            ctx.fillStyle = 'rgba(8,12,24,.22)'; ctx.fillRect(0, 0, W, H);
            const s = Math.min(W / 7.5, H / 4.9);
            Draw.drawCart(ctx, { lv: sv.lv, veh: sv.veh, wingOut: sv.lv.wings ? 1 : 0.35, prop: true, boosting: !!sv.lv.rocket }, W * 0.55, H * 0.6, s * (sv.veh === 'glider' ? 0.8 : 1), 0.06, { t: 0.4 });
        }),
        h('div', { class: 't pr-bb', text: `${st.icon} ${st.name}` }));
    const stats = h('div', { class: 'pr-stats' }, _statDefs.map(([n, fn, unit, lo, hi]) => {
        const v = fn(sv.lv, sv.veh);
        return h('div', { class: 'pr-stat' }, h('div', { class: 'l', text: n }), h('div', { class: 'v pr-bb', text: `${v.toFixed(n === 'Speed' ? 1 : 0)}${unit ? ` ${unit}` : ''}` }),
            h('div', { class: 'pr-meter' }, h('i', { style: `width:${Math.round(Math.max(0.06, Math.min(1, (v - lo) / (hi - lo))) * 100)}%` })));
    }));
    const stages = h('div', { class: 'pr-stages' });
    Sim.STAGES.forEach((s2, i) => {
        const lock = i >= sv.open, best = Math.round(sv.best[s2.id] || 0), stars = sv.stars[s2.id];
        const line = lock ? `🔒 Reach the ${Sim.STAGES[i - 1].name} flag` : best >= s2.len ? '🏁 Cleared' : best ? `Best ${best} of ${s2.len} m` : `${s2.len} m`;
        stages.append(h('button', { class: `pr-stage${i === _si ? ' on' : ''}${lock ? ' lock' : ''}`, type: 'button', 'data-si': i, 'aria-label': `${s2.name}${lock ? ', locked' : `, ${stars.filter(Boolean).length} stars`}`,
            onclick: () => {
                if (lock) { sfx('land_bad'); return; }
                const top = g.scrollTop; _si = i; sfx('seq_lit'); _garage();
                _wrap.querySelector('.pr-gar').scrollTop = top;
            } },
            _canvas(null, (ctx, W, H) => Draw.drawThumb(ctx, i, W, H)),
            h('div', { class: 'n pr-bb', text: `${s2.icon} ${s2.name}` }),
            h('div', { class: 's' }, stars.map(x => h('span', { class: x ? '' : 'o', text: '★' }))),
            h('div', { class: 'b', text: line }),
            h('div', { class: 'p' }, h('i', { style: `width:${Math.min(100, (best / s2.len) * 100)}%` }))));
    });
    const G = Sim.GOALS[st.id], got = sv.stars[st.id], pay = Sim.starBonus(_si);
    const goals = h('div', { class: 'pr-goals' }, [
        [`Reach the flag (${st.len} m)`, got[0]], [`Fly ${G.fly} m in one jump`, got[1]], [`Pick up ${coinTxt(G.coins)} in one run`, got[2]],
    ].map(([t, ok]) => h('div', { class: `pr-goal${ok ? ' got' : ''}` }, h('span', { class: 'k', text: '★' }), h('span', { text: t }), h('span', { class: 'r', text: ok ? 'Done' : `+${pay}` }))));
    const left = h('div', null, show, stats,
        h('div', { class: 'pr-h pr-bb' }, 'STAGES', h('span', { text: `${sv.open} of ${Sim.STAGES.length} open` })), stages,
        h('div', { class: 'pr-h pr-bb' }, `STARS · ${st.name.toUpperCase()}`, h('span', { text: `${coinTxt(pay)} each, once` })), goals);

    // Right column: the vehicles, then the six upgrades.
    const vehs = h('div', { class: 'pr-vehs' }, Sim.VEHICLES.map(v => {
        const own = sv.own.includes(v.id), on = sv.veh === v.id, lock = !own && sv.open <= v.need;
        const btn = on ? h('button', { class: 'pr-buy max', type: 'button', disabled: true, text: 'DRIVING' })
            : own ? h('button', { class: 'pr-buy drive', type: 'button', 'data-veh': v.id, onclick: () => drive(v.id), text: 'DRIVE' })
            : lock ? h('button', { class: 'pr-buy no', type: 'button', disabled: true, text: `🔒 ${Sim.STAGES[v.need].name}` })
            : h('button', { class: `pr-buy${sv.coins < v.cost ? ' no' : ''}`, type: 'button', 'data-veh': v.id, 'aria-label': `Buy the ${v.name} for ${v.cost} coins`, onclick: () => buyVehicle(v.id), text: coinTxt(v.cost) });
        return h('div', { class: `pr-up pr-veh${on ? ' on' : ''}${lock ? ' lock' : ''}`, 'data-vcard': v.id },
            _canvas(null, (ctx, W, H) => {
                // (the cart is about 3.5 m from tyres to top wing: fit it in the card, the long-winged glider a little smaller)
                const s2 = Math.min(W / 6.4, H / 4) * (v.id === 'glider' ? 0.72 : 1);
                Draw.drawCart(ctx, { lv: { ...sv.lv, wings: Math.max(2, sv.lv.wings | 0) }, veh: v.id, wingOut: 1, prop: true }, W * 0.52, H * 0.6, s2, 0.04, { t: 0.4 });
            }),
            h('div', { class: 'n pr-bb', text: `${v.icon} ${v.name}` }),
            h('div', { class: 'w' }, h('b', { text: v.good }), v.bad ? h('span', { text: ` · ${v.bad}` }) : ''),
            btn);
    }));
    // Right column: the six upgrades.
    const ups = h('div', { class: 'pr-ups' }, Sim.UPGRADES.map(u => {
        const l = sv.lv[u.id] | 0, c = Sim.cost(u.id, l), [now, next] = _upLine(u.id, l);
        const btn = c == null ? h('button', { class: 'pr-buy max', type: 'button', disabled: true, text: 'MAXED' })
            : h('button', { class: `pr-buy${sv.coins < c ? ' no' : ''}`, type: 'button', 'data-up': u.id, 'aria-label': `Buy ${u.name} level ${l + 1} for ${c} coins`, onclick: () => buy(u.id), text: coinTxt(c) });
        return h('div', { class: 'pr-up', 'data-card': u.id },
            h('div', { class: 'top' }, h('div', { class: 'i', text: u.icon }), h('div', null, h('div', { class: 'n pr-bb', text: u.name }),
                h('div', { class: 'pr-pips' }, Array.from({ length: Sim.maxLevel(u.id) }, (_, k) => h('i', { class: k < l ? 'f' : '' }))))),
            h('div', { class: 'w', text: u.what }),
            h('div', { class: 'st' }, now, next ? ' → ' : '', next ? h('em', { text: next }) : ''),
            btn);
    }));
    const right = h('div', null,
        h('div', { class: 'pr-h pr-bb', style: 'margin-top:0' }, 'VEHICLES', h('span', { text: `${sv.own.length} of ${Sim.VEHICLES.length} in the garage` })), vehs,
        h('div', { class: 'pr-h pr-bb' }, 'UPGRADES', h('span', { text: 'fit every vehicle' })), ups);

    g.append(head, h('div', { class: 'pr-cols' }, left, right));
    const go = h('div', { class: 'pr-gobar' }, h('button', { class: 'pr-go pr-bb', type: 'button', onclick: () => _start() }, `RACE ${st.icon}`, h('small', { text: st.name })));
    _wrap.append(g, go);
}

/** Buy a vehicle (once) and drive it. True when bought. */
export function buyVehicle(id) {
    const v = Sim.VEHICLES.find(q => q.id === id);
    if (!_save || !v || _save.own.includes(id) || _save.open <= v.need || _save.coins < v.cost) { sfx('land_bad'); haptic([10]); return false; }
    _save.coins -= v.cost; _save.own.push(id); _save.veh = id; _store();
    sfx('buy'); haptic([15, 30, 15]);
    _regarage(`[data-vcard="${id}"]`);
    return true;
}
/** Drive a vehicle you own. True when it changed. */
export function drive(id) {
    if (!_save || !_save.own.includes(id) || _save.veh === id) return false;
    _save.veh = id; _store(); sfx('seq_lit');
    _regarage(`[data-vcard="${id}"]`);
    return true;
}
// Redraw the garage where it was scrolled to, popping one card.
function _regarage(pop) {
    const gar = _wrap && _wrap.querySelector('.pr-gar');
    if (!gar) return;
    const top = gar.scrollTop; _garage();
    const ng = _wrap.querySelector('.pr-gar'); ng.scrollTop = top;
    if (!calm() && pop) ng.querySelector(pop)?.classList.add('pop');
}

/** Buy the next level of an upgrade. True when bought. */
export function buy(id) {
    if (!_save) return false;
    const l = _save.lv[id] | 0, c = Sim.cost(id, l);
    if (c == null || _save.coins < c) { sfx('land_bad'); haptic([10]); return false; }
    _save.coins -= c; _save.lv[id] = l + 1; _store();
    sfx('buy'); haptic([15, 30, 15]);
    const gar = _wrap && _wrap.querySelector('.pr-gar');
    if (gar) {
        const top = gar.scrollTop; _garage();
        const ng = _wrap.querySelector('.pr-gar'); ng.scrollTop = top;
        if (!calm()) ng.querySelector(`[data-card="${id}"]`)?.classList.add('pop');
    }
    return true;
}

// ---- a run ---------------------------------------------------------------------
function _start() {
    _stopRun();
    if (!_wrap) return;
    _wrap.textContent = '';
    _calm = calm();
    _run = Sim.createRun(_si, _save.lv, _save.veh);
    _cam = { x: _run.body.x + 2, y: _run.body.y + 1, s: 30 };
    _fx = Draw.newFx();
    _fx.best = _save.best[_run.stage.id] || 0;
    _paused = false; _flyShown = 0; _egg = { t: 0, f0: 0, el: null, done: false };
    _cv = h('canvas', { class: 'pr-cv', 'aria-label': `${_run.stage.name}: hold the right half of the screen for gas and the left half to brake` });
    _ctx = _cv.getContext('2d');
    const st = _run.stage;
    // The progress track: ramps as ticks, your best as a gold line, the cart as a potty.
    const rail = h('div', { class: 'rail' }, h('div', { class: 'fill' }),
        Sim.ramps(st).filter(k => k.x < _run.x0 + st.len).map(k => h('div', { class: 'rp', style: `left:${((k.x + k.len - _run.x0) / st.len) * 100}%` })),
        _fx.best > 5 && _fx.best < st.len ? h('div', { class: 'bm', style: `left:${(_fx.best / st.len) * 100}%` }) : null,
        h('div', { class: 'me', text: '🚽' }));
    const hud = h('div', { class: 'pr-hud' },
        h('div', { class: 'pr-pill pr-fuel' }, h('span', { text: '⛽' }), h('div', { class: 'bar' }, h('i'))),
        h('div', { class: 'pr-track' }, rail, h('div', { class: 'fl', text: '🏁' })),
        h('div', { class: 'pr-right' }, h('div', { class: 'pr-pill pr-coins', text: coinTxt(0) }),
            h('button', { class: 'pr-pause', type: 'button', 'aria-label': 'Pause', onclick: _pause, text: '⏸' })));
    const touch = h('div', { class: 'pr-touch' });
    const zl = h('div', { class: 'pr-zone l pr-bb' }, '◀ BRAKE', h('small', { text: 'in the air: nose down ↻' }), h('b', { class: 'pr-key', text: 'A or ←' }));
    const zr = h('div', { class: 'pr-zone r pr-bb' }, 'GAS ▶', h('small', { text: 'in the air: nose up ↺' }), h('b', { class: 'pr-key', text: 'D or →' }));
    const rkt = _save.lv.rocket ? h('button', { class: 'pr-rkt', type: 'button', 'aria-label': 'Rocket' }, '🚀', h('span', { class: 'm' }, h('i')), h('b', { class: 'pr-key', text: 'SPACE' })) : null;
    _wrap.append(_cv, touch, hud, h('div', { class: 'pr-dist pr-bb', text: '0 m' }), h('div', { class: 'pr-fly pr-bb' }), zl, zr, ...(rkt ? [rkt] : []));
    _hud = { fuel: hud.querySelector('.pr-fuel'), fbar: hud.querySelector('.bar i'), c: hud.querySelector('.pr-coins'), m: _wrap.querySelector('.pr-dist'),
        fill: rail.querySelector('.fill'), me: rail.querySelector('.me'), fly: _wrap.querySelector('.pr-fly'), zl, zr, rkt, rbar: rkt && rkt.querySelector('.m i'), last: {} };

    // Half-screen pedals: every finger is tracked; the side it is on now decides gas or brake.
    const side = e => { const r = _wrap.getBoundingClientRect(); return e.clientX - r.left < r.width / 2 ? 'brake' : 'gas'; };
    touch.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (_paused || !_run || _run.over) return;
        _ptrs.set(e.pointerId, side(e));
        try { touch.setPointerCapture(e.pointerId); } catch (_) {}
        _sync(true);
    });
    touch.addEventListener('pointermove', e => { if (_ptrs.has(e.pointerId)) { _ptrs.set(e.pointerId, side(e)); _sync(false); } });
    const lift = e => { if (_ptrs.delete(e.pointerId)) _sync(false); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => touch.addEventListener(t, lift));
    touch.addEventListener('contextmenu', e => e.preventDefault());
    if (rkt) {
        rkt.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (_paused) return; _inp.rocket = true; rkt.classList.add('on'); try { rkt.setPointerCapture(e.pointerId); } catch (_) {} haptic([8]); });
        const off = () => { _inp.rocket = false; rkt.classList.remove('on'); };
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => rkt.addEventListener(t, off));
        rkt.addEventListener('contextmenu', e => e.preventDefault());
    }
    _resize();
    // First race ever: show which half does what until the first press.
    _tutor = !_save.tut && !window.__pottyAutoplay;
    if (_tutor) _wrap.append(h('div', { class: 'pr-tut' },
        h('div', { class: 'l pr-bb' }, 'HOLD HERE', h('span', { text: '◀ BRAKE' }), h('small', { text: 'In the air: nose down ↻' }), h('b', { class: 'pr-key', text: 'or hold A or ←' })),
        h('div', { class: 'r pr-bb' }, 'HOLD HERE', h('span', { text: 'GAS ▶' }), h('small', { text: 'In the air: nose up ↺ and propeller' }), h('b', { class: 'pr-key', text: 'or hold D or →' })),
        h('p', { text: 'Hit the ramps and fly. Land on your wheels!' })));
    else if (!_calm) _wrap.append(h('div', { class: 'pr-banner pr-bb', text: 'GO!' }));
    _last = performance.now(); _acc = 0;
    sfx('go');
    _raf = requestAnimationFrame(_frame);
}

function _sync(down) {
    const v = [..._ptrs.values()];
    _inp.gas = v.includes('gas'); _inp.brake = v.includes('brake');
    if (_hud) { _hud.zl.classList.toggle('on', _inp.brake); _hud.zr.classList.toggle('on', _inp.gas); }
    if (down) {
        haptic([6]);
        if (_tutor) { _tutor = false; _save.tut = true; _store(); _wrap.querySelector('.pr-tut')?.remove(); }
    }
}

function _resize() {
    if (!_cv || !_wrap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = _wrap.getBoundingClientRect();
    _cv.width = Math.max(1, Math.round(r.width * dpr)); _cv.height = Math.max(1, Math.round(r.height * dpr));
    _ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (_paused && _run) _paint();
}

function _input() {
    if (window.__pottyAutoplay) return Sim.pilotInput(_run);
    if (_tutor) return { gas: false, brake: false, rocket: false };
    return { gas: _inp.gas || !!_keys?.gas, brake: _inp.brake || !!_keys?.brake, rocket: _inp.rocket || !!_keys?.rocket };
}

function _frame() {
    _raf = 0;
    if (!_run || !_wrap || _paused) return;
    // performance.now(), not the rAF stamp: the stamp can be older than _last after a resume.
    const now = performance.now(), dt = Math.max(0, Math.min(0.1, (now - _last) / 1000)); _last = now; _acc += dt;
    const inp = _input();
    let n = 0;
    while (_acc >= 1 / 60 && n < 4 && !_run.over) { Sim.step(_run, 1 / 60, inp); _acc -= 1 / 60; n++; _events(); }
    if (n === 4) _acc = 0;
    Draw.tickFx(_fx, _run, dt, inp, _calm);
    _camera(dt);
    _paint();
    _hudPaint();
    _eggTick(dt, inp);
    if (_run.over) { _end(); return; }
    _raf = requestAnimationFrame(_frame);
}

function _camera(dt) {
    const b = _run.body, r = _wrap.getBoundingClientRect(), W = r.width, H = r.height, st = _run.stage;
    // Pixels per metre: about 15 m across a phone held sideways; pull back with height and
    // speed so a flight keeps the ground in view.
    const base = Math.max(20, Math.min(52, Math.min(W / 15, H / 8.5)));
    const lift = Math.max(0, b.y - Sim.ground(st, b.x) - 1.6), sp = Math.hypot(b.vx, b.vy);
    const want = base / (1 + lift * 0.055) * (1 - Math.min(0.18, sp * 0.008));
    _cam.s += (Math.max(base * 0.42, want) - _cam.s) * Math.min(1, dt * 3);
    _cam.x += (b.x + 1.5 + b.vx * 0.3 - _cam.x) * Math.min(1, dt * 7);
    _cam.y += (b.y + 0.8 - lift * 0.42 - _cam.y) * Math.min(1, dt * 6);
}

function _paint() {
    const r = _wrap.getBoundingClientRect();
    Draw.draw(_ctx, _run, r.width, r.height, _cam, _fx);
}

function _events() {
    for (const e of _run.events) {
        Draw.burst(_fx, _run, e, _calm);
        if (e.type === 'coin') sfx('coin_gain');
        else if (e.type === 'can') { sfx('boost'); haptic([20]); if (!_calm) _fx.flash = 0.2; }
        else if (e.type === 'flip') { sfx('star_fly'); haptic([30, 30, 30]); }
        else if (e.type === 'flight') { sfx('land_good'); haptic([20, 20, 40]); }
        else if (e.type === 'air') sfx('land_good');
        else if (e.type === 'land' && e.hard > 9) { sfx('dice_land'); haptic([25]); }
    }
    _run.events.length = 0;
}

// Only touch the DOM when a value changed (a phone notices 60 style writes a second).
function _set(key, val, fn) { if (_hud.last[key] !== val) { _hud.last[key] = val; fn(val); } }
function _hudPaint() {
    const r = _run, f = Math.max(0, r.fuel / r.s.tank);
    _set('f', Math.round(f * 100), v => { _hud.fbar.style.transform = `scaleX(${v / 100})`; _hud.fuel.classList.toggle('low', v < 22 && !_calm); });
    _set('c', r.coins, v => { _hud.c.textContent = coinTxt(v); });
    _set('m', Math.round(r.dist), v => { _hud.m.textContent = `${v} m`; });
    _set('p', Math.round(Math.min(1, r.dist / r.stage.len) * 400), v => { _hud.fill.style.width = `${v / 4}%`; _hud.me.style.left = `${v / 4}%`; });
    if (_hud.rkt) _set('r', Math.round((r.s.boost ? r.boost / r.s.boost : 0) * 50), v => { _hud.rbar.style.transform = `scaleX(${v / 50})`; _hud.rkt.disabled = v <= 0; });
    // Flight readout while the wings are out; it lingers a moment after landing.
    const fly = Sim.airborne(r) && r.air > 0.35 ? Math.max(0, Math.round(r.body.x - r.airX)) : 0;
    if (fly) _flyShown = 0.8; else _flyShown = Math.max(0, _flyShown - 1 / 60);
    if (fly) _set('fly', `✈ ${fly} m`, v => { _hud.fly.textContent = v; });
    _set('flyOn', !!(fly || _flyShown), v => _hud.fly.classList.toggle('on', v));
}

// ---- the thank-you Easter egg ----------------------------------------------------------
// Hold BRAKE alone (no gas) while the cart is crawling or backing up, for 10 seconds or until the tank runs dry, whichever comes
// first: a thank-you note pops up while you hold, and the bonus is paid on the spot (Caleb's idea, Dec 16). The first time ever
// pays 100,000 coins; after that 5,000 a run. Once a run. Let go or touch the gas and it starts over. Not for the autoplay pilot.
export const EGG_HOLD = 10, EGG_SHOW = 1.2, EGG_FIRST = 100000, EGG_AGAIN = 5000;
function _eggTick(dt, inp) {
    const e = _egg, r = _run;
    if (!e || e.done || !r || window.__pottyAutoplay) return;
    if (!inp.brake || inp.gas) { if (e.t) { e.t = 0; e.el?.remove(); e.el = null; } return; }
    if (!e.t) e.f0 = r.fuel;
    if (!Sim.airborne(r) && Math.abs(r.body.vx) < 4) e.t += dt;      // (braking hard at speed, or in the air, doesn't count yet)
    if (e.t >= EGG_SHOW && e.f0 > 0) {
        if (!e.el) _eggShow();
        const p = Math.max(e.t / EGG_HOLD, 1 - Math.max(0, r.fuel) / e.f0);
        e.el.querySelector('.bar i').style.transform = `scaleX(${Math.min(1, p).toFixed(3)})`;
        if (e.t >= EGG_HOLD || r.fuel <= 0) _eggWin();
    }
}
function _eggShow() {
    const word = w => [...w].map((c, i) => h('span', { style: `animation-delay:${(i * 0.06).toFixed(2)}s`, text: c === ' ' ? '\u00a0' : c }));
    const hearts = ['💛', '💖', '💜', '💛', '💖', '💙'].map((c, i) => h('i', { style: `left:${8 + i * 16}%;animation-delay:${(i * 0.42).toFixed(2)}s`, text: c }));
    _egg.el = h('div', { class: `pr-egg${_calm ? ' calm' : ''}`, role: 'status', 'aria-label': 'Thank you for playing! Keep holding the brake.' },
        h('div', { class: 'stg', 'aria-hidden': 'true' }, h('div', { class: 'hs' }, hearts), h('span', { class: 'pt', text: '🚽' }), h('span', { class: 'wv', text: '👋' })),
        h('div', { class: 'ty pr-bb', 'aria-hidden': 'true' }, word('THANK YOU'), h('br'), word('FOR PLAYING!')),
        h('div', { class: 'bar' }, h('i')),
        h('div', { class: 'amt pr-bb' }),
        h('div', { class: 'sub', text: 'Keep holding the brake…' }));
    _wrap.append(_egg.el);
    sfx('seq_lit');
}
function _eggWin() {
    const e = _egg, r = _run, first = !_save.egg, amt = first ? EGG_FIRST : EGG_AGAIN;
    e.done = true; r.egg = amt;
    // Banked now, so quitting straight after still keeps it (_bank adds it to the tally without paying it twice).
    _save.egg = true; _save.coins += amt; _store();
    sfx('mg_win'); haptic([30, 40, 30, 40, 80]);
    const el = e.el; if (!el) return;
    el.classList.add('won');
    el.setAttribute('aria-label', `Thank you for playing! Bonus: ${amt.toLocaleString('en-US')} coins.`);
    el.querySelector('.amt').textContent = `+${coinTxt(amt)}`;
    el.querySelector('.sub').textContent = first ? 'You found the secret. Thanks for playing! 💛' : 'Thanks for playing again! 💛';
    setTimeout(() => { if (_egg === e && _run === r && !r.over) { el.remove(); e.el = null; } }, 3200);
}

// ---- pause ------------------------------------------------------------------------
function _pause() {
    if (!_run || _run.over || _paused || !_wrap) return;
    _paused = true;
    if (_raf) cancelAnimationFrame(_raf); _raf = 0;
    _ptrs.clear(); _inp = { gas: false, brake: false, rocket: false };
    if (_keys) for (const k of Object.keys(_keys)) _keys[k] = false;
    if (_hud) { _hud.zl.classList.remove('on'); _hud.zr.classList.remove('on'); _hud.rkt?.classList.remove('on'); }
    const snd = h('button', { type: 'button', 'data-a': 'sound' });
    const sndText = () => { let m = false; try { m = Audio.isMuted(); } catch (e) {} snd.textContent = m ? '🔇 Sound: off' : '🔊 Sound: on'; };
    sndText();
    snd.addEventListener('click', () => { try { const m = !Audio.isMuted(); if (Audio.setMutedAll) Audio.setMutedAll(m); else Audio.setMuted(m); } catch (e) {} sndText(); });
    const o = h('div', { class: 'pr-over pr-pausebox' }, h('div', { class: 'pr-card' },
        h('h2', { class: 'pr-bb', text: 'PAUSED' }),
        h('p', { class: 'sub', text: `${_run.stage.icon} ${_run.stage.name} · ${Math.round(_run.dist)} m · ${coinTxt(_run.coins)}` }),
        h('div', { class: 'pr-col' },
            h('button', { class: 'a', type: 'button', 'data-a': 'resume', onclick: _resume, text: '▶ Resume' }),
            h('button', { type: 'button', 'data-a': 'restart', onclick: () => { _bank(_run, 'quit'); _start(); }, text: '↻ Restart this stage' }),
            snd,
            h('button', { type: 'button', 'data-a': 'garage', onclick: () => { _bank(_run, 'quit'); _garage(); }, text: '🔧 Back to the garage' }))));
    _wrap.append(o);
}
function _resume() {
    if (!_paused || !_wrap) return;
    _wrap.querySelector('.pr-pausebox')?.remove();
    _paused = false; _last = performance.now(); _acc = 0;
    if (!_raf) _raf = requestAnimationFrame(_frame);
}
const _onHide = () => { if (document.hidden) _pause(); };
const _onBlur = () => { if (_keys) for (const k of Object.keys(_keys)) _keys[k] = false; _pause(); };

// ---- the end of a run ---------------------------------------------------------------
/** Put a run's earnings in the bank. Returns the tally (once per run). */
function _bank(r, why) {
    if (!r || r.banked || !_save) return null;
    r.banked = true;
    if (!r.over) r.over = why || 'quit';
    const st = r.stage, dist = Math.round(Math.min(r.dist, st.len));
    const t = { dist, picked: r.coins - r.bonus, stunts: r.bonus, distPay: Sim.distancePay(r), flag: 0, stars: [], opened: null, newBest: false, prevBest: _save.best[st.id] || 0 };
    if (dist > t.prevBest) { _save.best[st.id] = dist; t.newBest = true; }
    if (r.over === 'finish') {
        t.flag = Sim.flagBonus(r.si);
        if (r.si + 1 < Sim.STAGES.length && _save.open < r.si + 2) { _save.open = r.si + 2; t.opened = Sim.STAGES[r.si + 1]; }
    }
    const met = Sim.goalsMet(r), had = _save.stars[st.id], G = Sim.GOALS[st.id];
    const names = ['Reached the flag', `Flew ${G.fly} m in one jump`, `Picked up ${G.coins} coins`];
    met.forEach((ok, i) => { if (ok && !had[i]) { had[i] = true; t.stars.push(names[i]); } });
    t.starPay = t.stars.length * Sim.starBonus(r.si);
    t.egg = r.egg | 0;      // (the thank-you bonus: already in the bank, see _eggWin; shown in the tally)
    t.total = r.coins + t.distPay + t.flag + t.starPay + t.egg;
    _save.coins += t.total - t.egg;
    _store();
    try { SoloStats.record('potty', _total(_save)); } catch (e) {}
    try { SoloStats.won(); } catch (e) {}
    if (t.opened) _si = r.si + 1;
    return t;
}

// The cheapest next upgrade: buyable now, or how far off it is.
function _nextHint() {
    let best = null;
    for (const u of Sim.UPGRADES) { const c = Sim.cost(u.id, _save.lv[u.id] | 0); if (c != null && (!best || c < best.c)) best = { u, c, l: (_save.lv[u.id] | 0) + 1 }; }
    if (!best) return null;
    return _save.coins >= best.c ? [`You can buy ${best.u.name} level ${best.l} now (${coinTxt(best.c)}).`, true]
        : [`${coinTxt(best.c - _save.coins)} more for ${best.u.name} level ${best.l}.`, false];
}

function _end() {
    const r = _run;
    if (!r || r.banked) return;
    if (_raf) cancelAnimationFrame(_raf); _raf = 0;
    const t = _bank(r);
    const fell = { pond: 'SPLASH!', sand: 'SUNK IN THE SAND!', ice: 'DOWN THE CREVASSE!', crater: 'LOST IN THE CRATER!', lava: 'INTO THE LAVA!' }[r.stage.pit] || 'FELL IN!';
    const head = r.egg && r.over === 'fuel' ? 'THANK YOU!' : { finish: 'MADE IT!', flip: 'TIPPED OVER!', fuel: 'OUT OF FUEL!', gap: fell, quit: 'BACK TO THE GARAGE' }[r.over] || 'RUN OVER';
    sfx(r.over === 'finish' ? 'win' : r.over === 'flip' ? 'mg_lose' : 'coin_loss');
    haptic(r.over === 'flip' ? [60, 40, 60] : r.over === 'finish' ? [30, 40, 30, 40, 60] : [30]);
    if (!_wrap || !t) return;
    for (const z of [_hud?.zl, _hud?.zr]) z?.classList.remove('on');
    // Let the crash or the finish sit on screen a moment, then the card.
    const keep = performance.now();
    let prev = keep;
    const linger = () => {
        _raf = 0;
        if (!_wrap || _run !== r) return;
        const now = performance.now();
        Draw.tickFx(_fx, r, Math.max(0, Math.min(0.1, (now - prev) / 1000)), {}, _calm); prev = now; _paint();
        if (now - keep < (r.egg ? 2200 : 900)) _raf = requestAnimationFrame(linger);
        else _card(r, t, head);
    };
    if (r.over === 'quit') _card(r, t, head); else _raf = requestAnimationFrame(linger);
}

function _card(r, t, head) {
    if (!_wrap || _run !== r) return;
    const st = r.stage;
    const row = (a, b, cls) => h('div', { class: cls || null }, h('span', { text: a }), h('span', { text: b }));
    const tally = h('div', { class: 'pr-tally' },
        row(`Distance (${t.dist} m)`, coinTxt(t.distPay)),
        row('Coins picked up', coinTxt(t.picked)),
        t.stunts ? row('Flips and flights', coinTxt(t.stunts)) : null,
        t.flag ? row('Flag bonus', coinTxt(t.flag)) : null,
        t.egg ? row('💛 Thanks for playing', coinTxt(t.egg), 'star') : null,
        t.stars.map(s => row(`★ ${s}`, `+${Sim.starBonus(r.si)}`, 'star')),
        row('Total', coinTxt(t.total), 'tot'));
    const notes = [];
    if (t.opened) notes.push([`${t.opened.icon} ${t.opened.name} is open!`, true]);
    if (t.newBest && t.dist && !t.opened) notes.push(['New best on this stage!', true]);
    if (r.longest >= 8) notes.push([`Longest flight: ${Math.round(r.longest)} m`, false]);
    const hint = _nextHint();
    if (hint) notes.push(hint);
    const o = h('div', { class: 'pr-over pr-result' }, h('div', { class: 'pr-card' },
        h('h2', { class: 'pr-bb', text: head }),
        h('p', { class: 'sub', text: `${st.icon} ${st.name}` }),
        h('div', { class: 'big pr-bb', text: `${t.dist} m of ${st.len} m` }),
        h('div', { class: 'pr-run' }, h('i', { style: `width:${Math.min(100, (t.dist / st.len) * 100)}%` }),
            t.prevBest > 0 && t.prevBest < st.len ? h('b', { style: `left:${(t.prevBest / st.len) * 100}%` }) : null),
        tally,
        notes.map(([n, good]) => h('p', { class: `pr-note${good ? ' good' : ''}`, text: n })),
        h('p', { class: 'pr-note', text: `Bank: ${coinTxt(_save.coins)}` }),
        h('div', { class: 'pr-row' },
            h('button', { class: 'b', type: 'button', 'data-a': 'garage', onclick: () => _garage(), text: '🔧 Garage' }),
            h('button', { class: 'a', type: 'button', 'data-a': 'again', onclick: () => _start(), text: t.opened ? 'Next stage ▶' : '↻ Again' }))));
    if (t.stars.length) sfx('mg_win');
    _wrap.append(o);
    if (r.over !== 'quit') Share.result(o.querySelector('.pr-card'), { ...meta, big: r.over === 'finish' ? `${st.name}: made it!` : `${t.dist} m through ${st.name}` });
}

function _stopRun() {
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0; _run = null; _cv = null; _ctx = null; _hud = null; _paused = false; _tutor = false; _egg = null;
    _ptrs.clear();
    _inp = { gas: false, brake: false, rocket: false };
}

// ---- keys (desktop) ----------------------------------------------------------
const KEYMAP = { ArrowRight: 'gas', KeyD: 'gas', ArrowUp: 'gas', KeyW: 'gas', ArrowLeft: 'brake', KeyA: 'brake', ArrowDown: 'brake', KeyS: 'brake', Space: 'rocket', ShiftLeft: 'rocket', ShiftRight: 'rocket' };
function _key(e) {
    if (!_run || !_keys || _run.over) return;
    // P or Escape pause. This listener runs in the capture phase, so during a race
    // Escape pauses instead of reaching the arcade's "Escape goes back" (DeskKeys).
    if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.type === 'keydown' && !e.repeat) { if (_paused) _resume(); else _pause(); }
        return;
    }
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    if (_paused) return;
    _keys[k] = e.type === 'keydown';
    if (_keys[k] && _tutor && k !== 'rocket') _sync(true);
}

export function mount(el) {
    unmount();
    if (!document.getElementById('pr-css')) {
        const st = document.createElement('style'); st.id = 'pr-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    _save = _load();
    _si = _save.open - 1;
    _wrap = document.createElement('div');
    _wrap.className = 'pr-wrap';
    const bar = document.querySelector('#scr-sologame .bar');
    _wrap.style.top = `${bar ? Math.round(bar.getBoundingClientRect().bottom) : 0}px`;
    el.appendChild(_wrap);
    _keys = {};
    window.addEventListener('keydown', _key, true); window.addEventListener('keyup', _key, true);
    window.addEventListener('resize', _resize);
    window.addEventListener('blur', _onBlur);
    window.addEventListener('pagehide', _pause);
    document.addEventListener('visibilitychange', _onHide);
    window.__potty = {
        run: () => _run, save: () => _save, paused: () => _paused, input: () => ({ ..._inp }),
        stop: () => { if (_run && !_run.over) { _run.over = 'quit'; _end(); } }, start: si => { _si = si; _start(); }, pause: _pause, resume: _resume,
    };
    _garage();
    if (window.__pottyAutoplay) _start();
}

export function unmount() {
    // Leaving mid-run still banks what was picked up.
    if (_run && !_run.banked && _save) _bank(_run, 'quit');
    _stopRun();
    window.removeEventListener('keydown', _key, true); window.removeEventListener('keyup', _key, true);
    window.removeEventListener('resize', _resize);
    window.removeEventListener('blur', _onBlur);
    window.removeEventListener('pagehide', _pause);
    document.removeEventListener('visibilitychange', _onHide);
    if (_wrap) { _wrap.remove(); _wrap = null; }
    _keys = null; _save = null;
    if (window.__potty) window.__potty = null;
}
