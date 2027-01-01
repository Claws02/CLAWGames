// ============================================================
// CHARACTERS — the cast a player can pick, straight from claw-core's CAST so
// CLAWGames and HundredBlockDash offer the same twelve, and their portraits:
// the real 3D meshes, rendered offscreen once and cached.
// ============================================================
import { createCharacterMesh, CAST, playableChar } from '../claw-core/engine/CharacterModels.js';

export const CHARS = CAST;
export { playableChar };
export const charOf = id => CHARS.find(c => c.id === playableChar(id)) || CHARS[0];

// type|color → data URL. A portrait is a ~10 kB PNG; there are at most
// 9 characters × 4 seat colours, so the cache never needs evicting.
const _cache = new Map();

// One small offscreen renderer draws them all, and is let go a moment after the last one:
// browsers cap live contexts, and a minigame stage may want one. Kept for the burst because a
// room of twelve asks for twelve, and a context each (with its shaders built again) froze a
// phone for the length of all of them.
let _rig = null, _bye = 0;
function _studio(size) {
    clearTimeout(_bye); _bye = setTimeout(_close, 1500);
    if (_rig && _rig.gl.getContext().isContextLost()) _close();
    if (!_rig) {
        const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        gl.setClearColor(0x000000, 0);
        const s = new THREE.Scene();
        s.add(new THREE.AmbientLight(0xffffff, 0.95));
        const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(2.5, 4, 3.5); s.add(key);
        const rim = new THREE.DirectionalLight(0xbcd8ff, 0.55); rim.position.set(-3, 2, -2); s.add(rim);
        _rig = { gl, s, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 60), size: 0 };
    }
    if (_rig.size !== size) { _rig.size = size; _rig.gl.setSize(size, size, false); }
    return _rig;
}
function _close() { const r = _rig; _rig = null; if (r) { r.gl.dispose(); try { r.gl.forceContextLoss(); } catch (e) {} } }

/**
 * Portraits for `types` in `color`, as data URLs (missing on a device with
 * no WebGL, where callers fall back to the emoji). Drawn now: for a whole
 * room's faces, which needn't all be ready in the same instant, use `soon`.
 */
export function portraits(types, color, size = 176) {
    const out = {};
    const todo = types.filter(t => {
        const hit = _cache.get(t + '|' + color);
        if (hit) out[t] = hit;
        return !hit;
    });
    if (!todo.length || typeof THREE === 'undefined') return out;
    try {
        const { gl, s, cam } = _studio(size);
        for (const t of todo) {
            const grp = createCharacterMesh(t, color);
            s.add(grp);
            // Framed from the bounding sphere, so tall figures keep their ears
            // and hats and squat ones are not tiny (HBD's Renderer does the same).
            const sph = new THREE.Box3().setFromObject(grp).getBoundingSphere(new THREE.Sphere());
            const dist = (sph.radius * 0.86) / Math.sin((cam.fov * Math.PI / 180) / 2);
            cam.position.set(sph.center.x + dist * 0.2, sph.center.y + dist * 0.13, sph.center.z + dist);
            cam.lookAt(sph.center);
            gl.render(s, cam);
            const url = gl.domElement.toDataURL('image/png');
            _cache.set(t + '|' + color, url);
            out[t] = url;
            s.remove(grp);
            grp.traverse(o => {
                o.geometry?.dispose();
                (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m?.dispose());
            });
        }
    } catch (e) {
        console.warn('[Characters] portraits unavailable:', e);
        _close(); _none = ++_fails > 2;
    }
    return out;
}

// ---- one at a time, for a room's worth of faces ----------------------------------------
let _none = false, _fails = 0, _at = 0, _rest = 0;
const _queue = new Map();   // key → [type, colour]
/** `type`'s portrait if it has been drawn; if not, '' now, and it's on its way: [data-face="type|colour"] on the page fill in by themselves. */
export function soon(type, color) {
    const key = type + '|' + color, hit = _cache.get(key);
    if (hit || _none || typeof THREE === 'undefined') return hit || '';
    _queue.set(key, [type, color]);
    if (!_at) _at = setTimeout(_next, 30);
    return '';
}
/** Nothing new for the next `ms`: a 3-2-1 has every screen's full attention. */
export function rest(ms) { _rest = performance.now() + ms; }
function _next() {
    _at = 0;
    const wait = _rest - performance.now(); if (wait > 0) { _at = setTimeout(_next, wait + 20); return; }
    const [key, job] = _queue.entries().next().value || []; if (!key) return;
    _queue.delete(key);
    const t0 = performance.now(), url = portraits([job[0]], job[1])[job[0]];
    if (url) document.querySelectorAll(`[data-face="${key}"]`).forEach(e => { const i = document.createElement('img'); i.className = 'face'; i.alt = e.getAttribute('aria-label') || ''; i.src = url; e.replaceWith(i); });
    // As long a breath as the picture took, so a slow phone still answers a thumb in between.
    if (_queue.size && !_none) _at = setTimeout(_next, Math.max(30, (performance.now() - t0) * 2));
}

/** An <img> for one character, or its emoji where there is no WebGL. */
export function faceHTML(type, color, cls = 'face') {
    const url = portraits([type], color)[type];
    const c = charOf(type);
    return url ? `<img class="${cls}" src="${url}" alt="${c.name}">` : `<span class="${cls} emoji">${c.icon}</span>`;
}
