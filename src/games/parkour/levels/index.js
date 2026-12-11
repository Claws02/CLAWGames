// The courses, in play order. Add one: create levels/<id>-<slug>.js, import it
// here, give it a door in base.js, run `node tools/check.mjs`, then `--write-tapes`.
import c1 from './c1-bounce-house.js';
import c2 from './c2-slick-tricks.js';
import c3 from './c3-swing-set.js';
import c4 from './c4-topsy-turvy.js';
import c5 from './c5-pinball-party.js';
import c6 from './c6-bubble-bath.js';
import c7 from './c7-train-set.js';
import c8 from './c8-tick-tock-clock.js';
import c9 from './c9-bookshelf-climb.js';
import c10 from './c10-paper-sky.js';
import c11 from './c11-pogo-park.js';
import c12 from './c12-toy-castle.js';
import c13 from './c13-sticky-hands.js';
import c14 from './c14-duck-pond.js';
import c15 from './c15-magic-boxes.js';
import c16 from './c16-grand-finale.js';
import c17 from './c17-slide-park.js';
import c18 from './c18-marble-run.js';
import c19 from './c19-funfair.js';
import c20 from './c20-toy-workshop.js';
import base from './base.js';
// BONUS: the Swing Room's courses (jungle vines, then the Happy Wheels courses), behind the gold door. Outside the main run:
// b1 opens once c3 is done, each next one after the one before (`after`).
import b1 from './b1-vine-hop.js';
import b2 from './b2-under-the-beams.js';
import b3 from './b3-canopy-climb.js';
import b4 from './b4-jungle-gym.js';
import b5 from './b5-spike-fall.js';
import b6 from './b6-stunt-park.js';
import b7 from './b7-saw-mill.js';
import b8 from './b8-wrecking-yard.js';
import b9 from './b9-spike-chase.js';
import b10 from './b10-happy-havoc.js';
import swing from './swing-room.js';
// The PUZZLE WING: the six chapters of The Stopped Clock, behind the purple door. Outside the main run too:
// p1 opens once c4 is done, each next one after the one before.
import p1 from './p1-gatehouse.js';
import p2 from './p2-block-cellar.js';
import p3 from './p3-keymakers-stair.js';
import p4 from './p4-fireworks-loft.js';
import p5 from './p5-gear-works.js';
import p6 from './p6-clock-face.js';
import wing from './puzzle-wing.js';
// THE JUNGLE: rope courses generated from recipes (tools/rope/recipes.mjs → node tools/rope/build.mjs), behind the Jungle
// door in the Swing Room. Outside the main run: j1 opens once b2 is done, each next one after the one before.
import { JUNGLE_COURSES } from './jungle-courses.js';
import jungle from './jungle-room.js';

/** The hub (the Toy Box). Not in COURSES: it has no goal, only doors. */
export const HUB = base;
export const COURSES = [c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16, c17, c18, c19, c20].sort((a, b) => a.order - b.order);
export const BONUS = [b1, b2, b3, b4, b5, b6, b7, b8, b9, b10].sort((a, b) => a.order - b.order);
export const SWING_ROOM = swing;
export const PUZZLE = [p1, p2, p3, p4, p5, p6].sort((a, b) => a.order - b.order);
export const PUZZLE_WING = wing;
export const JUNGLE = [...JUNGLE_COURSES].sort((a, b) => a.order - b.order);
export const JUNGLE_ROOM = jungle;
export const byId = Object.fromEntries([...COURSES, ...BONUS, ...PUZZLE, ...JUNGLE].map(c => [c.id, c]));
