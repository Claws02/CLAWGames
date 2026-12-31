// Makes the pair of keys the Host Pass is signed with.   node cloudflare/pass-worker/keys.mjs
// The first line is public: it goes in src/site.js of each game (pass.key). The second is the secret SIGN_KEY: paste it into Cloudflare, then close this window.
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), out = async (key, keep) => { const j = await crypto.subtle.exportKey('jwk', key); return JSON.stringify(Object.fromEntries(keep.map(n => [n, j[n]]))); };
console.log(`PUBLIC, for src/site.js:\n${await out(k.publicKey, ['kty', 'crv', 'x', 'y'])}\n\nSECRET, for Cloudflare (SIGN_KEY), and nowhere else:\n${await out(k.privateKey, ['kty', 'crv', 'x', 'y', 'd'])}`);
