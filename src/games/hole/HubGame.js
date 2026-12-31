// ============================================================
// LITTLE BIG CITY in the SOLO hub (src/arcade/SoloHub.js contract):
//   meta · mount(el) · unmount() · bestText()
//
// One hole, one minute: swallow your way up from hydrants to skyscrapers, and
// don't get eaten by the Crimson Rival. Around the round sits the career
// (Career.js) that gives you a reason to play the next one:
//   City Hall (home)  city, rank, coins, three missions, Play, Daily City, Upgrades, Holes
//   new cities        at Black Hole rank, City Hall offers the next city (Career.moveCity)
//   the round         missions tick off live, coins count up, a twist some rounds
//   results           coins banked, missions done, rank ups, what you can buy now
// Everything is kept on this device: Store key 'holeCareer'; the best size is
// still SoloStats 'hole' (size × 100) for the card and the trophies.
// ============================================================
// Namespaces, not named imports: a phone with an older cached module still boots.
import * as SoloStats from '../../arcade/SoloStats.js';
import * as Store from '../../arcade/Store.js';
import * as Share from '../../arcade/Share.js';
import * as Audio from '../../claw-core/engine/AudioManager.js';
import * as Play from './Play.js';
import * as City from './City.js';
import * as Career from './Career.js';

export const meta = {
    id: 'hole', icon: '🕳️', title: 'Little Big City',
    blurb: 'You are a hole in the street. Drag to move and swallow anything smaller than you: hydrants, cars, buses, shops, whole buildings, even a stadium. Every round earns coins for upgrades, missions rank you up from Pothole to Black Hole and unlock new holes, and the Daily City has a new twist every day. Watch out for the Crimson Rival.',
};

const KEY = 'holeCareer';
const sfx = n => { try { Audio.sfx(n); } catch (e) {} };
const haptic = p => { try { Audio.haptic?.(p); } catch (e) {} };
const fmt = n => Math.floor(n).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = () => { try { return document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

let _wrap = null, _play = null, _save = null, _round = null, _pauseBtn = null, _countTimer = 0;
const career = () => (_save ||= Career.fix(Store.load(KEY, null)));
const keep = () => Store.save(KEY, career());

export function bestText() {
    const b = SoloStats.best('hole'), s = Career.fix(Store.load(KEY, null));
    if (!b && !s.rounds) return '';
    const rank = Career.rankOf(s.done).name, c = Career.cityOf(s);
    const where = c.n ? `${c.name} ${rank}` : rank;
    return b ? `best ${(b / 100).toFixed(1)}× · ${where}` : where;
}

const CSS = `
.hc-wrap{position:fixed;left:0;right:0;bottom:0;z-index:50;background:#dce9df;overflow:hidden;font-family:Nunito,system-ui,sans-serif;color:#18332f;user-select:none;-webkit-user-select:none}
.hc-over{position:absolute;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;justify-content:center;align-items:flex-start;padding:16px 14px calc(18px + env(safe-area-inset-bottom));background:radial-gradient(120% 80% at 50% 0%,rgba(255,255,255,.65),rgba(214,232,221,.92) 60%),repeating-linear-gradient(0deg,transparent 0 62px,rgba(157,176,166,.35) 62px 70px),repeating-linear-gradient(90deg,transparent 0 62px,rgba(157,176,166,.35) 62px 70px);z-index:3}
.hc-card{width:min(420px,100%);margin:auto 0;background:#fff;border-radius:28px;padding:20px 18px 18px;box-shadow:0 26px 70px rgba(38,76,59,.2),0 2px 0 rgba(255,255,255,.8) inset;animation:hc-in .28s cubic-bezier(.2,.9,.3,1.2)}
@keyframes hc-in{from{transform:translateY(14px) scale(.97);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion: reduce){.hc-card{animation:none}}
.hc-top{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.hc-logo{flex:none;width:56px;height:56px;border-radius:50%;background:radial-gradient(circle at 42% 40%,#081014,#132229 70%,#213842);box-shadow:0 0 0 5px var(--rim,#219a70),0 8px 18px rgba(24,51,47,.25);position:relative}
.hc-logo::after{content:"";position:absolute;width:9px;height:9px;border-radius:50%;background:var(--glint,#73e2b7);right:9px;top:15px}
.hc-title{flex:1;min-width:0}
.hc-keys{display:none}
body.desk .hc-keys{display:block}
.hc-title h2{margin:0;font-size:25px;font-weight:900;letter-spacing:-.02em;line-height:1.05}
.hc-title .hc-sub{margin-top:3px;font-size:14px;font-weight:800;color:#5e776f}
.hc-coins{flex:none;display:inline-flex;align-items:center;gap:5px;padding:7px 12px;border-radius:999px;background:#fff6d8;color:#7a5a00;font-weight:900;font-size:16px;box-shadow:inset 0 0 0 2px #f5d77a}
.hc-rank{background:#f3f8f4;border-radius:18px;padding:11px 13px;margin-bottom:12px}
.hc-rank-row{display:flex;justify-content:space-between;align-items:baseline;font-weight:900;font-size:16px}
.hc-rank-row small{font-size:13px;color:#5e776f;font-weight:800}
.hc-bar{height:10px;border-radius:6px;background:#dfe9e2;margin:8px 0 6px;overflow:hidden}
.hc-bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#24a87b,#73e2b7)}
.hc-rank .hc-next{font-size:13px;font-weight:800;color:#5e776f}
.hc-h{margin:4px 2px 8px;font-size:13px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#5e776f}
.hc-mis{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:16px;background:#f7faf7;box-shadow:inset 0 0 0 2px #e4eee7;margin-bottom:7px;font-size:15px;font-weight:800}
.hc-mis .hc-ic{flex:none;width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:#fff;font-size:17px;box-shadow:0 2px 0 #dfe9e2}
.hc-mis .hc-tx{flex:1;min-width:0;line-height:1.25}
.hc-mis .hc-rw{flex:none;font-weight:900;color:#7a5a00;font-size:14px}
.hc-mis.done{background:#e6f7ee;box-shadow:inset 0 0 0 2px #9fdcbf}
.hc-mis.done .hc-ic{background:#24a87b;color:#fff;box-shadow:none}
.hc-go{display:block;width:100%;border:0;border-radius:18px;background:linear-gradient(180deg,#2bb586,#1d926a);color:#fff;font:900 21px Nunito,system-ui,sans-serif;padding:16px;margin:12px 0 10px;box-shadow:0 6px 0 #147553,0 12px 24px rgba(29,146,106,.3);cursor:pointer;letter-spacing:.02em}
.hc-go:active{transform:translateY(4px);box-shadow:0 2px 0 #147553}
.hc-btn{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;border:0;border-radius:16px;background:#f3f8f4;color:#18332f;font:900 16px Nunito,system-ui,sans-serif;padding:10px 14px;box-shadow:0 4px 0 #d3e2d8;cursor:pointer;text-align:left;margin-bottom:9px}
.hc-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #d3e2d8}
.hc-btn .hc-bi{font-size:22px;flex:none}
.hc-btn .hc-bt{flex:1;min-width:0}
.hc-btn .hc-bt small{display:block;font-size:13px;font-weight:800;color:#5e776f;margin-top:1px}
.hc-btn .hc-tag{flex:none;font-size:12px;font-weight:900;padding:4px 8px;border-radius:999px;background:#ffe4a3;color:#7a5a00}
.hc-btn.daily{background:linear-gradient(135deg,#fff6d8,#ffe9b8);box-shadow:0 4px 0 #ecd08a}
.hc-row{display:flex;gap:9px}.hc-row .hc-btn{margin-bottom:0}
.hc-best{text-align:center;margin-top:12px;font-size:13px;font-weight:800;color:#5e776f}
.hc-back{border:0;background:#f3f8f4;color:#18332f;font:900 15px Nunito,system-ui,sans-serif;border-radius:14px;min-height:44px;padding:0 14px;cursor:pointer}
.hc-up{display:flex;align-items:center;gap:11px;padding:12px;border-radius:18px;background:#f7faf7;box-shadow:inset 0 0 0 2px #e4eee7;margin-bottom:9px}
.hc-up .hc-ui{flex:none;width:42px;height:42px;border-radius:14px;display:grid;place-items:center;font-size:23px;background:#fff;box-shadow:0 3px 0 #dfe9e2}
.hc-up .hc-ut{flex:1;min-width:0}
.hc-up .hc-ut b{display:block;font-size:16px}
.hc-up .hc-ut span{display:block;font-size:13px;font-weight:800;color:#5e776f;margin-top:1px}
.hc-pips{display:flex;gap:4px;margin-top:6px}
.hc-pips i{width:16px;height:7px;border-radius:4px;background:#dfe9e2}.hc-pips i.on{background:#24a87b}
.hc-buy{flex:none;min-width:86px;min-height:46px;border:0;border-radius:14px;background:linear-gradient(180deg,#ffd75e,#f5b72c);color:#5a3f00;font:900 15px Nunito,system-ui,sans-serif;box-shadow:0 4px 0 #c98f12;cursor:pointer}
.hc-buy:active{transform:translateY(3px);box-shadow:0 1px 0 #c98f12}
.hc-buy:disabled{background:#eef1ef;color:#8aa098;box-shadow:0 4px 0 #dde5e0;cursor:default}
.hc-buy.max{background:#e6f7ee;color:#157a57;box-shadow:none}
.hc-skins{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.hc-skin{border:0;background:#f7faf7;border-radius:18px;padding:12px 6px 10px;box-shadow:inset 0 0 0 2px #e4eee7;cursor:pointer;font:900 14px Nunito,system-ui,sans-serif;color:#18332f;min-height:44px}
.hc-skin.on{box-shadow:inset 0 0 0 3px #24a87b;background:#e6f7ee}
.hc-skin.locked{cursor:default;color:#8aa098}
.hc-skin .hc-sw{width:54px;height:54px;margin:4px auto 9px;border-radius:50%;position:relative}
.hc-skin.locked .hc-sw{filter:grayscale(1) opacity(.45)}
.hc-skin small{display:block;font-size:12px;font-weight:800;color:#5e776f;margin-top:2px}
.hc-big{text-align:center;font-size:44px;font-weight:900;color:#7a5a00;letter-spacing:-.02em;line-height:1;margin:6px 0 2px}
.hc-big small{font-size:18px}
.hc-line{text-align:center;font-size:15px;font-weight:800;color:#5e776f;margin:6px 0 12px;line-height:1.4}
.hc-line b{color:#18332f}
.hc-banner{display:flex;align-items:center;gap:10px;padding:11px 13px;border-radius:16px;margin-bottom:8px;font-weight:900;font-size:15px;background:#efe9ff;color:#3d2a8a}
.hc-banner.gold{background:#fff1c9;color:#6b4c00}.hc-banner.green{background:#e6f7ee;color:#11603f}
.hc-banner .hc-bi{font-size:22px}
.hc-city{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:-2px 0 10px;padding:8px 12px;border-radius:14px;background:#eef4fb;font-size:14px;font-weight:900;color:#27466b}
.hc-city small{font-size:13px;font-weight:800;color:#5e776f}
.hc-btn.move{background:linear-gradient(135deg,#efe9ff,#dcd2ff);box-shadow:0 4px 0 #b9a8f0;margin-top:9px;margin-bottom:0}
.hc-list{margin:0 0 10px;padding:0;list-style:none}
.hc-list li{display:flex;gap:9px;align-items:flex-start;padding:8px 2px;font-size:15px;font-weight:800;line-height:1.35;border-bottom:1px solid #edf2ee}
.hc-list li:last-child{border-bottom:0}
.hc-list li span{flex:none;font-size:18px}
.hc-lv{display:inline-block;margin-left:6px;font-size:12px;font-weight:900;color:#157a57}
.hc-pause{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:14px;background:rgba(255,255,255,.92);color:#18332f;font:900 17px Nunito,system-ui,sans-serif;z-index:2;box-shadow:0 3px 0 rgba(24,51,47,.15);cursor:pointer}
`;

// ── Screens ─────────────────────────────────────────────────────────────────
function _screen(html, wire) {
    cancelAnimationFrame(_countTimer);
    _wrap.querySelectorAll('.hc-over').forEach(o => o.remove());
    const o = document.createElement('div');
    o.className = 'hc-over';
    o.innerHTML = `<div class="hc-card">${html}</div>`;
    _wrap.appendChild(o);
    wire?.(o);
    return o;
}
const _on = (o, sel, fn) => o.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => { sfx('click'); fn(e, b); }));

function _skinVars(id) {
    const k = City.SKINS[id] || City.SKINS.classic;
    return `--rim:${k.rim};--glint:${k.glint}`;
}
function _header(sub) {
    const s = career();
    return `<div class="hc-top"><div class="hc-logo" style="${_skinVars(s.skin)}"></div>
        <div class="hc-title"><h2>Little Big City</h2><div class="hc-sub">${esc(sub)}</div></div>
        <div class="hc-coins" aria-label="${fmt(s.coins)} coins">🪙 ${fmt(s.coins)}</div></div>`;
}
function _cityRow() {
    const c = Career.cityOf(career());
    return `<div class="hc-city"><span>${c.icon} ${esc(c.name)}</span><small>${c.n ? `coins ×${c.mul.toFixed(1)} · grow +${Math.round((c.growth - 1) * 100)}%` : 'your first city'}</small></div>`;
}
function _rankBox() {
    const s = career(), r = Career.rankOf(s.done);
    const nextSkin = r.next ? City.SKINS[r.next.skin] : null, nc = Career.nextCity(s);
    const fresh = r.next && !Career.skinUnlocked(s, r.next.skin);
    return `<div class="hc-rank"><div class="hc-rank-row"><span>${esc(r.name)}</span><small>${s.done} mission${s.done === 1 ? '' : 's'} done</small></div>
        <div class="hc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${r.need || 1}" aria-valuenow="${r.next ? r.into : 1}"><i style="width:${r.next ? Math.round((r.into / r.need) * 100) : 100}%"></i></div>
        <div class="hc-next">${r.next ? `${r.need - r.into} more to ${esc(r.next.name)}${fresh ? `, which unlocks the ${esc(nextSkin.name)} hole` : ''}` : `Top rank: ${esc(nc.name)} is open`}</div>
        ${Career.canMove(s) ? `<button class="hc-btn move" type="button" data-act="move"><span class="hc-bi">${nc.icon}</span><span class="hc-bt">Move to ${esc(nc.name)}<small>coins ×${nc.mul.toFixed(1)} · grow ${Math.round((nc.growth - 1) * 100)}% faster</small></span></button>` : ''}</div>`;
}
function _missionRows(rows) {
    return rows.map(x => `<div class="hc-mis${x.done ? ' done' : ''}"><span class="hc-ic">${x.done ? '✓' : Career.icon(x.m)}</span>
        <span class="hc-tx">${esc(Career.label(x.m))}</span><span class="hc-rw">+${fmt(x.m.reward)}</span></div>`).join('');
}
const _affordable = () => { const s = career(); return Career.UPGRADES.filter(u => { const p = Career.price(s, u.id); return p != null && p <= s.coins; }); };
const _bestLine = () => { const b = SoloStats.best('hole'); return b ? `Best: ${(b / 100).toFixed(1)}×` : ''; };

function _home() {
    const s = career(), d = _daily(), M = City.MODS[d.mod];
    const playedToday = s.daily.day === d.day && s.daily.runs > 0;
    const streak = s.dailyLast === d.day || s.dailyLast === d.yesterday ? s.dailyStreak : 0;
    const can = _affordable().length;
    _screen(`${_header('City Hall')}${_cityRow()}${_rankBox()}
        <div class="hc-h">Missions · do them in any round</div>${_missionRows(s.missions.map(m => ({ m, done: false })))}
        <button class="hc-go" type="button">▶ Play</button>
        <button class="hc-btn daily" type="button" data-act="daily"><span class="hc-bi">📅</span><span class="hc-bt">Daily City<small>${M.icon} ${esc(M.name)} · ${streak ? `🔥 ${streak}-day streak` : 'start a streak'}${playedToday ? ` · best 🪙 ${fmt(s.daily.best)}` : ''}</small></span>${playedToday ? '' : '<span class="hc-tag">×2 coins</span>'}</button>
        <div class="hc-row"><button class="hc-btn" type="button" data-act="up"><span class="hc-bi">⬆️</span><span class="hc-bt">Upgrades${can ? `<small>${can} ready to buy</small>` : ''}</span></button>
        <button class="hc-btn" type="button" data-act="skins"><span class="hc-bi">🎨</span><span class="hc-bt">Holes</span></button></div>
        ${s.rounds ? `<div class="hc-best">${_bestLine() ? `${_bestLine()} · ` : ''}best haul 🪙 ${fmt(s.bestCoins)} · ${s.rounds} round${s.rounds === 1 ? '' : 's'}</div>` : '<div class="hc-best">Drag anywhere to steer. Swallow anything smaller than you.</div>'}
        <div class="hc-best hc-keys">On a keyboard: WASD or the arrow keys to steer, Esc or P to pause.</div>`,
    o => {
        o.querySelector('.hc-go').addEventListener('click', () => { sfx('click'); _start(); });
        _on(o, '[data-act="daily"]', () => _start({ daily: true }));
        _on(o, '[data-act="up"]', () => _upgrades());
        _on(o, '[data-act="skins"]', () => _skins());
        _on(o, '[data-act="move"]', () => _moveCity());
    });
}

function _moveCity() {
    const s = career();
    if (!Career.canMove(s)) { _home(); return; }
    const here = Career.cityOf(s), nc = Career.nextCity(s);
    _screen(`${_header('A new city')}
        <div class="hc-big" style="font-size:40px">${nc.icon}</div>
        <div class="hc-line" style="margin-bottom:8px"><b>${esc(nc.name)}</b></div>
        <ul class="hc-list">
            <li><span>🪙</span>Coins ×${nc.mul.toFixed(1)} for good (×${here.mul.toFixed(1)} now)</li>
            <li><span>📏</span>Your hole grows ${Math.round((nc.growth - 1) * 100)}% faster${here.n ? ` (${Math.round((here.growth - 1) * 100)}% now)` : ''}</li>
            <li><span>🏰</span>More landmarks, and malls, castles and airports to grow even bigger</li>
            <li><span>😈</span>A bigger Rival that grows faster, and harder missions</li>
            <li><span>🎨</span>You keep every hole you've unlocked, your best size and your Daily City streak</li>
            <li><span>↺</span>You start over at Pothole: coins (🪙 ${fmt(s.coins)} now), upgrades and missions</li>
        </ul>
        <button class="hc-go" type="button" data-act="go">${nc.icon} Move to ${esc(nc.name)}</button>
        <button class="hc-back" type="button" data-act="back">‹ Stay in ${esc(here.name)}</button>`,
    o => {
        _on(o, '[data-act="go"]', () => { if (Career.moveCity(career())) { keep(); sfx('mg_win'); haptic([30, 40, 30]); } _home(); });
        _on(o, '[data-act="back"]', () => _home());
    });
}

function _upgrades() {
    const s = career();
    _screen(`${_header('Upgrades')}
        ${Career.UPGRADES.map(u => {
            const l = Career.level(s, u.id), p = Career.price(s, u.id);
            const pips = Array.from({ length: Career.MAX_LEVEL }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
            const next = p == null ? 'Maxed out' : `Next: ${Career.lineAt(u.id, l + 1)}`;
            const lv = l > Career.MAX_LEVEL ? `<span class="hc-lv">Lv ${l}</span>` : '';
            return `<div class="hc-up"><span class="hc-ui">${u.icon}</span><span class="hc-ut"><b>${esc(u.name)}${lv}</b><span>${l ? `${esc(Career.lineAt(u.id, l))} · ` : ''}${esc(next)}</span><span class="hc-pips" aria-label="level ${l}">${pips}</span></span>
                ${p == null ? '<button class="hc-buy max" type="button" disabled>MAX</button>' : `<button class="hc-buy" type="button" data-up="${u.id}" ${s.coins < p ? 'disabled' : ''}>🪙 ${fmt(p)}</button>`}</div>`;
        }).join('')}
        <div class="hc-best" style="margin:4px 0 12px">Past level 5 each level costs more and does half as much, until it's maxed out. Upgrades last until you move to a new city.</div>
        <button class="hc-back" type="button" data-act="back">‹ City Hall</button>`,
    o => {
        _on(o, '[data-up]', (e, b) => { if (Career.buy(career(), b.dataset.up)) { keep(); sfx('coin_gain'); haptic([15]); } _upgrades(); });
        _on(o, '[data-act="back"]', () => _home());
    });
}

function _skins() {
    const s = career();
    _screen(`${_header('Holes')}
        <div class="hc-skins">${Career.RANKS.map(r => {
            const k = City.SKINS[r.skin], open = Career.skinUnlocked(s, r.skin), on = s.skin === r.skin;
            const bg = `radial-gradient(circle at 42% 40%,${k.core[0]},${k.core[1]} 70%,${k.core[2]})`;
            const ring = `0 0 0 5px ${k.rim}${k.stripes ? `,0 0 0 8px ${k.stripes}` : ''}${k.glow ? `,0 0 18px 6px ${k.glow}` : ''}`;
            return `<button class="hc-skin${on ? ' on' : ''}${open ? '' : ' locked'}" type="button" data-skin="${r.skin}" ${open ? '' : 'aria-disabled="true"'}>
                <div class="hc-sw" style="background:${bg};box-shadow:${ring}"></div>${esc(k.name)}<small>${on ? '✓ Wearing' : open ? 'Tap to wear' : `🔒 ${esc(r.name)}`}</small></button>`;
        }).join('')}</div>
        <div class="hc-best" style="margin:12px 0">Finish missions to rank up. Each rank unlocks a hole.</div>
        <button class="hc-back" type="button" data-act="back">‹ City Hall</button>`,
    o => {
        _on(o, '[data-skin]', (e, b) => { const id = b.dataset.skin; if (!Career.skinUnlocked(career(), id)) { haptic([10]); return; } career().skin = id; keep(); _skins(); });
        _on(o, '[data-act="back"]', () => _home());
    });
}

function _results(res, r) {
    const s = career(), size = r.sizes[0], eaten = r.scores[0];
    const total = res.roundCoins + res.missionCoins;
    const ups = _affordable();
    const banners = [];
    if (res.rankUp) banners.push(`<div class="hc-banner"><span class="hc-bi">🏅</span>Rank up: ${esc(res.rankUp.name)}! ${res.newSkin ? `The ${esc(City.SKINS[res.rankUp.skin].name)} hole is yours.` : ''}</div>`);
    if (res.canMove) { const nc = Career.nextCity(s); banners.push(`<div class="hc-banner"><span class="hc-bi">${nc.icon}</span>${esc(nc.name)} is open. Move there from City Hall.</div>`); }
    if (res.newBestSize && s.rounds > 1) banners.push(`<div class="hc-banner green"><span class="hc-bi">📏</span>Your biggest hole yet: ${res.peak.toFixed(1)}×</div>`);
    if (res.dailyFirst) banners.push(`<div class="hc-banner gold"><span class="hc-bi">📅</span>First Daily City run today: coins doubled${res.streakUp ? ` · 🔥 ${res.streak}-day streak` : ''}</div>`);
    if (res.landmarks.length) banners.push(`<div class="hc-banner green"><span class="hc-bi">${res.landmarks.map(k => City.landmarkInfo(k)?.icon || '🏟️').join('')}</span>You swallowed ${res.landmarks.length === 1 ? 'a landmark' : `${res.landmarks.length} landmarks`}!</div>`);
    const missionHtml = res.doneMissions.length
        ? `<div class="hc-h">Missions done</div>${_missionRows(res.doneMissions.map(m => ({ m, done: true })))}`
        : `<div class="hc-h">Missions</div>${_missionRows(s.missions.map(m => ({ m, done: false })))}`;
    _screen(`${_header(res.newBest ? 'Biggest haul yet!' : "Time's up!")}
        <div class="hc-big"><span>+${calm() ? fmt(total) : 0}</span> <small>🪙</small></div>
        <div class="hc-line">You grew to <b>${size.toFixed(1)}×</b> and swallowed <b>${fmt(eaten)}</b> thing${eaten === 1 ? '' : 's'}.<br>${_bestLine()}${res.missionCoins ? ` · round 🪙 ${fmt(res.roundCoins)} + missions 🪙 ${fmt(res.missionCoins)}` : ''}</div>
        ${banners.join('')}${missionHtml}
        <button class="hc-go" type="button">▶ Play again</button>
        <div class="hc-row"><button class="hc-btn" type="button" data-act="home"><span class="hc-bi">🏛️</span><span class="hc-bt">City Hall</span></button>
        <button class="hc-btn" type="button" data-act="up"><span class="hc-bi">⬆️</span><span class="hc-bt">Upgrades${ups.length ? `<small>${esc(ups[0].name)} is ready</small>` : ''}</span></button></div>`,
    o => {
        Share.result(o.querySelector('.hc-row').parentNode, { ...meta, big: `A ${size.toFixed(1)}× hole swallowed ${fmt(eaten)}` });
        o.querySelector('.hc-go').addEventListener('click', () => { sfx('click'); _start({ daily: res.daily }); });
        _on(o, '[data-act="home"]', () => _home());
        _on(o, '[data-act="up"]', () => _upgrades());
        const big = o.querySelector('.hc-big span');
        const show = v => { big.textContent = `+${fmt(v)}`; };
        if (calm() || total <= 0) { show(total); return; }
        const t0 = performance.now(), dur = 900;
        const step = () => {
            if (!big.isConnected) return;
            const k = Math.min(1, (performance.now() - t0) / dur);
            show(total * (1 - Math.pow(1 - k, 3)));
            if (k < 1) _countTimer = requestAnimationFrame(step); else sfx('coin_gain');
        };
        _countTimer = requestAnimationFrame(step);
    });
}

function _pausePanel() {
    if (!_play || _play.over()) return;
    _play.pause(true);
    _screen(`${_header('Paused')}
        <button class="hc-go" type="button">▶ Resume</button>
        <div class="hc-row"><button class="hc-btn" type="button" data-act="restart"><span class="hc-bi">↻</span><span class="hc-bt">Restart</span></button>
        <button class="hc-btn" type="button" data-act="quit"><span class="hc-bi">🏛️</span><span class="hc-bt">City Hall<small>this round won't count</small></span></button></div>
        <div class="hc-best">Sound and haptics are in the arcade's ⚙️ settings.</div>`,
    o => {
        o.querySelector('.hc-go').addEventListener('click', () => { sfx('click'); o.remove(); _play?.pause(false); });
        _on(o, '[data-act="restart"]', () => _start({ daily: _round?.daily }));
        _on(o, '[data-act="quit"]', () => { _stop(); _home(); });
    });
}
// On a computer, Escape or P pauses a round (and resumes from the pause panel).
// Capture phase, so mid-round Escape doesn't reach the arcade's "Escape goes back" (DeskKeys).
const _onKey = e => {
    if (e.key !== 'Escape' && e.code !== 'KeyP') return;
    if (!_play || _play.over() || !_round) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    const go = _wrap?.querySelector('.hc-over .hc-go');
    if (_play.paused() && go) go.click(); else if (!_play.paused()) _pausePanel();
};
const _onHide = e => { if ((document.hidden || e?.type === 'pagehide') && _play && !_play.paused()) _pausePanel(); };

// ── A round ─────────────────────────────────────────────────────────────────
function _daily() {
    const now = new Date(), y = new Date(now); y.setDate(y.getDate() - 1);
    const d = Career.dailyOf(SoloStats.today(now), SoloStats.hash);
    return { ...d, yesterday: SoloStats.today(y) };
}

function _stop() {
    if (_play) { _play.destroy(); _play = null; }
    if (_pauseBtn) { _pauseBtn.remove(); _pauseBtn = null; }
    _round = null;
    if (window.__holePlay) window.__holePlay = null;
}

function _start({ daily = false } = {}) {
    _stop();
    cancelAnimationFrame(_countTimer);
    _wrap.querySelectorAll('.hc-over').forEach(o => o.remove());
    const s = career(), e = Career.effects(s), skin = City.SKINS[s.skin] || City.SKINS.classic, here = Career.cityOf(s);
    const day = daily ? _daily() : null;
    const mod = day ? day.mod : Career.rollMod(s);
    const M = mod ? City.MODS[mod] : null;
    const tr = Career.tracker(s.missions, 0, here.mul);
    const landmarks = [];
    _round = { daily, tr };
    const done = m => { sfx('star_fly'); haptic([20, 30, 20]); _play?.toast(`✓ ${Career.label(m)}  +${fmt(m.reward)} 🪙`, 2.2); };
    _play = Play.createPlay(_wrap, {
        seed: day ? day.seed : (Math.random() * 1e9) | 0,
        mods: mod ? { [mod]: true } : {}, city: s.city, maxR: City.BIG_R, growth: here.growth,
        players: [{ name: 'YOU', color: skin.rim, glint: skin.glint, skin: s.skin, startSize: e.startSize, speed: e.speed, reach: e.reach,
            bot: !!window.__holeAutoplay, skill: 0.9 }],   // __holeAutoplay: the card clip
        seconds: e.seconds, sfx, haptic,
        intro: M ? `${M.icon} ${day ? 'Daily City: ' : ''}${M.name}! ${M.blurb}` : null,
        coins: () => tr.coins, coinsInset: 50,
        lines: () => tr.rows(),
        onEvent: (ev, w) => {
            if (ev.type === 'gulp' && ev.landmark && ev.p === 0) { landmarks.push(ev.kind); haptic([40, 30, 60]); }
            tr.event(ev, w).forEach(done);
        },
        onTick: w => tr.tick(w).forEach(done),
        onEnd: r => {
            const size = r.sizes[0], peak = Math.max(size, r.best[0]);
            const record = SoloStats.record('hole', Math.round(peak * 100));
            const hadSkin = id => Career.skinUnlocked(s, id);
            const before = Career.RANKS.map(k => hadSkin(k.skin));
            const res = Career.bank(s, tr, { daily: day ? { day: day.day, yesterday: day.yesterday } : null, size, peak });
            res.peak = peak;
            res.newSkin = !!res.rankUp && !before[Career.RANKS.indexOf(res.rankUp)];
            landmarks.forEach(k => { s.landmarks[k] = (s.landmarks[k] || 0) + 1; });
            keep();
            sfx(record || res.newBest || res.rankUp ? 'mg_win' : 'bell');
            try { SoloStats.won(); } catch (e) {}
            if (_pauseBtn) { _pauseBtn.remove(); _pauseBtn = null; }
            _results({ ...res, landmarks, daily }, r);
        },
    });
    _pauseBtn = document.createElement('button');
    _pauseBtn.className = 'hc-pause'; _pauseBtn.type = 'button'; _pauseBtn.setAttribute('aria-label', 'Pause'); _pauseBtn.textContent = 'II';
    _pauseBtn.addEventListener('click', () => { sfx('click'); _pausePanel(); });
    _wrap.appendChild(_pauseBtn);
    window.__holePlay = _play;   // qa/hole.js reads it
}

export function mount(el) {
    unmount();
    if (!document.getElementById('hc-css')) {
        const st = document.createElement('style'); st.id = 'hc-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    _save = null;   // read it fresh: another tab may have changed it
    _wrap = document.createElement('div');
    _wrap.className = 'hc-wrap';
    const bar = document.querySelector('#scr-sologame .bar');
    _wrap.style.top = `${bar ? Math.round(bar.getBoundingClientRect().bottom) : 0}px`;
    el.appendChild(_wrap);
    document.addEventListener('visibilitychange', _onHide);
    window.addEventListener('pagehide', _onHide);
    window.addEventListener('keydown', _onKey, true);
    _home();
}

export function unmount() {
    cancelAnimationFrame(_countTimer);
    document.removeEventListener('visibilitychange', _onHide);
    window.removeEventListener('pagehide', _onHide);
    window.removeEventListener('keydown', _onKey, true);
    _stop();
    if (_wrap) { _wrap.remove(); _wrap = null; }
}

/** QA hooks: the career save, and a way to start over. */
export const _debug = { career, keep, reset() { _save = Career.fresh(); keep(); } };
