// What the pages say to the machines that make link previews (qa/biz/stamp.mjs writes it in), and the play/ pages:
// one small page a game, with that game's own words and picture, which opens the game.
import { roster } from './roster.mjs';
export const PAGES = [
    { file: 'index.html', url: '', title: 'CLAW Games: party games for one phone or twelve', say: 'Free party games, puzzles and board games in your browser. Share one phone, play on your own phones, or put it on the TV. Nothing to install.', picture: 'assets/share/home.jpg', alt: 'Six games from CLAW Games being played' },
    { file: 'privacy.html' }, { file: 'terms.html' }, { file: 'refunds.html' },
];
// A few games say it better in fewer words than their own rules do.
const SAY = {
    planet: 'A crab, a very small planet, and shooting stars. Grow a city of crabs and catch the stars before they flatten it.', potty: 'A porta potty with wings, a lot of hills and not much fuel. How far can you fly?', hole: 'You are a hole in the street. Swallow hydrants, cars, buses, then whole buildings.', holecity: 'Two holes, one city. Swallow more of it than your rival.', shelf: 'A capsule claw machine and a cabinet of 60 plush critters to collect.', parkour: 'You, tiny, in a giant toy room: bounce, swing, slide and walk on the ceiling.',
    memorymatch: 'Twelve pairs and one lone jackpot. Turn two on your go, and remember where they were.', bombpass: 'One lit bomb, and neither of you wants it. Bat it back before it blows.', highnoon: 'Pace away, turn, and draw first. A duel on one phone.', barrage: 'A fort each, a cannon each. Knock theirs down first.', vaultheist: 'One round as the thief, one as the guard. Get the gold home, or catch them in your torchlight.', express: 'A fight on the roof of a moving train. Duck for the low bridge.', minecart: 'Mine carts that never stop. Throw the switches, grab the gems, miss the TNT.', turfwar: 'Two paint rollers, one yard. Cover more of it in your colour.', lilypad: 'Every lily pad sinks under you. Keep hopping, and be the last one dry.', rooftop: 'A race over the rooftops at night. Swipe to jump the gaps and slide under the signs.', blockparty: 'The DJ dances a phrase. Copy it, on the beat.', riftdive: 'A race straight down a glowing rift: through the rings, round the red shards.', balloonpump: 'Pump your balloon bigger than theirs. Too much, and it pops.', musicalchairs: 'One chair too few. When the music stops, run.', bumpercars: 'Bumper cars at the fair. Shove them into the live rail, and stay off it yourself.', kartgp: 'Kart races on five circuits, side by side on one phone.', redlight: 'Run on green, freeze on red. Still moving? Back to the start.', tag: 'One of you is it. Pass it on: whoever is it the longest loses.', balloontoss: 'Toss a water balloon back and forth, a step further each time.', minigolf: 'Crazy golf on themed courses, with par, a scorecard and trick shots.', bowling: 'Two neon lanes, side by side, one each.', sackrace: 'Hop across the meadow in a sack, in rhythm.', snowball: 'Run, throw, and hide behind the snow walls.', pancakes: 'Drop pancakes on your plate and build the taller stack.', shellgame: 'Three cups, one pea. Keep your eye on it.', brainrot: 'One claw, one tower, silly plush critters. Don’t be the one who drops it.', sweeper: 'A crane arm sweeps round at ankle height. Keep jumping, and be the last one on the deck.', coinrush: 'Twenty seconds, and coins everywhere.', skyfall: 'Meteors are coming. Run out of the shadows, and be the last one standing.',
    codebreaker: 'Set a secret code of four coloured pegs, then crack theirs first.', chompchamps: 'Balls pour into the arena. Chomp your own colour, and leave the bombs.', animalstack: 'One wobbly pile of animals on a tiny island. Don’t be the one who knocks it into the sea.', pinball: 'A claw-machine pinball table each. Flip, nudge, and don’t tilt.',
    sumospheres: 'Everybody on a glass ball, on one stone ring. Knock the others off.', lightcycles: 'Two bikes, solid trails behind them. Don’t hit a wall.', tankclash: 'Aim, fire, and use the cover. First to land three hits wins.', speedboat: 'One river, two boats. Find the gate in every line of rocks.', lootcatch: 'Coins and gems among the bombs. Pick the right lane.', penalty: 'A shootout under the lights: one shoots, one keeps, then swap.', clearout: 'Sling your discs through the gap. First to empty their own side wins.', treeclimb: 'Thirty seconds up a tree. Tap the side with the leaf.', puck: 'One puck, one table, a goal at each end.', sortrush: 'A shape flashes up. Slam the matching button first.',
};
const short = t => { let out = ''; for (const s of String(t).replace(/\s+/g, ' ').split(/(?<=[.!?])\s/)) { if (/^(Lay the phone|Turn the phone|Hold the phone)/.test(s)) continue; if ((out + ' ' + s).length > 158) break; out = `${out} ${s}`.trim(); } return out || `${String(t).slice(0, 150).replace(/\s\S*$/, '')}…`; };
const extra = { solo: 'Free, in your browser.', arcade: 'Free, in your browser.', party: 'Free, against a friend or a bot.', room: 'Free, with everyone on their own phone.' };
export const words = g => { const s = (SAY[g.id] || short(g.blurb)).replace(/ — /g, ': '); return `${s} ${extra[g.kind]}`; };

export async function made({ SITE, tags, esc }) {
    const out = {};
    for (const g of await roster()) out[`play/${g.id}/index.html`] = `<!DOCTYPE html>
<html lang="en">
<!-- Made by qa/biz/stamp.mjs from src/site.js and the game's own list. Don't edit. -->
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#ff5fa2">
    <title>${esc(g.title)} · ${esc(SITE.name)}</title>
    ${tags({ url: `play/${g.id}/`, title: `${g.title} · ${SITE.name}`, say: words(g), picture: `assets/share/${g.id}.jpg`, alt: `${g.title} being played` })}
    <script>
        // (after the page has loaded: a preview maker that runs scripts reads the tags above first)
        addEventListener('load', function () { setTimeout(function () { var l = location, q = l.search.replace(/^\\?/, ''); if (!/(^|&)from=/.test(q)) q = (q ? q + '&' : '') + 'from=link'; l.replace('../../?play=${g.id}&' + q + l.hash); }, 60); });
    </script>
    <style>body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px; text-align: center; font: 700 20px/1.4 Nunito, system-ui, sans-serif; color: #2b1240; background: linear-gradient(160deg, #ffd23f, #ff9f1c 30%, #ff5fa2 65%, #8b5cf6); } a { display: inline-block; margin-top: 16px; padding: 14px 26px; border-radius: 16px; background: #2b1240; color: #ffd23f; text-decoration: none; }</style>
</head>
<body><h1>${esc(g.title)}</h1><a href="../../?play=${g.id}">Play it now</a></body>
</html>
`;
    return out;
}
