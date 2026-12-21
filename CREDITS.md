# Credits

CLAW Games, by CLAW Engineering. The player-facing version is `credits.html` (linked from Settings).

## Made for this project

- Characters (`src/claw-core/engine/CharacterModels.js`, `CharacterRig.js`), portraits, game art and sounds (`AudioManager.js`, Web Audio synthesis) are generated in code. No third-party models, sprites or sound files.
- Game clips (`assets/clips/`) are recordings of the games, made by `scripts/capture-clips.js`.
- No AI-generated assets are shipped as of 2026-12-15. Add a line here if that changes (claw-game-baseline L-rows).

## Vendored software (`vendor/`)

| Library | Use | License | Notice |
|---|---|---|---|
| three.js (r128 build) | 3D | MIT | header of `vendor/three.min.js` |
| cannon.js | 3D physics | MIT | header of `vendor/cannon.min.js` |
| Planck.js | 2D physics | MIT | `vendor/PLANCK-LICENSE` |
| Trystero (nostr + torrent) | phone-to-phone rooms | MIT | `vendor/TRYSTERO-LICENSE`, `vendor/README-trystero.md` |
| QR Code Generator (Kazuhiko Arase) | join QR codes | MIT | header of `vendor/qrcode.js` |

## Fonts (`assets/fonts/`)

| Font | License | Notice |
|---|---|---|
| Nunito | SIL OFL 1.1 | `OFL-Nunito.txt` |
| Bebas Neue | SIL OFL 1.1 | `OFL-BebasNeue.txt` |

## Artwork

| Item | Source | License |
|---|---|---|
| App icon crab (`assets/icons/`, source `icon.svg`) | Drawn for CLAWGames (Dec 2026), replacing the earlier Noto Color Emoji crab | Ours |

Other emoji in the games are drawn by the player's own phone, not shipped with the app.

## Services used at run time (online rooms only)

Public Nostr relays and WebTorrent trackers (signaling), STUN from Google, Twilio and Cloudflare. See `privacy.html`.
