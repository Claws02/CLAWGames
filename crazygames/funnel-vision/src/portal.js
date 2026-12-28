// The one place that talks to CrazyGames. Without their SDK on the page every call does nothing,
// so the same build runs anywhere. For Full Launch add their script tag to index.html (see README).
let sdk = null, playing = false;
const safe = f => { try { return f(); } catch (e) { return undefined; } };
export async function init(onMute) {
    const S = window.CrazyGames && window.CrazyGames.SDK;
    if (!S) return false;
    try {
        await S.init();
        if (S.environment === 'disabled') return false;
        sdk = S;
        if (onMute && S.game.addSettingsChangeListener) { safe(() => onMute(!!(S.game.settings && S.game.settings.muteAudio))); S.game.addSettingsChangeListener(s => onMute(!!s.muteAudio)); }
        return true;
    } catch (e) { return false; }
}
export const start = () => { if (!playing) { playing = true; safe(() => sdk && sdk.game.gameplayStart()); } };
export const stop = () => { if (playing) { playing = false; safe(() => sdk && sdk.game.gameplayStop()); } };
export const happy = () => safe(() => sdk && sdk.game.happytime());
