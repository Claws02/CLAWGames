// node tools/listing/logo.mjs : writes the hand-drawn title into src/logo.js for the game
import fs from 'node:fs'; import { svg } from './lettering.mjs';
const s = svg(); fs.writeFileSync(new URL('../../src/logo.js', import.meta.url), `// The title lettering, drawn by hand in tools/listing/lettering.mjs. Written by: node tools/listing/logo.mjs\nexport const LOGO = { w: ${s.w}, h: ${s.h}, d: '${s.d}' };\n`);
