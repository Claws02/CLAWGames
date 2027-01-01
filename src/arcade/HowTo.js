// ============================================================
// HOW TO — what each Play Together game is, how you win it, and what your
// thumb does, in a few words you can read across a room. Shown beside the
// game's film (Films.js) before every round, on the big screen and on phones.
//
// The registry's own descriptions are written for two people with one phone
// flat on a table between them ("your half", "turn the phone sideways"). In a
// room everyone holds their own, so these say it again for that.
//
//   GAMES[id] = { what, win, do: [[gesture, words], …], phone: { the same, where
//                 the game is different when every phone plays its own copy } }
//   how(id, { phones })     the one to show
//   gesture(name)           its little moving picture (inline SVG)
//
// Keep `what` to two short lines and each control to one.
// qa/howto.mjs fails if a game in the pool has no entry, or one runs long.
// ============================================================
const TURN = ['aim', 'On your go: slide to aim your ring, lift to tap'];
export const GAMES = {
    // ---- everyone at once, up to twelve ----
    sumospheres:   { what: 'Everyone rides a glass ball on one stone ring. Knock the others off before it crumbles.', win: 'Last one in the ring', do: [['drag', 'Drag and hold to roll your ball'], ['look', 'Keep one direction to build speed: fast balls hit harder']] },
    bumpercars:    { what: 'Bumper cars on a live rink. Shove the others into the electric rail.', win: 'First to 3 zaps, or the most at the bell', do: [['drag', 'Drag to drive (you will slide)'], ['tap', 'Tap for a boost. It takes 3 seconds to recharge']] },
    tag:           { what: 'One of you is IT, and a touch faster. Get rid of it, then get away.', win: 'IT for the least time after 45 seconds', do: [['drag', 'Drag to run'], ['look', 'Run up ramps and ladders, and down slides, to escape']] },
    musicalchairs: { what: 'Walk round the chairs while the band plays. There is always one chair too few.', win: 'Last one with a chair', do: [['drag', 'When SIT! goes up, drag toward a free chair'], ['look', 'Move too early and you freeze, so watch for fakes']] },
    snowball:      { what: 'A snowball fight with walls to hide behind. Three hits and you are out.', win: 'Last one standing', do: [['drag', 'Drag to run'], ['flick', 'Flick to throw. A longer flick goes further'], ['look', 'Let go and stand still to pack more snowballs']] },
    blockparty:    { what: 'The DJ dances a few moves. Dance them straight back, on the beat.', win: 'Most points', do: [['swipe', 'Swipe up, down, left or right to match the move'], ['tap', 'Tap to clap']] },
    sackrace:      { what: 'A sack race across the meadow. It is all about rhythm.', win: 'First to the flag', do: [['tap', 'Tap just as you land, when your ring turns green'], ['look', 'Two good hops in a row will clear a hay bale']] },
    coinrush:      { what: 'Coins rain down on the lawn for 20 seconds. Grab them, or knock them out of somebody.', win: 'Most coins. A 💎 counts as 3', do: [['drag', 'Drag to run'], ['tap', 'Tap to dash into people: they drop coins']] },
    turfwar:       { what: 'Everyone has a paint roller. Turn the yard your colour, right over everybody else\'s.', win: 'Most of the yard in your colour', do: [['drag', 'Drag to run and paint'], ['look', 'Grab a paint bomb for a big splat. Their wet paint slows you']] },
    skyfall:       { what: 'Meteors are coming down. A shadow grows where each one will land.', win: 'Last one standing. Two hits and you are out', do: [['drag', 'Drag to run out of the shadows'], ['look', 'Some are aimed right at you, so keep moving']] },
    sweeper:       { what: 'A crane arm sweeps the deck at ankle height, faster and faster.', win: 'Last one standing. You have 3 hearts', do: [['tap', 'Tap to jump the arm'], ['look', 'When it flashes amber, it is about to turn back']] },
    lightcycles:   { what: 'Your bike leaves a solid wall behind it. So does everybody else\'s.', win: 'A point for every rider you outlast, over 3 rounds', do: [['drag', 'Push up, down, left or right to turn'], ['look', 'Hit any wall, even your own, and you are out']] },
    redlight:      { what: 'Race to the traffic light. Anyone still moving on red goes back to the start.', win: 'First to the light', do: [['hold', 'Hold to run. Let go to stop'], ['look', 'You slide a little when you stop, so let go early']] },
    rooftop:       { what: 'A race across the rooftops at night. You run by yourself: you just jump and slide.', win: 'A point for every runner you beat, over 3 races', do: [['swipeup', 'Swipe up to jump gaps. Keep your finger down to go higher'], ['swipedown', 'Swipe down to slide under signs, or into somebody\'s legs']] },
    lilypad:       { what: 'Every lily pad sinks under you, and faster with two on it. Keep hopping.', win: 'A point for everyone you outlast, over 3 rounds', do: [['pull', 'Drag toward a pad until it lights up, then let go to hop'], ['look', 'Land on somebody\'s pad to stomp them off it']] },
    trivia:        { what: 'Ten questions, four answers each, and ten seconds to pick one.', win: 'Most points. Faster right answers score more', do: [['press', 'Tap an answer on your phone']], phone: { do: [['press', 'Tap your answer. Everyone gets the same questions']] } },
    higherlower:   { what: 'One card is face up. Is the next one higher or lower?', win: 'Longest run of right calls', do: [['press', 'Tap HIGHER or LOWER on your phone. You get 6 seconds'], ['look', 'One wrong call and you are out. Aces are high']] },
    stopclock:     { what: 'The clock starts, then goes dark. Stop it on the target time.', win: 'Closest over five rounds', do: [['press', 'Tap STOP on your phone when you think it is time']] },
    // ---- the live-room games ----
    pearlraid:     { what: 'Two crews, one reef. Sneak across, open their clams and bring the real pearl home.', win: 'The crew with the most pearls home', do: [['drag', 'Drag to swim. Sit on a clam to open it'], ['press', 'DASH to get away. It takes 4 seconds to recharge'], ['phone', 'Only your crew\'s phones show which of your clams is real']] },
    blindcrew:     { what: 'Each crew sails one boat. One phone has the map. Everyone else is steering blind.', win: 'The crew with the most treasure', do: [['talk', 'Navigator: tell your crew where the rocks are'], ['press', 'Everyone else: steer, set the speed or drop the hook'], ['look', 'You swap seats every leg']] },
    floorislava:   { what: 'The tiles crack, then sink into the lava. Keep leaping.', win: 'Last crab standing, over three floors', do: [['drag', 'Drag to run'], ['press', 'LEAP over gaps, and shove whoever you land by'], ['phone', 'Your phone shows a star on a tile that will hold']] },
    somethingfishy:{ what: 'Every phone shows the same secret word, except one. That one is the fish, and does not know it.', win: 'Find the fish, or be a fish nobody finds', do: [['phone', 'Hide your phone and read your word'], ['talk', 'In turn, say one word about it out loud'], ['press', 'Argue, then vote on your phone']] },
    // ---- up to four on the big screen; every phone at once in a bigger room ----
    snapstrike:    { what: 'A needle sweeps your bar. Stop it dead on the bullseye.', win: 'Highest total over 5 rounds', do: [['tap', 'Tap to lock the needle'], ['look', 'It gets faster and the target gets smaller']] },
    oddoneout:     { what: 'Every tile is the same shade, except one.', win: 'Most found in 30 seconds', do: [['tap', 'Tap the odd tile on your part of the screen'], ['look', 'A wrong tap locks you out for a moment']], phone: { do: [['tap', 'Tap the odd tile'], ['look', 'A wrong tap locks you out for a moment']] } },
    steadyhand:    { what: 'A target drifts around. Stay on it while it speeds up.', win: 'Longest time on the target', do: [['drag', 'Put your finger down and follow the target']] },
    lootcatch:     { what: 'Loot falls down four lanes, and most of it is bombs.', win: 'Biggest haul. A 💎 counts as 3', do: [['drag', 'Slide your basket under the 🪙 and 💎'], ['look', 'The basket is slow, so move early and dodge the 💣']] },
    balloonpump:   { what: 'Pump your balloon as big as you dare. Nobody knows where the limit is.', win: 'Most points over 5 rounds. The last one is double', do: [['hold', 'Hold to pump. Let go to stop'], ['look', 'A wobble means it is about to pop']], phone: { do: [['turn', 'Turn your phone sideways'], ['hold', 'Hold to pump. Let go to stop'], ['look', 'A wobble means it is about to pop']] } },
    pancakes:      { what: 'Pancakes slide back and forth over your plate. Stack them straight.', win: 'Tallest stack after 40 seconds', do: [['tap', 'Tap to drop one, when the ring is green']], phone: { do: [['turn', 'Turn your phone sideways'], ['tap', 'Tap to drop one, when the ring is green']] } },
    shellgame:     { what: 'See the pea, then watch the cups. Every shuffle is faster.', win: 'First to 3 rounds', do: [['tap', 'Tap left, middle or right, first'], ['look', 'A wrong cup puts you out of that round']] },
    gridrecall:    { what: 'Tiles flash, then vanish. Tap the pattern back from memory.', win: 'Win the most of 4 rounds', do: [['tap', 'Tap the tiles you saw, before anyone else does'], ['look', 'One wrong tile and you are out of that round']] },
    sortrush:      { what: 'A shape flashes up in the middle. Everybody races to the matching button.', win: 'First to 3', do: [['tap', 'Tap the matching shape on your part of the screen'], ['look', 'The buttons move every round']] },
    tankclash:     { what: 'Tanks, walls to hide behind, and not much room.', win: 'First to land 3 hits', do: [['two', 'Left thumb drives and aims. Right thumb fires']] },
    minigolf:      { what: 'Mini golf on a themed course, hills and windmills included.', win: 'Fewest strokes', do: [['pull', 'Drag back and let go to putt. Further is harder'], ['look', 'The dotted line shows where it will roll']], phone: { what: 'Three holes of mini golf, the same three on every phone.', win: 'Most golf points', do: [['pull', 'Drag back and let go to putt. Further is harder'], ['look', 'Slide back to where you started to call it off']] } },
    brainrot:      { what: 'One claw, one wobbly tower of plush critters, and everybody adds to it.', win: 'Do not be the one who knocks something off', do: [['drag', 'On your go: slide to aim the claw'], ['press', 'Press DROP. Wait too long and it drops anyway']] },
    clawrace:      { what: 'Race your crabs round the reef. Land on a rival to splash it back home.', win: 'All your racers home first', do: [TURN, ['look', 'Tap ROLL, then the racer to move. 🎁 shells give powers']] },
    // ---- races and duels for two; some are for every phone in a bigger room ----
    kartgp:        { what: 'Three laps of go-karts on a track picked at random.', win: 'First over the line', do: [['drag', 'Drag left and right to steer. Steer hard to drift'], ['tap', 'Tap to use what you got from a ? box']], phone: { what: 'Two laps against everyone, all on the same track. The others race beside you as ghosts.', win: 'Fastest time', do: [['drag', 'Drag left and right to steer. Steer hard to drift'], ['tap', 'Tap to fire your mushroom']] } },
    speedboat:     { what: 'A boat race down a rocky river. There is one gap in every line of rocks.', win: 'First to the flag', do: [['drag', 'Drag left and right to steer for the flags'], ['tap', 'Tap to change gear: slow, cruise, flat out']], phone: { what: 'The same river on every phone. The others race beside you as ghosts.', win: 'Fastest to the flag' } },
    riftdive:      { what: 'A dive down a shaft into the Void. Rings speed you up, and shards send you tumbling.', win: 'First to the core', do: [['drag', 'Drag to steer through the rings']], phone: { what: 'The same dive on every phone. The others fall beside you as ghosts.', win: 'Fastest to the core' } },
    treeclimb:     { what: 'A leaf grows on the left or the right of your tree. Jump to it, and the next one grows.', win: 'Highest after 30 seconds', do: [['tap', 'Tap the side the leaf is on'], ['look', 'The wrong side drops you down']] },
    holecity:      { what: 'You are a hole in the street. Swallow anything smaller than you, and grow.', win: 'Biggest hole after 60 seconds', do: [['drag', 'Drag to move'], ['look', 'Stay away from any hole bigger than you']] },
    orbdeflect:    { what: 'Draw barriers of light to bounce the orb into the other core.', win: 'Knock out their 3 lives', do: [['drag', 'Draw a line in the orb\'s way']] },
    rhythmforge:   { what: 'Notes slide down the lanes. Hit each one as it lands.', win: 'Most points over 3 rounds', do: [['tap', 'Tap the lane as its note reaches the line']] },
    clearout:      { what: 'A wall with one small gap, and 4 discs each. Get yours out of your side.', win: 'First to empty their own side', do: [['pull', 'Drag a disc back and let go to sling it through']] },
    puck:          { what: 'Air hockey: one puck, two goals.', win: 'First to 5 goals', do: [['drag', 'Drag your mallet on your own side'], ['look', 'Be moving when you hit it for more speed']] },
    penalty:       { what: 'A penalty shootout. One shoots, one keeps, then you swap.', win: 'Most goals from 3 kicks each', do: [['pull', 'Shooting: drag back and let go. Further is harder'], ['drag', 'Keeping: slide along the line to dive']] },
    bombpass:      { what: 'One lit bomb, and neither of you wants it.', win: 'First to 3', do: [['tap', 'Tap to bat it back while it is on your side'], ['look', 'Tap too early and you miss your go']] },
    highnoon:      { what: 'A showdown. Pace away, and wait for the bell.', win: 'First to 3 rounds', do: [['hold', 'Hold to walk. Let go the moment the bell rings'], ['look', 'Let go too soon and you lose the round']] },
    barrage:       { what: 'Two forts, two cannons. Knock every piece of theirs off its stand.', win: 'Clear their fort, or have more left after 60 seconds', do: [['pull', 'Drag back to aim, and let go to fire']] },
    vaultheist:    { what: 'One sneaks in for the gold, the other walks the beat with a torch. Then you swap.', win: 'Most gold carried home', do: [['drag', 'Drag to walk'], ['look', 'A full second in the torchlight and the thief is caught']] },
    express:       { what: 'A shoving match on the roof of a moving train.', win: 'First to 2 rounds', do: [['drag', 'Drag to walk'], ['tap', 'Tap to lunge and shove'], ['hold', 'Hold to duck when the whistle blows: a low bridge is coming']] },
    minecart:      { what: 'Mine carts that never stop, on tracks you both can switch.', win: 'Most gems in 40 seconds', do: [['tap', 'Tap to throw the switch ahead of you'], ['look', 'Blue gems are worth 3. Keep off the TNT']] },
    balloontoss:   { what: 'Lob a water balloon back and forth, one step further apart each time.', win: 'Stay dry. Best of 3', do: [['tap', 'Tap as the ring closes on your hands']] },
    bowling:       { what: 'Two lanes side by side. Two frames each.', win: 'Most pins', do: [['drag', 'Slide the ball sideways to line it up'], ['flick', 'Flick up to bowl. Bend your flick to hook it']] },
    chompchamps:   { what: 'Balls pour in. Lunge, and eat the ones in your colour.', win: 'Most points after 45 seconds', do: [['tap', 'Tap to lunge and chomp'], ['look', '🌟 is worth 3. A 💣 stuns you']] },
    pinball:       { what: 'A pinball table each, and you can send trouble to the other one.', win: 'Highest score after 120 seconds', do: [['hold', 'Press the left or right side to flip'], ['swipeup', 'Flick up to nudge the table, but not too often']] },
    fourinarow:    { what: 'The classic. Drop a disc, and line up four.', win: 'First to four in a row', do: [TURN, ['look', 'Pick a column and your disc drops in']] },
    memorymatch:   { what: 'Twelve pairs and one jackpot, all face down.', win: 'Most pairs. The jackpot counts triple', do: [TURN, ['look', 'Turn over two cards. Find a pair and you go again']] },
    yatzy:         { what: 'Five dice, three rolls a turn, and thirteen boxes to fill.', win: 'Highest total when both cards are full', do: [TURN, ['look', 'Tap dice to keep them, roll again, then pick a box']] },
    shutbox:       { what: 'Twelve tiles each. Roll two dice, and shut a tile they make.', win: 'Most tiles shut', do: [TURN, ['look', 'Shut either die, or the two added up']] },
    pig:           { what: 'Roll as often as you dare. A 1 loses everything from this turn.', win: 'First to 100', do: [TURN, ['look', 'ROLL for more, or HOLD to keep what you have']] },
    dotsboxes:     { what: 'Draw lines between dots. Close a box and it is yours.', win: 'Most boxes', do: [TURN, ['look', 'Tap between two dots. Close a box and you go again']] },
    mancala:       { what: 'Scoop up the seeds in one pit, and sow them round the board.', win: 'Most seeds in your store', do: [TURN, ['look', 'End in your own store and you go again']] },
    tidelines:     { what: 'Three shells each. Place them, then slide them along the lines.', win: 'Three of yours in a row', do: [TURN] },
    biggrid:       { what: 'Nine games of tic-tac-toe in one. Your square picks the board they play next.', win: 'Win three boards in a row', do: [TURN, ['look', 'You have to play in the board that is lit up']] },
    hotdice:       { what: 'Roll six dice and keep what scores. Push your luck, or bank it.', win: 'First to 3,000', do: [TURN, ['look', '1s, 5s and threes of a kind score. Score nothing and you lose the turn']] },
    kelpmaze:      { what: 'Get your crab to the far side, and plant kelp in the other one\'s way.', win: 'First across', do: [TURN, ['look', 'Each go: take a step, or plant one of your 6 walls']] },
    liarsdice:     { what: 'Five hidden dice each. Bid on what everybody has, and lie about it.', win: 'Be the last with dice', do: [['phone', 'Only your phone shows your dice'], TURN, ['look', 'Raise the bid, or call LIAR!']] },
    codebreaker:   { what: 'You each set a secret code. Crack theirs before they crack yours.', win: 'Crack it in fewer guesses', do: [['phone', 'Only your phone shows your code'], TURN, ['look', '● is the right colour in the right spot, ○ the wrong spot']] },
    animalstack:   { what: 'One wobbly pile of animals on a tiny island. Take turns adding to it.', win: 'Do not be the one who makes it fall', do: [['drag', 'On your go: drag to move the animal'], ['press', 'ROTATE to turn it, DROP to let go']] },
};

/** What to show for `id`. phones: every phone is playing its own copy. Null for a game with no entry. */
export function how(id, { phones = false } = {}) {
    const g = GAMES[id];
    if (!g) return null;
    const { phone, ...base } = g;
    return phones && phone ? { ...base, ...phone } : base;
}

// ---- the little moving pictures: a phone, a thumb, and what it does ------------------
// Pure SVG and CSS (css/together.css moves them; reduced motion holds them still).
const THUMB = '<g class="g-thumb"><circle class="g-ring" cx="0" cy="0" r="13"/><circle class="g-dot" cx="0" cy="0" r="8.5"/></g>';
const PHONE = '<rect class="g-phone" x="14" y="3" width="36" height="58" rx="7"/>';
const at = (x, y, inner = THUMB) => `<g transform="translate(${x} ${y})">${inner}</g>`;
const ART = {
    drag:      `${PHONE}<path class="g-path" d="M24 44C24 30 40 36 40 20"/>${at(32, 32)}`,
    tap:       `${PHONE}${at(32, 34)}`,
    hold:      `${PHONE}<circle class="g-fill" cx="32" cy="34" r="17" pathLength="100"/>${at(32, 34)}`,
    flick:     `${PHONE}<path class="g-path" d="M32 48V18M25 25l7-8 7 8"/>${at(32, 40)}`,
    swipe:     `${PHONE}<path class="g-path" d="M32 17v30M22 32h20M28 21l4-5 4 5M28 43l4 5 4-5"/>${at(32, 32)}`,
    swipeup:   `${PHONE}<path class="g-path" d="M32 48V18M25 25l7-8 7 8"/>${at(32, 40)}`,
    swipedown: `${PHONE}<path class="g-path" d="M32 16V46M25 39l7 8 7-8"/>${at(32, 24)}`,
    pull:      `${PHONE}<path class="g-path" d="M32 20V46" stroke-dasharray="3 5"/><path class="g-path" d="M26 20l6-8 6 8"/>${at(32, 28)}`,
    two:       `<rect class="g-phone" x="3" y="13" width="58" height="38" rx="7"/>${at(18, 32)}${at(46, 32)}`,
    press:     `${PHONE}<rect class="g-btn" x="19" y="38" width="26" height="13" rx="5"/>${at(32, 44)}`,
    aim:       `${PHONE}<circle class="g-aim" cx="32" cy="22" r="9"/>${at(32, 42)}`,
    phone:     `${PHONE}<path class="g-eye" d="M21 32q11-12 22 0q-11 12-22 0z"/><circle class="g-pupil" cx="32" cy="32" r="4"/>`,
    turn:      `<g class="g-turn">${PHONE}<path class="g-path" d="M27 11h10"/></g>`,
    look:      '<path class="g-eye" d="M7 32q25-28 50 0q-25 28-50 0z"/><circle class="g-pupil" cx="32" cy="32" r="8"/>',
    talk:      '<path class="g-eye" d="M8 12h48v30H32L20 54V42H8z"/><path class="g-path" d="M18 22h28M18 32h18"/>',
};
export const gesture = name => `<svg class="gest g-${ART[name] ? name : 'look'}" viewBox="0 0 64 64" aria-hidden="true">${ART[name] || ART.look}</svg>`;

/** The controls as rows: picture, words. */
export const rows = list => `<ul class="ht-do">${list.map(([g, t]) => `<li class="ht-${g}">${gesture(g)}<span>${t}</span></li>`).join('')}</ul>`;
