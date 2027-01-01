# Play Together: the big screen, the captain, the films

**Asked (Caleb, Dec 31 2026):** Together play 100x better: a video of each game with a full room in it, what the game is and its controls; the captain controls everything, and the host iPad doesn't need to.

## Who does what

| | The big screen (iPad, TV, laptop) | The captain's phone | Everyone else's phone |
|---|---|---|---|
| Opening the room | 📺 MAKE THIS THE BIG SCREEN, then nothing else | | |
| Choosing | QR, code, who's in, who's picking | SURPRISE US, SPIN THE WHEEL, the last one AGAIN, or any game, by kind | "Ann is picking", 👑 I'LL BE CAPTAIN |
| The card before a round | The film, what it is, how you win, the controls, who's ready | I'M READY, START NOW, PICK ANOTHER | I'M READY |
| Playing | The game | The controller, and 👑: END IT NOW, CALL IT OFF, START IT OVER | The controller |
| After | The night's points | Everything above again, right on the results | Their place |
| ⚙ ROOM, any time | | Players out, another captain, which games come up, the big screen's sound, drinking, final scores, a new night, closing | |

- The big screen keeps one small ‹, so a room nobody is in can still be closed.
- **No big screen:** the phone that opens the room is the captain, with the same panel, and the film is on every phone's card.
- **END IT NOW** is offered where there's a score to settle on: the games on every phone and the live-room games. A game the big screen runs itself has no result until it's over, so that one is called off instead.

## Who you are (src/arcade/LookPicker.js, Looks.js; kept by src/net/Room.js)

- The first thing in a room, on every phone that plays: PICK YOUR PLAYER, twelve characters and twelve colours. Nothing waits on it: you already have a free pair, THAT'S ME keeps it, and a game being picked closes the sheet.
- No two alike: a seat's `char` and `hue` are the host's to give (`_freeLook`), a change is asked for (`MSG.LOOK`, `setLook`) and only granted between rounds, only for your own players, and only if nobody has it.
- Your pick is remembered on your phone by name (`looks` in Store), so next time you come in as yourself. Two people with one wish: first come, first served; the other gets a free one.
- A name is always lettering on its player's own colour (`chipCss`, `inkOn` in claw-core's `engine/Ink.js`) with their face next to it. New screens should use those, and `Looks.colorOf(i)`, never a colour by seat number.
- In the loopback probes (`?net=local`) the sheet stays shut unless the address says `&looks`.

## The captain (src/net/Room.js, checked on the host)

- The first phone in. MAKE CAPTAIN passes it on; 👑 I'LL BE CAPTAIN asks, and the captain has 12 seconds to say no.
- If that phone drops for 8 seconds, or stays linked but silent for 10 (a locked phone), the next player who's there stands in. It goes back when they're back, also when the page was closed and they join again under the same name.
- `CMD {op, arg}` runs the room, and the host takes it only from the captain's own link. What can be done is the list `OPS` in `TvHost.js`. Each op checks it still makes sense, so a late tap does nothing.
- `CTL {d}` tells the captain's phone what's on offer. It's sent on every change and again every tick, so a phone that missed one catches up in 3 seconds.
- `HAT` asks for the job; `NOTE` is a line for one phone.
- The protocol is version 4: a phone on an older page is told to refresh.

## The card before a round (src/arcade/Intro.js)

- **Words:** `src/arcade/HowTo.js`, one entry a game: `what`, `win`, and one to three controls, each with a small moving picture. `phone:` holds what differs when every phone plays its own copy. `qa/howto.mjs` checks the lengths, and that no game is missing.
- **Films:** `assets/films/<id>.mp4` and `.jpg`, 7 seconds, silent, 960x540. `<id>-phones` is the same game with every phone playing its own copy. Real games played by the games' own bots, never mock-ups, with as many players as the game seats (up to 12).
- Only the film on screen is loaded. The still shows instead with Reduce Motion or Calmer motion on, in data saving, or where the device won't autoplay (Low Power Mode).
- **Making them:** no browser here can film, so GitHub's does: push to a `claude/together*` branch with `[films]` (all) or `[films:tag,trivia:phones]` (some) in the commit message. `together.yml` films them and commits them to that branch. Locally: `node scripts/film-together.js --only=tag`.
- **Nobody stands still in them:** a dozen games have a bot for the second player and none for the first. `scripts/film-hands.js` gives both sides hands, in the film's browser only. `node scripts/film-hands.js` says whether its changes still fit the games; run it after claw-core moves.
- On a phone, a film of twelve phones goes round them three at a time, so they're big enough to see.
- `sw.js` leaves films alone: Safari asks for a film in pieces, and a service worker that answers for it breaks that.

## Tests

- `qa/captain.js` (`together.yml`): an iPad and twelve phones, end to end, tapping only the phones. Runs on pull requests. Push to a `claude/together*` branch with `[pics]` for pictures at iPad and iPhone size, or `[demo]` for a film of the whole flow, both on the throwaway branch `claude/qa-pictures`.
- `qa/howto.mjs`: words and films for every game, no browser.
- `qa/looks.mjs` (no browser) and `qa/looks.js` (pictures): who gets which look, and the pick screen on four sizes of phone. Push with `[looks]`.
- `tv.yml` and `online.yml` still cover the games themselves, rejoining, lost messages and real WebRTC.
