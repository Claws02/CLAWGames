// Stitch rope sections (tools/rope/sections.mjs) into a level: one section alone (a mini course, for proofs and kid
// tests) or a whole course from a recipe. Pure: returns plain level objects.
import { FRAME, KINDS } from './sections.mjs';

const { H, TOP, SPIKE, PADW } = FRAME;
const LETTERS = 'ABCDEFGHIJKLMNOP';

/** Build each part: { kind, knob value, params } → the section's pieces, with its span. */
export function buildPart(part) {
    const K = KINDS[part.kind];
    if (!K) throw new Error(`no rope section kind '${part.kind}' (have: ${Object.keys(KINDS).join(', ')})`);
    const p = { ...(part.params || {}), [K.knob.name]: part.knob };
    const b = K.build(p);
    return { ...b, tiles: b.tiles || [], kind: part.kind };
}

/**
 * Lay parts end to end: start pad, section, pad, section, … , the goal pad.
 * parts: [{ kind, knob, params, coin, flag (default true; the first part never has one: it's the start), sign }]
 * meta: the level's own fields (id, name, …). Returns the level object.
 */
export function stitch(parts, meta = {}) {
    const built = parts.map(buildPart);
    const TAIL = meta._tail ? PADW + 9 : 0;      // a mini course: after the landing pad (flag 'end'), a pit and the goal pad
    const W = 1 + built.reduce((a, b) => a + b.span, 0) + PADW + TAIL + 1;
    const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (y === 0 || y === H - 1 || x === 0 || x === W - 1 ? '#' : y === SPIKE ? '^' : '.')));
    const put = (x, y, ch) => { if (x > 0 && x < W - 1 && y > 0 && y < H - 1) g[y][x] = ch; };
    const pad = x0 => { for (let i = 0; i < PADW; i++) for (let y = TOP; y <= SPIKE; y++) put(x0 + i, y, '#'); };
    const devices = [], route = [], needs = [], about = [];
    let x0 = 1, coinN = 0;
    built.forEach((b, i) => {
        const part = parts[i], L = LETTERS[i];
        pad(x0);
        if (i === 0) put(x0 + 2, TOP - 1, 'S');
        else if (part.flag !== false) { devices.push({ type: 'flag', id: `f${i}`, x: x0 + 2, y: TOP - 1 }); route.push(`f${i}`); }
        for (const [tx, ty, ch] of b.tiles) put(x0 + tx, ty, ch);
        const sign = part.sign ?? b.sign;
        if (sign) devices.push({ type: 'sign', x: x0 + 5.5, y: 7, text: sign });
        for (const d of b.devices) {
            const o = { ...d, id: `${L}${d.id}`, x: +(d.x + x0).toFixed(2) };
            if (d.to) o.to = [+(d.to[0] + x0).toFixed(2), d.to[1]];
            devices.push(o);
        }
        if (part.coin) { coinN++; devices.push({ type: 'coin', id: `k${coinN}`, x: +(b.coin.x + x0).toFixed(2), y: b.coin.y }); route.push(`k${coinN}`); }
        for (const c of b.core) needs.push(`${L}${c}`);
        about.push({ letter: L, kind: b.kind, text: KINDS[b.kind].about, knob: `${KINDS[b.kind].knob.name} ${part.knob}`, coin: !!part.coin });
        x0 += b.span;
    });
    pad(x0);
    if (TAIL) { devices.push({ type: 'flag', id: 'end', x: x0 + 2, y: TOP - 1 }); route.push('end'); x0 += PADW + 9; pad(x0); }
    put(x0 + 8, TOP - 1, 'G');
    // pillars stand on the bedrock: no spikes under them
    for (let x = 1; x < W - 1; x++) if (g[SPIKE - 1][x] === '#') g[SPIKE][x] = '#';
    const { _tail, ...m } = meta;
    return { ...m, bonus: true, map: g.map(r => r.join('')), devices, route, needs, _about: about };
}

/**
 * One section alone, as it is in a course: its pad (the start), the challenge, the landing pad (flag 'end': reaching it
 * is the leg done), then a pit (overshooting the landing pad is a fall, as it would be into the next section) and the goal.
 */
export function mini(part) {
    return stitch([{ ...part, flag: false }], { id: `mini-${part.kind}`, name: `${part.kind} ${part.knob}`, theme: 'swing', icon: '🌿', brief: '', par: { seconds: 99 }, _tail: true });
}
