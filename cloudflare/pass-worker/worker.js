// ============================================================
// CLAW PASS: who has a Host Pass. It believes Paddle's signed messages, and nothing a browser says.
//
//   POST /paddle   Paddle's messages (webhooks): bought, refunded, disputed
//   POST /state    { code }               → { state: 'active' | 'refunded' | 'unknown' }
//   POST /note     { code, game, room }   → { note } a signed note for one room, or { state }
//
// The restore code is made on the buyer's phone (src/biz/pass.js in each game). Only
// its hash comes here, inside Paddle's message (custom_data.pass), so this
// database holds no code, no name, no e-mail and no card: a hash, Paddle's number
// for the purchase, and whether it stands.
//
// A message is taken once (its event_id is kept) and in any order: a refund that
// comes before its purchase leaves a mark, and the purchase then stays refunded; of two
// messages about one purchase, the one that happened later (occurred_at) counts.
//
// SANDBOX = "1" while testing: rows remember which they are, and a sandbox
// purchase is worth nothing once this is live.
//
// Vars (wrangler.toml): PRICE_IDS, ALLOWED_ORIGINS, GAMES, SANDBOX, DAY_ROOMS   Binding: DB (D1, schema.sql)
// Secrets (dashboard): PADDLE_SECRET (the notification destination's), SIGN_KEY (a private P-256 key, as JWK)
// ============================================================
const FRESH = 300, NOTE_MS = 12 * 3600e3, HASH = /^[0-9a-f]{64}$/, CODE = /^[2-9A-HJKMNP-TV-Z]{20}$/, list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

export default { fetch: (request, env) => handle(request, env, Date.now()) };

export async function handle(request, env, now) {
    const url = new URL(request.url), origin = request.headers.get('Origin') || '', ok = list(env.ALLOWED_ORIGINS).includes(origin);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(ok ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) } });
    if (request.method !== 'POST') return json({ error: 'not found' }, 404);
    try {
        if (url.pathname === '/paddle') return await paddle(request, env, now, json);
        if (!ok) return json({ error: 'not from here' }, 403);
        if (url.pathname !== '/state' && url.pathname !== '/note') return json({ error: 'not found' }, 404);
        const text = await request.text(); if (text.length > 300) return json({ state: 'unknown' }, 400);
        let q; try { q = JSON.parse(text); } catch (e) { return json({ state: 'unknown' }, 400); }
        if (typeof q?.code !== 'string' || !CODE.test(q.code)) return json({ state: 'unknown' });
        const row = await env.DB.prepare('SELECT txn, state, used_day, used FROM passes WHERE code_hash = ? AND sandbox = ? ORDER BY state LIMIT 1').bind(await sha(`claw-pass:${q.code}`), sand(env)).first();
        if (!row) return json({ state: 'unknown' });
        if (url.pathname === '/state' || row.state !== 'active') return json({ state: row.state });
        if (!list(env.GAMES).includes(q.game) || typeof q.room !== 'string' || !/^[\w-]{1,40}$/.test(q.room)) return json({ error: 'room' }, 400);
        const day = new Date(now).toISOString().slice(0, 10), used = row.used_day === day ? row.used : 0;
        if (used >= Number(env.DAY_ROOMS || 40)) return json({ error: 'enough for today' }, 429);       // a code passed round the internet
        await env.DB.prepare('UPDATE passes SET used_day = ?, used = ? WHERE txn = ?').bind(day, used + 1, row.txn).run();
        return json({ note: await sign({ v: 1, g: q.game, r: q.room, x: now + NOTE_MS }, env.SIGN_KEY) });
    } catch (e) { console.log('pass:', e && e.message); return json({ error: 'try again' }, 500); }        // (500: Paddle sends the message again)
}

// ---- Paddle -----------------------------------------------------------------------
/** Is this from Paddle? HMAC-SHA256 over "time:body", as their docs say (Dec 2026); more than one h1 while a secret is being changed. */
export async function genuine(raw, header, secret, now, tolerance = FRESH) {
    if (!secret || typeof header !== 'string' || header.length > 1000) return false;
    const parts = header.split(';').map(p => p.trim().split('=')), ts = parts.find(p => p[0] === 'ts')?.[1], sigs = parts.filter(p => p[0] === 'h1').map(p => p[1]).filter(s => HASH.test(s || ''));
    if (!/^\d{9,12}$/.test(ts || '') || !sigs.length || Math.abs(now / 1000 - Number(ts)) > tolerance) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']), data = new TextEncoder().encode(`${ts}:${raw}`); let good = false;
    for (const s of sigs) good = await crypto.subtle.verify('HMAC', key, Uint8Array.from(s.match(/../g), h => parseInt(h, 16)), data) || good; return good;
}

async function paddle(request, env, now, json) {
    const raw = await request.text(); if (raw.length > 262144) return json({ error: 'too big' }, 413);
    if (!await genuine(raw, request.headers.get('Paddle-Signature'), env.PADDLE_SECRET, now)) return json({ error: 'signature' }, 403);
    let e; try { e = JSON.parse(raw); } catch (_) { return json({ error: 'not JSON' }, 400); }
    const d = e?.data, id = e?.event_id; if (typeof id !== 'string' || !id || !d) return json({ error: 'shape' }, 400);
    const did = await apply(env, e.event_type, d, id, now, Date.parse(e.occurred_at) || now); return json({ ok: 1, did });
}

/** What a message changes. Each is written together with its event_id, so a repeat changes nothing. */
export async function apply(env, type, d, id, now, when = now) {
    const s = sand(env), seen = env.DB.prepare('INSERT INTO events (id, type, at) VALUES (?, ?, ?)').bind(id, String(type), now);
    if (await env.DB.prepare('SELECT 1 FROM events WHERE id = ?').bind(id).first()) return 'seen';
    let todo = [], did = 'ignored';
    if (type === 'transaction.completed') {
        const ours = Array.isArray(d.items) && d.items.some(i => list(env.PRICE_IDS).includes(i?.price?.id) && i.quantity >= 1), hash = d.custom_data?.pass;
        if (ours && typeof d.id === 'string') {
            // (a purchase with no hash is kept too: somebody paid, and support has to be able to find it)
            did = HASH.test(hash || '') ? 'active' : 'no code';
            todo = [env.DB.prepare("INSERT INTO passes (txn, code_hash, state, state_at, sandbox, at) VALUES (?, ?, 'active', ?, ?, ?) ON CONFLICT (txn) DO UPDATE SET code_hash = COALESCE(passes.code_hash, excluded.code_hash)").bind(d.id, HASH.test(hash || '') ? hash : null, when, s, now)];
        }
    } else if ((type === 'adjustment.created' || type === 'adjustment.updated') && typeof d.transaction_id === 'string') {
        const whole = d.type === 'full' || (Array.isArray(d.items) && d.items.some(i => i?.type === 'full')), over = d.status === 'approved' && ((d.action === 'refund' && whole) || d.action === 'chargeback'), back = d.status === 'approved' && d.action === 'chargeback_reverse';
        if (over || back) { did = over ? 'refunded' : 'active'; todo = [env.DB.prepare('INSERT INTO passes (txn, code_hash, state, state_at, sandbox, at) VALUES (?, NULL, ?, ?, ?, ?) ON CONFLICT (txn) DO UPDATE SET state = excluded.state, state_at = excluded.state_at WHERE excluded.state_at >= passes.state_at').bind(d.transaction_id, did, when, s, now)]; }
        // A partial refund (a goodwill dollar) leaves the pass as it is.
    }
    try { await env.DB.batch([seen, ...todo]); } catch (e) { if (/UNIQUE constraint failed: events/.test(String(e?.message))) return 'seen'; throw e; }
    return did;
}

// ---- notes ------------------------------------------------------------------------
const sand = env => (env.SANDBOX === '1' ? 1 : 0), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
export async function sign(p, jwk) {
    const key = await crypto.subtle.importKey('jwk', typeof jwk === 'string' ? JSON.parse(jwk) : jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), body = b64(new TextEncoder().encode(JSON.stringify(p)));
    return `${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body)))}`;
}
