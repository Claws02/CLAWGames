// Snarlwood, played by the test player (qa/bot.mjs).   snarlwood:fight · snarlwood:snarl · snarlwood:grow · snarlwood:lull · snarlwood:face
const HUD = '#hud .menu,#hud .goal,#hud .way,#hud .note,#hud .banner,#hud .coach,#hud .foe,#hud .you,#hud .side,#hud .win,#hud .corner{visibility:hidden!important}#hud .pad{visibility:hidden!important}';
export default {
    url: '?qa&picture=high', secs: 18,
    async setup(c) {
        await c.wait(() => window.__game?.state === 'title' || window.__errors?.length); await c.css(HUD); await c.page.touchscreen.tap(270, 120);
        if (c.args[0] === 'face') { await c.page.getByRole('button', { name: 'Wake up' }).click(); await c.wait(() => window.__game.state === 'choose'); return; }
        await c.ev(async kind => {
            const g = window.__game, { Bot } = await import('/qa/bot.mjs'); window.Bot = Bot; const s = g.newSave('burrl'), late = kind === 'lull' || kind === 'rime';
            const pals = late ? [['hoarback', 1], ['mirrack', 2]] : [['skirl', 1], ['dewsnout', 2]]; s.you.level = late ? 30 : 6; const M = { skirl: ['galedart', 'whirl', 'pounce', 'screech'], dewsnout: ['gush', 'mudslick', 'tailsweep', 'dewveil'], hoarback: ['icebreaker', 'ram', 'quakestomp', 'bristle'], mirrack: ['bogwave', 'gush', 'tailsweep', 'dewveil'] };
            s.pack = pals.map(([k, u]) => ({ uid: u, kind: k, level: late ? 29 : 5, xp: 0, moves: M[k], wins: 3 })); s.with = kind === 'snarl' || kind === 'grow' ? [] : [1, 2]; s.uid = 9; s.cry = 90; s.seen = { move: 1, strike: 1, warn: 1, swipe: 1, win: 1, friend: 1, goal: 1, friend2: 1 };
            if (late) { s.old = ['oldsnarl', 'oldswelter', 'oldmizzle', 'oldrime'].slice(0, kind === 'lull' ? 4 : 3); s.stones = ['downs', 'mere', 'ridge', 'snarl', 'stair', 'springs', 'stacks', 'sill', 'caps', 'drowned', 'hem', 'teeth', 'still']; s.last = 'downs'; s.quest = { c: kind === 'lull' ? 4 : 3, s: kind === 'lull' ? 2 : 5, n: 0, got: [], heard: 4 }; }
            else { s.stones = ['downs', 'mere', 'ridge', 'snarl']; s.last = 'mere'; s.quest = { c: 0, s: kind === 'snarl' ? 7 : 5, n: 0, got: [], heard: 0 }; }
            s.at = { x: 36, z: 22 }; g.play(s);
        }, c.args[0] || 'fight');
    },
    async ready(c) {
        const kind = c.args[0] || 'fight'; if (kind === 'face') { await c.css('#screens{visibility:hidden!important}'); await c.ev(() => { window.__game.stage.cam.zoom = 0.45; }); await c.ff(0.5); return; }
        await c.ev(kind => {
            const g = window.__game, W = g.world, y = W.you; g.quiet(); window.bot = new Bot(W, { skill: 0.9, seed: 4 });
            const go = (x, z, f) => { y.x = x; y.z = z; y.face = f; g.stage.cam.yaw = f; g.stage.cam.fresh = true; W.callPack(); };
            if (kind === 'snarl') { go(0, -54, Math.PI); y.max = y.hp = 9000; for (const f of W.pack) f.max = f.hp = 9000; }
            else if (kind === 'lull') { go(8, 22, 0); y.max = y.hp = 1e5; for (const f of W.pack) f.max = f.hp = 1e5; }
            else if (kind === 'rime') { go(0, -262, Math.PI); y.max = y.hp = 1e5; for (const f of W.pack) f.max = f.hp = 1e5; }
            else { const k = W.bodies.find(b => b.kind.id === 'kilnhorn'); for (const b of W.bodies) if (b !== k && !b.tame && !b.asleep && b.side !== 'folk' && Math.hypot(b.x - y.x, b.z - y.z) < 45) { b.x += b.x < y.x ? -60 : 60; } k.x = y.x + 1; k.z = y.z - 7; k.brain.mode = 'fight'; k.foe = y; y.max = y.hp = 900; if (kind === 'grow') { k.x += 60; go(40, 6, 1.8); g.stage.cam.zoom = 0.7; W.input = { x: 0, z: 0, hold: false }; } }
        }, kind);
        await c.ev(k => { window.slow = k; }, kind === 'snarl' ? 0.55 : 0.3); await c.ff(kind === 'lull' || kind === 'rime' ? 4 : kind === 'snarl' ? 2.2 : 0.6); if (kind === 'snarl') await c.ev(() => { const g = window.__game, y = g.world.you; y.x = 0; y.z = -56; g.stage.cam.fresh = true; }); await c.ev(() => window.__game.quiet());
        // Before each of the world's steps the player decides, as somebody with thumbs would. (Not its moves' numbers, only which and when.)
        await c.ev(() => { const g = window.__game, W = g.world, step = W.step.bind(W); W.step = dt => { const f = (W.foesNow || []).filter(o => o.up).sort((a, b) => W.you.dist(a) - W.you.dist(b))[0]; if (f && !W.trial) { const w0 = bot.wait; bot.fight(f); if (bot.wait > w0) bot.wait += window.slow || 0; } const r = step(dt); return r; }; });
    },
    frame: async (c, t, n) => { if (c.args[0] === 'grow' && n === Math.round(c.FPS * 1.2)) await c.ev(() => { const W = window.__game.world; W.grow(900, { level: 14 }); }); },
    note: c => c.ev(() => { const W = window.__game.world; return { state: window.__game.state, foe: W.guardian?.kind.id || W.foesNow?.[0]?.kind.id, hp: W.guardian ? Math.round(W.guardian.hp) : 0, size: +W.you.size.toFixed(2) }; }),
};
