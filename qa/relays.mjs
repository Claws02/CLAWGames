// ============================================================
// RELAYS — do the matchmaking relays in src/AppHost.js answer?
//
// Opens each NOSTR_RELAYS socket, asks for nothing (a REQ for an id that can't
// exist) and waits for the relay's EOSE: proof it's up and speaking Nostr. A
// room only needs one relay that both phones share, so this fails only when
// fewer than MIN_UP answer. Needs a real network (the online CI job runs it).
//
// usage: node qa/relays.mjs        (Node 22+, for the built-in WebSocket)
// ============================================================
import { readFileSync } from 'node:fs';

const MIN_UP = Number(process.env.MIN_UP || 3);
const TIMEOUT_MS = 8000;
const src = readFileSync(new URL('../src/AppHost.js', import.meta.url), 'utf8');
const block = (src.match(/NOSTR_RELAYS\s*=\s*\[([\s\S]*?)\];/) || [])[1] || '';
const relays = [...block.matchAll(/'(wss:\/\/[^']+)'/g)].map(m => m[1]);
if (!relays.length) { console.log('FAIL no NOSTR_RELAYS found in src/AppHost.js'); process.exit(1); }
if (typeof WebSocket !== 'function') { console.log('FAIL this Node has no WebSocket (use Node 22+)'); process.exit(1); }

const probe = url => new Promise(resolve => {
    const t0 = Date.now();
    let ws, done = false;
    const end = (ok, why) => { if (done) return; done = true; try { ws.close(); } catch (e) {} resolve({ url, ok, why, ms: Date.now() - t0 }); };
    const timer = setTimeout(() => end(false, 'no answer in 8 s'), TIMEOUT_MS);
    try { ws = new WebSocket(url); } catch (e) { clearTimeout(timer); return end(false, e.message); }
    ws.onopen = () => ws.send(JSON.stringify(['REQ', 'clawprobe', { ids: ['0'.repeat(64)], limit: 1 }]));
    ws.onmessage = ev => {
        let m; try { m = JSON.parse(String(ev.data)); } catch (e) { return; }
        if (m[0] === 'EOSE' || m[0] === 'CLOSED' || m[0] === 'NOTICE') { clearTimeout(timer); end(m[0] === 'EOSE', m[0] === 'EOSE' ? '' : `${m[0]} ${m[2] || m[1] || ''}`); }
    };
    ws.onerror = () => { clearTimeout(timer); end(false, 'socket error'); };
    ws.onclose = () => { clearTimeout(timer); end(false, 'closed'); };
});

const results = await Promise.all(relays.map(probe));
for (const r of results) console.log(`${r.ok ? 'UP  ' : 'DOWN'} ${r.url}${r.ok ? ` (${r.ms} ms)` : `: ${r.why}`}`);
const up = results.filter(r => r.ok).length;
console.log(`${up} of ${relays.length} relays answer (need ${MIN_UP})`);
process.exit(up >= MIN_UP ? 0 : 1);
