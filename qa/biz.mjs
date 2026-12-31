// qa/biz.mjs: the business side of the arcade, on the real page and the real code, in jsdom (no browser, nothing drawn).
//   1. Direct links: every game's link opens that game; bad ids and invites go where they should.
//   2. Sharing: every kind of result screen gets its SHARE button, with that game's own link; off, it's as it was.
//   3. Every switch in its off position, drinking mode kept apart from anything sold, and what the app build leaves out.
// Each case is a fresh page in its own process.     Run: node qa/biz.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { appBuild, caseIn, one, run, tally } from './biz/page.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), me = import.meta.url;
await caseIn(me, { libs: { THREE: 'vendor/three.min.js', CANNON: 'vendor/cannon.min.js' } });
const { ok, done } = tally('biz'), all = cases => run(me, cases.map(c => ({ ...c, act: `const out = ${'{}'}; const r = await (async () => { ${c.act || ''} })(); return { r, solo: $('sg-body')?.dataset.game || '', away: $('arcade').hidden };` }))).then(rs => rs.map(r => ({ ...r, solo: r.act?.solo, away: r.act?.away, act: r.act?.r })));

if (process.argv.includes('--try')) { console.log(await one(me, JSON.parse(process.argv[process.argv.indexOf('--try') + 1]))); process.exit(0); }
const { roster } = await import('../scripts/roster.mjs'); const games = await roster();

console.log(`Direct links: ${games.length} games`);
const opened = await all(games.map(g => ({ search: `?play=${g.id}&from=share` })));
games.forEach((g, i) => { const r = opened[i], there = g.kind === 'solo' ? (g.id === 'critter' ? r.screen === 'critter' : r.screen === 'sologame' && r.solo === g.id) : g.kind === 'room' ? r.screen === 'together' : r.away === true; ok(there && !r.errors.length && r.search === '', `?play=${g.id} opens ${g.title}${there ? '' : ` (got ${r.screen}/${r.solo})`} ${r.errors[0] || ''}`); });
const A = await all([
    { search: '?play=nothing-like-it' }, { search: '?play=' }, { search: '?play=%3Cscript%3E' }, { search: '?play=__proto__' }, { search: '?play=snapstrike&solo=1' }, { search: '?play=BOWLING' }, { search: '?join=ABCD&play=bowling' }, { search: '?join=ABCD' }, { search: '?play=bowling', on: { links: false } }, { search: '?play=lightcycles', store: { 'claw.seats': { count: 4, bots: [false, true, true, true], tier: 'easy', who: [null, null, null, null] } } },
]);
for (const [i, what] of [[0, 'a game that isn’t there'], [1, 'an empty id'], [2, 'markup for an id'], [3, 'a trick for an id']]) ok(A[i].screen === 'home' && !A[i].away && !A[i].errors.length && A[i].search === '', `${what}: the home screen, and a clean address`);
ok(A[4].away && !A[4].errors.length, 'a high-score game with &solo=1 is played alone'); ok(A[5].away, 'capital letters are fine'); ok(A[6].screen === 'together' && !A[6].away, 'an invite comes before a game link'); ok(A[7].screen === 'together' && A[7].search === '', 'an invite link works as it always did'); ok(A[8].screen === 'home', 'links switched off: the home screen'); ok(A[9].away && !A[9].errors.length, 'a table of four and a game for two: it opens for two');

console.log('Sharing, on every kind of result screen');
const press = "const b = [...w.document.querySelectorAll('.share-btn')].filter(x => !x.hidden).pop(); b.click(); await new Promise(r => setTimeout(r, 1800)); return { n: w.document.querySelectorAll('.share-btn').length, said: said.at(-1) || '' };";
const S = await all([
    { act: `const S = await load('arcade/Solo.js'), Sh = await load('arcade/Share.js'); await (await load('arcade/Biz.js')).loadShare(); w.__claw.show('soloresult'); Sh.result($('scr-soloresult'), { id: 'snapstrike', solo: true, title: 'Snap Strike', big: '12 pts' }, $('btn-so-again')); ${press}` },
    { act: `await (await load('arcade/Biz.js')).loadShare(); const Sh = await load('arcade/Share.js'); w.__claw.show('grid'); Sh.strip($('scr-grid'), { id: 'bowling', title: 'Bowling', big: 'I beat the bots!' }, 'x'); Sh.strip($('scr-grid'), { id: 'bowling', title: 'Bowling', big: 'I beat the bots!' }, 'x'); ${press}` },
    { act: `const Sh = await load('arcade/Share.js'), d = w.document.createElement('div'); w.document.body.append(d); Sh.result(d, { id: 'icefloe', title: 'Ice Floe', big: '7 slides', daily: '🐧 Ice Floe' }); await new Promise(r => setTimeout(r, 300)); ${press}` },
    { on: { share: false }, act: `const Sh = await load('arcade/Share.js'), d = w.document.createElement('div'); w.document.body.append(d); Sh.result(d, { id: 'orbit', title: 'Orbit Putt', big: 'x' }); await new Promise(r => setTimeout(r, 300)); const n = d.children.length; Sh.result(d, { id: 'icefloe', title: 'Ice Floe', big: '7 slides', daily: '🐧 Ice Floe' }); return { n, daily: d.children.length, strip: Sh.strip(d, { id: 'orbit' }, 'x') === null };` },
]);
ok(S[0].act?.n === 1 && /Snap Strike: 12 pts\nCan you beat it\?\nhttps:\/\/claws02\.github\.io\/CLAWGames\/play\/snapstrike\/\?from=share&solo=1$/.test(S[0].act.said), `a high score: its own link, played alone (${JSON.stringify(S[0].act?.said || S[0].errors[0])})`);
ok(S[1].act?.n === 1 && S[1].act.said.endsWith('/play/bowling/?from=share'), 'after a Quick Play game: one strip, however many games'); ok(S[2].act?.n === 1 && /CLAW Games daily/.test(S[2].act.said) && /\/play\/icefloe\/\?from=daily$/.test(S[2].act.said), 'a daily puzzle keeps its words and its streak, with the direct link'); ok(S[3].act?.n === 0 && S[3].act.daily === 1 && S[3].act.strip, 'switched off: nothing new, and the daily button as it was before');
// Every file that ends a game says so (a new game that forgets fails here).
const src = f => fs.readFileSync(`${ROOT}/src/${f}`, 'utf8'); for (const f of ['CritterSquare', 'IceFloe', 'Lighthouse', 'Paths', 'TreasureDig', 'Rebound', 'AimScreen', 'Mirror', 'Coral', 'Kite', 'PearlDiver', 'Planet', 'Together', 'TvHost'].map(x => `arcade/${x}.js`).concat('main.js', 'games/hole/HubGame.js', 'games/potty/HubGame.js', 'games/parkour/HubGame.js')) ok(/Share\.result\(/.test(src(f)), `${f} offers SHARE at the end`);

console.log('Switches, and drinking mode');
const flip = "for (let i = 0; i < 5; i++) w.document.querySelector('.logo-claw').click(); const D = await load('arcade/Drinks.js'); return { on: D.isOn(), text: $('home-mode').textContent };", was = { 'claw.drinkMode': true }, key = { kty: 'EC', crv: 'P-256', x: 'a', y: 'b' };
const D = await all([{ act: flip }, { on: { pass: true }, store: was, act: flip }, { on: { ads: true }, store: was, act: flip }, { native: true, store: was, act: flip }, { native: true, act: "const J = await load('arcade/JoinQr.js'); return J.joinUrl('ABCD');" }, { search: '?x=1', act: "const J = await load('arcade/JoinQr.js'); return J.joinUrl('ABCD');" }, { act: 'return { pass: w.document.querySelectorAll(\'.biz-pass\').length, ask: w.document.querySelectorAll(\'.biz-ask\').length };' }, { site: { counts: 'https://count.example' }, act: "await new Promise(r => setTimeout(r, 200)); Object.defineProperty(w.document, 'hidden', { value: true, configurable: true }); w.dispatchEvent(new w.Event('pagehide')); return sent.slice();" }]);
ok(D[0].act?.on === true && /DRINKING/.test(D[0].act.text), 'the website as it is today: five taps on the crab still work'); for (const [i, what] of [[1, 'with the Host Pass on'], [2, 'with ads on'], [3, 'in an app']]) ok(D[i].act?.on === false && !/DRINK/.test(D[i].act.text), `${what}: no drinking mode, even if this phone had it on`);
ok(D[4].act === 'https://claws02.github.io/CLAWGames/?join=ABCD', `an app’s invite leads to the website (${D[4].act})`); ok(D[5].act === 'https://claws02.github.io/CLAWGames/?join=ABCD', 'and the website’s to itself'); ok(D[6].act?.pass === 0 && D[6].act.ask === 0 && D[6].sent.length === 0, 'as shipped: no pass, no offers, no questions, and nothing sent anywhere'); ok(D[7].act?.length === 1 && D[7].act[0] === 'https://count.example/c', 'with a counting server set: one message, on the way out');

appBuild(ROOT, 'www', ok); done();
