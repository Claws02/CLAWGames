// qa/potty-preview-audio.js: a silent stand-in for claw-core's AudioManager, for qa/potty-preview.html only.
let muted = false;
export const sfx = () => {};
export const haptic = () => {};
export const isMuted = () => muted;
export const setMuted = m => { muted = !!m; };
export const setMutedAll = m => { muted = !!m; };
