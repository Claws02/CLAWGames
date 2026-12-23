# CLAW TURN Worker: the relay for phones on different networks

Phones in a CLAW Games room try to link directly first. Phones on mobile data,
guest Wi-Fi or school Wi-Fi often can't, and a TURN relay carries their traffic
instead. This Worker hands each phone relay credentials that last 6 hours, and
stops handing them out once the month's relay use reaches the cap (900 GB by
default; Cloudflare's free allowance is 1,000 GB a month, then $0.05 per GB,
per developers.cloudflare.com/realtime/pricing on 2026-12-19).

When the cap is reached, rooms still form directly (same Wi-Fi, most home
networks). Only phones that need the relay can't get in, and the room screen
tells them the relay is used up for the month. It starts again on the 1st (UTC).

The Worker fails **closed**: if it can't read the month's usage, it hands out no
relay credentials rather than risk going past the cap.

## Live (Dec 23, 2026)

Set up through the Cloudflare connector in Caleb's account (subdomain `calebtlawson`):

- `https://claw-turn.calebtlawson.workers.dev/ice`: this Worker, with TURN key `claw-games`
  and the read-only account token `claw-usage` (Account Analytics Read) stored as its secrets.
  `src/AppHost.js` points `TURN_CREDENTIALS_URL` here.
- **Cap split (Caleb, Dec 23):** 450 GB a month for CLAWGames (`?game=claw-games`) and 450 GB
  for HundredBlockDash (`?game=hundred-block-dash`), 900 together (`GAMES` and `CAP_GB` in
  `wrangler.toml`). Each game's credentials carry its name as Cloudflare's `customIdentifier`,
  and the Worker reads each game's month by that name. When one game reaches its 450, only that
  game's relay stops.
- `https://elemental-online.calebtlawson.workers.dev`: ELEMENTAL's duels server, from
  `Claws02/Elemental` `server/` on branch `claude/elemental-game-design-os46tu`.

Both were uploaded straight from the repo files, not linked to GitHub, so a change to
`worker.js` here needs a new upload (ask Claude, or `npx wrangler deploy` from this folder;
the secrets stay). The `live` job in `.github/workflows/online.yml` checks both every day.

## Setup: one Cloudflare account for every CLAW game

One account, two Workers, both built by Cloudflare straight from GitHub (no code to paste,
nothing to install):

- **claw-turn** (this folder): the relay for CLAWGames and HundredBlockDash. Both sites live on
  `claws02.github.io` and both apps use the same app origins, so one Worker serves both.
- **elemental-online** (repo `Claws02/Elemental`, folder `server`): ELEMENTAL's duel server.
  It needs no keys (see that folder's README for its daily cap).

Cloudflare's menus move around; the names below are what their docs used in December 2026.

1. **Account:** sign up at dash.cloudflare.com/sign-up (Free plan).
2. **Relay key:** **Realtime → TURN Server → Create**. Copy the **Key ID** and the **API token**
   (shown once).
3. **Usage token** (for the monthly cap): profile icon → **My Profile → API Tokens → Create Token →
   Create Custom Token**. Permission: **Account · Account Analytics · Read**. Create, copy it.
4. **Account ID:** on the account home page, right column. Copy it.
5. **Relay Worker:** **Workers & Pages → Create → Import a repository**, connect GitHub, pick
   **CLAWGames**. Under advanced settings set **Root directory** to `cloudflare/turn-worker`.
   Leave the build command empty. **Deploy**.
6. **Its 4 secrets:** in the new `claw-turn` Worker, **Settings → Variables and Secrets → Add**,
   type **Secret** for each: `ACCOUNT_ID`, `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` (the relay key's
   API token), `ANALYTICS_TOKEN` (the usage token). Save; Cloudflare redeploys by itself.
7. **Duel Worker:** **Workers & Pages → Create → Import a repository** again, pick **Elemental**,
   **Root directory** `server`, **Deploy**. No secrets.
8. **Send Claude the two addresses** (they aren't secret), from the top of each Worker's page:
   `https://claw-turn.<your-name>.workers.dev` and `https://elemental-online.<your-name>.workers.dev`.
   Claude turns them on in the games.

Check: `https://claw-turn.<your-name>.workers.dev/ice` opened in a browser answers
`{"relay":"error","iceServers":[],"why":"origin"}`. That means it's running and refusing pages
that aren't the games, as it should. `https://elemental-online.<your-name>.workers.dev/status`
answers `{"open":true,…}`.

A push to either repo makes Cloudflare rebuild that Worker; the secrets stay.

### What the relay Worker reads

| Name | What | Kind |
|---|---|---|
| `ACCOUNT_ID` | your Cloudflare account ID | Secret (dashboard) |
| `TURN_KEY_ID` | the TURN key's ID | Secret (dashboard) |
| `TURN_KEY_API_TOKEN` | the TURN key's API token | Secret (dashboard) |
| `ANALYTICS_TOKEN` | API token with Account Analytics: Read | Secret (dashboard) |
| `CAP_GB`, `TTL_S`, `ALLOWED_ORIGINS` | defaults in `wrangler.toml` | Variables |

The secrets are never in the repo. A variable in `wrangler.toml` with a secret's name would delete
that secret on the next deploy, so the four stay out of it.

From a computer instead of step 5–6: `cd cloudflare/turn-worker && npx wrangler login &&
npx wrangler deploy`, then `npx wrangler secret put <NAME>` for each of the four.

## Changing the cap

Edit `CAP_GB` (a Worker variable) and redeploy. Usage is checked at most every
10 minutes, and credentials already handed out keep working until they expire
(`TTL_S`, 6 hours), so set the cap a little under what you're willing to use.

## Tests

`node qa/relay.mjs` runs this Worker against fake Cloudflare APIs (cap, fail
closed, origin check, port-53 cleanup, usage caching) and the page side.
