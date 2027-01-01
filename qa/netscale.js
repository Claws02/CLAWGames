// ============================================================
// NETSCALE — a full room (up to 12 browsers) over the real network, repeated.
//
// Real Trystero and the real public Nostr relays (NOSTR_RELAYS), like netreal,
// but with as many phones as a room holds, and every check repeated ROUNDS
// times so a flaky join shows up as a failure rate, not a lucky pass.
//   MODE=direct  links phone to phone (what most home Wi-Fi gets)
//   MODE=relay   a local coturn, direct links forbidden (?ice=relay): every link
//                goes through the relay, as for phones on cellular or guest Wi-Fi
// Each attempt: the host opens a room; PLAYERS-1 guests join by code at once;
// every phone must see every seat and hold a live link to every other phone
// (a full mesh: 66 links for 12); a round plays and all phones see the same
// result; then two guests drop (reload, or the relay dies in relay mode) and
// must come back by themselves to their own seats; a second round plays.
// Prints one RESULT line: attempts, passes, join times.
//
// env: PLAYERS (12), ATTEMPTS (3), MODE (direct|relay), JOIN_MS (120000)
// usage: node qa/netscale.js   (static server on :8140; MODE=relay needs turnserver)
// ============================================================
const fs = require('fs');
const { spawn } = require('child_process');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const PLAYERS = Math.max(2, Math.min(12, Number(process.env.PLAYERS || 12)));
const ATTEMPTS = Number(process.env.ATTEMPTS || 3);
const MODE = process.env.MODE === 'relay' ? 'relay' : 'direct';
const JOIN_MS = Number(process.env.JOIN_MS || 120000);
const TURN_PORT = Number(process.env.TURN_PORT || 3478);
const TURN = `turn:127.0.0.1:${TURN_PORT}?transport=udp`;
const ROOT = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html';
const BASE = (MODE === 'relay' ? `${ROOT}?ice=relay&turn=${encodeURIComponent(TURN)}` : `${ROOT}?q=1`);
const NAMES = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kim', 'Lou'];

let turn = null;
function startTurn() {
    if (MODE !== 'relay') return Promise.resolve();
    turn = spawn('turnserver', ['-n', '--no-cli', '--no-tls', '--no-dtls', '--listening-ip=127.0.0.1', '--relay-ip=127.0.0.1',
        `--listening-port=${TURN_PORT}`, '--lt-cred-mech', '--user=claw:claw', '--realm=claw', '--allow-loopback-peers',
        '--min-port=49152', '--max-port=49900', '--total-quota=0', '--user-quota=0', '--log-file=stdout', '--simple-log'],
        { stdio: ['ignore', 'pipe', 'pipe'] });
    turn.stdout.on('data', () => {}); turn.stderr.on('data', () => {});
    return new Promise(r => setTimeout(r, 1500));
}
function stopTurn() { if (turn) { turn.kill('SIGKILL'); turn = null; } return new Promise(r => setTimeout(r, 300)); }

const RECORD = () => {
    const Real = window.RTCPeerConnection; window.__pcs = [];
    window.RTCPeerConnection = function (...a) { const pc = new Real(...a); window.__pcs.push(pc); return pc; };
    window.RTCPeerConnection.prototype = Real.prototype;
    Object.setPrototypeOf(window.RTCPeerConnection, Real);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

async function attempt(browser, k) {
    const fail = [], errs = [], netlog = [];
    const check = (ok, msg) => { console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); return ok; };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.addInitScript(RECORD);
    const open = async who => {
        const p = await ctx.newPage();
        p.on('pageerror', e => errs.push(`${who} PAGEERROR ${e.message}`));
        p.on('console', m => { const t = m.text(); if (/Trystero|\[net\]|\[room\]|\[relay\]/.test(t)) netlog.push(`${((Date.now() - T0) / 1000).toFixed(1)}s ${who} ${t.slice(0, 200)}`); });
        await p.goto(BASE); await p.waitForFunction(() => !!window.__claw, null, { timeout: 60000 });
        await p.click('[data-go="together"]');
        await p.fill('#net-name', who);
        return p;
    };
    const room = (p, expr) => p.evaluate(e => import('/src/net/Room.js').then(R => (new Function('R', 'return ' + e))(R)), expr);
    const end = (p, s) => p.evaluate(s => import('/src/claw-core/minigames/SoloArena.js').then(S => S.forceEnd(s)), s);
    const until = async (p, fn, arg, ms) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { return false; } };
    // Live links on a page, and how each one goes (host, srflx, relay).
    const links = p => p.evaluate(async () => {
        const out = [];
        for (const pc of window.__pcs) {
            if (pc.connectionState !== 'connected') continue;
            const st = await pc.getStats(); let pair = null;
            st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
            const local = pair && st.get(pair.localCandidateId);
            out.push(local ? local.candidateType : 'unknown');
        }
        return out;
    });
    let joinMs = null; const T0 = Date.now();
    console.log(`attempt ${k}: ${PLAYERS} players, ${MODE}`);
    try {
        const pages = [];
        for (let i = 0; i < PLAYERS; i++) pages.push(await open(NAMES[i]));
        const [host, ...guests] = pages;
        await host.click('#btn-net-host'); await host.click('.look-done');   // (pick your player: the one it came with)
        await host.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
        const code = await host.textContent('#room-code');
        const sig = await room(host, 'R.signal()');
        check(sig.open > 0, `room ${code}: host signals over ${sig.strategy}, ${sig.open} of ${sig.total} relays open`);
        const t0 = Date.now();
        await Promise.all(guests.map(async g => { await g.fill('#net-code', code); await g.click('#btn-net-join'); }));
        const seated = await until(host, n => document.querySelectorAll('#room-seats .st-row').length === n && !document.querySelector('#room-seats .st-row.away'), PLAYERS, JOIN_MS);
        joinMs = Date.now() - t0;
        // The host's seat list reaches each guest a moment after the host seats the last one:
        // give every phone up to 10 s to show all seats (attempt 3 of a Dec 23 run read 5 guests
        // at 11 in the same instant the host reached 12).
        let counts = [];
        for (let w = 0; w < 20; w++) { counts = await Promise.all(pages.map(p => room(p, 'R.seats().length'))); if (counts.every(c => c === PLAYERS)) break; await sleep(500); }
        if (!check(seated && counts.every(c => c === PLAYERS), `all ${PLAYERS} seated in ${Math.round(joinMs / 1000)} s; seats seen per phone ${JSON.stringify(counts)}`)) {
            const mine = await Promise.all(guests.map(g => room(g, 'R.status()')));
            console.log(`  guest states: ${JSON.stringify(mine)}`);
            throw new Error('join');
        }
        for (const g of guests) await g.click('.look-done', { timeout: 15000 }).catch(() => {});
        // Full mesh: give stragglers up to 30 s, then every phone needs PLAYERS-1 live links.
        let per = [];
        for (let w = 0; w < 30; w++) { per = await Promise.all(pages.map(links)); if (per.every(l => l.length >= PLAYERS - 1)) break; await sleep(1000); }
        const types = [...new Set(per.flat())];
        check(per.every(l => l.length >= PLAYERS - 1), `full mesh: live links per phone ${JSON.stringify(per.map(l => l.length))} (need ${PLAYERS - 1}), via ${JSON.stringify(types)}`);
        if (MODE === 'relay') check(types.length === 1 && types[0] === 'relay', '  every link goes through the relay');

        const round = async (label, scores) => {
            await host.click('#room-games .card[data-type="snapstrike"]');
            const cards = await Promise.all(pages.map(p => until(p, () => !document.getElementById('scr-netcard').hidden && !document.getElementById('btn-nc-ready').disabled, null, 30000)));
            if (!check(cards.every(Boolean), `${label}: every phone got the game card (${cards.filter(Boolean).length}/${PLAYERS})`)) throw new Error('card');
            for (const p of pages) await p.click('#btn-nc-ready');
            const going = await Promise.all(pages.map(p => until(p, () => document.getElementById('arcade').hidden, null, 30000)));
            if (!check(going.every(Boolean), `${label}: every phone started (${going.filter(Boolean).length}/${PLAYERS})`)) throw new Error('go');
            await Promise.all(pages.map((p, i) => end(p, scores[i])));
            const done = await Promise.all(pages.map(p => until(p, n => !document.getElementById('scr-netresult').hidden && document.querySelectorAll('#nr-rows .st-row').length === n, PLAYERS, 60000)));
            const pts = await Promise.all(pages.map(p => p.evaluate(() => [...document.querySelectorAll('#nr-rows .st-pts')].map(e => e.textContent).join('|'))));
            check(done.every(Boolean) && pts.every(x => x === pts[0]), `${label}: all ${PLAYERS} phones see the same result (${done.filter(Boolean).length}/${PLAYERS} reached it)`);
            await host.click('#btn-nr-next');
            await host.waitForFunction(() => !document.getElementById('scr-room').hidden, null, { timeout: 10000 });
        };
        await round('round 1', pages.map((_, i) => (i * 7) % 13));
        const before = await room(host, 'R.totals()');

        // Drop and come back.
        if (MODE === 'relay') {
            await stopTurn();
            await until(host, () => document.querySelector('#room-seats .st-row.away'), null, 60000);
            await sleep(15000);
            await startTurn();
        } else {
            for (const [i, g] of guests.slice(0, 2).entries()) {
                await g.reload(); await g.waitForFunction(() => !!window.__claw, null, { timeout: 60000 });
                await g.click('[data-go="together"]');
                await g.fill('#net-name', NAMES[i + 1]); await g.fill('#net-code', code); await g.click('#btn-net-join');
            }
        }
        const t1 = Date.now();
        const back = await until(host, n => document.querySelectorAll('#room-seats .st-row').length === n && !document.querySelector('#room-seats .st-row.away'), PLAYERS, 200000);
        const after = await room(host, 'R.totals()');
        if (!back) {
            const diag = await Promise.all(pages.map(async (p, i) => {
                const d = await p.evaluate(async () => {
                    const T = await import('/src/claw-core/net/NetTransport.js'), R = await import('/src/net/Room.js');
                    const st = {}; (window.__pcs || []).forEach(pc => { st[pc.connectionState] = (st[pc.connectionState] || 0) + 1; });
                    const ss = R.seats(); return { role: R.role(), status: R.status(), reconnecting: R.reconnecting(), peers: T.peerIds().length, sig: T.signal(), pcs: st, rejoins: window.__clawRejoins || 0, away: ss.filter(x => x.away).map(x => x.name), meAway: ss.some(x => x.me && x.away), self: T.selfId() };
                }).catch(e => ({ err: e.message }));
                return `${NAMES[i]} ${JSON.stringify(d)}`;
            }));
            console.log('  DIAG after the drop:\n    ' + diag.join('\n    '));
            console.log('  NETLOG (last 40):\n    ' + netlog.slice(-40).join('\n    '));
        }
        check(back && JSON.stringify(after) === JSON.stringify(before),
            `${MODE === 'relay' ? 'relay died 15 s' : 'two guests reloaded'}: everyone back in ${Math.round((Date.now() - t1) / 1000)} s, same seats and points`);
        if (back) await round('round 2', pages.map((_, i) => (i * 5) % 11));
    } catch (e) {
        if (!['join', 'card', 'go'].includes(e.message)) check(false, `error: ${e.message.split('\n')[0]}`);
    }
    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    const refusals = {};
    netlog.forEach(l => { const m = l.match(/relay failure from (wss:\/\/\S+?)\/? - ([a-z-]+)/); if (m) refusals[`${m[1]} ${m[2]}`] = (refusals[`${m[1]} ${m[2]}`] || 0) + 1; });
    if (Object.keys(refusals).length) console.log(`  relay refusals: ${JSON.stringify(refusals)}`);
    await ctx.close();
    return { ok: !fail.length, joinMs, fail };
}

(async () => {
    await startTurn();
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio',
            '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
    const results = [];
    for (let k = 1; k <= ATTEMPTS; k++) {
        results.push(await attempt(browser, k));
        if (MODE === 'relay' && !turn) await startTurn();
    }
    await browser.close(); await stopTurn();
    const passed = results.filter(r => r.ok).length;
    const joins = results.map(r => r.joinMs).filter(x => x != null);
    console.log(`RESULT mode=${MODE} players=${PLAYERS} passed=${passed}/${ATTEMPTS} join_s_median=${Math.round(median(joins) / 1000)} join_s_max=${Math.round(Math.max(0, ...joins) / 1000)}`);
    results.forEach((r, i) => { if (!r.ok) console.log(`  attempt ${i + 1} failed: ${r.fail.join(' / ')}`); });
    process.exit(passed === ATTEMPTS ? 0 : 1);
})().catch(async e => { console.log('NETSCALE ERROR', e && e.stack || e); await stopTurn(); process.exit(1); });
