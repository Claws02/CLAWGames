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

export const FRAME = { H: 26, PEG: 3, TOP: 12, SPIKE: 24, PADW: 11 };
const { PEG, TOP, PADW } = FRAME;
const E = PADW;                         // the first pit column after a section's pad
const V0 = E + 2.5;                     // where the first vine hangs: 3 past the pad's edge (a running jump catches it)

/** A pillar (an island) from row `top` down to the spikes. */
export const pillar = (x, w, top = TOP) => { const t = []; for (let i = 0; i < w; i++) for (let y = top; y < FRAME.SPIKE; y++) t.push([x + i, y, '#']); return t; };
/** A block of one tile type. */
export const block = (x, y, w, h, ch = '#') => { const t = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) t.push([x + i, y + j, ch]); return t; };
const vine = (id, x, extra = {}) => ({ type: 'vine', id, x, y: PEG, len: 10, ...extra });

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
        build: ({ reach, snap }) => {
            const span = Math.floor(V0 + reach);
            return { span, devices: [vine('v', V0, snap ? { snap } : {})], core: ['v'], coin: { x: V0 + 5.5, y: 4.5 }, sign: '◀ ▶ WITH THE SWING' };
        },
    },
    // Rope to rope over the spikes without touching down. Params: n (vines), frayed: [indices] (snap after `snap` frames).
    // Knob: the gap between vines.
    chain: {
        about: 'rope to rope over the spikes, n vines, some frayed',
        knob: { name: 'gap', values: [8, 9, 10, 11, 12, 13] },
        build: ({ gap, n = 4, frayed = [], snap = 240 }) => {
            const ds = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap, frayed.includes(i) ? { snap } : {}));
            const last = V0 + (n - 1) * gap;
            return { span: Math.floor(last + 6.5), devices: ds, core: frayed.length ? ds.filter((_, i) => frayed.includes(i)).map(d => d.id) : [ds[Math.floor(n / 2)].id], coin: { x: V0 + gap / 2, y: 6 }, sign: frayed.length ? 'FRAYED VINES SNAP!' : 'ROPE TO ROPE!' };
        },
    },
    // Spiky beams hang between the vines: let go low and fast, not high. Knob: how far down the beams reach.
    beams: {
        about: 'spiky beams between the vines: fly low, not high',
        knob: { name: 'wide', values: [3, 4, 5, 6] },
        build: ({ wide, n = 3, low = 0 }) => {
            const gap = 9, ds = [], tiles = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap));
            for (let i = 0; i < n - 1; i++) { const bw = Math.floor(V0 + i * gap + gap / 2 - wide / 2); tiles.push(...block(bw, 1, wide, 3 + low), ...block(bw, 4 + low, wide, 1, 'v')); }
            const last = V0 + (n - 1) * gap;
            return { span: Math.floor(last + 6.5), tiles, devices: ds, core: [ds[1].id], coin: { x: V0 + gap / 2 + 0.5, y: 9 }, sign: 'MIND THE BEAMS: FLY LOW' };
        },
    },
    // A door on the near edge of the next ledge opens and shuts: pump, and fly in while it's open. Knob: frames open of 240.
    door: {
        about: 'a door that opens and shuts on the next ledge: fly through while it\'s open',
        knob: { name: 'open', values: [140, 125, 115, 105, 95, 85] },
        build: ({ open, period = 240 }) => {
            const gx = Math.floor(V0 + 10.5);                     // ≥ 10.5 past the peg: the swing itself never reaches it
            return { span: gx + 1, tiles: block(gx + 1, 1, 1, 3), devices: [vine('v', V0), { type: 'gate', id: 'door', x: gx, y: 4, w: 1, h: 8, period, open }], core: ['v'], coin: { x: V0 + 6.5, y: 6 }, sign: 'FLY IN WHEN THE DOOR OPENS' };
        },
    },
    // Catch the vine on a rail as it comes by, ride it over the long pit, let go at the far end. Knob: its period (faster = harder).
    rail: {
        about: 'a vine on a rail: catch it as it passes, ride it over the long pit',
        knob: { name: 'period', values: [380, 340, 300, 270, 240] },
        build: ({ period, run = 26 }) => {
            const x = PADW - 3, to = x + run;
            return { span: Math.floor(to + 4), devices: [{ type: 'vine', id: 'r', x, y: PEG, len: 9, to: [to, PEG], period }], core: ['r'], coin: { x: x + run / 2, y: 6 }, sign: 'CATCH THE RAIL VINE' };
        },
    },
    // Two rail vines over a very long pit: ride the first, swap to the second as they pass. Knob: the period.
    swap: {
        about: 'two rail vines: ride the first, swap to the second as they pass',
        knob: { name: 'period', values: [420, 390, 360, 330, 300] },
        build: ({ period }) => {
            const a = PADW - 3, aTo = a + 22, b = aTo + 6, bTo = b + 18;
            return { span: bTo + 6, devices: [{ type: 'vine', id: 'r1', x: a, y: PEG, len: 9, to: [aTo, PEG], period }, { type: 'vine', id: 'r2', x: b, y: PEG, len: 9, to: [bTo, PEG], period, phase: Math.round(period / 2) }], core: ['r2'], coin: { x: aTo + 2, y: 12 }, sign: 'SWAP RAILS!' };
        },
    },
    // A toy hammer swings between two vines: pump on the first, fly to the second while the hammer is away. Knob: swing size.
    hammer: {
        about: 'a hammer swings between two vines: go while it\'s away',
        knob: { name: 'amp', values: [0.2, 0.24, 0.28, 0.32, 0.36] },
        build: ({ amp, period = 240 }) => {
            const v2 = V0 + 13.5;
            return { span: Math.floor(v2 + 6.5), devices: [vine('v1', V0), { type: 'hammer', id: 'ham', x: V0 + 6.75, y: PEG - 2, len: 8, amp, period }, vine('v2', v2)], core: ['v2'], coin: { x: V0 + 10, y: 8 }, sign: 'WAIT FOR THE HAMMER' };
        },
    },
    // A wrecking ball swings through the gap between two vines: it knocks you off the vine or out of the air. Knob: its period.
    ball: {
        about: 'a wrecking ball swings through the gap between two vines',
        knob: { name: 'period', values: [240, 220, 200, 180, 160] },
        build: ({ period, amp = 0.5 }) => {
            const v2 = V0 + 12;
            return { span: Math.floor(v2 + 6.5), devices: [vine('v1', V0), { type: 'ball', id: 'ball', x: V0 + 6, y: 1, len: 7, amp, period }, vine('v2', v2)], core: ['v2'], coin: { x: V0 + 9, y: 9 }, sign: 'WATCH THE BALL' };
        },
    },
    // A buzzsaw rides up and down between two vines: fly past while it's low. Knob: its period (faster = harder).
    saw: {
        about: 'a buzzsaw rides up and down the gap between two vines',
        knob: { name: 'period', values: [260, 230, 200, 175, 150] },
        build: ({ period }) => {
            const v2 = V0 + 10, mx = V0 + 5;
            return { span: Math.floor(v2 + 6.5), devices: [vine('v1', V0), { type: 'saw', id: 'saw', x: mx, y: 17, to: [mx, 5], period }, vine('v2', v2)], core: ['v2'], coin: { x: mx, y: 15 }, sign: 'GO WHEN THE SAW IS LOW' };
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
    // Fling onto a pinball bumper: it pops you up into the next vine, too far for any fling. A spiky beam over the bumper
    // stops a big high fling going over the top. Knob: how far the bumper is.
    bumper: {
        about: 'fling onto the pinball bumper: it pops you up into the next vine',
        knob: { name: 'far', values: [9, 10, 11, 12] },
        build: ({ far }) => {
            const bx = V0 + far, v2 = bx + 7;
            const tiles = [...block(Math.floor(bx) - 1, 1, 3, 5), ...block(Math.floor(bx) - 1, 6, 3, 1, 'v')];
            return { span: Math.floor(v2 + 6.5), tiles, devices: [vine('v1', V0, { len: 11 }), { type: 'bumper', id: 'bump', x: bx, y: 16, r: 1.5 }, vine('v2', v2, { len: 11 })], core: ['bump'], coin: { x: bx + 3.5, y: 11 }, sign: 'BOUNCE ON THE BUMPER' };
        },
    },
    // The spike chase: step off the ledge and a wall of spikes sweeps after you across a vine chain: don't stop. Knob: its speed.
    chase: {
        about: 'the spike chase sweeps after you along a vine chain: don\'t stop',
        knob: { name: 'speed', values: [4, 4.5, 5, 5.5, 6, 6.5] },
        build: ({ speed, n = 4, gap = 8 }) => {
            const ds = [];
            for (let i = 0; i < n; i++) ds.push(vine(`v${i + 1}`, V0 + i * gap));
            const span = Math.floor(V0 + (n - 1) * gap + 6.5);
            // The zone starts just past the pad (a flag is never inside it) and stops where the landing pad starts.
            ds.push({ type: 'chase', id: 'chase', x: E, y: 1, w: span - E, h: 23, dir: 'r', speed, delay: 60 });
            return { span, devices: ds, core: [ds[1].id], coin: { x: V0 + gap / 2, y: 10 }, sign: 'DON\'T STOP!' };
        },
    },
    // A small island with a barrel at its far end between vines: land short of the barrel, catch the next vine over it
    // (its blast throws you back, or into the spikes). Knob: island width (narrower = harder).
    barrels: {
        about: 'vine to a small island with a barrel on it, then the next vine over the barrel',
        knob: { name: 'wide', values: [8, 7, 6, 5] },
        build: ({ wide }) => {
            const ix = Math.floor(V0 + 6), bx = ix + wide - 1, v2 = ix + wide + 3.5;
            return { span: Math.floor(v2 + 8.5), tiles: pillar(ix, wide), devices: [vine('v1', V0), { type: 'barrel', id: 'barrel', x: bx, y: TOP - 1 }, vine('v2', v2)], core: ['v2'], coin: { x: bx + 0.5, y: 8 }, sign: 'DON\'T TOUCH THE BARREL' };
        },
    },
};
