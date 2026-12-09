// ============================================================
// PLAYROOM PARKOUR RULES — every tunable the engine, solver and checker share.
//
// Pure data. Changing a number here changes what the checker proves, so run
// `node src/games/parkour/tools/check.mjs` after any edit.
//
// Units: TILES (x right, y DOWN) and seconds. The feel is game-tuned, not
// real: physics you can feel, never a number you have to work out.
// ============================================================

export const DT = 1 / 60;                 // fixed step, seconds: never frame-rate

// The hero: run, jump, fall.
export const P = {
    W: 0.7, H: 0.9,                        // hero box, tiles
    G: 38,                                 // gravity, tiles/s²
    JUMP_V: 14,                            // apex ≈ JUMP_V²/(2G) ≈ 2.6 tiles
    JUMP_CUT: 5,                           // let go of JUMP early → a short hop
    MAX_FALL: 18,
    RUN: 6.5,                              // tiles/s
    ACC_GROUND: 70, ACC_AIR: 45, FRICTION: 70,
    AIR_DRAG: 4,                           // faster than a run in the air (a launch) fades at this rate
    COYOTE: 6, BUFFER: 6,                  // frames
    CLIMB: 4.5, LADDER_JUMP: 0.8,
};

// Bounce & launch
export const BOUNCE = {
    KEEP: 0.85,                            // a sponge gives back this share of your landing speed…
    MIN: 13,                               // …but always at least this (a small hop: ≈ 2.2 tiles)
    HELD: 5,                               // + this if JUMP is held as you land
    MAX: 26,
    SPRING_V: 23,                          // jack-in-the-box: ≈ 7 tiles straight up (power scales it)
    CANNON_V: 17,                          // toy cannon muzzle speed (power scales it)
    CANNON_HOLD: 12,                       // frames inside before JUMP fires
};

// Slippery & pushy
export const SLIP = {
    ICE_ACC: 9, ICE_FRICTION: 2.5,         // the slick tabletop: slow to start, slow to stop
    CONVEYOR: 3.5,                         // belt speed, tiles/s
    FAN_MAX: 11,                           // fans can't push faster than this
    MAGNET_MAX: 12,
};

// Swing & ride
export const SWING = {
    GRAB: 0.6,                             // reach to catch a yo-yo, tiles from its handle
    PUMP: 7,                               // ◀ ▶ on a swing pushes this hard (tiles/s² along the swing)
    DAMP: 0.08,                            // swings slowly lose speed
    LET_GO_UP: 4,                          // JUMP off a swing adds this much lift
    REGRAB: 18,                            // frames before you can catch a swing again
    // The jungle vine (bonus courses): a real rope. HOLD JUMP to catch one and hang on, let go of JUMP
    // to fly. It only pulls (swing above its peg and it goes slack until it snaps tight again), it loses
    // a little speed every swing, and you build a swing by pumping ◀ ▶ the way you're swinging.
    VINE_GRAB: 0.9,                        // reach to catch a vine, tiles from its line
    VINE_TOP: 1,                           // …but not this close to its peg
    VINE_SHORT: 5,                         // and you hold on at least this far down (catch it higher and it's slack until you drop)
    VINE_CATCH: 0.7,                       // catching a vine keeps this share of your speed (the jolt)
    VINE_PUMP: 9,                          // ◀ ▶ pushes this hard along the swing (tiles/s²): with the swing adds, against it brakes
    VINE_DAMP: 0.1,                        // a swing slowly dies out (per second)
    VINE_MAX: 22,                          // fastest swing (tiles/s)
    VINE_FLING: 1.05,                      // letting go keeps this share of your speed…
    VINE_UP: 2,                            // …plus this much lift
    VINE_REGRAB: 24,                       // frames before you can catch the SAME vine again (others: at once)
    VINE_GROW: 240,                        // a breakaway vine (snap: frames you can hang on) grows back after this
    CRUMBLE_SHAKE: 24,                     // frames standing on an ABC block before it falls
    CRUMBLE_BACK: 150,                     // frames before it's back
    SEESAW_PUSH: 2.2,                      // how hard your weight tips a seesaw (slope/s² per tile from the pivot)
    SEESAW_RETURN: 1.2, SEESAW_DAMP: 2.5,
    SEESAW_MAX: 0.7,                       // steepest slope
};

// Gravity tricks
export const GRAV = {
    LOW: 0.32,                             // balloon zone: gravity × this…
    LOW_JUMP: 0.68,                        // …jump × this (higher, floatier: ≈ 3.5 tiles)
    LOW_FALL: 6,
    WATER: 0.22,                           // in the fish tank: sink at gravity × this
    WATER_FALL: 3.2, WATER_RUN: 0.6,       // slow fall, slower walk
    SWIM: 7.5,                             // JUMP in water: a stroke up
    LEAP: 13,                              // JUMP with your head out of the water: a leap out
};

// New toys (round 2)
export const TOYS = {
    BUMP_V: 15,                            // a pinball bumper pops you up this fast (≈ 3 tiles; power scales it)…
    BUMP_SIDE: 10,                         // …and away from its middle this fast (straight up if you land on top)
    BUMP_DOWN: 6,                          // hit it from underneath: knocked down instead
    BUMP_REACH: 0.42,                      // it hits when your middle comes this close to its rim
    BUMP_COOL: 8,                          // frames before the same bumper can hit you again
    BUBBLE_RISE: 2.8,                      // a bubble floats you up (against gravity) this fast, tiles/s
    BUBBLE_STEER: 3,                       // ◀ ▶ drift inside a bubble
    BUBBLE_EASE: 14,                       // how quickly a bubble picks up its drift (tiles/s²)
    BUBBLE_GRAB: 0.75,                     // touch a bubble within this of its middle and you're in
    BUBBLE_LIFE: 300,                      // frames before it pops by itself
    BUBBLE_BACK: 90,                       // frames before the wand blows a new one
    BUBBLE_POP: 0.85,                      // JUMP pops it: a jump × this
    TICK: 120,                             // tick-tock blocks: red is solid for the first half of each beat, blue the second
    // Round 3
    WALL_SLIDE: 2.2,                       // touching a velcro wall in the air: you slide down it no faster than this
    WALL_JUMP_V: 13.5,                     // JUMP off a velcro wall: up this fast…
    WALL_KICK: 7.5,                        // …and away from it this fast
    WALL_STEER: 10,                        // frames after a wall jump when ◀ ▶ only steer gently (so you don't stick straight back)
    WALL_COYOTE: 5,                        // frames after leaving a velcro wall when JUMP still kicks off it
    PLANE_CRUISE: 7,                       // a paper plane sets off at this speed (tiles/s)
    PLANE_MIN: 3,                          // slower than this it stalls and drops
    PLANE_MAX: 11,
    PLANE_SINK: 1.5,                       // let go of JUMP and it glides down this fast
    PLANE_DIVE: 5,                         // press ◀/▶ the way it flies: it dives this fast (to land where you want)
    PLANE_FAN: 0.25,                       // fans carry planes (× their push, as a speed): an updraft lifts you high
                                           // without slowing you (a weak updraft, ay ≈ −30, can't lift you on foot)
    PLANE_SETTLE: 7,                       // how quickly it eases back into its glide
    PLANE_LIFT: 15,                        // hold JUMP: it pulls up (tiles/s²)…
    PLANE_CLIMB: 5,                        // …no faster than this
    PLANE_TRADE: 2.2,                      // climbing turns speed into height, diving turns height back into speed
    PLANE_LOSS: 0.4,                       // and a little is lost (tiles/s²): no flying for ever
    PLANE_BACK: 150,                       // frames before a used plane is back on its stand
    POGO_MIN: 11,                          // on a pogo stick every landing bounces you: at least this (≈ 1.6 tiles)…
    POGO_KEEP: 0.9,                        // …giving back this much of the fall…
    POGO_HELD: 4.5,                        // …plus this with JUMP held as you land
    POGO_MAX: 22,                          // (≈ 6.4 tiles)
    POGO_TIP: 0.4,                         // on a pogo stick you bounce on spikes: off their tips, this far into the tile
    GATE_TIME: 240,                        // stand on a button and its gate stays open this long (frames); per-button `time`
    // Round 4
    HAND_RANGE: 6.5,                       // sticky hand: JUMP in the air fires it at the nearest hook this close (above you or level)
    HAND_PULL: 16,                         // a pull hook reels you in this fast (tiles/s)…
    HAND_NEAR: 1.1,                        // …to this far from it
    HAND_HOP: 14,                          // JUMP at a pull hook: a hop up off it (a full jump: from hanging under a hook just below a ledge, you clear it)
    HAND_KEEP: 90,                         // a JUMP pressed while a pull hook is still reeling you in is kept this long (frames): you hop when you arrive
    DUCK_BOB: 0.16,                        // rubber ducks rock on the waves this much (tiles)…
    DUCK_WAVE: 100,                        // …once every this many frames
    DUCK_SINK: 0.55,                       // a wobbly duck sinks this fast while you stand on it (tiles/s)…
    DUCK_FLOAT: 0.8,                       // …and bobs back up this fast when you're off it
    DUCK_UNDER: 0.85,                      // sunk deeper than this, it's under: you're in the water
    WARP_POP: 9,                           // a warp box pops you out of its twin this fast…
    WARP_COOL: 45,                         // …and won't warp you again for this many frames
    // Round 5
    SLIDE_ACC: 14,                         // on a playground slide you speed up downhill (tiles/s², more on a steep one)…
    SLIDE_MAX: 12,                         // …to this, along it: you can't stop on a slide
    SLIDE_PUSH: 5,                         // ◀ ▶ add or take this much of the speeding up
    SLIDE_LIP: 8,                          // a slide with a lip flicks you up this fast as you fly off its end (× lip)
    TUBE_SPEED: 14,                        // inside a marble tube you zoom along it this fast (tiles/s), uphill too…
    TUBE_OUT: 13,                          // …and shoot out of its far end this fast, the way it points (× power)
    TUBE_GRAB: 0.75,                       // its mouth swallows you when your middle comes this close
    TUBE_COOL: 30,                         // frames before a tube takes you in again
    HAMMER_HEAD: 0.55,                     // a swinging hammer's head (radius, tiles)…
    HAMMER_BONK: 9,                        // …bonks you the way it's swinging this fast…
    HAMMER_UP: 7,                          // …and up this fast (never back to the flag by itself)
    HAMMER_COOL: 30,                       // frames before the same hammer can bonk you again
    // Bonus: the Happy Wheels pieces
    DROP_WARN: 30,                         // a falling spike shakes this many frames after you pass under it…
    DROP_REACH: 1.2,                       // …(your middle within this of its middle, anywhere below it)…
    DROP_G: 45, DROP_MAX: 20,              // …then falls (tiles/s², tiles/s), breaks on the floor…
    DROP_BACK: 180,                        // …and is back on the ceiling after this
    CRUSH_SLAM: 10, CRUSH_HOLD: 30, CRUSH_RISE: 60,   // a crusher slams in this many frames, holds, lifts slowly (frames; per-crusher slam/hold/rise)
    BOOST: 18,                             // a boost pad fires you its way this fast (tiles/s; × power)…
    BOOST_TIME: 40,                        // …and for this many frames the floor doesn't slow you to a run (only a gentle drag)
    MINE_V: 21,                            // a landmine blows you up this fast (≈ 5.8 tiles; × power)…
    MINE_SIDE: 4,                          // …and away from its middle this fast
    MINE_BACK: 150,                        // frames before it's armed again
    DART_SPEED: 6,                         // a dart shooter's darts fly this fast (tiles/s; per-shooter speed)…
    DART_LEN: 0.7,                         // …and are this long
    DART_WARN: 30,                         // its muzzle glows this many frames before each shot
    // Bonus round 3: saws, wrecking balls, the spike chase, glass, barrels
    SAW_R: 0.9,                            // a buzzsaw's radius (tiles; per-saw r): touching it = back to the flag
    BALL_R: 1.2,                           // a wrecking ball's radius (tiles; per-ball r)…
    BALL_BONK: 15,                         // …it knocks you the way it's swinging this fast…
    BALL_UP: 9,                            // …and up this fast (it never kills by itself: where it throws you might)
    BALL_COOL: 30,                         // frames before the same ball can knock you again
    CHASE_SPEED: 4.5,                      // the spike chase creeps this fast (tiles/s; a run is 6.5; per-chase speed)…
    CHASE_DELAY: 45,                       // …starting this many frames after you step into its zone (per-chase delay)
    GLASS_V: 17,                           // glass smashes under a landing this fast (a drop of ≈ 3.8 tiles; a jump lands at 14)…
    GLASS_VX: 12,                          // …or hit side-on this fast (a boost; a run is 6.5), or by a barrel's blast…
    GLASS_KEEP: 0.6,                       // …and you crash on through it with this share of your speed
    GLASS_BACK: 360,                       // frames until a smashed pane is back
    BARREL_R: 2.6,                         // a barrel's blast reaches this far from its middle…
    BARREL_V: 14,                          // …throwing you away from it this fast…
    BARREL_UP: 16,                         // …and up this fast (≈ 3.4 tiles; up to 6 more if you're above it)
    BARREL_FUSE: 8,                        // a blast sets off barrels near it after this many frames (a chain)
    BARREL_BACK: 300,                      // frames until a barrel is back
    // The Puzzle Wing
    LEVER_V: 0.5,                          // run through a lever faster than this (tiles/s) and it flips the way you're going
    CRATE_WAIT: 5,                         // lean on a crate this many frames and it starts to slide…
    CRATE_PUSH: 12,                        // …one tile in this many frames (you follow it)
    CRATE_FALL: 5,                         // a crate falls one tile in this many frames
    CRATE_BELT: 18,                        // a belt carries a crate one tile in this many frames
    CRATE_SMASH: 3,                        // a crate that falls this many tiles smashes glass it lands on
};

// Tile alphabet for maps. Anything else is a checker error.
export const TILE = {
    EMPTY: '.', SOLID: '#', ONEWAY: '=', SPIKES: '^', SPIKES_DOWN: 'v', LADDER: 'H', START: 'S', GOAL: 'G',
    ICE: 'I', BELT_L: '<', BELT_R: '>', SPONGE: 'T', CRUMBLE: 'C', WATER: '~',
    TICK_RED: 'R', TICK_BLUE: 'B',         // tick-tock blocks (solid on their half of the beat)
    VELCRO: 'W',                           // a velcro wall: solid; slide down it, jump off it
    FISH: 'F',                             // a pond full of snappy fish: fall in (below its surface's top half) and it's back to the flag
};
/** Puzzle colours (levers, plates, doors, keys, locks): each also has its own shape, so colour is never the only clue. */
export const COLORS = ['red', 'blue', 'green', 'yellow'];
export const TILE_CHARS = new Set(Object.values(TILE));
/** Tiles you stand on (and bump into). Crumble blocks are solid until they fall; tick-tock blocks come and go (World.solidAt). */
export const SOLID_TILES = new Set(['#', 'I', '<', '>', 'T', 'C', 'W']);
export const TICK_TILES = new Set(['R', 'B']);

// Device fields the checker validates (type → required numeric/str fields).
export const DEVICES = {
    spring:  ['x', 'y'],                   // jack-in-the-box; dx: -1|0|1 throws you sideways (kick tiles/s, default 8), power (×SPRING_V)
    cannon:  ['x', 'y', 'aim'],            // aim: [[vx,vy]] fixed or [[a],[b]] sweeping; period frames; power
    fan:     ['x', 'y', 'w', 'h', 'ax', 'ay'],   // a push zone (tiles/s²); `lift`: how fast it carries a paper plane up (tiles/s, default ay × PLANE_FAN)
    magnet:  ['x', 'y', 'r', 'pull'],      // pulls you toward (x, y) inside radius r
    rope:    ['x', 'y', 'len'],            // a yo-yo swing anchored at (x, y)
    vine:    ['x', 'y', 'len'],            // a jungle vine hanging from its peg (x, y): hold JUMP to catch it anywhere along len; snap: frames before it breaks; to + period: the peg rides a rail (like a toy car)
    mover:   ['x', 'y', 'w', 'to', 'period'],   // a toy car shuttling (x,y) ↔ to [x,y]; stand on top
    seesaw:  ['x', 'y', 'half'],           // a ruler on an eraser: pivot (x, y), half-length
    lowg:    ['x', 'y', 'w', 'h'],         // balloon zone
    flip:    ['x', 'y', 'w', 'h', 'dir'],  // dir 'up' = fall to the ceiling, 'down' = back to normal
    coin:    ['x', 'y'],
    flag:    ['x', 'y'],                   // checkpoint
    portal:  ['x', 'y', 'to'],             // hub doors
    sign:    ['x', 'y', 'text'],
    bumper:  ['x', 'y', 'r'],              // a pinball bumper, centre (x, y), radius r: touch it and it knocks you away; power
    bubble:  ['x', 'y'],                   // a bubble wand's bubble at (x, y): touch it to float inside; ◀ ▶ steer, JUMP pops; rise (tiles/s)
    train:   ['path', 'w', 'speed'],       // a toy train: a platform w wide looping along path [[x,y],…] (its top-left) at speed tiles/s
    plane:   ['x', 'y', 'dir'],            // a paper plane on its stand: centre x, top y, flying dir ±1. Touch it to ride; hold JUMP to pull up; ◀/▶ away from dir lets go
    pogo:    ['x', 'y'],                   // a pogo stick stand (tile x, y): touch it and you bounce everywhere (even on spikes) until water or a rack
    rack:    ['x', 'y'],                   // a pogo rack (tile x, y): touch it and you put the pogo stick down
    button:  ['x', 'y', 'gate'],           // a floor button (tile x, y): stand on it and gate `gate` opens for `time` frames
    gate:    ['x', 'y', 'w', 'h'],         // a toy-castle gate: solid tiles (x, y, w, h) unless its button holds it open; or a timed shutter: period + open (frames open at the start of each period) + phase
    hook:    ['x', 'y'],                   // a hook for the sticky hand (JUMP in the air near it): swing from it; pull: true reels you in
    duck:    ['x', 'y', 'w', 'to', 'period'],   // a rubber duck boat floating on the water (top-left x, y), drifting to `to` and back; sink: true sinks while you stand on it
    warp:    ['x', 'y', 'to'],             // a warp toy box (tile x, y): land on it and you pop out of box `to`; g: -1 for a box on the ceiling
    // Round 5
    slide:   ['x', 'y', 'to'],             // a playground slide: its surface from the top end (x, y) down to `to` [x, y]; lip: a flick up off the bottom (× SLIDE_LIP)
    tube:    ['path'],                     // a marble tube: its centre line [[x,y],…]; in at the first point's mouth, out of the last; power (× TUBE_OUT)
    wheel:   ['x', 'y', 'r', 'seats', 'w', 'period'],   // a toy Ferris wheel: centre (x, y), radius r, `seats` seats w wide that ride round once every `period` frames; dir 1 clockwise, -1 not
    hammer:  ['x', 'y', 'len', 'amp', 'period'],        // a swinging toy hammer: pivot (x, y), arm len, swings ±amp radians and back every `period` frames; phase; r (head)
    // Bonus: the Happy Wheels pieces
    dropper: ['x', 'y'],                   // a falling spike hanging in tile (x, y): pass under it and it shakes, then drops; reach
    crusher: ['x', 'y', 'w', 'h', 'to', 'period'],     // a spiky block (top-left x, y; w × h) that slams to `to` [x, y] and lifts back, once a period; phase, slam, hold, rise; touching it = back to the flag
    boost:   ['x', 'y', 'dir'],            // a boost pad on the floor of tile (x, y), w wide (default 2): fires you dir ±1 at BOOST × power; lift (tiles/s up)
    mine:    ['x', 'y'],                   // a landmine on the floor of tile (x, y): touch it and BOOM, up you go (× power); rearms
    shooter: ['x', 'y', 'dir', 'period'],
    saw:     ['x', 'y'],                   // a buzzsaw centred on (x, y), radius r (SAW_R); to [x, y] + period (+ phase): it slides along a rail and back
    ball:    ['x', 'y', 'len', 'amp', 'period'],   // a wrecking ball on a chain: pivot (x, y), chain len, swings ±amp radians and back every period frames; phase; r (BALL_R)
    chase:   ['x', 'y', 'w', 'h', 'dir'],  // the spike chase: step into zone (x, y, w, h) and after `delay` a wall of spikes sweeps it 'r' | 'l' | 'u' | 'd' at `speed`; back to the flag resets it
    glass:   ['x', 'y', 'w', 'h'],         // a glass pane filling tiles (x, y, w, h): solid, but a hard landing, a fast side-on hit or a barrel's blast smashes it (you crash through); back after GLASS_BACK
    // The Puzzle Wing
    lever:   ['x', 'y', 'color'],          // a lever standing in tile (x, y): run through it ▶ and it flips on, ◀ off (on: starts on; once: flips only once); a barrel's blast flips it too
    plate:   ['x', 'y', 'color'],          // a pressure plate on the floor of tile (x, y): on while you or a crate is on it
    door:    ['x', 'y', 'w', 'h', 'color'],// a colour door filling tiles (x, y, w, h): open while its colour is on (any lever on or plate pressed); shut: true is the other way round
    key:     ['x', 'y'],                   // a key in tile (x, y): touch to take it (color, default yellow)
    lock:    ['x', 'y', 'w', 'h'],         // a locked toy box filling tiles (x, y, w, h): walk into its side with a key of its colour and it opens for good; standing on it leaves it shut (step: true, a box you climb, never meant to open)
    crate:   ['x', 'y'],                   // a toy crate in tile (x, y): lean on it to push it a tile at a time; falls, stacks, rides belts, holds plates down; lost in spikes, water or a pit → back home (↺ also sends crates home)
    barrel:  ['x', 'y'],                   // an explosive barrel standing in tile (x, y): touch it (or a dart, saw, ball, crusher, falling spike or another blast does) and KABOOM: it throws you away and up, smashes glass, sets off barrels near it  // a dart shooter in tile (x, y) firing 'l' | 'r' | 'u' | 'd' every period frames (phase, speed); darts fly till a wall
};
