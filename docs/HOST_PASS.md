# The Host Pass: one purchase that dresses up a whole room

**Switched off, and not on sale.** Built against Paddle's documentation (read Dec 31, 2026). Not yet run against Paddle itself: its sandbox needs an account, which is Caleb's to make.

## What it is
$4.99 once (a placeholder). In every room its owner hosts, everybody sees the room's name, one of four themes, and something to wear (crowns, party hats, flowers, sunglasses). Looks only: no score, chance or match changes. No subscription, battle pass or loot boxes. It works in CLAW Games, Hundred Block Dash and ELEMENTAL with one code. Snarlwood has no rooms.

## How it works
1. `pass.html` makes a 20-letter **restore code** on the buyer's device, then opens Paddle's checkout with only the code's hash.
2. Paddle takes the money and sends a signed message to our server (`cloudflare/pass-worker`). Only that turns a pass on. What the browser says about the payment is never believed.
3. When the owner opens a room, their phone trades the code for a **note**: signed by our server, good for that room, for 12 hours.
4. The host's phone sends the note and the look to the others. Every phone checks the signature itself. No good note, no look.
5. On a new phone: type the restore code. One code dresses at most 40 rooms a day, so a code passed round the internet runs out.
6. Refunded or disputed: Paddle's message ends it. The next room is plain again.

If our server or Paddle is down, rooms work as they do today, without the look.

## Switches
`src/site.js` in each game: `on.pass` and `pass{…}`. Off means the page says it isn't available, no panel shows, and a note from anyone is ignored. ELEMENTAL's room server has to be uploaded again to carry the look (`server/src/room.js`, `cup.js`): until then its rooms stay plain.

**Drinking mode** (CLAW Games) is gone from any page where the pass or ads are on, and from every app build (`src/config/Drinks.js`). To have both, the website needs a separate 21+ page with neither.

## The iPhone and Android apps
The web checkout is left out of both builds: `scripts/build-web.js` skips `pass.html`, the terms and refund pages and `src/biz/passpage.js`, and `Pass.on()` is false inside an app. `qa/biz.mjs` fails if any of it gets in.

| | What the store asks for, read Dec 31, 2026 |
|---|---|
| Apple, guideline 3.1.1 | Unlocking something in an app has to use In-App Purchase, with a way to restore it. Licence keys and codes don't count, so our restore code can't be typed into the app. |
| Apple, 3.1.3(b) | Something bought on the web may work in the app if the app also sells it with In-App Purchase. |
| Apple, US App Store | An app may link to a web checkout without asking first. Other countries differ. |
| Apple, 1.3 and 5.1.4 | An app in the Kids category can't have links out or purchases without a parental gate, and no outside ads or analytics. |
| Google Play | Play's own billing, unless enrolled in a program: other billing and links out in the US since Oct 2025 (fees and reporting since Oct 1, 2026), and choice of billing in the UK and Europe since Jun 30, 2026, Australia and Japan since Sep 30, 2026. |

So a Host Pass in the apps is a separate piece of work: In-App Purchase through each store, checked by the same server.

## What Paddle asks for before real money
Read on Paddle's pages: a verified account; approval of the exact web address the checkout is on; public terms, privacy and refund pages; contact details. Its list of what it won't sell would not load here, so whether it accepts this product has to come from Paddle. GitHub Pages' own rules don't allow a business that sells there, so the pass can only go live on a new address.

## Tested
`node qa/passworker.mjs`: signatures forged, late, for other text; the same message three times at once; refund before purchase; partial and pending refunds; disputes and their reversal; test purchases once live; restore codes; other sites asking. `node qa/biz/shared.mjs`: notes for another room, expired or altered; every switch off. Not tested: a real Paddle checkout or message.
