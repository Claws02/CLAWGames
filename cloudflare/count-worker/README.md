# CLAW COUNT Worker: how many people play, and nothing about who

**Not on Cloudflare yet (Dec 31, 2026).** Until it is, `counts: ''` in each game's `src/site.js` means nothing is counted, sent or kept.

Each visit sends one or two messages of about 100 letters (`src/biz/count.js`): which game, a visit, first game started, games finished, a room opened, a friend joined, something shared, played yesterday (yes or no, worked out on the device), and one word for the link that brought them. No name, cookie, id, address (IP) or browser is read, kept or logged.

## Why it can't use up what online play needs

All Workers in the account share 100,000 free requests a day. Before keeping anything, this looks up what the whole account has used today:

| Used today, all Workers | What happens |
|---|---|
| under 40,000 (`STOP_AT`) | it counts |
| 40,000 to 50,000 | keeps nothing, and tells each browser to be quiet until tomorrow |
| over 50,000 (`OFF_AT`) | takes its own address off the internet, so messages stop costing anything. At 00:05 UTC its timer puts it back |

That leaves half the day's requests to the relay and ELEMENTAL's server. If the use can't be read, it counts nothing. ELEMENTAL's rooms have a separate daily limit (Durable Objects), which this never touches.

## Putting it up (Caleb's yes first: it changes Cloudflare)

1. Cloudflare dashboard, **Workers & Pages**, create a Worker named `claw-count` and upload `worker.js` with the settings in `wrangler.toml` (or `npx wrangler deploy` in this folder).
2. Four secrets, on the Worker's **Settings**, **Variables and Secrets**:
   - `ACCOUNT_ID`
   - `ANALYTICS_TOKEN`: an API token with *Account Analytics: Read* only
   - `OFF_TOKEN`: an API token that may edit this one Worker and nothing else
   - `NUMBERS_KEY`: a long random word (16 letters or more). It opens the numbers page
3. Put its address in `counts:` in `src/site.js` of each game, run `node qa/biz/stamp.mjs`, merge.
4. Open `https://claw-count.<name>.workers.dev/numbers` and type `NUMBERS_KEY`: daily numbers per game, for 30 days. (Cloudflare keeps them for three months.)

`OFF_TOKEN` can be left out. Then the third row of the table doesn't happen, and on a day with more than about 50,000 visits counting messages could reach the shared limit.

To stop counting at once: `on.counts: false` in `src/site.js`, or delete the Worker (a failed count never reaches a game).

Tests: `node qa/countworker.mjs` (27 checks, with a stand-in for Cloudflare). Not tested: the real Analytics Engine and the real switch-off, which need the Worker to be up.
