// ============================================================
// FUNNEL VISION: the picture. Reads a run from sim.js and draws it.
//   createView(canvas, opts)            opts: { context, dpr, quality }
//   view.setRegion(id) / view.setTruck(id)
//   view.event(e, run)                  effects for one sim event
//   view.frame(run, alpha, dt, opts)    alpha: how far between two sim steps
//   view.project(x, y, z)               world point to 0..1 screen point
// The camera always looks from the truck to the storm (run.yaw), so the storm is
// in every frame, also when you flee: then the truck drives at the camera.
// ============================================================
import * as T from '../vendor/three.min.js';
import { PALETTES, ZONES } from './palettes.js';
import { probeModel, truckModel, worldModels } from './models.js';
import { BANDS } from './data.js';
import { BLOCK, ROAD_W } from './sim.js';

const CAP = { hay: 160, fence: 700, sign: 60, cow: 170, bush: 260, tree: 420, rock: 130, car: 90, pole: 60, pump: 24, barn: 16, house: 60, silo: 26 };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= 6.2831853; while (a < -Math.PI) a += 6.2831853; return a; };
const CEIL = 105; // cloud base (m)

function noiseTexture() {
    const N = 256, d = new Uint8Array(N * N * 4), h = (x, y, s) => { const v = Math.sin((x * 127.1 + y * 311.7 + s * 74.7)) * 43758.5453; return v - Math.floor(v); };
    const oct = (x, y, f, s) => { const u = x / N * f, v = y / N * f, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const g = (p, q) => h((p + f) % f, (q + f) % f, s); return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = (y * N + x) * 4;
        d[k] = 255 * (oct(x, y, 4, 1) * 0.5 + oct(x, y, 8, 2) * 0.25 + oct(x, y, 16, 3) * 0.15 + oct(x, y, 32, 4) * 0.1);
        d[k + 1] = 255 * (oct(x, y, 8, 5) * 0.5 + oct(x, y, 16, 6) * 0.3 + oct(x, y, 32, 7) * 0.2);
        d[k + 2] = 255 * h(x, y, 9); d[k + 3] = 255;
    }
    const t = new T.DataTexture(d, N, N, T.RGBAFormat, T.UnsignedByteType);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
}

// Shared by the ground and the grass, so a field and its crop always match.
const FIELD = /* glsl */`
uniform sampler2D uNoise; uniform vec3 uF0, uF1, uF2, uF3, uDirt; uniform float uBlock, uRoad;
float h21(vec2 p){ p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec2 roadD(vec2 p){ vec2 m = mod(p, uBlock); return min(m, uBlock - m); }
vec3 fieldColor(vec2 p, out float kind){
    vec2 q = floor(p / (uBlock * .5)); float h = h21(q + 7.); kind = h;
    vec3 c = h < .3 ? uF0 : h < .55 ? uF1 : h < .8 ? uF2 : uF3;
    vec4 n = texture2D(uNoise, p * .0045); float m = texture2D(uNoise, p * .031).g;
    return c * (.8 + .34 * n.r + .22 * (m - .5));
}`;
const WIND = /* glsl */`
uniform vec4 uV0, uV1; uniform float uTime;
float dark(vec2 p){ float a = 1. - smoothstep(uV0.z * 1.2, uV0.z * 7. + 26., distance(p, uV0.xy)); float b = uV1.w > 0. ? 1. - smoothstep(uV1.z * 1.2, uV1.z * 7. + 20., distance(p, uV1.xy)) : 0.; return max(a, b); }`;

export function createView(canvas, opts = {}) {
    const gl = new T.WebGLRenderer({ canvas, context: opts.context, antialias: opts.quality !== 'low', powerPreference: 'high-performance' });
    gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 16 / 9, 0.3, 1400), noise = noiseTexture();
    let pal = PALETTES.prairie, W = 1, H = 1, quality = opts.quality || 'high', time = 0, calm = false;
    const V4 = () => new T.Vector4(), col = c => new T.Color(c);
    const U = {
        uNoise: { value: noise }, uTime: { value: 0 }, uV0: { value: V4() }, uV1: { value: V4() },
        uF0: { value: col(0) }, uF1: { value: col(0) }, uF2: { value: col(0) }, uF3: { value: col(0) }, uDirt: { value: col(0) }, uRoadC: { value: col(0) }, uLine: { value: col(0) },
        uBlock: { value: BLOCK }, uRoad: { value: ROAD_W }, uFog: { value: col(0) }, uFogR: { value: new T.Vector2(100, 400) }, uCam: { value: new T.Vector3() },
        uRings: { value: new T.Vector4(BANDS[0].r, BANDS[1].r, BANDS[2].r, BANDS[3].r) }, uBand: { value: -1 }, uUp: { value: 90 }, uRingA: { value: 1 },
        uTop: { value: col(0) }, uMid: { value: col(0) }, uHor: { value: col(0) }, uCloud: { value: col(0) }, uLit: { value: col(0) }, uFlash: { value: 0 }, uFlashP: { value: new T.Vector2() },
        uSun: { value: col(0xffffff) }, uAmb: { value: col(0xffffff) }, uTruck: { value: new T.Vector3() }, uCropH: { value: 1 }, uSee: { value: V4() }, uToss: { value: 0 }, uSurge: { value: 0 }, uHeld: { value: 0 },
    };
    // ---- light
    const hemi = new T.HemisphereLight(0xffffff, 0x888888, 1.4), sun = new T.DirectionalLight(0xffffff, 2);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = sun.shadow.camera.bottom = -62; sun.shadow.camera.right = sun.shadow.camera.top = 62; sun.shadow.camera.near = 10; sun.shadow.camera.far = 220; sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.6;
    scene.add(hemi, sun, sun.target); scene.fog = new T.Fog(0xffffff, 100, 400);

    // ---- ground
    const gmat = new T.MeshLambertMaterial({ color: 0xffffff });
    gmat.onBeforeCompile = s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; ${FIELD} ${WIND}
uniform vec3 uRoadC, uLine, uTruck; uniform vec4 uRings; uniform float uBand, uUp, uRingA, uHeld;
vec3 Z(int i){ return i == 0 ? vec3(1.) : i == 1 ? vec3(.21, .77, 1.) : i == 2 ? vec3(1., .69, .07) : vec3(1., .26, .045); }
float ring(float d, float r, float w){ return 1. - smoothstep(w, w + .35 + fwidth(d), abs(d - r)); }`)
            .replace('#include <color_fragment>', `
float kind; vec3 g = fieldColor(vP, kind); vec2 rd = roadD(vP); float r = min(rd.x, rd.y);
float rows = kind < .62 ? sin((kind < .3 ? vP.x : vP.y) * 2.6) * .5 + .5 : .5;
g *= .93 + .1 * rows; float nn = texture2D(uNoise, vP * .06).g;
g = mix(g, uDirt * (.85 + .3 * nn), smoothstep(uRoad + 3.4 + nn * 1.6, uRoad + 1.2 + nn, r));
vec3 rc = uRoadC * (.86 + .28 * nn); bool ew = rd.y < rd.x; float along = ew ? vP.x : vP.y;
float cross_ = max(rd.x, rd.y);
rc = mix(rc, uLine, (1. - smoothstep(.13, .2, r)) * step(.42, fract(along / 7.)) * step(uRoad + 2., cross_));
rc = mix(rc, vec3(.85), (1. - smoothstep(.08, .16, abs(r - uRoad + .55))) * step(uRoad + .5, cross_) * .55);
g = mix(rc, g, smoothstep(uRoad - .05, uRoad + .25, r));
g *= 1. - .5 * dark(vP); g *= .84 + .3 * texture2D(uNoise, vP * .0021 + uTime * .004).r;
diffuseColor.rgb = g;`)
            .replace('#include <opaque_fragment>', `
// money zones, drawn over the light so they read in every region
{ float d0 = distance(vP, uV0.xy) - uV0.z, d1 = uV1.w > 0. ? distance(vP, uV1.xy) - uV1.z : 1e4; float d = min(d0, d1); vec2 c = d0 < d1 ? vP - uV0.xy : vP - uV1.xy; float an = atan(c.x, c.y);
  for (int i = 0; i < 4; i++) { float rr = i == 0 ? uRings.x : i == 1 ? uRings.y : i == 2 ? uRings.z : uRings.w; float n = i == 0 ? 0. : i == 1 ? 60. : i == 2 ? 36. : 18.;
    float dash = i == 0 ? 1. : smoothstep(.0, .12, sin(an * n + uTime * (i == 3 ? 2.2 : .6)) + .35); bool on = float(i) == uBand; bool next = float(i) == uBand + 1.;
    float a = ring(d, rr, i == 3 ? .34 : .2) * dash * (on ? .85 : next ? .95 : .4) * uRingA; if (i == 0) a *= .35; outgoingLight = mix(outgoingLight, Z(i) * 1.15, a);
    if (on && i > 0) outgoingLight = mix(outgoingLight, Z(i), .045 * uRingA * smoothstep(rr, rr - 6., d) * step(i == 3 ? -1e4 : (i == 1 ? uRings.z : uRings.w), d)); }
  float ua = ring(d, uUp, .55) * step(.5, uHeld) * uRingA; ua *= smoothstep(-.2, .1, sin(an * 90.)); outgoingLight = mix(outgoingLight, vec3(.16, 1., .38), ua * .95);
}
#include <opaque_fragment>`);
    };
    const ground = new T.Mesh(new T.PlaneGeometry(1100, 1100).rotateX(-Math.PI / 2), gmat); ground.receiveShadow = true; scene.add(ground);

    // ---- grass and crops: one draw call, wraps round the camera
    const GR = 66, blades = quality === 'low' ? 0 : 20000, gg = new T.InstancedBufferGeometry();
    {
        const v = [-0.5, 0, 0, 0.5, 0, 0, 0.32, 0.55, 0, -0.32, 0.55, 0, 0, 1, 0], idx = [0, 1, 2, 0, 2, 3, 3, 2, 4], a = new Float32Array(Math.max(1, blades) * 4);
        for (let i = 0; i < blades; i++) { a[i * 4] = Math.random() * GR * 2; a[i * 4 + 1] = Math.random() * GR * 2; a[i * 4 + 2] = Math.random(); a[i * 4 + 3] = Math.random() * 3.14; }
        gg.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); gg.setIndex(idx); gg.setAttribute('aI', new T.InstancedBufferAttribute(a, 4)); gg.instanceCount = blades;
    }
    const grass = new T.Mesh(gg, new T.ShaderMaterial({
        uniforms: U, side: T.DoubleSide,
        vertexShader: /* glsl */`attribute vec4 aI; varying vec3 vC; varying float vF; ${FIELD} ${WIND} uniform vec3 uTruck, uCam, uSun, uAmb; uniform float uCropH, uRingA; uniform vec2 uFogR;
vec2 blow(vec2 p, vec4 v, inout float flat_){ if (v.w <= 0.) return vec2(0.); vec2 d = v.xy - p; float r = length(d) + .01; float k = exp(-max(0., r - v.z) / 24.) * min(1.6, v.w); flat_ = max(flat_, 1. - smoothstep(v.z * .8, v.z * 1.5 + 1.5, r)); return (d / r + vec2(d.y, -d.x) / r * .8) * k * 1.5; }
void main(){
    float R = ${GR.toFixed(1)}; vec2 c = uTruck.xy + (uTruck.xy - uCam.xz) * .55; vec2 p = mod(aI.xy - c, R * 2.) - R + c;
    float kind; vec3 col = fieldColor(p, kind); vec2 rd = roadD(p); float road = min(rd.x, rd.y); float n = texture2D(uNoise, p * .02).r;
    float tall = kind < .62 ? 1. : .45; float h = uCropH * tall * (.55 + .75 * aI.z) * smoothstep(uRoad + 2.2, uRoad + 5., road) * (kind < .62 ? 1. : smoothstep(.32, .5, n));
    float edge_ = distance(p, c) / R; h *= 1. - smoothstep(.72, 1., edge_);
    float fl = 0.; vec2 w = blow(p, uV0, fl) + blow(p, uV1, fl); float gust = texture2D(uNoise, p * .012 + uTime * vec2(.05, .03)).g - .35; w += vec2(.55, .3) * gust;
    vec2 td = p - uTruck.xy; float tr = length(td); w += td / (tr + .1) * (1. - smoothstep(1.2, 3.4, tr)) * 1.6;
    h *= 1. - .92 * fl; float t = position.y; w += .12 * sin(uTime * 9. + p.x * 1.7 + p.y) * length(w);
    float L = length(w); w *= min(1., 1.25 / (L + .01)); float cs = cos(aI.w), sn = sin(aI.w); vec3 q = vec3(position.x * cs * .2 * (.7 + aI.z * .7), 0., position.x * sn * .2);
    q.xz += w * t * t * h; q.y = t * h * (1. - .42 * min(1., L * .6)); vec3 wp = vec3(p.x, 0., p.y) + q;
    vec3 lit = uAmb + uSun * .62; vC = col * lit * (.52 + .62 * t + .14 * aI.z) * (1. - .5 * dark(p)); vC += uSun * .05 * L * t;
    vec4 mv = viewMatrix * vec4(wp, 1.); vF = smoothstep(uFogR.x, uFogR.y, -mv.z); gl_Position = projectionMatrix * mv; if (h < .05) gl_Position = vec4(2., 2., 2., 1.);
}`,
        fragmentShader: /* glsl */`varying vec3 vC; varying float vF; uniform vec3 uFog; void main(){ gl_FragColor = vec4(mix(vC, uFog, vF), 1.);
#include <colorspace_fragment>
}`,
    }));
    grass.frustumCulled = false; grass.visible = blades > 0; scene.add(grass);

    // ---- sky: a rotating storm ceiling with a bright band under it
    const sky = new T.Mesh(new T.SphereGeometry(900, 40, 24), new T.ShaderMaterial({
        uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }',
        fragmentShader: /* glsl */`varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uTop, uMid, uHor, uCloud, uLit, uFog, uCam; uniform vec4 uV0; uniform float uTime, uFlash; uniform vec2 uFlashP;
void main(){
    vec3 d = normalize(vD); float e = max(d.y, 0.);
    vec3 c = mix(uHor, uMid, smoothstep(.0, .16, e)); c = mix(c, uTop, smoothstep(.12, .6, e)); c = mix(uFog, c, smoothstep(-.01, .05, d.y));
    if (d.y > .012) {
        vec2 p = uCam.xz + d.xz * ((${CEIL.toFixed(1)} - uCam.y) / d.y); vec2 q = p - uV0.xy; float r = length(q) + 1.; float a = 26. / (1. + r * .02) * .16 + uTime * 5. / (r * .1 + 14.);
        float cs = cos(a), sn = sin(a); vec2 s = mat2(cs, -sn, sn, cs) * q;
        float n = texture2D(uNoise, s * .0021 + uTime * .0012).r, m = texture2D(uNoise, s * .0083 - uTime * .003).g, f = texture2D(uNoise, s * .031).g;
        float v = n * .58 + m * .3 + f * .12; float near_ = exp(-r / 210.); float dens = smoothstep(.36 - near_ * .3, .66 - near_ * .25, v);
        vec3 cl = mix(uLit, uCloud, smoothstep(.3, .74, v + near_ * .3)); cl *= .8 + .5 * (m - .35) ; cl = mix(cl, uLit, .5 * smoothstep(.62, .4, v) * smoothstep(260., 20., r));
        cl += vec3(.7, .75, 1.) * uFlash * exp(-distance(p, uFlashP) / 130.);
        float far_ = smoothstep(2600., 500., length(p - uCam.xz)); c = mix(c, cl, dens * far_ * smoothstep(.012, .09, d.y) * .96);
    }
    gl_FragColor = vec4(c, 1.);
#include <colorspace_fragment>
}`,
    }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

    // ---- funnels
    const funnelGeo = new T.CylinderGeometry(1, 1, 1, 44, 40, true).translate(0, 0.5, 0);
    const funnel = (inner) => new T.ShaderMaterial({
        transparent: true, depthWrite: inner, side: T.DoubleSide, fog: false,
        uniforms: { ...U, uR: { value: 5 }, uS: { value: 1 }, uLean: { value: new T.Vector2() }, uDark: { value: col(0) }, uLite: { value: col(0) }, uDust: { value: col(0) }, uK: { value: inner ? 1 : 1.32 }, uIn: { value: inner ? 1 : 0 }, uPh: { value: 0 }, uH: { value: CEIL + 6 }, uFire: { value: 0 } },
        vertexShader: /* glsl */`uniform float uR, uS, uK, uTime, uPh, uH; uniform vec2 uLean; varying float vH, vA, vFog; varying vec3 vN, vW; uniform vec2 uFogR;
void main(){ float h = position.y; float a = uv.x * 6.2831853; vA = uv.x; vH = h;
    float w = sin(a * 3. + h * 9. - uTime * 5. + uPh) * .06 + sin(a * 2. - h * 14. + uTime * 7.) * .04;
    float r = uR * uK * (.5 + .75 * h + 2.1 * h * h + 5.2 * pow(h, 6.)) * (1. + w * 1.5) + (uK > 1. ? .8 : 0.); r *= 1. + .8 * exp(-h * 24.);
    vec2 bend = uLean * h * h * 40. + vec2(sin(h * 5.6 - uTime * 1.25 + uPh), cos(h * 4.3 - uTime * 1.05 + uPh * 2.)) * (uR * .5 + 3.2) * sin(h * 3.14159);
    vec3 p = vec3(sin(a) * r + bend.x, h * uH, cos(a) * r + bend.y); vN = normalize(vec3(sin(a), -.35 - h, cos(a))); vec4 wp = modelMatrix * vec4(p, 1.); vW = wp.xyz;
    vec4 mv = viewMatrix * wp; vFog = smoothstep(uFogR.x * 1.6, uFogR.y * 1.6, -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */`uniform sampler2D uNoise; uniform float uTime, uIn, uFlash, uPh, uSurge, uFire, uToss; uniform vec3 uDark, uLite, uDust, uCam, uFog, uHor; varying float vH, vA, vFog; varying vec3 vN, vW;
void main(){ vec3 V = normalize(uCam - vW); vec3 N = normalize(vN); float f = abs(dot(N, V)); float sp = uIn > .5 ? 1. : .72;
    vec2 u = vec2(vA * 2. + uTime * .55 * sp + vH * 1.6 + uPh, vH * 1.35 - uTime * .16); float n = texture2D(uNoise, u).r * .6 + texture2D(uNoise, u * vec2(2., 2.6) + vec2(uTime * .4, 0.)).g * .4;
    float band = texture2D(uNoise, vec2(vA + uTime * .8 * sp + vH * 3.2, vH * 5. - uTime * .3)).g;
    float side = dot(N, normalize(vec3(-.6, .1, -.75))) * .5 + .5; float l = side * .66 + (n - .5) * .95 + .24 + (band - .5) * .75;
    vec3 c = mix(uDark, uLite, smoothstep(.36, 1.02, l)); c = mix(uDust, c, smoothstep(.0, .17, vH)); c = mix(c, uDark * 1.05, smoothstep(.72, 1., vH) * .55);
    if (uFire > .5) { float hot = smoothstep(.46, .78, n * .75 + band * .4 + (1. - vH) * .12); c = mix(c * .8, vec3(1.6, .52, .08), hot * (1. - vH * .75)); c = mix(c, vec3(2., 1.35, .45), smoothstep(.74, .95, n * .7 + band * .5) * (1. - vH)); }
    c += vec3(.55, .6, .8) * uFlash * .5; c += uLite * uSurge * .1;
    float a = uIn > .5 ? smoothstep(.02, .42, f) * (.8 + .4 * n) : smoothstep(.12, .75, f) * smoothstep(.38, .74, n * .7 + band * .35) * .62;
    a *= smoothstep(1., .84, vH) * (1. - .55 * uToss); a = clamp(a, 0., 1.); if (a < .02) discard; gl_FragColor = vec4(mix(c, uFog, vFog * .85), a);
#include <colorspace_fragment>
}`,
    });
    // ---- soft sprites and chips that circle a funnel, moved in the shader
    const SK = quality === 'low' ? 46 : 96, CH = quality === 'low' ? 70 : 190;
    const ringGeo = (n, base) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); if (base.attributes.uv) g.setAttribute('uv', base.attributes.uv); if (base.attributes.normal) g.setAttribute('normal', base.attributes.normal); if (base.index) g.setIndex(base.index); const a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute('aI', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; };
    const skirtGeo = ringGeo(SK, new T.PlaneGeometry(1, 1)), chipGeo = ringGeo(CH, new T.BoxGeometry(1, 0.22, 0.5));
    const skirtMat = () => new T.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { ...U, uR: { value: 5 }, uS: { value: 1 }, uDust: { value: col(0) }, uLite: { value: col(0) }, uFire: { value: 0 } },
        vertexShader: /* glsl */`attribute vec4 aI; uniform float uR, uS, uTime; varying vec2 vU; varying float vA, vL, vFog; uniform vec2 uFogR; void main(){ vU = uv; float t = fract(uTime * (.16 + aI.y * .16) + aI.x); float a = aI.x * 6.283 + uTime * (2.2 + aI.y * 1.6); float r = uR * (1.0 + aI.z * 1.35) + t * uR * .5; float y = .4 + t * t * (5. + 11. * aI.w) * (.6 + uS * .4);
    vec3 c = (modelMatrix * vec4(sin(a) * r, y, cos(a) * r, 1.)).xyz; float s = (2.6 + 4.6 * aI.w + uR * .55) * (.55 + t); vec4 mv = viewMatrix * vec4(c, 1.); mv.xy += position.xy * s; vA = sin(t * 3.14159) * .62; vL = aI.z; vFog = smoothstep(uFogR.x, uFogR.y, -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */`varying vec2 vU; varying float vA, vL, vFog; uniform vec3 uDust, uLite, uFog; uniform sampler2D uNoise; uniform float uTime, uFire; void main(){ vec2 p = vU - .5; float d = length(p) * 2.; float n = texture2D(uNoise, vU * .35 + vL * 3. + uTime * .05).r; float a = smoothstep(1., .1, d + (n - .5) * .9) * vA; if (a < .01) discard; vec3 c = mix(uDust * .8, uDust * 1.1 + uLite * .12, n + p.y * .7); if (uFire > .5) c = mix(c * .5, vec3(1.7, .6, .1), smoothstep(.45, .7, n)); gl_FragColor = vec4(mix(c, uFog, vFog), a);
#include <colorspace_fragment>
}`,
    });
    const chipMat = () => new T.ShaderMaterial({
        uniforms: { ...U, uR: { value: 5 }, uS: { value: 1 }, uA: { value: col(0) }, uB: { value: col(0) } },
        vertexShader: /* glsl */`attribute vec4 aI; uniform float uR, uS, uTime; varying vec3 vC; uniform vec3 uA, uB, uSun, uAmb, uFog; uniform vec2 uFogR; void main(){ float t = fract(uTime * (.09 + aI.y * .12) + aI.x); float a = aI.w * 6.283 + uTime * (3.4 - t * 1.2 + aI.y); float r = uR * (1.05 + t * 1.5) + 2. + aI.z * 5.; float y = .5 + t * (16. + 44. * aI.y) * min(1.4, uS);
    float k = uTime * (4. + 5. * aI.z) + aI.x * 40.; vec3 p = position * (.35 + aI.z * aI.z * 1.5); vec3 n = normal; float c = cos(k), s = sin(k); p.xy = mat2(c, -s, s, c) * p.xy; n.xy = mat2(c, -s, s, c) * n.xy; p.yz = mat2(c, -s, s, c) * p.yz; n.yz = mat2(c, -s, s, c) * n.yz;
    p *= smoothstep(0., .06, t) * smoothstep(1., .85, t) * min(1., uS); vec4 mv = modelViewMatrix * vec4(sin(a) * r + p.x, y + p.y, cos(a) * r + p.z, 1.); vC = mix(uA, uB, step(.6, aI.y)) * (uAmb + uSun * max(0., n.y * .6 + .3)); vC = mix(vC, uFog, smoothstep(uFogR.x, uFogR.y, -mv.z)); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); \n#include <colorspace_fragment>\n}',
    });
    const storms = [];
    const storm = i => {
        while (storms.length <= i) {
            const g = new T.Group(), a = funnel(true), b = funnel(false), s = skirtMat(), c = chipMat();
            const ma = new T.Mesh(funnelGeo, a), mb = new T.Mesh(funnelGeo, b), ms = new T.Mesh(skirtGeo, s), mc = new T.Mesh(chipGeo, c);
            for (const m of [ma, mb, ms, mc]) m.frustumCulled = false; ma.renderOrder = 2; mb.renderOrder = 3; ms.renderOrder = 4;
            g.add(mc, ma, mb, ms); scene.add(g); storms.push({ g, mats: [a, b, s, c], ph: storms.length * 2.3, lean: new T.Vector2() }); paintStorm(storms[storms.length - 1]);
        }
        return storms[i];
    };
    const paintStorm = s => { for (const m of s.mats) { const u = m.uniforms; if (u.uDark) { u.uDark.value.set(pal.funnel); u.uLite.value.set(pal.funnelLit); u.uPh.value = s.ph; } if (u.uDust) { u.uDust.value.set(pal.dust); u.uLite.value.set(pal.funnelLit); } if (u.uFire) u.uFire.value = pal.fire ? 1 : 0; if (u.uA) { u.uA.value.set(pal.fire ? 0xffa030 : 0x6b4a33); u.uB.value.set(pal.fire ? 0x2a1614 : pal.leaf[1]); } } };

    // ---- things in the world
    const solid = new T.MeshLambertMaterial({ vertexColors: true }), world = new T.MeshLambertMaterial({ vertexColors: true });
    world.onBeforeCompile = s => {
        s.uniforms.uSee = U.uSee;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSee;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{ float dz = 1. / gl_FragCoord.w; float k = (1. - smoothstep(uSee.w * .55, uSee.w, distance(gl_FragCoord.xy, uSee.xy))) * step(dz, uSee.z); vec2 q = mod(floor(gl_FragCoord.xy), 4.); float th = fract((q.x * 2. + q.y * 5. + q.x * q.y) / 8. + .06); if (k * 1.12 > th) discard; }`);
    };
    let kinds = {}, chunkDirty = true;
    const setKinds = () => {
        for (const k in kinds) { scene.remove(kinds[k].m); kinds[k].m.geometry.dispose(); kinds[k].m.dispose(); }
        kinds = {}; const g = worldModels(pal);
        for (const k in g) { const m = new T.InstancedMesh(g[k], world, CAP[k] + 40); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.count = 0; scene.add(m); kinds[k] = { m, n: 0, still: 0 }; }
        chunkDirty = true;
    };
    const O = new T.Object3D(), put = (k, x, y, z, rx, ry, rz, s = 1) => { const q = kinds[k]; if (q.n >= CAP[k] + 40) return; O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.setScalar(s); O.updateMatrix(); q.m.setMatrixAt(q.n++, O.matrix); };
    // ---- truck
    const truck = new T.Group(), hull = new T.Group(); let wheels = [], tm = null, truckId = ''; truck.add(hull); truck.rotation.order = 'YXZ'; scene.add(truck);
    const beam = new T.Mesh(new T.ConeGeometry(4.2, 17, 20, 1, true).translate(0, -8.5, 0).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: 'varying float vZ; void main(){ vZ = position.z / 17.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vZ; void main(){ gl_FragColor = vec4(1., .9, .6, .16 * (1. - vZ) * (1. - vZ)); }' })); beam.position.set(0, 1.1, 2); beam.rotation.x = 0.07; beam.frustumCulled = false;
    const setTruck = id => {
        if (id === truckId) return; truckId = id; hull.clear(); tm = truckModel(id); wheels = [];
        const b = new T.Mesh(tm.body, solid); b.castShadow = true; hull.add(b);
        for (const [x, y, z] of tm.at) { const w = new T.Mesh(tm.wheel, solid); w.position.set(x, y, z); w.castShadow = true; hull.add(w); wheels.push(w); }
        hull.add(beam); beam.visible = !!pal.night;
    };
    // ---- probes, telegraphs, storm path
    const probeG = probeModel(), probes = Array.from({ length: 10 }, () => { const m = new T.Mesh(probeG, solid); m.castShadow = true; m.visible = false; const l = new T.Mesh(new T.CylinderGeometry(0.12, 0.5, 26, 8, 1, true).translate(0, 13, 0), new T.MeshBasicMaterial({ color: 0xffb52e, transparent: true, opacity: 0.35, depthWrite: false, fog: false })); m.add(l); scene.add(m); return m; });
    const markMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */`varying vec2 vU; uniform float uK; void main(){ float d = length(vU); if (d > 1.) discard; float a = 0.; vec3 c = vec3(1., .13, .07); a = max(a, smoothstep(.86, .9, d) * .95); a = max(a, step(d, uK) * .42); vec2 q = vec2(vU.x + vU.y, vU.x - vU.y) * .7071; float x = min(abs(q.x), abs(q.y)); if (d < .62) { float e = 1. - smoothstep(.07, .1, x); c = mix(c, vec3(1.), e); a = max(a, e * .95); } gl_FragColor = vec4(c, a);
#include <colorspace_fragment>
}` });
    const marks = Array.from({ length: 10 }, () => { const m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), markMat()); m.visible = false; m.renderOrder = 1; scene.add(m); return m; });
    const chev = Array.from({ length: 6 }, () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 2.6, 3.4, 0, -1.4, 3.4, 0, -3.4, 0, 0, 0.4, 0, 0, 2.6, 0, 0, 0.4, -3.4, 0, -3.4, -3.4, 0, -1.4]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.y = 0.12; m.renderOrder = 1; scene.add(m); return m; });

    // ---- puffs (soft) and bits (solid): small pools, moved here
    const PN = 150, pg = new T.InstancedBufferGeometry(), pb = new T.PlaneGeometry(1, 1), pA = new Float32Array(PN * 4), pC = new Float32Array(PN * 4);
    pg.setAttribute('position', pb.attributes.position); pg.setAttribute('uv', pb.attributes.uv); pg.setIndex(pb.index);
    pg.setAttribute('aP', new T.InstancedBufferAttribute(pA, 4).setUsage(T.DynamicDrawUsage)); pg.setAttribute('aC', new T.InstancedBufferAttribute(pC, 4).setUsage(T.DynamicDrawUsage));
    const puffM = new T.Mesh(pg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: 'attribute vec4 aP, aC; varying vec4 vC; varying vec2 vU; void main(){ vU = uv; vC = aC; vec4 mv = viewMatrix * vec4(aP.xyz, 1.); mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying vec4 vC; varying vec2 vU; uniform sampler2D uNoise; void main(){ float d = length(vU - .5) * 2.; float n = texture2D(uNoise, vU * .4 + vC.a).r; float a = smoothstep(1., .2, d + (n - .5) * .7) * vC.a; if (a < .01) discard; gl_FragColor = vec4(vC.rgb * (.85 + .3 * n), a); \n#include <colorspace_fragment>\n}' }));
    puffM.frustumCulled = false; puffM.renderOrder = 5; scene.add(puffM);
    const puffs = Array.from({ length: PN }, () => ({ t: 9, T: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, g: 1, c: new T.Color(), a: 0 })); let pi = 0;
    const puff = (x, y, z, vx, vy, vz, s, g, Tm, c, a) => { const p = puffs[pi = (pi + 1) % PN]; p.t = 0; p.T = Tm; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = s; p.g = g; p.a = a; p.c.set(c); };
    const BN = 120, bitM = new T.InstancedMesh(new T.BoxGeometry(1, 0.25, 0.45), new T.MeshLambertMaterial({ color: 0xffffff }), BN), bits = Array.from({ length: BN }, () => ({ t: 9, T: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, r: 0 })); let bi = 0;
    bitM.frustumCulled = false; bitM.castShadow = true; bitM.setColorAt(0, col(0xffffff)); bitM.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(bitM);
    const bit = (x, y, z, vx, vy, vz, s, c) => { bi = (bi + 1) % BN; const p = bits[bi]; Object.assign(p, { t: 0, T: 1.1 + Math.random() * 0.8, x, y, z, vx, vy, vz, s, r: Math.random() * 6 }); bitM.setColorAt(bi, C0.set(c)); bitM.instanceColor.needsUpdate = true; };
    const C0 = new T.Color(), rnd = (a, b) => a + Math.random() * (b - a);
    const burst = (n, x, y, z, v, up, s, c) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = v * rnd(0.3, 1); bit(x, y + rnd(0, 1), z, Math.sin(a) * k, up * rnd(0.5, 1.1), Math.cos(a) * k, s * rnd(0.5, 1.2), Array.isArray(c) ? c[Math.random() * c.length | 0] : c); } };

    // ---- weather: one cloud of specks wrapped round the camera
    const WN = quality === 'low' ? 260 : 700, wg = new T.InstancedBufferGeometry(), wq = new T.PlaneGeometry(1, 1), wa = new Float32Array(WN * 4); for (let i = 0; i < WN * 4; i++) wa[i] = Math.random();
    wg.setAttribute('position', wq.attributes.position); wg.setAttribute('uv', wq.attributes.uv); wg.setIndex(wq.index); wg.setAttribute('aI', new T.InstancedBufferAttribute(wa, 4));
    const wu = { ...U, uKind: { value: 0 }, uWC: { value: col(0xffffff) } };
    const weather = new T.Mesh(wg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: wu, vertexShader: /* glsl */`attribute vec4 aI; uniform float uTime, uKind; uniform vec3 uCam; uniform vec4 uV0; varying vec2 vU; varying float vA; void main(){ vU = uv; float B = 46.; vec3 v = uKind < .5 ? vec3(5., -1.4, 3.) : uKind < 1.5 ? vec3(7., -44., 4.) : uKind < 2.5 ? vec3(6., -6., 4.) : vec3(4., 5., 3.);
    vec3 p = vec3(aI.x * B, aI.y * 26., aI.z * B) + v * uTime * (.8 + .4 * aI.w); p.x += sin(uTime * 1.3 + aI.w * 40.) * (uKind == 1. ? 0. : 1.2); vec3 c = uCam; p.xz = mod(p.xz - c.xz, B) - B * .5 + c.xz; p.y = mod(p.y - c.y + 13., 26.) - 13. + c.y; if (p.y < 0.) p.y = -9.;
    vec2 d = uV0.xy - p.xz; float r = length(d); vec3 mvv = (viewMatrix * vec4(p, 1.)).xyz; vec2 s = uKind == 1. ? vec2(.025, 1.5) : vec2(.09 + .1 * aI.w); if (uKind < .5) s = vec2(.2, .06) * (.6 + aI.w); vec3 dir = mat3(viewMatrix) * normalize(v); vec2 up = normalize(dir.xy + vec2(.0001)); vec2 q = uKind == 1. ? position.x * s.x * vec2(up.y, -up.x) + position.y * s.y * up : position.xy * s; mvv.xy += q; vA = smoothstep(1.5, 5., -mvv.z) * smoothstep(26., 14., -mvv.z); gl_Position = projectionMatrix * vec4(mvv, 1.); }`,
        fragmentShader: 'varying vec2 vU; varying float vA; uniform vec3 uWC; uniform float uKind; void main(){ float d = length(vU - .5) * 2.; float a = uKind == 1. ? .34 : smoothstep(1., .5, d) * .85; gl_FragColor = vec4(uWC, a * vA); \n#include <colorspace_fragment>\n}' }));
    weather.frustumCulled = false; weather.renderOrder = 6; scene.add(weather);
    // ---- lightning
    const bolt = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xeaf0ff, side: T.DoubleSide, fog: false, transparent: true })); bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt); let boltT = 4, flash = 0;
    const strike = (x, z) => {
        const p = []; let bx = x + rnd(-14, 14), bz = z + rnd(-14, 14), w = 0.9; const side = new T.Vector3(cam.position.z - z, 0, x - cam.position.x).normalize();
        for (let y = CEIL; y > 0; y -= 8) { const nx = lerp(bx, x, 0.25) + rnd(-5, 5), nz = lerp(bz, z, 0.25) + rnd(-5, 5), yn = Math.max(0, y - 8), a = [bx - side.x * w, y, bz - side.z * w], b = [bx + side.x * w, y, bz + side.z * w], c = [nx + side.x * w, yn, nz + side.z * w], d = [nx - side.x * w, yn, nz - side.z * w]; p.push(...a, ...b, ...c, ...a, ...c, ...d); bx = nx; bz = nz; w *= 0.97; }
        bolt.geometry.dispose(); bolt.geometry = new T.BufferGeometry(); bolt.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); flash = 1; U.uFlashP.value.set(x, z);
        return Math.hypot(x - cam.position.x, z - cam.position.z);
    };

    const setRegion = id => {
        pal = PALETTES[id] || PALETTES.prairie; const p = pal;
        U.uF0.value.set(p.fields[0]); U.uF1.value.set(p.fields[1]); U.uF2.value.set(p.fields[2]); U.uF3.value.set(p.fields[3]); U.uDirt.value.set(p.dirt); U.uRoadC.value.set(p.road); U.uLine.value.set(p.line);
        U.uTop.value.set(p.top); U.uMid.value.set(p.mid); U.uHor.value.set(p.horizon); U.uCloud.value.set(p.cloud); U.uLit.value.set(p.lit); U.uFog.value.set(p.fog); U.uFogR.value.set(p.near, p.far); U.uCropH.value = p.cropH;
        scene.fog.color.set(p.fog); scene.fog.near = p.near; scene.fog.far = p.far; hemi.color.set(p.sky); hemi.groundColor.set(p.gnd); hemi.intensity = p.hemiI; sun.color.set(p.sun); sun.intensity = p.sunI;
        U.uSun.value.set(p.sun).multiplyScalar(p.sunI / Math.PI); U.uAmb.value.set(p.sky).multiplyScalar(p.hemiI / Math.PI);
        gg.instanceCount = Math.round(blades * p.crop * (quality === 'mid' ? 0.5 : 1)); wu.uKind.value = { chaff: 0, rain: 1, snow: 2, ember: 3 }[p.weather]; wu.uWC.value.set({ chaff: p.fields[0], rain: 0xd9e6ff, snow: 0xffffff, ember: 0xffa640 }[p.weather]);
        wg.instanceCount = Math.round(WN * (p.weather === 'chaff' ? 0.3 : p.weather === 'ember' ? 0.5 : 1)); if (beam) beam.visible = !!p.night; for (const s of storms) paintStorm(s); setKinds(); boltT = 3;
    };
    const setQuality = q => { quality = q; gg.instanceCount = Math.round(blades * pal.crop * (q === 'high' ? 1 : q === 'mid' ? 0.5 : 0)); sun.castShadow = q !== 'low'; };

    const event = (e, run) => {
        if (e.e === 'chunks' || e.e === 'lift' || e.e === 'smash' || e.e === 'moo') chunkDirty = true;
        const D = pal.dust, wood = [0xb5402f, 0xf3e7cf, 0x8a6a4a, 0x6d7380];
        if (e.e === 'smash') { burst(e.k === 'hay' ? 16 : 9, e.x, 0.6, e.z, 9, 8, e.k === 'hay' ? 0.7 : 0.6, e.k === 'hay' ? [0xe6bd57, 0xf3d57e] : e.k === 'bush' ? pal.leaf : [0xf2ead9, 0xd9cdb4]); if (e.k === 'hay') for (let i = 0; i < 4; i++) puff(e.x + rnd(-1, 1), 1, e.z + rnd(-1, 1), rnd(-3, 3), 3, rnd(-3, 3), 1.5, 4, 0.7, 0xe6bd57, 0.6); }
        if (e.e === 'lift' && (e.k === 'barn' || e.k === 'house' || e.k === 'silo')) { burst(34, e.x, 2, e.z, 16, 17, 1.7, wood); for (let i = 0; i < 12; i++) puff(e.x + rnd(-5, 5), rnd(0, 5), e.z + rnd(-5, 5), rnd(-7, 7), rnd(2, 9), rnd(-7, 7), 5, 9, 1.3, D, 0.75); }
        else if (e.e === 'lift') puff(e.x, 1, e.z, 0, 6, 0, 2, 5, 0.6, D, 0.5);
        if (e.e === 'land' && e.danger) { burst(12, e.x, 0.3, e.z, 13, 12, 0.9, [pal.dirt, D, 0x6b5a4a]); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; puff(e.x, 0.6, e.z, Math.sin(a) * 13, 3, Math.cos(a) * 13, 2.4, 6, 0.75, D, 0.7); } shake = Math.max(shake, clamp(1.4 - Math.hypot(e.x - run.x, e.z - run.z) / 40, 0, 1)); }
        else if (e.e === 'land' && !e.soft) puff(e.x, 0.6, e.z, 0, 2, 0, 3, 5, 0.8, D, 0.6);
        if (e.e === 'hit' || e.e === 'bump') { shake = Math.max(shake, e.e === 'hit' ? 1.1 : 0.5); burst(10, run.x, 1.2, run.z, 9, 9, 0.5, [0xffd23f, 0xaab4bd, 0xffffff]); }
        if (e.e === 'crash') { shake = 1.6; burst(40, e.x, 1, e.z, 17, 16, 1, [0xaab4bd, 0x23282f, 0xffd23f]); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; puff(e.x, 0.8, e.z, Math.sin(a) * 17, 5, Math.cos(a) * 17, 4, 9, 1.1, D, 0.85); } }
        if (e.e === 'probeIn') { for (let i = 0; i < 26; i++) { const a = i * 0.9, q = 1.2 + i * 0.12; puff(e.x + Math.sin(a) * q, 0.6 + i * 0.9, e.z + Math.cos(a) * q, Math.cos(a) * 9, 9, -Math.sin(a) * 9, 1.6, 4, rnd(0.6, 1.1), i % 3 ? 0xffb52e : 0xfff2c4, 0.8); }; shake = Math.max(shake, 0.6); }
        if (e.e === 'bank') for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; puff(run.x + Math.sin(a) * 2.4, 0.7, run.z + Math.cos(a) * 2.4, Math.sin(a) * 6, 7, Math.cos(a) * 6, 0.9, 0.4, 0.8, 0x54f08a, 0.95); }
        if (e.e === 'surge') shake = Math.max(shake, 0.9);
    };

    let shake = 0, camP = new T.Vector3(0, 8, -20), camL = new T.Vector3(), camReady = false, pitch = 0, roll = 0, bob = 0, dustT = 0, fovK = 0; const tmp = new T.Vector3();
    const frame = (run, alpha, dt, o = {}) => {
        time += dt; U.uTime.value = time; calm = !!o.calm;
        const x = lerp(run.px, run.x, alpha), z = lerp(run.pz, run.z, alpha), y = lerp(run.py, run.y, alpha), dir = run.pdir + wrap(run.dir - run.pdir) * alpha;
        U.uTruck.value.set(x, z, 0);
        // funnels
        let n = 0; const big = run.vort.filter(v => !v.devil); let a = big[0], b = big[1];
        for (const v of run.vort) {
            const s = storm(n++), vx = lerp(v.px, v.x, alpha), vz = lerp(v.pz, v.z, alpha); s.g.visible = true; s.g.position.set(vx, 0, vz);
            const lx = -Math.sin(v.h), lz = -Math.cos(v.h); s.lean.x += (lx - s.lean.x) * dt * 0.8; s.lean.y += (lz - s.lean.y) * dt * 0.8; const R = Math.max(0.25, v.R * 0.7), tall = v.devil ? 34 : CEIL + 6;
            for (const m of s.mats) { m.uniforms.uR.value = R; if (m.uniforms.uS) m.uniforms.uS.value = v.s; if (m.uniforms.uLean) m.uniforms.uLean.value.copy(s.lean).multiplyScalar(v.devil ? 0.2 : 1); if (m.uniforms.uH) m.uniforms.uH.value = tall; }
            (v === a ? U.uV0 : v === b ? U.uV1 : { value: V4() }).value.set(vx, vz, v.R, v.s);
        }
        if (!b) U.uV1.value.set(0, 0, 0, 0); for (; n < storms.length; n++) storms[n].g.visible = false;
        U.uSurge.value = run.surge; U.uBand.value = run.phase === 'chase' ? run.band : -2; U.uUp.value = run.st.upRadius; U.uHeld.value = run.held >= 1 && run.phase === 'chase' ? 1 : 0; U.uRingA.value += ((run.phase === 'chase' && !o.lobby ? 1 : 0) - U.uRingA.value) * Math.min(1, dt * 4);
        // things: the still ones only when something changed, then the flying ones on top
        if (chunkDirty) { chunkDirty = false; for (const k in kinds) kinds[k].n = 0; for (const c of run.chunks.values()) for (const ob of c.objs) if (!ob.gone) put(ob.k, ob.x, 0, ob.z, 0, ob.rot, 0, ob.k === 'tree' ? 0.8 + ob.v * 0.5 : ob.k === 'rock' || ob.k === 'bush' ? 0.8 + ob.v * 0.4 : 1); for (const k in kinds) kinds[k].still = Math.min(kinds[k].n, CAP[k]); for (const k in kinds) kinds[k].m.instanceMatrix.needsUpdate = true; }
        for (const k in kinds) kinds[k].n = kinds[k].still;
        for (const f of run.airborne) put(f.k, f.x, f.y, f.z, f.t * f.spin, f.a * 1.4, f.t * f.spin * 0.7, f.k === 'barn' || f.k === 'house' ? 0.62 : 1);
        let mk = 0;
        for (const f of run.falling) { put(f.k, f.cx === undefined ? f.x0 : f.cx, Math.max(0, f.y), f.cz === undefined ? f.z0 : f.cz, f.soft ? 0 : f.t * 5 + f.rot, f.rot + (f.soft ? 0 : f.t * 3), 0, f.k === 'barn' || f.k === 'house' ? 0.62 : 1); if (f.danger && mk < marks.length) { const m = marks[mk++]; m.visible = true; m.position.set(f.x, 0.15, f.z); m.scale.setScalar(f.danger); m.material.uniforms.uK.value = f.t / f.T; } }
        for (; mk < marks.length; mk++) marks[mk].visible = false;
        for (const k in kinds) { const q = kinds[k]; q.m.count = q.n; if (q.n > q.still) q.m.instanceMatrix.needsUpdate = true; q.m.visible = q.n > 0; }
        for (let i = 0; i < probes.length; i++) { const p = run.probes[i]; probes[i].visible = !!p; if (p) { probes[i].position.set(p.x, 0, p.z); probes[i].children[0].material.opacity = 0.22 + 0.16 * Math.sin(time * 5); } }
        big.forEach((v, j) => { for (let i = 0; i < 3; i++) { const c = chev[j * 3 + i]; if (!c) continue; const d = v.R + 8 + i * 6 + (time * 5 % 6); c.visible = run.phase === 'chase' && v.s > 0.3 && !o.lobby; c.position.x = lerp(v.px, v.x, alpha) + Math.sin(v.h) * d; c.position.z = lerp(v.pz, v.z, alpha) + Math.cos(v.h) * d; c.rotation.y = v.h; c.material.opacity = 0.62 * (1 - (i * 6 + time * 5 % 6) / 20); } }); for (let i = big.length * 3; i < chev.length; i++) chev[i].visible = false;
        // the truck
        const v = Math.hypot(run.vx, run.vz), fx = Math.sin(dir), fz = Math.cos(dir), vf = run.vx * fx + run.vz * fz, vs = run.vx * fz - run.vz * fx, air = run.phase === 'air';
        const acc = clamp((vf - (hull.userData.vf || 0)) / Math.max(dt, 0.001), -60, 60); hull.userData.vf = vf;
        pitch += (clamp(-acc * 0.0035, -0.12, 0.12) - pitch) * Math.min(1, dt * 7); roll += (clamp(vs * 0.022, -0.24, 0.24) - roll) * Math.min(1, dt * 8);
        bob = Math.sin(time * 23) * 0.012 * v * run.offroad * 0.12 + (run.pull > 4 ? Math.sin(time * 41) * 0.02 : 0);
        truck.position.set(x, y + Math.abs(bob), z);
        if (air) { const s = run.air.spin; truck.rotation.set(s * 0.9, s * 1.3, s * 0.5); hull.rotation.set(0, 0, 0); } else { truck.rotation.set(0, dir, 0); hull.rotation.set(pitch + (run.phase === 'over' && run.end === 'tossed' ? 0 : 0), 0, roll); }
        if (run.phase === 'over' && run.end === 'tossed') { truck.rotation.set(0, dir, 2.7); truck.position.y = 2.1; }
        for (let i = 0; i < wheels.length; i++) { wheels[i].rotation.x += vf / tm.r * dt; }
        hull.visible = !(run.hurt > 0 && run.hurt < 0.4 && !calm && Math.floor(run.hurt * 14) % 2 === 0 && false);
        // trails, smoke, dirt from the skirt
        dustT -= dt * Math.min(1, v / 14); if (dustT <= 0 && !air && run.phase !== 'over') { dustT = 0.035; const s = Math.random() < 0.5 ? -0.8 : 0.8; const off = run.offroad || Math.abs(vs) > 5; if (off) puff(x - fx * 1.9 + fz * s, 0.4, z - fz * 1.9 - fx * s, rnd(-1, 1) - fx * 2, rnd(1, 2.4), rnd(-1, 1) - fz * 2, 1.1, 3.4, 0.8, pal.dust, 0.42); }
        if (run.hp < run.st.hp * 0.35 && Math.random() < dt * 16 && run.phase !== 'over') puff(x + fx * 1.4, 1.5, z + fz * 1.4, rnd(-1, 1), 4, rnd(-1, 1), 0.9, 3, 1, 0x35353b, 0.6);
        if (air && Math.random() < dt * 30) puff(x, y, z, rnd(-3, 3), rnd(-2, 2), rnd(-3, 3), 2, 3, 0.7, pal.dust, 0.5);
        for (let i = 0; i < PN; i++) { const p = puffs[i]; if (p.t < p.T) { p.t += dt; const k = Math.exp(-2.2 * dt); p.vx *= k; p.vz *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const q = clamp(p.t / p.T, 0, 1); pA[i * 4] = p.x; pA[i * 4 + 1] = p.y; pA[i * 4 + 2] = p.z; pA[i * 4 + 3] = p.s + p.g * q; pC[i * 4] = p.c.r; pC[i * 4 + 1] = p.c.g; pC[i * 4 + 2] = p.c.b; pC[i * 4 + 3] = p.a * (1 - q); } else pA[i * 4 + 3] = 0; }
        pg.attributes.aP.needsUpdate = pg.attributes.aC.needsUpdate = true;
        for (let i = 0; i < BN; i++) { const p = bits[i]; if (p.t < p.T) { p.t += dt; p.vy -= 26 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.15) { p.y = 0.15; p.vy *= -0.35; p.vx *= 0.7; p.vz *= 0.7; } O.position.set(p.x, p.y, p.z); O.rotation.set(p.r + p.t * 9, p.r, p.t * 7); O.scale.setScalar(p.s * clamp((p.T - p.t) * 4, 0, 1)); } else O.scale.setScalar(0); O.updateMatrix(); bitM.setMatrixAt(i, O.matrix); } bitM.instanceMatrix.needsUpdate = true;
        // lightning: never more than one flash in three seconds
        boltT -= dt; let thunder = null; if (boltT <= 0 && a && a.s > 0.4) { boltT = rnd(3.2, pal.night ? 6 : 12); const an = rnd(0, 6.283), d = rnd(40, 130); thunder = strike(a.x + Math.sin(an) * d, a.z + Math.cos(an) * d); }
        flash = Math.max(0, flash - dt * 3.2); bolt.visible = flash > 0.35; bolt.material.opacity = flash; U.uFlash.value = flash * (calm ? 0.25 : 0.8);
        U.uToss.value += ((air && !run.air.out ? 1 : 0) - U.uToss.value) * Math.min(1, dt * 5);
        // the camera
        const portrait = W < H, cy = run.yaw, near = Math.max(6, a ? Math.min(...big.map(q => Math.hypot(q.x - x, q.z - z))) : 60), flee = clamp(-(run.vx * Math.sin(cy) + run.vz * Math.cos(cy)) / 26, 0, 1); fovK += (flee - fovK) * Math.min(1, dt * 2.6);
        const back = (portrait ? 17 : 14.5) + fovK * (portrait ? 17 : 15), up = (portrait ? 9.2 : 6.6) + fovK * (portrait ? 12 : 9), side = air || run.phase === 'spin' ? 6 : 0;
        let wx = x - Math.sin(cy) * back + Math.cos(cy) * side, wz = z - Math.cos(cy) * back - Math.sin(cy) * side, wy = (air ? Math.max(4, y * 0.35) : 0) + up;
        let lx = x + Math.sin(cy) * lerp(16, 7, fovK), lz = z + Math.cos(cy) * lerp(16, 7, fovK), ly = air ? y * 0.85 + 2 : lerp(portrait ? 7 : 5.6, 2.2, fovK) + clamp(18 - near, 0, 12) * 0.25;
        if (air && !run.air.out) { const q = run.air.v, ca = Math.atan2(run.air.sx - q.x, run.air.sz - q.z), cr = Math.hypot(x - q.x, z - q.z) + 13; wx = q.x + Math.sin(ca) * cr; wz = q.z + Math.cos(ca) * cr; wy = Math.max(3, y - 1); lx = lerp(q.x, x, 0.85); lz = lerp(q.z, z, 0.85); ly = y + 3; }
        else if (air) { wy = 4 + y * 0.7; lx = x; lz = z; ly = y + 2; }
        if (o.lobby) { const an = dir + 0.75 + Math.sin(time * 0.17) * 0.45, sh2 = o.lobby; wx = x + Math.sin(an) * sh2.d; wz = z + Math.cos(an) * sh2.d; wy = 3; const rx = Math.cos(an), rz = -Math.sin(an); lx = x + rx * sh2.x * 4.6; lz = z + rz * sh2.x * 4.6; ly = 1.7 - sh2.y * 3.2; }
        if (!camReady) { camP.set(wx, wy, wz); camL.set(lx, ly, lz); camReady = true; }
        const kp = 1 - Math.exp(-dt * (air ? 11 : 8)); camP.lerp(tmp.set(wx, wy, wz), kp); camL.lerp(tmp.set(lx, ly, lz), 1 - Math.exp(-dt * (air ? 13 : 10)));
        shake = Math.max(0, shake - dt * 2.2); const rum = (run.phase === 'chase' ? clamp((run.pull || 0) / 26, 0, 1) * 0.16 + run.surge * 0.06 : 0), sh = calm ? 0 : shake * shake * 0.7 + rum;
        cam.position.copy(camP); cam.position.x += Math.sin(time * 47) * sh; cam.position.y += Math.sin(time * 53 + 1) * sh; cam.lookAt(camL); if (!calm) cam.rotation.z += Math.sin(time * 39) * sh * 0.02;
        const f = (portrait ? 74 : 58) + (calm ? 0 : clamp((v - 20) / 30, 0, 1) * 6); if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
        if (o.shot) { const q = o.shot; cam.position.set(...q.pos); cam.fov = q.fov; cam.updateProjectionMatrix(); cam.lookAt(...q.look); } // a fixed camera: only tools/listing uses it
        cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); sky.position.copy(cam.position);
        ground.position.set(Math.round(x / 8) * 8, 0, Math.round(z / 8) * 8);
        sun.target.position.set(x + Math.sin(cy) * 16, 0, z + Math.cos(cy) * 16); sun.position.copy(sun.target.position).add(tmp.set(-46, 74, -38));
        { const p = tmp.set(x, y + 1.2, z).project(cam), w = gl.domElement.width, h = gl.domElement.height, dz = Math.hypot(cam.position.x - x, cam.position.y - y - 1, cam.position.z - z); U.uSee.value.set((p.x * 0.5 + 0.5) * w, (p.y * 0.5 + 0.5) * h, dz - 2.6, Math.min(w, h) * 0.34); }
        gl.render(scene, cam);
        return { thunder };
    };
    // the garage: the truck alone, turning, with the region behind it
    const resize = (w, h, dpr) => { W = w; H = h; gl.setPixelRatio(dpr); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const project = (x, y, z) => { const p = tmp.set(x, y, z).project(cam); return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, on: p.z < 1 && p.z > -1 }; };
    setRegion('prairie'); setTruck('hatch');
    return { gl, scene, cam, setRegion, setTruck, setQuality, event, frame, resize, project, cut: () => { camReady = false; chunkDirty = true; }, get quality() { return quality; } };
}
