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
//
// PUZZLES: the purple door beside it (open once course 4 is done) leads to the Puzzle Wing
// (levels/puzzle-wing.js): six chapters of one story, The Stopped Clock. Same rules: its green door and ✕ go back out to
// the purple door. The travel button goes 🌿 BONUS → (at the gold door) 🧩 PUZZLES → (at the purple door) ↩ n.
//
// THE JUNGLE: a green door in the Swing Room (open once B2 is done) leads to a third room of rope courses, generated
// from recipes (levels/jungle-courses.js, levels/jungle-room.js). Its green door and ✕ go back to that door.
// ============================================================
import { COURSES, HUB, BONUS, SWING_ROOM, PUZZLE, PUZZLE_WING } from './levels/index.js';
import * as LV from './levels/index.js';   // namespace: a phone with an older index.js cached still loads (no Jungle then)
import { createGame } from './Game.js';
import { createProgress } from './Progress.js';
import { TAPES } from './levels/tapes.js';

const isBonus = id => BONUS.some(c => c.id === id);
const isPuzzle = id => PUZZLE.some(c => c.id === id);
const JUNGLE = LV.JUNGLE || [], JUNGLE_ROOM = LV.JUNGLE_ROOM || null;
const isJungle = id => JUNGLE.some(c => c.id === id);
const courseOf = id => COURSES.find(c => c.id === id) || BONUS.find(c => c.id === id) || PUZZLE.find(c => c.id === id) || JUNGLE.find(c => c.id === id) || null;
const num = id => isBonus(id) ? `B${BONUS.findIndex(c => c.id === id) + 1}` : isPuzzle(id) ? `P${PUZZLE.findIndex(c => c.id === id) + 1}` : isJungle(id) ? `J${JUNGLE.findIndex(c => c.id === id) + 1}` : String(COURSES.findIndex(c => c.id === id) + 1);
const BONUS_AFTER = BONUS[0]?.after || null;   // the course that opens the gold door
const PUZZLE_AFTER = PUZZLE[0]?.after || null; // …and the purple one
const JUNGLE_AFTER = JUNGLE[0]?.after || null; // …and the Swing Room's Jungle door

export function createCampaign(root, { store, onExit, onCard = null, unlockAll = false, sfx = null, hero = null, heroSheet = null, heroEmoji = '🦀' } = {}) {
    const progress = createProgress(store, { courses: COURSES, bonus: BONUS, puzzle: PUZZLE, jungle: JUNGLE, unlockAll });
    const bonusOpen = () => !BONUS.length ? false : unlockAll || progress.isUnlocked(BONUS[0].id);
    const puzzleOpen = () => !PUZZLE.length ? false : unlockAll || progress.isUnlocked(PUZZLE[0].id);
    const jungleOpen = () => !JUNGLE.length ? false : unlockAll || progress.isUnlocked(JUNGLE[0].id);
    let game = null, scene = null, dead = false;
    const doorOf = (to, hub = HUB) => hub.devices.find(d => d.type === 'portal' && d.to === to);
    const floorOf = id => { const y = doorOf(id)?.y ?? 99; return y < 8 ? 5 : y < 16 ? 4 : y < 24 ? 3 : y < 32 ? 2 : 1; };   // the Toy Box's floor and its four shelves
    const upstairs = id => floorOf(id) > 1;

    const soon = pt => pt.to === 'soon' || (!['back', 'bonus', 'puzzle', 'jungle'].includes(pt.to) && !courseOf(pt.to));   // a door with no course behind it yet
    function stateOf(pt) {
        if (soon(pt)) return 'soon';
        if (pt.to === 'back') return 'back';
        if (pt.to === 'bonus') return bonusOpen() ? 'bonus' : 'locked';
        if (pt.to === 'puzzle') return puzzleOpen() ? 'puzzle' : 'locked';
        if (pt.to === 'jungle') return jungleOpen() ? 'jungle' : 'locked';
        if (!progress.isUnlocked(pt.to)) return 'locked';
        if (progress.stars(pt.to) === 3) return 'star';
        return progress.isDone(pt.to) ? 'done' : 'open';
    }
    function portalInfo(pt) {
        if (soon(pt)) return { icon: '🎁', label: 'MORE SOON', stars: null };
        if (pt.to === 'back') return scene === 'jungle' ? { icon: '🌿', label: 'SWING ROOM', stars: null } : { icon: '🧸', label: 'TOY BOX', stars: null };   // the Jungle's back door leads to the Swing Room
        if (pt.to === 'bonus') { const b = progress.bonusSummary(); return { icon: '🌿', label: 'BONUS · SWING ROOM', stars: null, sub: bonusOpen() ? `★ ${b.stars}/${b.max}` : null }; }
        if (pt.to === 'puzzle') { const b = progress.puzzleSummary(); return { icon: '🧩', label: 'PUZZLE WING', stars: null, sub: puzzleOpen() ? `★ ${b.stars}/${b.max}` : null }; }
        if (pt.to === 'jungle') { const b = progress.jungleSummary(); return { icon: '🌴', label: 'THE JUNGLE', stars: null, sub: jungleOpen() ? `★ ${b.stars}/${b.max}` : null }; }
        const c = courseOf(pt.to);
        return { icon: c.icon, label: `${num(c.id)} · ${c.name.toUpperCase()}`, stars: progress.isDone(c.id) ? progress.stars(c.id) : null };
    }
    function infoOf(pt) {
        if (soon(pt)) return { head: 'MORE COURSES SOON', lines: ['New toys to play on are on the way.'], bad: true };
        if (pt.to === 'back') return { head: scene === 'jungle' ? 'BACK TO THE SWING ROOM' : 'BACK TO THE TOY BOX', lines: ['Press ▲ to go back out.'] };
        if (pt.to === 'bonus') {
            if (!bonusOpen()) { const a = courseOf(BONUS_AFTER); return { head: 'BONUS · LOCKED', bad: true, lines: [`Finish ${num(a.id)} · ${a.name} to open the Swing Room.`] }; }
            const b = progress.bonusSummary();
            return { head: 'BONUS · THE SWING ROOM', lines: ['Ropes, saws, wrecking balls and the spike chase: hold on and fly!', `${b.done}/${b.total} cleared · ★ ${b.stars}/${b.max}`, 'Press ▲ to go in!'] };
        }
        if (pt.to === 'puzzle') {
            if (!puzzleOpen()) { const a = courseOf(PUZZLE_AFTER); return { head: 'PUZZLE WING · LOCKED', bad: true, lines: [`Finish ${num(a.id)} · ${a.name} to open the Puzzle Wing.`] }; }
            const b = progress.puzzleSummary();
            return { head: 'THE PUZZLE WING', lines: ['The great clock has stopped. Find its six golden cogs!', `${b.done}/${b.total} cleared · ★ ${b.stars}/${b.max}`, 'Press ▲ to go in!'] };
        }
        if (pt.to === 'jungle') {
            const a = courseOf(JUNGLE_AFTER);
            if (!a || !JUNGLE_ROOM) return { head: 'THE JUNGLE · COMING SOON', bad: true, lines: ['More rope courses are on the way!'] };
            if (!jungleOpen()) { return { head: 'THE JUNGLE · LOCKED', bad: true, lines: [`Finish ${num(a.id)} · ${a.name} to open the Jungle.`] }; }
            const b = progress.jungleSummary();
            return { head: 'THE JUNGLE', lines: ['Hard rope courses: vines, rails, hammers, saws and the spike chase.', `${b.done}/${b.total} cleared · ★ ${b.stars}/${b.max}`, 'Press ▲ to go in!'] };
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

    function hudText(wing = null) {
        const s = wing === 'swing' ? progress.bonusSummary() : wing === 'wing' ? progress.puzzleSummary() : wing === 'jungle' ? progress.jungleSummary() : progress.summary();
        return `★ ${s.stars}/${s.max}`;
    }

    // The ⇄ travel button: to the gold door, or back to your latest course's door.
    const latest = () => progress.lastMain && COURSES.some(c => c.id === progress.lastMain) ? progress.lastMain : COURSES[0].id;
    // In the Toy Box: 🌿 BONUS → (at the gold door) 🧩 PUZZLES → (at the purple door) ↩ your latest course.
    function travel(inWing) {
        if (!BONUS.length) return null;
        const back = { label: `↩ ${num(latest())}`, title: `Back to course ${num(latest())}`, go: () => { sfx?.('door'); toHub(latest()); } };
        if (inWing) return () => back;
        const bd = doorOf('bonus'), pd = doorOf('puzzle');
        const at = (p, d) => d && Math.abs(p.x + 0.35 - (d.x + 0.5)) < 1.6 && Math.abs(p.y - d.y) < 1.5;
        const toPuzzle = { label: '🧩 PUZZLES', title: 'To the Puzzle Wing door', go: () => { sfx?.('door'); toHub('puzzle', { head: 'THE PUZZLE DOOR', lines: ['Press ▲ to go into the Puzzle Wing.'] }); } };
        return w => {
            const p = w.s.p;
            if (at(p, pd)) return back;
            if (at(p, bd)) return pd && puzzleOpen() ? toPuzzle : back;
            if (!bonusOpen()) return { label: '🌿 BONUS', title: 'To the Bonus door', go: () => { sfx?.('locked'); game.flash(infoOf(bd).lines[0], 'BONUS · LOCKED', 2.2, true); } };
            return { label: '🌿 BONUS', title: 'To the Bonus door', go: () => { sfx?.('door'); toHub('bonus', { head: 'THE BONUS DOOR', lines: ['Press ▲ to go into the Swing Room.'] }); } };
        };
    }

    function swap(make) {
        if (game) { try { game.destroy(); } catch (e) {} game = null; }
        if (dead) return;
        game = make();
    }

    /** A wing off the Toy Box: the Swing Room ('swing', behind the gold door) or the Puzzle Wing ('wing', the purple one);
     *  or the Jungle ('jungle'), off the Swing Room. */
    function toRoom(kind, fromId = null, intro = null) {
        scene = kind;
        const room = kind === 'wing' ? PUZZLE_WING : kind === 'jungle' ? JUNGLE_ROOM : SWING_ROOM, door = kind === 'wing' ? 'puzzle' : kind === 'jungle' ? 'jungle' : 'bonus', what = kind === 'wing' ? 'puzzle' : 'rope course';
        const out = kind === 'jungle' ? () => toSwing('jungle') : () => toHub(door);   // the Jungle opens off the Swing Room
        const at = doorOf(fromId, room) || null;
        swap(() => createGame(root, {
            level: room, title: room.name.toUpperCase(), hudText: hudText(kind), hero, heroSheet, heroEmoji, sfx,
            spawnAt: at ? { x: at.x, y: at.y } : null,
            intro,
            travel: travel(true),
            exitTitle: kind === 'jungle' ? 'Back to the Swing Room' : 'Back to the Toy Box',
            onExit: out,
            hub: {
                state: stateOf, info: infoOf, portalInfo,
                onEnter(pt) {
                    if (pt.to === 'back') { sfx?.('door'); out(); return; }
                    if (pt.to === 'jungle') {
                        if (!jungleOpen()) { game.flash(infoOf(pt).lines[0], 'LOCKED', 2.2, true); sfx?.('locked'); return; }
                        sfx?.('door'); toJungle(null, progress.jungleSummary().done ? null : { head: 'THE JUNGLE!', lines: ['HARD rope courses, every one proven by the checker and tested on hundreds of pretend kids.', 'Pump with the swing, watch the hazards, and don\'t stop when the spikes chase you. J1 first!'] }); return;
                    }
                    if (soon(pt)) { game.flash(`More ${what}s are on the way!`, 'COMING SOON', 2, true); sfx?.('locked'); return; }
                    if (!progress.isUnlocked(pt.to)) { game.flash(`Finish the ${what} before it first.`, 'LOCKED', 2, true); sfx?.('locked'); return; }
                    sfx?.('door');
                    play(pt.to);
                },
            },
        }));
    }
    const toSwing = (fromId = null, intro = null) => toRoom('swing', fromId, intro);
    const toWing = (fromId = null, intro = null) => toRoom('wing', fromId, intro);
    const toJungle = (fromId = null, intro = null) => toRoom('jungle', fromId, intro);

    function toHub(fromId = null, intro = null) {
        if (fromId && isBonus(fromId)) return toSwing(fromId, intro);
        if (fromId && isPuzzle(fromId)) return toWing(fromId, intro);
        if (fromId && isJungle(fromId)) return toJungle(fromId, intro);
        scene = 'hub';
        const last = progress.lastDoor && (isBonus(progress.lastDoor) || isJungle(progress.lastDoor)) ? 'bonus' : progress.lastDoor && isPuzzle(progress.lastDoor) ? 'puzzle' : progress.lastDoor;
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
                    if (pt.to === 'puzzle') {
                        if (!puzzleOpen()) { game.flash(infoOf(pt).lines[0], 'LOCKED', 2.2, true); sfx?.('locked'); return; }
                        sfx?.('door'); toWing(null, progress.puzzleSummary().done ? null : { head: 'THE PUZZLE WING!', lines: ['The great clock stopped at midnight, and its six golden cogs rolled away into the works. Each door is a chapter: find a cog in each.', 'Stuck? ↺ puts the room back as it was at the last flag. Chapter 1 first!'] }); return;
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
            exitTitle: isBonus(id) ? 'Back to the Swing Room' : isPuzzle(id) ? 'Back to the Puzzle Wing' : isJungle(id) ? 'Back to the Jungle' : null,
            onWin: r => { rec = progress.record(course, r); },
            onCard: (el, r) => onCard?.(el, r, course),
            cardExtra: () => {
                const out = [];
                if ((isBonus(id) || isJungle(id)) && rec?.unlocked) out.push(`Rope course ${num(rec.unlocked.id)} is open: ${rec.unlocked.name}!`);
                if (isPuzzle(id) && rec?.firstClear) out.push(`Cog ${num(id).slice(1)} of ${PUZZLE.length} found!`);
                if (isPuzzle(id) && rec?.unlocked) out.push(`Chapter ${num(rec.unlocked.id).slice(1)} is open: ${rec.unlocked.name}!`);
                if (rec?.newBest && !rec.firstClear) out.push('New best time!');
                if (rec?.newStars > 0 && !rec.firstClear) out.push(`+${rec.newStars} ★ for this course`);
                if (rec?.opened?.some(c => isJungle(c.id))) out.push('A green door in the Swing Room is open: the Jungle!');
                if (rec?.unlocked && !isBonus(id) && !isPuzzle(id) && !isJungle(id)) out.push(`Door ${num(rec.unlocked.id)} is open: ${rec.unlocked.name}!`);
                if (rec?.opened?.some(c => isBonus(c.id))) out.push('The gold BONUS door is open: the Swing Room!');
                if (rec?.opened?.some(c => isPuzzle(c.id))) out.push('The purple door is open: the Puzzle Wing!');
                if (rec?.bonusDone && rec.firstClear) out.push(isPuzzle(id) ? 'All six cogs are back: TICK, TOCK, the great clock is running again!' : isJungle(id) ? 'Every Jungle course cleared: you\'re the King of the Jungle!' : 'Every rope course cleared!');
                if (rec?.allDone && rec.firstClear) out.push('Every course cleared! Can you get every ★?');
                return out;
            },
            onNext: () => {
                const u = rec?.unlocked;
                const jung = rec?.opened?.some(c => isJungle(c.id));
                if (jung) return toHub(id, { head: 'THE JUNGLE IS OPEN!', lines: [`${u ? `${num(u.id)} · ${u.name} is ready, and the` : 'The'} green door at the far end of the Swing Room leads to the Jungle: hard rope courses!`] });
                const up = u && !isBonus(id) && !isPuzzle(id) && !isJungle(id) && floorOf(u.id) > floorOf(id) ? ' It\'s on the next shelf up: the jack-in-the-boxes take you there.' : '';
                const gold = rec?.opened?.some(c => isBonus(c.id)), purple = rec?.opened?.some(c => isPuzzle(c.id));
                if (gold && !u) return toHub(id, { head: 'BONUS DOOR OPEN!', lines: ['The gold door on the floor leads to the Swing Room: rope courses! The 🌿 button takes you there.'] });
                if (purple && !u) return toHub(id, { head: 'PUZZLE DOOR OPEN!', lines: ['The purple door on the floor leads to the Puzzle Wing: levers, crates and keys!'] });
                if (purple) return toHub(id, { head: 'NEW DOORS OPEN!', lines: [`${num(u.id)} · ${u.name} is ready, and the purple door on the floor leads to the Puzzle Wing!`] });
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
