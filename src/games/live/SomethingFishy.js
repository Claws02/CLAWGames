// ============================================================
// SOMETHING FISHY — the rules (no DOM: the host runs this, every screen draws it).
//
// Every phone gets a secret word. Everybody's is the same except the fish's,
// and the fish isn't told: work out whether it's you. In turn, say ONE word
// about yours out loud. Then argue, and vote on your phone. A caught fish can
// still save itself by picking the shoal's word. Two fish in a room of eight up.
//
// Phone against TV: the TV runs the show (whose turn, the clock, who has voted,
// the reveal). Only your phone shows your word and takes your vote. With no TV,
// every phone shows the show as well.
// ============================================================
import { rng, r2, shuffle, Events } from './util.js';
import { PAIRS } from './words.js';

export default {
    type: 'somethingfishy', min: 3, max: 12, lerp: [],

    create({ n, seed, quick = false }) {
        const rand = rng(seed), ev = new Events();
        const rounds = quick ? 1 : n >= 9 ? 2 : 3, turnS = quick ? 3 : n >= 9 ? 9 : 13, talkS = quick ? 25 : n >= 8 ? 60 : 50;
        const pairs = shuffle(PAIRS, rand), score = new Array(n).fill(0), away = new Array(n).fill(false);
        let round = 0, ph = '', pt = 0, words = [], fish = [], order = [], turn = 0, votes = [], out = -1, caught = false, options = [], guess = {}, gain = [], done = false;
        const here = () => [...Array(n).keys()].filter(i => !away[i]);
        const go = (p, t) => { ph = p; pt = t; ev.add('ph'); };
        function deal() {
            round++;
            const flip = rand() < 0.5 ? 1 : 0, pair = pairs[round - 1];
            words = [pair[flip], pair[1 - flip]];                 // [the shoal's, the fish's]
            fish = shuffle(here().length >= 3 ? here() : [...Array(n).keys()], rand).slice(0, n >= 8 ? 2 : 1);
            order = shuffle([...Array(n).keys()], rand);
            // The fish never opens: a first clue with nothing to go on isn't a fair one.
            while (fish.includes(order[0])) order.push(order.shift());
            votes = new Array(n).fill(-1); out = -1; caught = false; guess = {}; gain = new Array(n).fill(0); turn = -1;
            const decoys = shuffle(PAIRS.filter(p => p !== pair).map(p => p[0]), rand).slice(0, 5);
            options = shuffle([words[0], ...decoys], rand);
            go('word', quick ? 2 : 7);
        }
        function next() {
            do turn++; while (turn < n && away[order[turn]]);
            if (turn >= n) go('talk', talkS); else go('clue', turnS);
        }
        function count() {
            const c = new Array(n).fill(0);
            votes.forEach(v => { if (v >= 0) c[v]++; });
            const top = Math.max(...c), who = c.map((v, i) => (v === top ? i : -1)).filter(i => i >= 0);
            out = top > 0 && who.length === 1 ? who[0] : -1;       // a tie: nobody is thrown back
            caught = out >= 0 && fish.includes(out);
            ev.add(caught ? 'caught' : 'missed', 0, 0, out);
            go('reveal', quick ? 2 : 6);
        }
        function tally() {
            votes.forEach((v, i) => { if (v >= 0 && fish.includes(v) && !fish.includes(i)) gain[i] += 100; });
            for (let i = 0; i < n; i++) if (!fish.includes(i) && caught) gain[i] += 50;
            fish.forEach(f => {
                if (!caught || f !== out) gain[f] += 150;           // slipped through the net
                else if (guess[f] === words[0]) gain[f] += 100;    // caught, but knew the word
            });
            gain.forEach((g, i) => { score[i] += g; });
            ev.add('tally'); go('score', quick ? 2 : 9);
        }
        deal();
        return {
            seats: n, bots: 0,
            step(dt) {
                if (done) return;
                pt -= dt;
                if (ph === 'clue' && away[order[turn]]) return next();
                if (ph === 'talk' && pt > 3 && here().length && here().every(i => votes[i] >= 0)) pt = 3;
                if (ph === 'guess' && guess[out] && pt > 1) pt = 1;
                if (pt > 0) return;
                if (ph === 'word' || ph === 'clue') next();
                else if (ph === 'talk') count();
                else if (ph === 'reveal') { if (caught && !away[out]) go('guess', quick ? 4 : 14); else tally(); }
                else if (ph === 'guess') tally();
                else if (ph === 'score') { if (round >= rounds) done = true; else deal(); }
            },
            input(s, m) {
                if (!(s < n) || m.k !== 'b') return;
                const id = String(m.id);
                if (id === 'said' && ph === 'clue' && order[turn] === s && turnS - pt > 0.8) { ev.add('said', 0, 0, s); next(); }
                else if (id[0] === 'v' && ph === 'talk') {
                    const v = Number(id.slice(1));
                    if (Number.isInteger(v) && v >= 0 && v < n && v !== s) { if (votes[s] < 0) ev.add('vote', 0, 0, s); votes[s] = v; }
                } else if (id[0] === 'g' && ph === 'guess' && s === out && !guess[s]) { const o = options[Number(id.slice(1))]; if (o) guess[s] = o; }
            },
            away(s, on) { away[s] = on; },
            get done() { return done; },
            view(s) {
                const open = ph === 'reveal' || ph === 'guess' || ph === 'score';
                const v = { ph, pt: r2(Math.max(0, pt)), r: round, rs: rounds, nf: fish.length, up: ph === 'clue' ? order[turn] : -1, on: ph === 'clue' ? order[turn + 1] ?? -1 : -1, k: turn + 1, n, voted: votes.map(x => (x >= 0 ? 1 : 0)), ev: ev.view() };
                // The words, the votes and the fish leave the host only once the votes are in.
                if (open) Object.assign(v, { out, caught: caught ? 1 : 0, votes });
                if (ph === 'score') Object.assign(v, { fish, words, gain, g: caught ? guess[out] || null : null });
                if (ph === 'guess' && s === out) v.opts = options;
                if (s >= 0) v.me = { word: fish.includes(s) ? words[1] : words[0], vote: votes[s] };
                return v;
            },
            board() { return { seats: score.map((x, i) => [x, away[i] ? 'away' : ph === 'talk' ? (votes[i] >= 0 ? 'voted' : '') : '']) }; },
            result() { const best = Math.max(...score); return { scores: score.slice(), won: score.map((v, i) => (v === best ? i : -1)).filter(i => i >= 0) }; },
            _: { get ph() { return ph; }, get fish() { return fish; }, get words() { return words; }, get order() { return order; }, get turn() { return turn; }, votes: () => votes, options: () => options, score },
        };
    },
};
