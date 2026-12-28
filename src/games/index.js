// ============================================================
// CLAWGames' OWN GAMES — the ones HundredBlockDash doesn't get.
//
// claw-core's registry tables are the roster both apps read. A game that
// belongs to the arcade alone adds its rows here, at startup, and hands its
// file to MinigameManager.registerMinigame. Nothing in claw-core changes, so
// HundredBlockDash never deals it. docs/ADDING_A_GAME.md is the checklist.
//
// Imported first thing in main.js, before any screen reads the roster.
// ============================================================
import {
    MG_TYPES, MG_INFO, MG_ORIENTATIONS, MG_ORIENTATION_MAP, MG_WATCHDOG_MS,
    MG_NET, MG_SHAPE, MG_PROFILE, MG_PARALLEL, MG_NET_INFO, MG_SOLO_MS,
} from '../claw-core/config/MinigameRegistry.js';
// A namespace import, not a named one: if a phone serves this file fresh and an
// older claw-core from its cache (Pages caches for 10 minutes), a missing
// named export would stop the whole app loading. This way the arcade still
// boots, just without its own games until the cache catches up.
import * as MinigameManager from '../claw-core/minigames/MinigameManager.js';

// The tabletop hold, worded for dice rather than golf balls.
MG_ORIENTATIONS.dicetable = {
    name: 'TABLETOP',
    subtitle: 'Lay it flat between you — it turns to whoever\'s up',
    huddle: false,
    upright: true,
    table: true,
    icon: '🎲',
    instructions: 'Lay the phone <b>flat on the table</b> between you: <b style="color:#ff3b3b">P1</b> at the <b>bottom</b> end, <b style="color:#3b8eff">P2</b> at the <b>top</b>.<br><br>You take it in <b>turns</b>. On your go the card <b>turns round to face you</b>: roll up to three times, tap dice to hold them, then pick a box and press <b>PLAY</b>.',
    thumbAnim: 'pulse',
};

// The same hold, worded for stacking.
MG_ORIENTATIONS.stacktable = {
    ...MG_ORIENTATIONS.dicetable,
    icon: '🐘',
    instructions: 'Lay the phone <b>flat on the table</b> between you: <b style="color:#ff3b3b">P1</b> at the <b>bottom</b> end, <b style="color:#3b8eff">P2</b> at the <b>top</b>.<br><br>You take it in <b>turns</b>. On your go the picture <b>turns round to face you</b>: drag to move the animal, <b>ROTATE</b> to turn it, <b>DROP</b> to let go.',
};

// The same hold, worded for Shut the Box.
MG_ORIENTATIONS.boxtable = {
    ...MG_ORIENTATIONS.dicetable,
    icon: '📦',
    instructions: 'Lay the phone <b>flat on the table</b> between you: <b style="color:#ff3b3b">P1</b> at the <b>bottom</b> end, <b style="color:#3b8eff">P2</b> at the <b>top</b>.<br><br>You each play your <b>whole box</b> in turn, and it <b>turns round to face you</b>: ROLL, then shut one tile, either die or the two added up.',
};

// The rest of the quick board games: the same hold, each in its own words.
const tableHold = (icon, how) => ({
    ...MG_ORIENTATIONS.dicetable, icon,
    instructions: `Lay the phone <b>flat on the table</b> between you: <b style="color:#ff3b3b">P1</b> at the <b>bottom</b> end, <b style="color:#3b8eff">P2</b> at the <b>top</b>.<br><br>${how}`,
});
MG_ORIENTATIONS.pigtable = tableHold('🐷', 'You take it in <b>turns</b>, and it <b>turns round to face you</b>. ROLL as often as you dare (a <b>1</b> loses this turn\'s points), then HOLD to bank them. First to <b>100</b>.');
MG_ORIENTATIONS.dotstable = tableHold('✏️', 'You take it in <b>turns</b>, and it <b>turns round to face you</b>. Tap between two dots to draw a line; close a box to claim it and <b>go again</b>.');
MG_ORIENTATIONS.mancalatable = tableHold('🫘', 'Your pits are the <b>near row</b>, your store on your <b>right</b>, and it <b>turns round to face you</b>. Tap a pit to sow its seeds round to the right.');
MG_ORIENTATIONS.tidetable = tableHold('🐚', 'You take it in <b>turns</b>, and it <b>turns round to face you</b>. Place your three shells, then slide one along a line each go. <b>Three in a row</b> wins.');
MG_ORIENTATIONS.gridtable = tableHold('#️⃣', 'You take it in <b>turns</b>, and it <b>turns round to face you</b>. Play in the <b>lit</b> board: the square you pick sends the other player to that board.');
MG_ORIENTATIONS.hotdicetable = tableHold('🔥', 'You take it in <b>turns</b>, and it <b>turns round to face you</b>. ROLL, tap the dice that score, then ROLL the rest or BANK. Nothing scoring loses the turn.');
MG_ORIENTATIONS.racetable = tableHold('🦀', 'Your <b>nest</b> is beside your start rock at <b>your side</b> (with two of you it <b>turns round to face you</b>). ROLL, then tap a racer to hop it round the reef. Land on a rival to splash it home; grab 🎁 shells for powers.');
MG_ORIENTATIONS.mazetable = tableHold('🌿', 'Your crab starts at <b>your end</b>; race it to the far side. It <b>turns round to face you</b>: each go, step one square or plant a kelp wall.');
MG_ORIENTATIONS.codetable = tableHold('🔐', 'First you each set a <b>secret code</b> while the other <b>looks away</b>. Then take turns guessing theirs; it <b>turns round to face you</b>. Hold 👁 to peek at your own code.');
MG_ORIENTATIONS.liartable = tableHold('🤥', 'Your dice hide under your cup: on your go, <b>hold the cup to peek</b> while the other player looks away. Bid how many of a face are on the table, or call <b>LIAR!</b>');

// Online only: played alone on every phone for a score (claw-core's
// SoloArena), so a room seats up to twelve. `onlineOnly` keeps them off the
// shared-screen grid, wheel and parties (Catalog.allTypes); Quick Play for
// one still has them.
const PHONE = { orientation: 'faceoff', net: 'parallel', shape: 'split', onlineOnly: true };

const GAMES = {
    stopclock: {
        ...PHONE,
        load: () => import('./StopClock.js'),
        info: { icon: '⏱️', title: 'STOP THE CLOCK', desc: 'Five target times. The clock starts, counts up for a second or so, then goes dark: tap STOP when you think the target has come round. The closer, the more points.' },
        netInfo: 'Five target times, the same on every phone. The clock counts up, then goes dark: tap STOP when you think the target has come round. 1000 points a round, minus a point for every 0.002 s you are off. Closest overall wins.',
        watchdogMs: 90000,
        profile: { genre: 'nerve', control: 'tap', wire: 'none', seats: [2, 4], live: false },
    },
    trivia: {
        ...PHONE,
        load: () => import('./Trivia.js'),
        info: { icon: '❓', title: 'TRIVIA', desc: 'Ten general-knowledge questions, four answers each, ten seconds a question. A right answer scores 100, plus up to 100 more for answering fast.' },
        netInfo: 'Ten questions, the same on every phone: Massachusetts, science, geography, history, TV, music, sport and food. Four answers, ten seconds each. A right answer scores 100, plus up to 100 more the faster you are. Highest total wins.',
        // Ten questions at up to ~12 s each: past the 90 s default round.
        watchdogMs: 160000, soloMs: 150000,
        profile: { genre: 'brain', control: 'tap', wire: 'none', seats: [2, 4], live: false },
    },
    higherlower: {
        ...PHONE,
        load: () => import('./HigherLower.js'),
        info: { icon: '🃏', title: 'HIGHER OR LOWER', desc: 'One card face up: is the next one higher or lower? Aces high, the same rank is a free pass, six seconds a call. Keep going until you call it wrong.' },
        netInfo: 'The same deck on every phone. Is the next card HIGHER or LOWER? Aces high, the same rank is a free pass, and you get six seconds a call. One wrong call and you are out: 10 points a right call, plus a bonus for calling fast. Longest run wins.',
        watchdogMs: 150000, soloMs: 150000,
        profile: { genre: 'brain', control: 'tap', wire: 'none', seats: [2, 4], live: false },
    },
    holecity: {
        load: () => import('./HoleCity.js'),
        info: { icon: '🕳️', title: 'LITTLE BIG CITY', desc: 'Lay the phone flat between you: your half of the screen is your own camera on one city. You are each a hole in the street. Drag in your half to move and swallow anything smaller than you: hydrants, cars, buses, shops, whole buildings. A hole 12% bigger than the other can swallow it (it loses a quarter of its size and comes back). Dodge the Crimson Rival, or grow big enough to eat it. Biggest hole after 60 seconds wins.' },
        netInfo: 'The same city on every phone, one hole each and the same Crimson Rival. Drag to move and swallow anything smaller than you; the more you eat, the bigger you get. Getting eaten by the Rival costs a quarter of your size. Biggest hole after 60 seconds wins.',
        orientation: 'faceoff',
        watchdogMs: 100000, soloMs: 90000,
        net: 'parallel',
        shape: 'split',
        profile: { genre: 'scramble', control: 'thumb', wire: 'none', seats: [2, 2], live: false },
    },
    yatzy: {
        load: () => import('./Yatzy.js'),
        info: { icon: '🎲', title: 'YATZY', desc: 'The full 13-box card. On your turn roll up to three times, tapping dice to hold the ones you want. Every open box in your column shows what it would score, so pick one and press PLAY. Score 63 or more in the top half for a +35 bonus. Highest total when both cards are full wins.' },
        orientation: 'dicetable',
        // No clock. Each turn pushes the watchdog on (extendWatchdog), so this
        // only has to cover the first turn.
        watchdogMs: 300000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    shutbox: {
        load: () => import('./ShutTheBox.js'),
        info: { icon: '📦', title: 'SHUT THE BOX', desc: 'A box of tiles 1 to 12 each. Roll two dice and shut ONE tile: either die\'s number, or the two added up (a 3 and a 4 shuts the 3, the 4 or the 7). When all three are already shut, you\'re stuck. Play your whole box, then the other player tries to beat it. Most tiles shut wins.' },
        orientation: 'boxtable',
        // No clock: each roll pushes the watchdog on (extendWatchdog).
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    pig: {
        load: () => import('./Pig.js'),
        info: { icon: '🐷', title: 'PIG', desc: 'Push your luck. On your go, roll one die as often as you dare: every roll adds to this turn\'s points, but roll a 1 and you lose them all and your go ends. HOLD to bank what you have. First to 100 wins.' },
        orientation: 'pigtable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    dotsboxes: {
        load: () => import('./DotsBoxes.js'),
        info: { icon: '✏️', title: 'DOTS AND BOXES', desc: 'Take turns drawing a line between two dots. Close the fourth side of a box to claim it, and go again. When every line is drawn, most boxes wins.' },
        orientation: 'dotstable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    mancala: {
        load: () => import('./Mancala.js'),
        info: { icon: '🫘', title: 'MANCALA', desc: 'Pick up the seeds in one of your pits and sow them one by one round to the right, into your store too. Last seed in your store: go again. Last seed in an empty pit on your side: capture it and everything opposite. When a side runs out, most seeds in the store wins.' },
        orientation: 'mancalatable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    liarsdice: {
        load: () => import('./LiarsDice.js'),
        info: { icon: '🤥', title: "LIAR'S DICE", desc: 'Five dice each, hidden under your cup. Bid how many of one face are on the whole table (yours and theirs): each bid must go up. Or call LIAR! and the cups come off: whoever was wrong loses a die. Lose all five and you are out.' },
        orientation: 'liartable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    tidelines: {
        load: () => import('./TideLines.js'),
        info: { icon: '🐚', title: 'TIDE LINES', desc: 'Three shells each. Take turns placing them on the points, then slide one along a line to the empty point next to it. Three of yours in a straight row wins. A player who can\'t move loses.' },
        orientation: 'tidetable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    biggrid: {
        load: () => import('./BigGrid.js'),
        info: { icon: '#️⃣', title: 'BIG GRID', desc: 'Nine tic-tac-toes in one. The square you pick sends the other player to that board (a won or full board means anywhere). Win a small board with three in a row; win three boards in a row to win the game.' },
        orientation: 'gridtable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    hotdice: {
        load: () => import('./HotDice.js'),
        info: { icon: '🔥', title: 'HOT DICE', desc: 'Roll six dice and keep the ones that score (1s, 5s, three of a kind, a straight, three pairs). Roll the rest for more or BANK; a roll with nothing scoring loses the turn. All six scoring? Roll them all again. First to 3,000.' },
        orientation: 'hotdicetable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'nerve', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    clawrace: {
        load: () => import('./ClawRace.js'),
        info: { icon: '🦀', title: 'CLAW RACE', desc: 'Race your racers round the reef, 2 to 4 players. Any roll brings one out; a 6 rolls again; land on a rival to splash it home (not on a rock). Currents push you on, whirlpools pull you back, kelp tunnels jump ahead, and 🎁 shells give powers: extra roll, turbo, swap, shield. All yours home first wins.' },
        orientation: 'racetable',
        watchdogMs: 300000,
        net: 'local',
        shape: 'table',
        // 3–4 seats sit round the phone (it doesn't turn); bots fill the rest.
        profile: { genre: 'race', control: 'tap', wire: 'exact', seats: [2, 4], live: true },
    },
    kelpmaze: {
        load: () => import('./KelpMaze.js'),
        info: { icon: '🌿', title: 'KELP MAZE', desc: 'Race your crab to the far side. Each go, step one square or plant a kelp wall to slow the other crab down (six each). A wall can never close off a crab\'s last way through.' },
        orientation: 'mazetable',
        watchdogMs: 180000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    codebreaker: {
        load: () => import('./CodeBreaker.js'),
        info: { icon: '🔐', title: 'CODE BREAKER', desc: 'Each of you sets a secret code of 4 coloured pegs. Take turns guessing the other\'s: ● means a right colour in the right spot, ○ a right colour in the wrong spot. Crack it in fewer guesses to win. The other player can still finish cracking theirs, or forfeit.' },
        orientation: 'codetable',
        watchdogMs: 300000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'brain', control: 'tap', wire: 'exact', seats: [2, 2], live: false },
    },
    chompchamps: {
        load: () => import('./ChompChamps.js'),
        info: { icon: '😋', title: 'CHOMP CHAMPS', desc: 'Balls pour into the arena. Tap your half to make your character lunge and CHOMP whatever\'s in reach: your colour +1, the other colour −1, 🌟 gold +3, and a 💣 bomb stuns you for 2 seconds. Most points after 45 seconds wins.' },
        orientation: 'faceoff',
        watchdogMs: 90000,
        net: 'local',
        shape: 'arena',
        profile: { genre: 'scramble', control: 'tap', wire: 'events', seats: [2, 2], live: false },
    },
    pinball: {
        load: () => import('./Pinball.js'),
        info: { icon: '🕹️', title: 'CLAW PINBALL', desc: 'A claw-machine pinball table each, on your own half. Hold the left or right side to flip; flick up to nudge (three in a row TILTs). 120 seconds, highest score wins, and a drained ball is back in a second (your multiplier resets). Spell C-L-A-W in the top lanes to raise your multiplier. Clear the orange targets to light LOCK and send the other player an attack. With LOCK lit, the ramp feeds the claw: two prizes locked starts MULTIBALL, with jackpots on the ramp. The scoop starts missions; finish three for CLAW CRAZE.' },
        orientation: 'faceoff',
        // A 120 s clock of its own, plus the result: past the manager's 90 s default.
        watchdogMs: 150000,
        // Attacks cross between the tables, so it is one simulation.
        net: 'local',
        shape: 'split',
        profile: { genre: 'scramble', control: 'tap', wire: 'events', seats: [2, 2], live: false },
    },
    animalstack: {
        load: () => import('./AnimalStack.js'),
        info: { icon: '🐘', title: 'ANIMAL STACK', desc: 'One wobbly pile of animals on a tiny island, taken in turns. On your go the CLAW crane holds an animal over the pile: drag to move it, ROTATE to turn it, DROP to let go. If anything falls into the sea, whoever dropped last loses. Twenty seconds a turn, then the claw lets go wherever it is.' },
        orientation: 'stacktable',
        // No match clock: each turn pushes the watchdog on (extendWatchdog).
        watchdogMs: 120000,
        net: 'local',
        shape: 'table',
        profile: { genre: 'nerve', control: 'thumb', wire: 'snapshot', seats: [2, 2], live: false },
    },
    sparksprint: {
        load: () => import('./sparkwright/Sparkwright.js'),
        info: { icon: '🔧', title: 'SPARKWRIGHT SPRINT', desc: 'A field-engineer platformer. Everyone gets the same level from the Sparkwright campaign and runs it in turn: ◀ ▶ to move, JUMP, and TOOL in a socket to fit a part — a spring, a gearbox, a resistor, a battery. Pick the wrong part and the maths says why (the fuse blows, the lift stalls). Fastest to the exit wins.' },
        orientation: 'upright',
        // A turn each, up to 75 s apiece; each turn pushes the watchdog on.
        watchdogMs: 120000,
        net: 'parallel',
        shape: 'relay',
        profile: { genre: 'race', control: 'thumb', wire: 'none', seats: [2, 4], live: false },
        soloMs: 100000,
    },
};

// Live-room games (src/games/live/): one game the whole room is in at once, run
// by the TV or, with no TV, by the phone that opened the room (Room.sendSim).
// They're dealt and scored like the phone games, but need a phone each, and
// `info.room` says how many players. They can't be played alone (Solo.js).
const live = type => () => import('./live/Phone.js').then(P => P.phoneGame(type));
const ROOM = { orientation: 'faceoff', net: 'parallel', shape: 'split', onlineOnly: true, watchdogMs: 600000, soloMs: 600000 };
Object.assign(GAMES, {
    pearlraid: {
        ...ROOM, load: live('pearlraid'),
        info: { icon: '🦪', title: 'CAPTURE THE PEARL', room: { min: 2, max: 12 }, desc: 'Two crews, one reef. Cross over, open their clams, and carry the real pearl home before you\'re tagged. Only your phone shows which of your own clams is the real one.' },
        profile: { genre: 'push', control: 'thumb', wire: 'none', seats: [2, 4], live: false },
    },
    blindcrew: {
        ...ROOM, load: live('blindcrew'),
        info: { icon: '🧭', title: 'BLIND CREW', room: { min: 2, max: 12 }, desc: 'Each crew sails one boat. The navigator\'s phone has the map; everyone else steers, sets the speed or drops the hook, and can\'t see the rocks. Talk! Seats swap every leg.' },
        profile: { genre: 'race', control: 'thumb', wire: 'none', seats: [2, 4], live: false },
    },
    floorislava: {
        ...ROOM, load: live('floorislava'),
        info: { icon: '🌋', title: 'FLOOR IS LAVA', room: { min: 2, max: 12 }, desc: 'The tiles crack, then sink. Leap the gaps, shove your friends, and be the last crab standing. Fall in and you crack tiles under everyone who\'s left. Three floors.' },
        profile: { genre: 'scramble', control: 'thumb', wire: 'none', seats: [2, 4], live: false },
    },
    somethingfishy: {
        ...ROOM, load: live('somethingfishy'),
        info: { icon: '🐟', title: 'SOMETHING FISHY', room: { min: 3, max: 12 }, desc: 'Every phone shows a secret word, and one of you has a different one without knowing it. Say one word each about yours, argue, then vote out the fish. 3 players or more.' },
        profile: { genre: 'brain', control: 'tap', wire: 'none', seats: [2, 4], live: false },
    },
});

for (const [type, g] of Object.entries(GAMES)) {
    if (typeof MinigameManager.registerMinigame !== 'function') break;
    if (!MG_TYPES.includes(type)) MG_TYPES.push(type);
    MG_INFO[type] = g.info;
    MG_ORIENTATION_MAP[type] = g.orientation;
    MG_WATCHDOG_MS[type] = g.watchdogMs;
    MG_NET[type] = g.net;
    MG_SHAPE[type] = g.shape;
    MG_PROFILE[type] = g.profile;
    if (g.onlineOnly) MG_INFO[type].onlineOnly = true;
    if (g.netInfo) MG_NET_INFO[type] = g.netInfo;
    if (g.soloMs) MG_SOLO_MS[type] = g.soloMs;
    // claw-core lists its parallel games once, at load; ours join afterwards.
    if (g.net === 'parallel' && !MG_PARALLEL.includes(type)) MG_PARALLEL.push(type);
    MinigameManager.registerMinigame(type, g.load);
}

// Games you can REMEMBER: pass the phone plays the same seed in turn, so the
// second player on a shared phone has watched the first one's answers. Rooms
// keep these off SURPRISE ME and the TV's wheel while a phone is shared
// (Together.fairPool). Flagged here, not in claw-core, so HundredBlockDash is
// untouched; a missing game is skipped.
for (const type of [
    'trivia',        // the same ten questions, the right answers lit up
    'higherlower',   // the same deck, in the same order
    'stopclock',     // the same five target times
    'shellgame',     // the same shuffles
    'balloonpump',   // the same hidden pop limits
    'sparksprint',   // the same level: P2 has watched P1 pick the right part
]) if (MG_INFO[type]) MG_INFO[type].memorable = true;
