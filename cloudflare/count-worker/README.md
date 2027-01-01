# CLAW COUNT Worker: how many people play, and nothing about who

**On Cloudflare since Dec 31, 2026** (Caleb's yes): `https://claw-count.calebtlawson.workers.dev`. A game is counted once `counts:` in its `src/site.js` holds that address. `counts: ''` means nothing is counted, sent or kept.

## The numbers page

`/numbers`: visits today, in 7 or in 30 days, what people did, by game, which links brought them, and whether counting is working. Made for a phone first (`page.js`).

- **Private.** It opens only on a device that was signed in with a link. Links and devices are signed with `NUMBERS_KEY`, which never leaves Cloudflare; nothing about who signed in is stored anywhere.
- **A new link:** *Sign in another device* on the page (good for 15 minutes), or have one made again (below). A device stays signed in for 400 days.
- **Home Screen:** *Add to Home Screen* on the page says how. The icon's address carries the sign-in, because an iPhone may not share a site's memory with its Home Screen icon.
- **Test visits:** open a game with `?from=test`. They have their own line at the bottom and are left out of everything else.

Each visit sends one or two messages of about 100 letters (`src/biz/count.js`): which game, a visit, first game started, games finished, a room opened, a friend joined, something shared, played yesterday (yes or no, worked out on the device), and one word for the link that brought them. No name, cookie, id, address (IP) or browser is read, kept or logged.

## Why it can't use up what online play needs

All Workers in the account share 100,000 free requests a day. Before keeping anything, this looks up what the whole account has used today:

| Used today, all Workers | What happens |
|---|---|
| under 40,000 (`STOP_AT`) | it counts |
| 40,000 to 50,000 | keeps nothing, and tells each browser to be quiet until tomorrow |
| over 50,000 (`OFF_AT`) | takes its own address off the internet, so messages stop costing anything. At 00:05 UTC its timer puts it back |

That leaves half the day's requests to the relay and ELEMENTAL's server. If the use can't be read, it counts nothing. ELEMENTAL's rooms have a separate daily limit (Durable Objects), which this never touches.

## Putting it up again

1. Upload `worker.js` and `page.js` with the settings in `wrangler.toml` (`npx wrangler deploy` in this folder). The copy that's up was put there without its comment lines; otherwise it is the same code.
2. Four secrets, on the Worker's **Settings**, **Variables and Secrets**:
   - `ACCOUNT_ID`
   - `ANALYTICS_TOKEN`: an account API token with *Account Analytics: Read* only (`claw-count numbers`)
   - `OFF_TOKEN`: an account API token with the *Editor* role on this one Worker and nothing else (`claw-count off switch`)
   - `NUMBERS_KEY`: 32 random bytes as text (16 letters at the least). **Changing it signs every device out.** A new sign-in link is `/numbers#in=` and `word('in', <when it runs out, in ms>, { NUMBERS_KEY })` from `worker.js`, so it has to be made at the moment the key is
3. Put its address in `counts:` in `src/site.js` of each game, run `node qa/biz/stamp.mjs` (the privacy page and Snarlwood's security policy follow), merge.

Cloudflare keeps the numbers for three months. Request logs are off for this Worker, because they would hold IP addresses.

`OFF_TOKEN` can be left out. Then the third row of the table doesn't happen, and on a day with more than about 50,000 visits counting messages could reach the shared limit.

To stop counting at once: `on.counts: false` in `src/site.js`, or delete the Worker (a failed count never reaches a game).

Tests: `node qa/countworker.mjs` (42 checks, with a stand-in for Cloudflare), `qa/numberslook.js` (the page in a real browser at three sizes), and `qa/livecount.js` (one real test count from each game to the real server: a push to a `claude/business` branch whose message says `[live count]`).
