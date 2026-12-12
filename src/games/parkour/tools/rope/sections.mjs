// ROPE SECTIONS: the parts rope courses are stitched from. Read docs/ROPE_RECIPES.md first.
//
// Every section lives in one shared frame, so any section can follow any other:
//   rows: 0 ceiling · pegs hang at row 3 · pads stand with their top at row 12 · spikes on row 24 · 25 bedrock
//   a section starts with its own PAD (PADW wide; the flag stands on it) and ends where the next section's pad starts
//   (every landing pad is PADW wide too), so a section proven alone in a mini course (its pad, its challenge, a landing
//   pad with the toy chest) is exactly the same stretch inside a course.
//
// A kind is { about, knob: { name, values (easy → hard) }, coin, build(p) }. build(p) gets the recipe's params plus the
// knob value and returns, relative to the section's start x0 = 0:
//   span     where the next pad starts (the challenge fills PADW … span − 1; pits get spikes)
//   tiles    [[x, y, ch]] extra tiles: islands, beams, walls (x may reach a little into the landing pad's air)
//   devices  [...] (ids are local: the stitcher prefixes them with the section's letter)
//   core     ids the section is built around: the checker proves each one can't be skipped (needs)
//   coin     { x, y } where this section's coin goes, if the recipe asks for one
//   sign     a short sign over the pad
// Keep every device inside 0 … span + PADW (a hammer that reaches the next section isn't tested by this one's proof).
// LAYOUTS: most kinds take params.v, another layout of the same idea (hammer 'twin': two hammers out of step; ball 'pair';
// saw 'twin'; beams 'saw': a saw rising under the beams; chain 'zigzag'; barrels 'twin'; rail 'saw'), so a course can
// develop a kind instead of repeating it. variants lists them (tools/rope/build.mjs checks a course doesn't repeat one).

export const FRAME = { H: 26, PEG: 3, TOP: 12, SPIKE: 24, PADW: 11 };
const { PEG, TOP, PADW } = FRAME;
const E = PADW;                         // the first pit column after a section's pad
const V0 = E + 2.5;                     // where the first vine hangs: 3 past the pad's edge (a running jump catches it)

/** A pillar (an island) from row `top` down to the spikes. */
export const pillar = (x, w, top = TOP) => { const t = []; for (let i = 0; i < w; i++) for (let y = top; y < FRAME.SPIKE; y++) t.push([x + i, y, '#']); return t; };
/** A block of one tile type. */
export const block = (x, y, w, h, ch = '#') => { const t = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) t.push([x + i, y + j, ch]); return t; };
const vine = (id, x, extra = {}) => ({ type: 'vine', id, x, y: PEG, len: 10, ...extra });
// HEIGHTS: a section's pad top is p.top (default TOP) and its landing pad's top is p.land (the next section's top). The
// whole challenge is drawn for TOP and moved down by dy = top − TOP (0 … 4: the ceiling stays clear), so a section's
// geometry around its own pad never changes, only the landing's height does (a landing higher up is harder).
const shift = (b, dy) => !dy ? b : {
    ...b,
    tiles: (b.tiles || []).map(([x, y, ch]) => [x, y + dy, ch]),
    devices: b.devices.map(d => ({ ...d, y: d.type === 'chase' ? d.y : d.y + dy, ...(d.to ? { to: [d.to[0], d.to[1] + dy] } : {}) })),
    coin: b.coin && { x: b.coin.x, y: b.coin.y + dy },
};
/** Build a kind at its heights: the stitcher and the generator both call this, so a proven section is the course's. */
export function buildKind(K, p) {
    const top = p.top ?? TOP, land = p.land ?? top, dy = top - TOP;
    if (dy < 0 || dy > 4) throw new Error(`a section's pad top must be ${TOP}…${TOP + 4} (got ${top})`);
    if (land < top - 2 || land > TOP + 4) throw new Error(`a landing can be at most 2 above its section's pad and no lower than ${TOP + 4} (got ${top} → ${land})`);
    return shift(K.build({ ...p, top, land, dy }), dy);
}

export const KINDS = {
    // One vine to a ledge close by: no pump needed (teach it). Knob: how far the ledge is past the vine.
    hop: {
        about: 'one vine to the next ledge: hang on, let go on the way up',
        knob: { name: 'reach', values: [6, 7, 8, 9, 10, 11] },
        build: ({ reach, snap }) => {
            const span = Math.floor(V0 + reach);
            return { span, devices: [vine('v', V0, snap ? { snap } : {})], core: ['v'], coin: { x: V0 + 2, y: 8 }, sign: 'HOLD JUMP · LET GO' };
        },
    },
    // One vine, a ledge too far for a plain fling: pump ◀ ▶ with the swing. Knob: how far.
    pump: {
        about: 'a gap no plain fling crosses: pump with the swing, then fly',
        knob: { name: 'reach', values: [12, 14, 15, 16, 17, 18, 19] },
        build: ({ reach, snap, top, land }) => {
            const span = Math.floor(V0 + reach);
            return { span, devices: [vine('v', V0, snap ? { snap } : {})], core: ['v'], coin: { x: V0 + 5.5, y: 4.5 }, sign: land < top ? 'PUMP HARD: IT\'S UP HIGH' : land > top ? 'PUMP AND DROP' : '◀ ▶ WITH THE SWING' };
        },
    },
    // Rope to rope over the spikes without touching down. Params: n (vines), frayed: [indices] (snap after `snap` frames).
    // v 'zigzag': every other vine hangs 2 lower (and 1 shorter): the swing changes each time. Knob: the gap between vines.
    chain: {
        about: 'rope to rope over the spikes, n vines, some frayed',
        variants: ['zigzag'],
        knob: { name: 'gap', values: [8, 9, 10, 11, 12, 13] },
        build: ({ gap, n = 4, frayed = [], snap = 240, v }) => {
            const ds = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap, { ...(frayed.includes(i) ? { snap } : {}), ...(v === 'zigzag' && i % 2 ? { y: PEG + 2, len: 9 } : {}) }));
            const last = V0 + (n - 1) * gap;
            return { span: Math.floor(last + 6.5), devices: ds, core: frayed.length ? ds.filter((_, i) => frayed.includes(i)).map(d => d.id) : [ds[Math.floor(n / 2)].id], coin: { x: V0 + gap / 2, y: 6 }, sign: frayed.length ? 'FRAYED VINES SNAP!' : v === 'zigzag' ? 'UP AND DOWN THE VINES' : 'ROPE TO ROPE!' };
        },
    },
    // Spiky beams hang between the vines: let go low and fast, not high. Knob: how far down the beams reach.
    // v 'saw': a buzzsaw rises under the first beam: fly through the slot between them while the saw is low.
    beams: {
        about: 'spiky beams between the vines: fly low, not high',
        variants: ['saw'],
        knob: { name: 'wide', values: [3, 4, 5, 6] },
        build: ({ wide, n = 3, low = 0, v, dy }) => {
            const gap = 9, ds = [], tiles = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap));
            for (let i = 0; i < n - 1; i++) { const bw = Math.floor(V0 + i * gap + gap / 2 - wide / 2); tiles.push(...block(bw, 1 - dy, wide, 3 + low + dy), ...block(bw, 4 + low, wide, 1, 'v')); }   // (beams hang from the ceiling at any height)
            if (v === 'saw') { const mx = V0 + gap / 2; ds.push({ type: 'saw', id: 'saw', x: mx, y: 19, to: [mx, 10], period: 220 }); }
            const last = V0 + (n - 1) * gap;
            // (a big pumped fling under the beams may skip a middle vine: fair. The first vine is the one no jump skips.)
            return { span: Math.floor(last + 6.5), tiles, devices: ds, core: [ds[0].id], coin: { x: V0 + gap / 2 + 0.5, y: 9 }, sign: v === 'saw' ? 'BEAMS ABOVE, SAW BELOW' : 'MIND THE BEAMS: FLY LOW' };
        },
    },
    // A door on the near edge of the next ledge opens and shuts: pump, and fly in while it's open. Knob: frames open of 240.
    door: {
        about: 'a door that opens and shuts on the next ledge: fly through while it\'s open',
        knob: { name: 'open', values: [140, 125, 115, 105, 95, 85] },
        build: ({ open, period = 240, dy, land }) => {
            const gx = Math.floor(V0 + 10.5);                     // ≥ 10.5 past the peg: the swing itself never reaches it
            const h = land - dy - 4;                              // (drawn at TOP: the door runs down to the landing's top)
            return { span: gx + 1, tiles: block(gx + 1, 1 - dy, 1, 3 + dy), devices: [vine('v', V0), { type: 'gate', id: 'door', x: gx, y: 4, w: 1, h, period, open }], core: ['v'], coin: { x: V0 + 6.5, y: 6 }, sign: 'FLY IN WHEN THE DOOR OPENS' };
        },
    },
    // Catch the vine on a rail as it comes by, ride it over the long pit, let go at the far end. Knob: its period (faster = harder).
    // v 'saw': a buzzsaw rises in the middle of the ride: hang on and ride past it while it's low.
    rail: {
        about: 'a vine on a rail: catch it as it passes, ride it over the long pit',
        variants: ['saw'],
        knob: { name: 'period', values: [380, 340, 300, 270, 240] },
        build: ({ period, run = 26, v }) => {
            const x = PADW - 3, to = x + run, ds = [{ type: 'vine', id: 'r', x, y: PEG, len: 9, to: [to, PEG], period }];
            if (v === 'saw') ds.push({ type: 'saw', id: 'saw', x: x + run / 2, y: 19, to: [x + run / 2, 12], period: 200 });
            return { span: Math.floor(to + 4), devices: ds, core: ['r'], coin: { x: x + run / 2, y: 6 }, sign: v === 'saw' ? 'RIDE OVER THE SAW' : 'CATCH THE RAIL VINE' };
        },
    },
    // Two rail vines over a very long pit: ride the first, swap to the second as they pass. Knob: the period.
    swap: {
        about: 'two rail vines: ride the first, swap to the second as they pass',
        knob: { name: 'period', values: [420, 390, 360, 330, 300] },
        build: ({ period }) => {
            const a = PADW - 3, aTo = a + 22, b = aTo + 6, bTo = b + 18;
            return { span: bTo + 6, devices: [{ type: 'vine', id: 'r1', x: a, y: PEG, len: 9, to: [aTo, PEG], period }, { type: 'vine', id: 'r2', x: b, y: PEG, len: 9, to: [bTo, PEG], period, phase: Math.round(period / 2) }], core: ['r2'], coin: { x: aTo + 3, y: 8 }, sign: 'SWAP RAILS!' };
        },
    },
    // A toy hammer swings between two vines: pump on the first, fly to the second while the hammer is away. Knob: swing size.
    // v 'twin': three vines, two hammers half a swing apart: when one is away the other is coming.
    hammer: {
        about: 'a hammer swings between two vines: go while it\'s away',
        variants: ['twin'],
        knob: { name: 'amp', values: [0.2, 0.24, 0.28, 0.32, 0.36] },
        build: ({ amp, period = 240, v }) => {
            const v2 = V0 + 13.5, ds = [vine('v1', V0), { type: 'hammer', id: 'ham', x: V0 + 6.75, y: PEG - 2, len: 8, amp, period }, vine('v2', v2)];
            if (v !== 'twin') return { span: Math.floor(v2 + 6.5), devices: ds, core: ['v2'], coin: { x: V0 + 10, y: 8 }, sign: 'WAIT FOR THE HAMMER' };
            const v3 = v2 + 13.5;
            ds.push({ type: 'hammer', id: 'ham2', x: v2 + 6.75, y: PEG - 2, len: 8, amp, period, phase: Math.round(period / 2) }, vine('v3', v3));
            return { span: Math.floor(v3 + 6.5), devices: ds, core: ['v2', 'v3'], coin: { x: v2 + 3.5, y: 8 }, sign: 'TWO HAMMERS: ONE GOES, ONE COMES' };
        },
    },
    // A wrecking ball swings through the gap between two vines: it knocks you off the vine or out of the air. Knob: its period.
    // v 'pair': three vines, two balls swinging opposite ways.
    ball: {
        about: 'a wrecking ball swings through the gap between two vines',
        variants: ['pair'],
        knob: { name: 'period', values: [240, 220, 200, 180, 160] },
        build: ({ period, amp = 0.5, v }) => {
            const v2 = V0 + 12, ds = [vine('v1', V0), { type: 'ball', id: 'ball', x: V0 + 6, y: 1, len: 7, amp, period }, vine('v2', v2)];
            if (v !== 'pair') return { span: Math.floor(v2 + 6.5), devices: ds, core: ['v2'], coin: { x: V0 + 9, y: 9 }, sign: 'WATCH THE BALL' };
            const v3 = v2 + 12;
            ds.push({ type: 'ball', id: 'ball2', x: v2 + 6, y: 1, len: 7, amp, period, phase: Math.round(period / 2) }, vine('v3', v3));
            return { span: Math.floor(v3 + 6.5), devices: ds, core: ['v2', 'v3'], coin: { x: v2 + 3, y: 9 }, sign: 'TWO BALLS, OPPOSITE WAYS' };
        },
    },
    // A buzzsaw rides up and down between two vines: fly past while it's low. Knob: its period (faster = harder).
    // v 'twin': two saws side by side riding together, not as high: fly over them, or past while they're down.
    saw: {
        about: 'a buzzsaw rides up and down the gap between two vines',
        variants: ['twin'],
        knob: { name: 'period', values: [260, 230, 200, 175, 150] },
        build: ({ period, v }) => {
            const v2 = V0 + 10, mx = V0 + 5;
            const saws = v === 'twin'
                ? [{ type: 'saw', id: 'saw', x: mx - 2.5, y: 18, to: [mx - 2.5, 9], period }, { type: 'saw', id: 'saw2', x: mx + 2.5, y: 18, to: [mx + 2.5, 9], period }]
                : [{ type: 'saw', id: 'saw', x: mx, y: 17, to: [mx, 5], period }];
            return { span: Math.floor(v2 + 6.5), devices: [vine('v1', V0), ...saws, vine('v2', v2)], core: ['v2'], coin: { x: V0 + 8, y: 10 }, sign: v === 'twin' ? 'TWO SAWS: PICK YOUR MOMENT' : 'GO WHEN THE SAW IS LOW' };
        },
    },
    // A boost pad at the end of the ledge throws you up into a vine; then fling on. Knob: how far the next ledge is.
    boost: {
        about: 'a boost pad throws you up into a vine, then fling on',
        knob: { name: 'reach', values: [6, 7, 8, 9, 10, 11] },
        build: ({ reach }) => {
            const vx = E + 8.5;
            return { span: Math.floor(vx + reach), devices: [{ type: 'boost', id: 'boost', x: E - 3, y: TOP - 1, w: 2, dir: 1, lift: 13 }, vine('v', vx, { len: 11 })], core: ['boost', 'v'], coin: { x: vx - 3, y: 6 }, sign: 'BOOST INTO THE VINE' };
        },
    },
    // The spike chase: step off the ledge and a wall of spikes sweeps after you across a vine chain: don't stop. Knob: its speed.
    // v 'down': the vines step down toward a lower landing (give the next section a lower pad).
    chase: {
        about: 'the spike chase sweeps after you along a vine chain: don\'t stop',
        variants: ['down'],
        knob: { name: 'speed', values: [4, 4.5, 5, 5.5, 6, 6.5] },
        build: ({ speed, n = 4, gap = 8, v, top, land }) => {
            const step = i => Math.round(i * Math.max(0, land - top) / (n - 1));   // 'down': the last vine hangs by the landing
            const ds = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap, v === 'down' ? { y: PEG + step(i) } : {}));
            const span = Math.floor(V0 + (n - 1) * gap + 6.5);
            // The zone starts just past the pad (a flag is never inside it) and stops where the landing pad starts.
            ds.push({ type: 'chase', id: 'chase', x: E, y: 1, w: span - E, h: 23, dir: 'r', speed, delay: 60 });
            return { span, devices: ds, core: [ds[1].id], coin: { x: V0 + gap / 2, y: v === 'down' ? 11 : 10 }, sign: v === 'down' ? 'DON\'T STOP: DOWN YOU GO!' : 'DON\'T STOP!' };
        },
    },
    // Down the falls: vines whose pegs step down to a landing pad far below (the next section's pad is 2–4 lower; the
    // last vine hangs as far below the first as the landing is below the start). Knob: the gap between vines.
    // v 'frayed': the first vine snaps (a frayed middle one could be skipped); v 'long': four vines.
    drop: {
        about: 'down the falls: each vine hangs lower than the last',
        variants: ['frayed', 'long'],
        knob: { name: 'gap', values: [8, 9, 10, 11, 12, 13] },
        build: ({ gap, n: n0 = 3, frayed: fr = [], snap = 220, top, land, v }) => {
            const n = v === 'long' ? 4 : n0, frayed = v === 'frayed' ? [0] : fr;   // (a frayed MIDDLE vine was skipped: v1 → v3)
            if (land - top < 2) throw new Error(`a drop goes down: give the next section a pad at least 2 lower (${top} → ${land})`);
            const ds = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap, { y: PEG + Math.round(i * (land - top) / (n - 1)), ...(frayed.includes(i) ? { snap } : {}) }));
            const last = V0 + (n - 1) * gap;
            return { span: Math.floor(last + 6.5), devices: ds, core: [ds[v === 'frayed' ? 0 : 1].id], coin: { x: V0 + gap / 2, y: 8 }, sign: v === 'frayed' ? 'IT SNAPS: GO QUICK!' : 'DOWN THE FALLS' };
        },
    },
    // A small island with a barrel at its far end between vines: land short of the barrel, catch the next vine over it
    // (its blast throws you back, or into the spikes). Knob: island width (narrower = harder).
    // v 'twin': two islands, two barrels, three vines.
    barrels: {
        about: 'vine to a small island with a barrel on it, then the next vine over the barrel',
        variants: ['twin'],
        knob: { name: 'wide', values: [8, 7, 6, 5] },
        build: ({ wide, v }) => {
            const ix = Math.floor(V0 + 6), bx = ix + wide - 1, v2 = ix + wide + 3.5;
            const tiles = pillar(ix, wide), ds = [vine('v1', V0), { type: 'barrel', id: 'barrel', x: bx, y: TOP - 1 }, vine('v2', v2)];
            if (v !== 'twin') return { span: Math.floor(v2 + 8.5), tiles, devices: ds, core: ['v2'], coin: { x: bx + 0.5, y: 8 }, sign: 'DON\'T TOUCH THE BARREL' };
            const ix2 = Math.floor(v2 + 6), bx2 = ix2 + wide - 1, v3 = ix2 + wide + 3.5;
            tiles.push(...pillar(ix2, wide));
            ds.push({ type: 'barrel', id: 'barrel2', x: bx2, y: TOP - 1 }, vine('v3', v3));
            return { span: Math.floor(v3 + 8.5), tiles, devices: ds, core: ['v3'], coin: { x: bx + 0.5, y: 8 }, sign: 'TWO ISLANDS, TWO BARRELS' };   // (the first barrel's blast can throw you to the second island past v2: a fair trick)
        },
    },
};
