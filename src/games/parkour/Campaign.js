// ============================================================
// CAMPAIGN — the whole game in one box: the Toy Box ↔ courses, never out.
//
//   const c = createCampaign(root, { store, onExit, unlockAll, sfx, hero, heroSheet, heroEmoji })
//   c.destroy()   c.progress   c.scene → 'hub' | courseId   c.game (live Game)   c.play(id)   c.toHub(id)
//
// The Toy Box is a walkable hub (levels/base.js). Walk to a door, ▲: the
// course starts. Finish it → COURSE CLEAR → BACK TO THE TOY BOX puts you at
// the same door, with the next door open. ✕ in a course goes back to the Toy
// Box too; only ✕ in the Toy Box leaves (onExit).
//
// BONUS: the gold door on the Toy Box floor (open once course 3 is done) leads to the Swing Room
// (levels/swing-room.js), a second hub of rope courses. Its green door and its ✕ go back out to the
// gold door. The ⇄ travel button on the HUD jumps you straight to the gold door, and from there (or
// from the Swing Room) back to the door of the last main course you played.
// ============================================================
import { COURSES, HUB, BONUS, SWING_ROOM } from './levels/index.js';
import { createGame } from './Game.js';
import { createProgress } from './Progress.js';
import { TAPES } from './levels/tapes.js';

const isBonus = id => BONUS.some(c => c.id === id);
const courseOf = id => COURSES.find(c => c.id === id) || BONUS.find(c => c.id === id) || null;
const num = id => isBonus(id) ? `B${BONUS.findIndex(c => c.id === id) + 1}` : String(COURSES.findIndex(c => c.id === id) + 1);
const BONUS_AFTER = BONUS[0]?.after || null;   // the course that opens the gold door

export function createCampaign(root, { store, onExit, unlockAll = false, sfx = null, hero = null, heroSheet = null, heroEmoji = '🦀' } = {}) {
    const progress = createProgress(store, { courses: COURSES, bonus: BONUS, unlockAll });
    const bonusOpen = () => !BONUS.length ? false : unlockAll || progress.isUnlocked(BONUS[0].id);
    let game = null, scene = null, dead = false;
    const doorOf = (to, hub = HUB) => hub.devices.find(d => d.type === 'portal' && d.to === to);
    const floorOf = id => { const y = doorOf(id)?.y ?? 99; return y < 8 ? 5 : y < 16 ? 4 : y < 24 ? 3 : y < 32 ? 2 : 1; };   // the Toy Box's floor and its four shelves
    const upstairs = id => floorOf(id) > 1;

    const soon = pt => pt.to === 'soon' || (!['back', 'bonus'].includes(pt.to) && !courseOf(pt.to));   // a door with no course behind it yet
    function stateOf(pt) {
        if (soon(pt)) return 'soon';
        if (pt.to === 'back') return 'back';
        if (pt.to === 'bonus') return bonusOpen() ? 'bonus' : 'locked';
        if (!progress.isUnlocked(pt.to)) return 'locked';
        if (progress.stars(pt.to) === 3) return 'star';
        return progress.isDone(pt.to) ? 'done' : 'open';
    }
    function portalInfo(pt) {
        if (soon(pt)) return { icon: '🎁', label: 'MORE SOON', stars: null };
        if (pt.to === 'back') return { icon: '🧸', label: 'TOY BOX', stars: null };
        if (pt.to === 'bonus') { const b = progress.bonusSummary(); return { icon: '🌿', label: 'BONUS · SWING ROOM', stars: null, sub: bonusOpen() ? `★ ${b.stars}/${b.max}` : null }; }
        const c = courseOf(pt.to);
        return { icon: c.icon, label: `${num(c.id)} · ${c.name.toUpperCase()}`, stars: progress.isDone(c.id) ? progress.stars(c.id) : null };
    }
    function infoOf(pt) {
        if (soon(pt)) return { head: 'MORE COURSES SOON', lines: ['New toys to play on are on the way.'], bad: true };
        if (pt.to === 'back') return { head: 'BACK TO THE TOY BOX', lines: ['Press ▲ to go back out.'] };
        if (pt.to === 'bonus') {
            if (!bonusOpen()) { const a = courseOf(BONUS_AFTER); return { head: 'BONUS · LOCKED', bad: true, lines: [`Finish ${num(a.id)} · ${a.name} to open the Swing Room.`] }; }
            const b = progress.bonusSummary();
            return { head: 'BONUS · THE SWING ROOM', lines: ['Ropes, saws, wrecking balls and the spike chase: hold on and fly!', `${b.done}/${b.total} cleared · ★ ${b.stars}/${b.max}`, 'Press ▲ to go in!'] };
        }
        const c = courseOf(pt.to);
        const head = `${num(c.id)} · ${c.name.toUpperCase()}`;
        if (!progress.isUnlocked(c.id)) {
            const prev = c.after ? courseOf(c.after) : COURSES[COURSES.indexOf(c) - 1];
            return { head: `${head} · LOCKED`, bad: true, lines: [`Finish ${num(prev.id)} · ${prev.name} to open this door.`] };
        }
        const b = progress.best(c.id);
        return { head, lines: [
            c.brief,
            b == null ? `Par ${c.par.seconds} s · 3 coins to find` : `${'★'.repeat(progress.stars(c.id))}${'☆'.repeat(3 - progress.stars(c.id))} · best ${b.toFixed(1)} s (par ${c.par.seconds} s) · coins ${countBits(progress.coins(c.id))}/3`,
            'Press ▲ to play!',
        ] };
    }
    const countBits = b => { let n = 0; for (; b; b >>= 1) n += b & 1; return n; };

    function hudText(bonus = false) {
        const s = bonus ? progress.bonusSummary() : progress.summary();
        return `★ ${s.stars}/${s.max}`;
    }

    // The ⇄ travel button: to the gold door, or back to your latest course's door.
    const latest = () => progress.lastMain && COURSES.some(c => c.id === progress.lastMain) ? progress.lastMain : COURSES[0].id;
    function travel(inSwing) {
        if (!BONUS.length) return null;
        const back = { label: `↩ ${num(latest())}`, title: `Back to course ${num(latest())}`, go: () => { sfx?.('door'); toHub(latest()); } };
        if (inSwing) return () => back;
        const bd = doorOf('bonus');
        return w => {
            const p = w.s.p, near = bd && Math.abs(p.x + 0.35 - (bd.x + 0.5)) < 2.5 && Math.abs(p.y - bd.y) < 1.5;
            if (near || !bonusOpen()) return near ? back : { label: '🌿 BONUS', title: 'To the Bonus door', go: () => { sfx?.('locked'); game.flash(infoOf(bd).lines[0], 'BONUS · LOCKED', 2.2, true); } };
            return { label: '🌿 BONUS', title: 'To the Bonus door', go: () => { sfx?.('door'); toHub('bonus', { head: 'THE BONUS DOOR', lines: ['Press ▲ to go into the Swing Room.'] }); } };
        };
    }

    function swap(make) {
        if (game) { try { game.destroy(); } catch (e) {} game = null; }
        if (dead) return;
        game = make();
    }

    function toSwing(fromId = null, intro = null) {
        scene = 'swing';
        const at = doorOf(fromId, SWING_ROOM) || null;
        swap(() => createGame(root, {
            level: SWING_ROOM, title: 'THE SWING ROOM', hudText: hudText(true), hero, heroSheet, heroEmoji, sfx,
            spawnAt: at ? { x: at.x, y: at.y } : null,
            intro,
            travel: travel(true),
            exitTitle: 'Back to the Toy Box',
            onExit: () => toHub('bonus'),
            hub: {
                state: stateOf, info: infoOf, portalInfo,
                onEnter(pt) {
                    if (pt.to === 'back') { sfx?.('door'); toHub('bonus'); return; }
                    if (soon(pt)) { game.flash('More rope courses are on the way!', 'COMING SOON', 2, true); sfx?.('locked'); return; }
                    if (!progress.isUnlocked(pt.to)) { game.flash('Finish the rope course before it first.', 'LOCKED', 2, true); sfx?.('locked'); return; }
                    sfx?.('door');
                    play(pt.to);
                },
            },
        }));
    }

    function toHub(fromId = null, intro = null) {
        if (fromId && isBonus(fromId)) return toSwing(fromId, intro);
        scene = 'hub';
        const last = progress.lastDoor && isBonus(progress.lastDoor) ? 'bonus' : progress.lastDoor;
        const at = doorOf(fromId || last) || null;
        swap(() => createGame(root, {
            level: HUB, title: 'THE TOY BOX', hudText: hudText(), hero, heroSheet, heroEmoji, sfx,
            spawnAt: at ? { x: at.x, y: at.y } : null,
            intro,
            travel: travel(false),
            onExit: () => onExit?.(),
            hub: {
                state: stateOf, info: infoOf, portalInfo,
                onEnter(pt) {
                    if (pt.to === 'bonus') {
                        if (!bonusOpen()) { game.flash(infoOf(pt).lines[0], 'LOCKED', 2.2, true); sfx?.('locked'); return; }
                        sfx?.('door'); toSwing(null, progress.bonusSummary().done ? null : { head: 'THE SWING ROOM!', lines: ['Jungle vines: HOLD JUMP to hang on, pump ◀ ▶ with the swing, let go to fly. Door B1 first!'] }); return;
                    }
                    if (pt.to === 'soon') { game.flash('More courses are on the way!', 'COMING SOON', 2, true); sfx?.('locked'); return; }
                    if (!progress.isUnlocked(pt.to)) { game.flash('Finish the course before it first.', 'LOCKED', 2, true); sfx?.('locked'); return; }
                    sfx?.('door');
                    play(pt.to);
                },
            },
        }));
    }

    function play(id) {
        const course = courseOf(id);
        if (!course) return toHub();
        scene = id;
        progress.setLastDoor(id);
        let rec = null;
        swap(() => createGame(root, {
            level: course, title: `${num(id)} · ${course.name.toUpperCase()}`, hero, heroSheet, heroEmoji, sfx,
            // QA only (qa/parkour.js): the course plays the checker's ★★★ route.
            tape: window.__ppkAutoplay ? TAPES[id]?.all || TAPES[id]?.goal || null : null,
            onExit: () => toHub(id),
            exitTitle: isBonus(id) ? 'Back to the Swing Room' : null,
            onWin: r => { rec = progress.record(course, r); },
            cardExtra: () => {
                const out = [];
                if (isBonus(id) && rec?.unlocked) out.push(`Rope course ${num(rec.unlocked.id)} is open: ${rec.unlocked.name}!`);
                if (rec?.newBest && !rec.firstClear) out.push('New best time!');
                if (rec?.newStars > 0 && !rec.firstClear) out.push(`+${rec.newStars} ★ for this course`);
                if (rec?.unlocked && !isBonus(id)) out.push(`Door ${num(rec.unlocked.id)} is open: ${rec.unlocked.name}!`);
                if (rec?.opened?.some(c => isBonus(c.id))) out.push('The gold BONUS door is open: the Swing Room!');
                if (rec?.bonusDone && rec.firstClear) out.push('Every rope course cleared!');
                if (rec?.allDone && rec.firstClear) out.push('Every course cleared! Can you get every ★?');
                return out;
            },
            onNext: () => {
                const u = rec?.unlocked;
                const up = u && !isBonus(id) && floorOf(u.id) > floorOf(id) ? ' It\'s on the next shelf up: the jack-in-the-boxes take you there.' : '';
                const gold = rec?.opened?.some(c => isBonus(c.id));
                if (gold && !u) return toHub(id, { head: 'BONUS DOOR OPEN!', lines: ['The gold door on the floor leads to the Swing Room: rope courses! The 🌿 button takes you there.'] });
                toHub(id, u ? { head: 'NEW DOOR OPEN!', lines: [`${num(u.id)} · ${u.name} is ready.${up}${gold ? ' And the gold BONUS door is open too (🌿 button)!' : ''}`] }
                    : rec?.allDone && rec.firstClear ? { head: 'ALL COURSES CLEARED!', lines: ['Go back for the ★ you missed.'] } : null);
            },
        }));
    }

    const s0 = progress.summary();
    // Back after new courses arrived upstairs (and you've unlocked them): say where they are.
    const newUp = s0.done && COURSES.some(c => upstairs(c.id) && progress.isUnlocked(c.id) && !progress.isDone(c.id));
    toHub(null, !s0.done ? { head: 'WELCOME TO THE TOY BOX!', lines: ['Walk to door 1 and press ▲ to play. Finish a course and you come back here.'] }
        : newUp ? { head: 'NEW COURSES UPSTAIRS!', lines: ['The jack-in-the-boxes take you up a shelf at a time: right wall, left wall, right wall.'] } : null);

    return {
        get progress() { return progress; },
        get scene() { return scene; },
        get game() { return game; },
        get heroSheet() { return heroSheet; },
        play, toHub,
        destroy() { dead = true; if (game) { try { game.destroy(); } catch (e) {} game = null; } },
    };
}
