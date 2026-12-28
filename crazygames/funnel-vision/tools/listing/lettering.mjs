// The FUNNEL VISION lettering. Every letter is drawn here by hand as straight cuts, no font:
// two different Ns, crooked stems, uneven weights. The block then narrows and leans like a funnel.
// letters() gives [{ ch, outer: [[x, y]...], holes: [...] }], x to the right, y up, about 6 wide.
const G = {
    F: [[[0, 0], [.03, 1.02], [.70, .97], [.66, .73], [.31, .75], [.31, .60], [.57, .61], [.54, .37], [.30, .37], [.33, -.03]]],
    U: [[[-.01, 1], [.30, .98], [.29, .36], [.37, .25], [.47, .25], [.54, .37], [.52, .99], [.84, 1.03], [.81, .24], [.66, .03], [.42, -.04], [.16, .02], [.02, .24]]],
    N: [[[0, -.02], [.02, 1], [.27, 1.01], [.56, .50], [.54, 1.02], [.84, .98], [.82, 0], [.58, -.03], [.29, .47], [.31, 0]]],
    n: [[[.02, .02], [-.01, .98], [.31, 1.02], [.57, .55], [.58, .97], [.86, 1.0], [.83, -.04], [.55, .01], [.28, .45], [.29, -.03]]],
    E: [[[.01, 0], [0, .99], [.66, 1.03], [.64, .78], [.31, .76], [.31, .62], [.58, .62], [.55, .38], [.30, .39], [.30, .24], [.65, .26], [.69, -.02]]],
    L: [[[0, .01], [.02, 1.03], [.33, .98], [.31, .26], [.64, .29], [.67, -.02]]],
    V: [[[-.03, 1.02], [.29, .99], [.43, .40], [.57, 1.01], [.88, .98], [.60, -.03], [.27, .01]]],
    I: [[[.01, 0], [0, .98], [.32, 1.02], [.30, -.02]]],
    S: [[[.02, .05], [.03, .30], [.38, .24], [.43, .31], [.37, .38], [.17, .43], [.02, .58], [.04, .84], [.22, 1.01], [.48, 1.02], [.69, .95], [.66, .70], [.36, .77], [.31, .71], [.37, .64], [.60, .57], [.73, .40], [.70, .15], [.52, 0], [.26, -.03]]],
    O: [[[.27, 1.02], [.62, 1.0], [.84, .78], [.87, .26], [.65, .01], [.30, -.03], [.03, .20], [-.01, .74]], [[.34, .73], [.53, .74], [.58, .66], [.57, .33], [.51, .25], [.37, .26], [.30, .34], [.30, .65]]],
};
const W = { F: .70, U: .84, N: .84, n: .86, E: .69, L: .66, V: .86, I: .32, S: .73, O: .87 };
const cut = (p, n = 5) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(l * n)); return Array.from({ length: k }, (_, j) => [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); });
export function letters({ gap = .085, lean = .1 } = {}) {
    const row = (word, y0, h, w0) => { const total = [...word].reduce((s, c) => s + W[c] + gap, -gap); let x = 0; return [...word].map(c => { const o = { ch: c, polys: G[c].map(p => cut(p).map(([u, v]) => [((x + u) / total - .5) * w0, y0 + v * h])) }; x += W[c] + gap; return o; }); };
    const all = [...row('FUNnEL', 1.16, 1.28, 5.2), ...row('VISIOn', -.1, 1.14, 5.2)];
    // the funnel: wide at the top, narrow and leaning at the foot, the top edge flaring up at both ends
    const warp = ([x, y]) => { const v = Math.max(0, (y + .1) / 2.54), u = x / 2.6, w = .56 + .44 * v ** 1.25; return [x * w + lean * Math.sin(v * 2.6) * 2.2 - lean * 1.2, y + .3 * u * u * v * v * (1.1 + .25 * u) - .16 * u * u * (1 - v) * -1]; };
    return all.map(l => ({ ch: l.ch.toUpperCase(), outer: l.polys[0].map(warp), holes: l.polys.slice(1).map(p => p.map(warp)) }));
}
// The same lettering as one SVG path, for the title in the game.
export function svg() {
    const L = letters(), P = L.flatMap(l => [l.outer, ...l.holes]), X = P.flat().map(p => p[0]), Y = P.flat().map(p => p[1]), x0 = Math.min(...X), y1 = Math.max(...Y), k = 100, f = n => +n.toFixed(1);
    const d = P.map(p => 'M' + p.map(([x, y]) => `${f((x - x0) * k)} ${f((y1 - y) * k)}`).join('L') + 'z').join('');
    return { d, w: Math.ceil((Math.max(...X) - x0) * k), h: Math.ceil((y1 - Math.min(...Y)) * k) };
}
if (process.argv[1] && process.argv[1].endsWith('lettering.mjs')) { const s = svg(); console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.w} ${s.h}"><path fill-rule="evenodd" d="${s.d}"/></svg>`); }
