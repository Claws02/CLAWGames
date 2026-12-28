// One palette per region. Colors only; view.js reads them.
// fields: four crop colors (a field picks one). crop: how much grass stands. weather: what's in the air.
export const PALETTES = {
    prairie: {
        top: 0x35455c, mid: 0x7d8a93, horizon: 0xffd79a, cloud: 0x3d4a5e, lit: 0xe9b77d, fog: 0xe3c08c, near: 130, far: 430,
        sun: 0xffd9a0, sunI: 2.5, sky: 0xb9c8dd, gnd: 0x8a6a3a, hemiI: 1.55, fields: [0xe0b04a, 0xcf9a3c, 0x9fae4d, 0xe8c566], crop: 1, cropH: 1.15,
        road: 0x5a5553, line: 0xf0d27a, dirt: 0x9a7444, funnel: 0x575a66, funnelLit: 0xd9b48c, dust: 0xb38c5c, leaf: [0x5f8b3a, 0x7ea047], weather: 'chaff',
    },
    mesa: {
        top: 0x6b4338, mid: 0xc27a4c, horizon: 0xffcf8f, cloud: 0x7a4a3a, lit: 0xf2a765, fog: 0xe39a63, near: 100, far: 380,
        sun: 0xffc48a, sunI: 2.6, sky: 0xf0b48c, gnd: 0x9c5636, hemiI: 1.5, fields: [0xcf7d4c, 0xc46f42, 0xd98d58, 0xbd683f], crop: 0.25, cropH: 0.7,
        road: 0x6b5048, line: 0xf3d9a0, dirt: 0xb5623a, funnel: 0x8c4c34, funnelLit: 0xf0a874, dust: 0xc9784a, leaf: [0x7f8a4a, 0x99995a], weather: 'chaff',
    },
    pines: {
        top: 0x27373c, mid: 0x5d7672, horizon: 0xc9d8b8, cloud: 0x32454a, lit: 0x9db9a4, fog: 0x93ab9f, near: 95, far: 350,
        sun: 0xdfeecb, sunI: 1.9, sky: 0xa9c6c4, gnd: 0x4d6440, hemiI: 1.6, fields: [0x5f8f4c, 0x4f8246, 0x79a356, 0x6b9a5e], crop: 0.8, cropH: 0.9,
        road: 0x484e50, line: 0xdfe3c8, dirt: 0x6b5a3e, funnel: 0x46565a, funnelLit: 0xb4c8b8, dust: 0x7d8c74, leaf: [0x2f6b45, 0x3d7d4a], weather: 'rain', pine: true,
    },
    midnight: {
        top: 0x0d1330, mid: 0x25305e, horizon: 0x7a6fb5, cloud: 0x171d3e, lit: 0x6a6ab8, fog: 0x39406f, near: 90, far: 360,
        sun: 0xa9b8ff, sunI: 1.5, sky: 0x7480cf, gnd: 0x2c3358, hemiI: 1.5, fields: [0x4d5f8c, 0x44557f, 0x5a6f97, 0x64719c], crop: 0.9, cropH: 1.1,
        road: 0x2b2f4a, line: 0xf4d774, dirt: 0x484a70, funnel: 0x2c3158, funnelLit: 0x9a97e0, dust: 0x5a5f92, leaf: [0x2f5563, 0x3a6670], weather: 'rain', night: true,
    },
    frost: {
        top: 0x5c7590, mid: 0xa6bfd3, horizon: 0xfff0e2, cloud: 0x7f95ab, lit: 0xf6ddd2, fog: 0xdbe6ee, near: 85, far: 340,
        sun: 0xfff0e0, sunI: 2.0, sky: 0xd4e6f7, gnd: 0x94a9bd, hemiI: 1.7, fields: [0xeaf2f8, 0xdfeaf3, 0xd2e1ed, 0xf2f6fa], crop: 0.3, cropH: 0.6,
        road: 0x8fa3b5, line: 0xffffff, dirt: 0xb9cad8, funnel: 0x8398ad, funnelLit: 0xffffff, dust: 0xf4f9ff, leaf: [0x41786f, 0x57908a], weather: 'snow', pine: true, snow: true,
    },
    ember: {
        top: 0x241018, mid: 0x6e2a22, horizon: 0xff9a4a, cloud: 0x32161c, lit: 0xff7a35, fog: 0xa34a2c, near: 85, far: 340,
        sun: 0xffa25c, sunI: 2.3, sky: 0xc26a50, gnd: 0x4a2420, hemiI: 1.45, fields: [0x5b3a33, 0x4e312c, 0x6b4437, 0x57332c], crop: 0.45, cropH: 0.8,
        road: 0x382a2c, line: 0xffc27a, dirt: 0x6b3a2a, funnel: 0x7a2214, funnelLit: 0xffb347, dust: 0xff7b2e, leaf: [0x5d3326, 0x7a3b22], weather: 'ember', fire: true,
    },
};
// Money zones, outside in. Each also has its own dash pattern on the ground.
export const ZONES = [0xffffff, 0x7fe3ff, 0xffd84a, 0xff8a3c];
