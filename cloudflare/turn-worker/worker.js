// ============================================================
// CLAW TURN Worker — short-lived relay credentials, with a monthly cap.
//
// GET /ice  →  { relay: 'on', iceServers: [...], expiresAt }
//              { relay: 'cap', iceServers: [] }    month's relay use reached CAP_GB
//              { relay: 'error', iceServers: [] }  couldn't check usage or mint credentials
//
// Why a Worker: the Cloudflare TURN key can mint credentials for anyone, so it
// can't sit in a public web page. The Worker keeps it as a secret and hands out
// credentials that expire after TTL_S. It also checks this month's relay egress
// through Cloudflare's analytics API and stops handing out credentials at
// CAP_GB, so relay use can only pass the cap by what credentials already handed
// out carry before they expire. If usage can't be checked, it fails CLOSED (no
// relay), because the point of the cap is that a broken check can't run up a bill.
//
// Vars (wrangler.toml): CAP_GB, GAMES, TTL_S, ALLOWED_ORIGINS
// Secrets (dashboard): ACCOUNT_ID, TURN_KEY_ID, TURN_KEY_API_TOKEN, ANALYTICS_TOKEN
// One Worker serves every CLAW game on claws02.github.io (CLAWGames, HundredBlockDash).
// Each game has its own share of the cap (GAMES, e.g. "claw-games:450,hundred-block-dash:450"):
// a game asks with ?game=<id> (none = the first listed), its credentials carry that id as
// Cloudflare's customIdentifier, and its month's use is read by that id. CAP_GB still holds
// for all of them together. ?game is not a lock (a page can name the other game), so
// a game's share can be borrowed by the other, but never past CAP_GB.
// ============================================================

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql';
const USAGE_CACHE_MS = 10 * 60 * 1000;   // look up the month's usage at most every 10 min per isolate

const _usage = new Map();   // '' (all) or a game id → { month, bytes, at }

export default {
    async fetch(request, env, ctx) {
        return handle(request, env, globalThis.fetch.bind(globalThis), Date.now());
    },
};

export async function handle(request, env, fetchFn, now) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors = okOrigin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
    const json = (body, status = 200) => new Response(JSON.stringify(body), {
        status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors },
    });

    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
    if (url.pathname !== '/ice' || request.method !== 'GET') return json({ error: 'not found' }, 404);
    // Browsers always send Origin on a cross-site fetch. Not a lock (a script can
    // fake it), but it keeps the relay from being picked up by other sites.
    if (!okOrigin) return json({ relay: 'error', iceServers: [], why: 'origin' }, 403);

    const games = parseGames(env.GAMES);
    const game = url.searchParams.get('game') || (games[0] && games[0].id) || '';
    const share = games.find(g => g.id === game);
    if (games.length && !share) return json({ relay: 'error', iceServers: [], why: 'game' }, 400);

    const capBytes = Number(env.CAP_GB || 900) * 1e9;
    let used, gameUsed = 0;
    try {
        used = await monthEgressBytes(env, fetchFn, now);
        if (share) gameUsed = await monthEgressBytes(env, fetchFn, now, game);
    } catch (e) { console.log('usage check failed:', e && e.message); return json({ relay: 'error', iceServers: [], why: 'usage' }); }
    if (used >= capBytes) return json({ relay: 'cap', iceServers: [], usedGB: Math.round(used / 1e9) });
    if (share && gameUsed >= share.gb * 1e9) return json({ relay: 'cap', iceServers: [], game, usedGB: Math.round(gameUsed / 1e9) });

    const ttl = Math.min(172800, Math.max(600, Number(env.TTL_S || 21600)));
    try {
        const r = await fetchFn(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(share ? { ttl, customIdentifier: game } : { ttl }),
        });
        if (!r.ok) throw new Error(`generate-ice-servers ${r.status}`);
        const body = await r.json();
        const iceServers = cleanServers(body && body.iceServers);
        if (!iceServers.length) throw new Error('no servers in answer');
        return json({ relay: 'on', iceServers, expiresAt: now + ttl * 1000 });
    } catch (e) {
        console.log('credentials failed:', e && e.message);
        return json({ relay: 'error', iceServers: [], why: 'credentials' });
    }
}

// Cloudflare answers with an array (or, in older docs, one object). Drop port-53
// URLs: some browsers refuse that port, and a refused URL only slows the link.
export function cleanServers(list) {
    const arr = Array.isArray(list) ? list : list ? [list] : [];
    return arr.map(s => {
        const urls = (Array.isArray(s && s.urls) ? s.urls : [s && s.urls]).filter(u => typeof u === 'string' && !/:53(\?|$)/.test(u));
        return urls.length ? { ...s, urls } : null;
    }).filter(Boolean);
}

/** "claw-games:450,hundred-block-dash:450" → [{ id, gb }] (ids: letters, digits, '-'). */
export function parseGames(s) {
    return String(s || '').split(',').map(x => x.trim()).filter(Boolean).map(x => {
        const [id, gb] = x.split(':').map(y => y.trim());
        return /^[a-z0-9-]{1,40}$/.test(id) && Number(gb) >= 0 ? { id, gb: Number(gb) } : null;
    }).filter(Boolean);
}

export function monthStart(now) {
    const d = new Date(now);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}
export function today(now) { return new Date(now).toISOString().slice(0, 10); }

/** This month's relay egress: the whole account, or one game's (`ident`, its customIdentifier).
 *  One identifier a query, as Cloudflare's TURN docs advise (adaptive sampling). */
export async function monthEgressBytes(env, fetchFn, now, ident = '') {
    const month = monthStart(now);
    const hit = _usage.get(ident);
    if (hit && hit.month === month && now - hit.at < USAGE_CACHE_MS) return hit.bytes;
    const query = ident
        ? `query($account: string!, $from: Date!, $to: Date!, $ident: string!) {
      viewer { accounts(filter: { accountTag: $account }) {
        callsTurnUsageAdaptiveGroups(filter: { date_geq: $from, date_leq: $to, customIdentifier: $ident }, limit: 1) { sum { egressBytes } }
      } }
    }`
        : `query($account: string!, $from: Date!, $to: Date!) {
      viewer { accounts(filter: { accountTag: $account }) {
        callsTurnUsageAdaptiveGroups(filter: { date_geq: $from, date_leq: $to }, limit: 1) { sum { egressBytes } }
      } }
    }`;
    const r = await fetchFn(GRAPHQL, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${env.ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { account: env.ACCOUNT_ID, from: month, to: today(now), ...(ident ? { ident } : {}) } }),
    });
    if (!r.ok) throw new Error(`analytics ${r.status}`);
    const body = await r.json();
    if (body.errors && body.errors.length) throw new Error(`analytics: ${body.errors[0].message}`);
    const acct = body && body.data && body.data.viewer && body.data.viewer.accounts && body.data.viewer.accounts[0];
    if (!acct) throw new Error('analytics: account not found');
    const groups = acct.callsTurnUsageAdaptiveGroups || [];
    // No relay use yet this month comes back as no groups: that's 0, not an error.
    const bytes = groups.reduce((n, g) => n + Number((g.sum && g.sum.egressBytes) || 0), 0);
    _usage.set(ident, { month, bytes, at: now });
    return bytes;
}

/** For tests. */
export function resetForTests() { _usage.clear(); }
