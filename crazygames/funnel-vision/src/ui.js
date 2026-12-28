// ============================================================
// FUNNEL VISION: everything drawn as page elements, over the canvas.
// Text goes in through textContent only.
// ============================================================
import { REGIONS, TRUCKS, UPGRADES, rankOf, upgradeCost } from './data.js';
import { LOGO } from './logo.js';
import { isOpen, missionsOf, progress } from './career.js';

const NS = 'http://www.w3.org/2000/svg';
const PATHS = {
    engine: 'M4 9h3l2-3h6l2 3h3v7h-3l-2 3H9l-2-3H4zM10 9v7M14 9v7', tires: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v6M12 15v6M3 12h6M15 12h6',
    armor: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5', camera: 'M3 7h11v11H3zM14 11l7-4v11l-7-4M6.5 10.5h3',
    uplink: 'M4 13a8 8 0 0 0 8 8M4 13l8 8 M8 17l6-6M14 11a1.5 1.5 0 1 0 0-.1M14 4a7 7 0 0 1 7 7M14 7.5a3.5 3.5 0 0 1 3.5 3.5', probe: 'M7 9h10l1.5 9h-13zM12 9V4M9 4h6M6.3 13.5h11.4M8 21l-1-3M16 21l1-3',
    pause: 'M8 5v14M16 5v14', gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
    star: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', truck: 'M2 7h11v9H2zM13 10h4l4 3v3h-8M6 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
};
export const icon = n => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[n]); s.append(p); return s; };
export function h(tag, props, ...kids) {
    const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
    for (const k in props || {}) { const v = props[k]; if (v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : String(c));
    return e;
}
export const cash = n => { n = Math.round(n); return '$' + (n >= 1e7 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e5 ? Math.floor(n / 1e3) + 'K' : n.toLocaleString('en-US')); };
const mk = parts => parts.map(p => typeof p === 'string' ? p : h(p[0], null, p[1])); // [['em','closer'], ' pays more']

const logo = () => { // the lettering twice: a dark red side under a painted face
    const v = document.createElementNS(NS, 'svg'); v.setAttribute('viewBox', `-4 -4 ${LOGO.w + 22} ${LOGO.h + 26}`);
    for (const [x, y, c] of [[12, 16, 'side'], [8, 11, 'side'], [4, 5, 'side'], [0, 0, 'face']]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', LOGO.d); p.setAttribute('fill-rule', 'evenodd'); p.setAttribute('transform', `translate(${x} ${y})`); p.setAttribute('class', c); v.append(p); }
    return v;
};
export function createUI(root, on) {
    let hud = null, scr = null, tab = 'up', shoutT = 0, last = {};
    const clear = () => { if (scr) { scr.remove(); scr = null; } };
    const show = (el, focus) => { clear(); scr = el; root.append(el); if (focus) { const f = el.querySelector(focus); if (f) f.focus({ preventScroll: true }); } return el; };

    // ---- the chase
    function chase(o) {
        clear(); if (hud) hud.el.remove(); last = {};
        const e = { hp: h('i'), life: h('i'), held: h('div.big', { id: 'held' }), mult: h('span.big', { id: 'mult' }), bank: h('div.n.big'), feed: h('div', { id: 'feed', 'aria-live': 'polite' }), say: h('div.hide', { id: 'say', role: 'status' }), shout: h('div.big.hide', { id: 'shout' }), ring: h('div.hide', { id: 'ring' }), ringt: h('div.hide', { id: 'ringt' }, 'UPLOADING'), stick: h('div.hide', { id: 'stick' }, h('i')), pn: h('b'), title: null };
        e.probe = h('button', { id: 'probe', 'aria-label': 'Drop a probe', onpointerdown: ev => { ev.preventDefault(); ev.stopPropagation(); on.probe(true); }, onpointerup: () => on.probe(false), onpointercancel: () => on.probe(false), onpointerleave: () => on.probe(false) }, icon('probe'), e.pn, o.touch ? null : h('kbd', null, 'SPACE'));
        e.el = h('div', { id: 'hud' },
            h('div.tl', null, h('button.sq', { 'aria-label': 'Pause', onclick: on.pause }, icon('pause')), h('div.meter', null, h('div.lab', null, h('span', null, 'TRUCK')), h('div.bar', null, e.hp))),
            h('div.life', null, h('div.bar', { title: 'Storm' }, e.life), h('small', { style: 'font-size:max(11px,.78rem);text-shadow:0 1px 3px #000' }, 'STORM')),
            h('div.tr', null, e.bank, h('small', null, 'UPLOADED')), h('div.mid', null, e.held, e.mult), e.feed, e.say, e.shout, e.probe);
        root.append(e.el, e.ring, e.ringt, e.stick); hud = e;
        const rm = e.el.remove.bind(e.el); e.el.remove = () => { rm(); e.ring.remove(); e.ringt.remove(); e.stick.remove(); if (e.title) e.title.remove(); };
        if (o.title) { e.title = h('div', { id: 'title', role: 'img', 'aria-label': 'Funnel Vision' }, logo()); root.append(e.title); }
        return e;
    }
    const put = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } };
    function update(run, p) {
        const e = hud; if (!e) return;
        put('hp', Math.ceil(run.hp / run.st.hp * 100), v => { e.hp.style.transform = `scaleX(${v / 100})`; e.hp.style.background = v < 35 ? 'var(--bad)' : v < 65 ? 'var(--gold)' : 'var(--up)'; });
        put('life', Math.ceil(run.life / run.region.life * 200), v => { e.life.style.transform = `scaleX(${v / 200})`; });
        put('bank', Math.round(run.stats.banked), v => { e.bank.textContent = cash(v); });
        put('held', Math.floor(run.held), v => { e.held.textContent = v > 0 ? cash(v) : ''; });
        put('mult', run.band < 0 || run.phase !== 'chase' ? '' : `x${[1, 2, 4, 8][run.band]}${run.streak > 1.05 ? `  STREAK ${run.streak.toFixed(1)}` : ''}`, v => { e.mult.textContent = v; e.mult.className = 'big b' + run.band + (v ? '' : ' hide'); });
        put('pn', run.probesLeft, v => { e.pn.textContent = v; e.probe.classList.toggle('none', v < 1); });
        const up = run.up > 0.02 && run.phase === 'chase';
        put('up', up, v => { e.ring.classList.toggle('hide', !v); e.ringt.classList.toggle('hide', !v); });
        if (up) { const x = p.x * 100 + '%', y = p.y * 100 + '%'; for (const q of [e.ring, e.ringt]) { q.style.left = x; q.style.top = y; } e.ring.style.setProperty('--k', run.up.toFixed(3)); }
        if (shoutT && performance.now() > shoutT) { shoutT = 0; e.shout.classList.add('hide'); }
    }
    const pop = () => { if (hud && hud.held.animate) hud.held.animate([{ transform: 'scale(1.28)' }, { transform: 'scale(1)' }], 180); };
    const feed = (t, amt) => { if (!hud) return; const d = h('div', null, amt ? h('b', null, '+' + cash(amt) + ' ') : null, t); hud.feed.prepend(d); while (hud.feed.children.length > 4) hud.feed.lastChild.remove(); setTimeout(() => d.remove(), 2300); };
    const say = parts => { if (!hud) return; const k = parts ? JSON.stringify(parts) : ''; if (last.say === k) return; last.say = k; hud.say.classList.toggle('hide', !parts); if (parts) hud.say.replaceChildren(...mk(parts)); };
    const shout = (t, color, sub, ms = 1300) => { if (!hud) return; const s = hud.shout; s.replaceChildren(t, sub ? h('small', null, sub) : ''); s.style.color = color; s.className = 'big'; void s.offsetWidth; s.classList.add('pop'); shoutT = performance.now() + ms; };
    const stick = (s, max) => { if (!hud) return; hud.stick.classList.toggle('hide', !s); if (s) { hud.stick.style.left = s.x0 + 'px'; hud.stick.style.top = s.y0 + 'px'; hud.stick.firstChild.style.transform = `translate(${s.dx * max}px, ${s.dy * max}px)`; } };
    const untitle = () => { if (hud && hud.title) { const t = hud.title; hud.title = null; t.style.opacity = 0; setTimeout(() => t.remove(), 600); } };
    const endHud = () => { if (hud) { hud.el.remove(); hud = null; } };

    // ---- the garage
    function garage(sv, o) {
        endHud(); const rank = rankOf(sv.done), reg = REGIONS.find(r => r.id === o.region), open = isOpen(sv, reg), ms = missionsOf(sv);
        const canUp = UPGRADES.some(u => sv.cash >= upgradeCost(u.id, sv.lv[u.id])), canTr = TRUCKS.some(t => !sv.own.includes(t.id) && sv.cash >= t.cost);
        const list = h('div.list');
        if (tab === 'up') for (const u of UPGRADES) { const l = sv.lv[u.id], c = upgradeCost(u.id, l), can = sv.cash >= c; list.append(h('button.row', { disabled: !can, 'data-id': u.id, onclick: () => on.buy(u.id) }, h('span.ic', null, icon(u.icon)), h('span', null, u.name, h('small', null, u.what), h('span.pips', { 'aria-label': `Level ${l} of ${u.max}` }, Array.from({ length: u.max }, (_, i) => h('i' + (i < l ? '.on' : ''))))), h('span.cost', null, l >= u.max ? 'MAX' : cash(c)))); }
        if (tab === 'tr') for (const t of TRUCKS) { const own = sv.own.includes(t.id), sel = sv.truck === t.id, can = own || sv.cash >= t.cost; list.append(h('button.row' + (sel ? '.sel' : ''), { disabled: !can, onclick: () => on.truck(t.id), onpointerenter: () => on.peek(t.id), onpointerleave: () => on.peek(null) }, h('span.ic', null, icon('truck')), h('span', null, t.name, h('small', null, t.note)), h('span.cost' + (own ? '.no' : ''), null, sel ? 'DRIVING' : own ? 'DRIVE' : cash(t.cost)))); }
        if (tab === 'mi') {
            for (const m of ms) { const have = m.best ? 0 : m.have; list.append(h('div.row', null, h('span.ic', null, icon('star')), h('span', null, m.text, h('small', null, `Pays ${cash(m.pay)}` + (!m.best && m.n > 1 ? `, ${Math.floor(have)} of ${m.n} so far` : '')), !m.best && m.n > 1 ? h('span.bar', { style: 'display:block' }, h('i', { style: `transform:scaleX(${Math.min(1, have / m.n)});background:var(--gold)` })) : null), h('button.swap', { disabled: sv.cash < m.pay, onclick: () => on.swap(m.i) }, 'Swap', h('br'), cash(m.pay)))); }
            const nx = REGIONS.find(r => r.rank > rank); list.append(h('p', { style: 'color:var(--dim);font-size:.95rem;padding:.3rem .2rem' }, nx ? `Missions raise your rank. ${nx.name} opens at rank ${nx.rank}.` : 'Every region is open.'));
        }
        const T = (id, n, dot) => h('button' + (dot ? '.dot' : ''), { role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; on.click(); garage(sv, o); } }, n);
        const el = h('div.scr', { id: 'gar' },
            h('div.top', null, h('span.cash.big', null, cash(sv.cash)), h('span.rank', null, `Rank ${rank}`), h('span.sp'), h('button.sq', { 'aria-label': 'Settings', onclick: on.settings }, icon('gear'))),
            h('div.side.card', null, h('div.tabs', { role: 'tablist' }, T('up', 'Upgrades', canUp), T('tr', 'Trucks', canTr), T('mi', 'Missions')), list),
            h('div.foot', null,
                h('div.reg', null, h('button', { 'aria-label': 'Previous region', onclick: () => on.region(-1) }, icon('left')), h('div', null, h('b.big', null, reg.name), h('small', null, open ? (sv.best[reg.id] ? `Best ${cash(sv.best[reg.id])}` : reg.blurb) : `Opens at rank ${reg.rank}`)), h('button', { 'aria-label': 'Next region', onclick: () => on.region(1) }, icon('right'))),
                h('button.go.big', { id: 'go', disabled: !open, style: open ? '' : 'opacity:.45', onclick: () => on.go() }, open ? 'CHASE' : 'LOCKED'),
                h('button.alt', { onclick: on.daily }, h('div', null, 'Daily storm'), h('small', { style: 'color:var(--gold);font-size:max(11px,.8rem)' }, o.dailyDone ? `Today's best ${cash(sv.daily.best)}` : sv.daily.streak > 1 ? `Keep your ${sv.daily.streak} day streak` : 'Bonus cash'))));
        const top = scr && scr.id === 'gar' ? scr.querySelector('.list').scrollTop : 0; show(el); list.scrollTop = top;
    }

    // ---- after a chase
    function result(run, r, o) {
        endHud(); const S = run.stats, won = run.end === 'survived', f = [];
        if (S.maxBank > 1) f.push(`Best upload ${cash(S.maxBank)}`); if (S.probes) f.push(`${S.probes} probe ${S.probes > 1 ? 'hits' : 'hit'}`); if (S.cows) f.push(`${S.cows} flying ${S.cows > 1 ? 'cows' : 'cow'}`); if (S.air) f.push(`Thrown ${Math.round(S.air)} m`); if (S.t8 >= 1) f.push(`${Math.round(S.t8)} s in x8`);
        const sum = h('div.sum.big', null, '$0');
        show(h('div.scr', { id: 'res' }, h('div.card', null, h('h2.big', null, won ? 'YOU OUTLASTED IT' : run.end === 'tossed' ? 'IT TOOK YOUR TRUCK' : 'TRUCK WRECKED'), sum, r.best ? h('div', { style: 'color:var(--gold)' }, o.daily ? "Today's best" : 'New best here') : null, h('div.facts', null, f.map(x => h('span', null, x))),
            r.daily ? h('div.done', null, h('span', null, `Daily storm, day ${r.daily.streak} in a row`), h('b', null, '+' + cash(r.daily.bonus))) : null, r.missions.map(m => h('div.done', null, h('span', null, '✓ ' + m.text), h('b', null, '+' + cash(m.pay)))), r.rankUp ? h('div.done.rk', null, h('span', null, `Rank ${r.rankUp}` + (r.opened.length ? `: ${r.opened.map(x => x.name).join(' and ')} is open` : ''))) : null,
            h('div.btns', null, h('button.alt', { onclick: on.garage }, 'Garage'), h('button.go.big', { id: 'again', onclick: on.again }, 'CHASE AGAIN')))));
        const t0 = performance.now(), run_ = () => { const k = Math.min(1, (performance.now() - t0) / 900); sum.textContent = '+' + cash(r.earned * (1 - (1 - k) ** 3)); if (k < 1 && sum.isConnected) requestAnimationFrame(run_); }; run_();
    }

    // ---- pause and settings
    function pause(sv, o) {
        const s = sv.set, tog = (k, n) => h('div.opt', null, h('span', null, n), h('button.alt.tog', { 'aria-pressed': String(!!s[k]), onclick: () => { on.set(k, !s[k]); pause(sv, o); } }, s[k] ? 'On' : 'Off')), vol = (k, n) => h('label.opt', null, n, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[k], oninput: e => on.set(k, +e.target.value) }));
        const B = (n, f, c = 'button.alt') => h(c, { onclick: f }, n);
        show(h('div.scr', { id: 'pau' }, h('div.card', null, h('h2.big', null, o.settings ? 'SETTINGS' : 'PAUSED'),
            !o.settings && [B('RESUME', on.resume, 'button.go.big'), B('Restart', on.again), B('Settings', () => pause(sv, { settings: true, back: true })), B('Quit to garage', on.quit)],
            o.settings && [vol('music', 'Music'), vol('sfx', 'Sounds'), 'vibrate' in navigator && tog('haptics', 'Vibration'), tog('calm', 'Less motion'), tog('low', 'Simple graphics'), B('Erase my progress', e => { const b = e.currentTarget; if (b.dataset.sure) on.erase(); else { b.dataset.sure = 1; b.textContent = 'Tap again to erase everything'; b.style.color = 'var(--bad)'; } }), B('Done', () => o.back ? pause(sv, {}) : on.closeSettings(), 'button.go.big')])), o.settings ? null : '.go');
    }
    function daily(d, sv, done) {
        show(h('div.scr', { id: 'pau' }, h('div.card', { style: 'text-align:center' }, h('h2.big', null, 'DAILY STORM'), h('p', null, h('b', { style: 'color:var(--gold)' }, d.region.name)), h('p', null, h('b', null, d.twist.name + '. '), d.twist.what), h('p', { style: 'color:var(--dim)' }, done ? `Today's best is ${cash(sv.daily.best)}. Go again to beat it.` : `A new storm every day. The first run pays a bonus, bigger each day in a row${sv.daily.streak ? ` (${sv.daily.streak} so far)` : ''}.`), h('button.go.big', { onclick: on.goDaily }, 'CHASE'), h('button.alt', { onclick: on.garage }, 'Back'))), '.go');
    }
    const note = (title, text, btn, f) => show(h('div.scr', { id: 'pau' }, h('div.card', { style: 'text-align:center' }, h('h2.big', null, title), h('p', null, text), btn && h('button.go.big', { onclick: f }, btn))), '.go');
    return { chase, update, pop, feed, say, shout, stick, untitle, endHud, garage, result, pause, daily, note, clear, setTab: t => { tab = t; }, get screen() { return scr && scr.id; } };
}
