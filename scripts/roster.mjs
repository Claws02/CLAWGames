// Every game a link can open, read from the game's own code in plain Node (no browser): used to make the play/ pages,
// their pictures and the tests. The page, three.js and the rest are stand-ins that answer anything.
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : any), apply: () => any, construct: () => any, set: () => true });
export async function roster() {
    const was = {}, put = (k, v) => { was[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
    for (const k of ['document', 'window', 'THREE', 'CANNON', 'location', 'requestAnimationFrame', 'addEventListener']) put(k, any);
    put('localStorage', { getItem: () => null, setItem() {}, removeItem() {}, length: 0, key: () => null });
    try { await import('../src/games/index.js'); return (await import('../src/arcade/PlayLinks.js')).list(); }
    finally { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) { for (const g of await roster()) console.log(g.kind.padEnd(7), g.id.padEnd(15), g.title); process.exit(0); }
