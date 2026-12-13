// ============================================================
// PROGRESS — what you've done in Playroom Parkour, kept between visits.
//
//   const pr = createProgress(store, { courses, unlockAll })
//     store: { load() → object|null, save(object) }   (the arcade's Store in the app, localStorage in the preview)
//   pr.isUnlocked(id) · pr.isDone(id) · pr.best(id) · pr.coins(id) → bitmask · pr.stars(id) → 0..3
//   pr.record(course, result) → { firstClear, newBest, newStars, unlocked: course|null, allDone }
//   pr.summary() → { done, total, stars, max }
//   pr.lastDoor / pr.setLastDoor(id)
//   pr.lastMain → the last main course played (the travel button's "back to my level")
//   pr.bonusSummary() → like summary(), over the bonus courses
//   pr.puzzleSummary() → the same, over the Puzzle Wing's courses
//   pr.jungleSummary() → the same, over the Jungle's rope courses
//
// Bonus and puzzle courses (createProgress(store, { courses, bonus, puzzle })) sit outside the main run: a bonus course
// opens once the course in its `after` is done, and they never count toward the main totals.
//
// Stars per course: ★ finished · ★ best time under par · ★ every coin collected
// (coins count once you finish the run you grabbed them in; they add up across runs).
// Save schema v1: { v: 1, done: { [id]: { best, coins, runs } }, lastDoor, lastMain? }   (lastMain is optional: older saves load as they are)
// ============================================================

export function createProgress(store, { courses, bonus = [], puzzle = [], jungle = [], unlockAll = false }) {
    let s = null;
    try { s = store.load(); } catch (e) { s = null; }
    if (!s || s.v !== 1 || typeof s.done !== 'object') s = { v: 1, done: {}, lastDoor: null };
    const save = () => { try { store.save(s); } catch (e) {} };
    const idx = id => courses.findIndex(c => c.id === id);
    const all = [...courses, ...bonus, ...puzzle, ...jungle];
    const find = id => all.find(c => c.id === id) || null;
    const isPuzzle = id => puzzle.some(c => c.id === id);
    const isJungle = id => jungle.some(c => c.id === id);
    const isBonus = id => bonus.some(c => c.id === id) || isPuzzle(id) || isJungle(id);   // (outside the main run: a bonus, puzzle or Jungle course)
    const listOf = id => (isPuzzle(id) ? puzzle : isJungle(id) ? jungle : bonus.some(c => c.id === id) ? bonus : courses);
    const tally = list => ({ done: list.filter(c => s.done[c.id]).length, total: list.length, stars: list.reduce((a, c) => a + api.stars(c.id), 0), max: list.length * 3 });
    const allCoins = c => (1 << (c.devices || []).filter(d => d.type === 'coin').length) - 1;

    const api = {
        isDone: id => !!s.done[id],
        best: id => s.done[id]?.best ?? null,
        coins: id => s.done[id]?.coins || 0,
        stars(id) {
            const c = find(id), d = s.done[id];
            if (!c || !d) return 0;
            return 1 + (d.best <= c.par.seconds ? 1 : 0) + ((d.coins & allCoins(c)) === allCoins(c) ? 1 : 0);
        },
        isUnlocked(id) {
            const c = find(id);
            if (c && c.after) return unlockAll || api.isDone(c.after);
            const i = idx(id);
            if (i < 0) return false;
            return unlockAll || i === 0 || api.isDone(courses[i - 1].id);
        },
        record(course, result) {
            const before = api.stars(course.id);
            const prev = s.done[course.id];
            const firstClear = !prev;
            const newBest = !prev || result.seconds < prev.best;
            s.done[course.id] = { best: newBest ? result.seconds : prev.best, coins: (prev?.coins || 0) | (result.coins || 0), runs: (prev?.runs || 0) + 1 };
            s.lastDoor = course.id;
            if (!isBonus(course.id)) s.lastMain = course.id;
            save();
            const list = listOf(course.id), at = list.findIndex(c => c.id === course.id);
            const next = list[at + 1] && !list[at + 1].after ? list[at + 1] : null;
            // Courses that open after this one by name (a bonus course's `after`).
            const opened = firstClear && !unlockAll ? all.filter(c => c.after === course.id) : [];
            return {
                firstClear, newBest, newStars: api.stars(course.id) - before,
                unlocked: firstClear && !unlockAll ? (next || opened.find(c => list.includes(c)) || null) : null,
                opened: opened.filter(c => !list.includes(c)),           // e.g. clearing c3 opens the bonus room
                allDone: isBonus(course.id) ? false : courses.every(c => s.done[c.id]),
                bonusDone: isBonus(course.id) && list.every(c => s.done[c.id]),
            };
        },
        summary() {
            const done = courses.filter(c => s.done[c.id]).length;
            const stars = courses.reduce((a, c) => a + api.stars(c.id), 0);
            return { done, total: courses.length, stars, max: courses.length * 3 };
        },
        bonusSummary: () => tally(bonus),
        puzzleSummary: () => tally(puzzle),
        jungleSummary: () => tally(jungle),
        get lastDoor() { return s.lastDoor; },
        get lastMain() { return s.lastMain || (s.lastDoor && !isBonus(s.lastDoor) ? s.lastDoor : null); },
        setLastDoor(id) { s.lastDoor = id; if (id && !isBonus(id) && idx(id) >= 0) s.lastMain = id; save(); },
    };
    return api;
}
