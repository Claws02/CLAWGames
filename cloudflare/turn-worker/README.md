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

## What it needs (all in your Cloudflare account)

| Name | What | Where it goes |
|---|---|---|
| `ACCOUNT_ID` | your Cloudflare account ID | Worker variable (not secret) |
| `TURN_KEY_ID` | the TURN key's ID | Worker variable (not secret) |
| `TURN_KEY_API_TOKEN` | the TURN key's API token | Worker **secret** |
| `ANALYTICS_TOKEN` | an API token with **Account Analytics: Read** | Worker **secret** |
| `CAP_GB`, `TTL_S`, `ALLOWED_ORIGINS` | defaults in `wrangler.toml` | Worker variables |

Never commit the two tokens. Only the Worker's address goes in the game
(`TURN_CREDENTIALS_URL` in `src/AppHost.js`), and that address isn't a secret.

## Set it up (about 15 minutes, once)

Cloudflare's menus move around; the names below are what their docs used in
December 2026.

1. **Account:** sign up at cloudflare.com (the free plan).
2. **TURN key:** dashboard → **Realtime** → **TURN Server** → create a key (name it `claw-games`).
   Copy the **key ID** and the **API token**. The token is shown once.
3. **Account ID:** shown on the account home page and the Workers & Pages overview.
4. **Usage token:** profile → **API Tokens** → **Create Token** → custom token with
   **Account · Account Analytics · Read** for your account. Copy it.
5. **The Worker**, either way:
   - **In the browser (no installs):** **Workers & Pages** → **Create** → a "Hello World"
     Worker named `claw-turn` → **Edit code**, replace everything with `worker.js` from this
     folder, **Deploy**. Then **Settings → Variables and Secrets**: add `ACCOUNT_ID`,
     `TURN_KEY_ID`, `CAP_GB` = `900`, `TTL_S` = `21600`,
     `ALLOWED_ORIGINS` = `https://claws02.github.io,capacitor://localhost,https://localhost`
     as text, and `TURN_KEY_API_TOKEN`, `ANALYTICS_TOKEN` as **Secret**.
   - **From a computer with Node:** fill `ACCOUNT_ID` and `TURN_KEY_ID` in `wrangler.toml`, then
     ```
     cd cloudflare/turn-worker
     npx wrangler login
     npx wrangler secret put TURN_KEY_API_TOKEN
     npx wrangler secret put ANALYTICS_TOKEN
     npx wrangler deploy
     ```
6. **Check it:** the Worker's address looks like `https://claw-turn.<your-name>.workers.dev`.
   ```
   curl -H "Origin: https://claws02.github.io" https://claw-turn.<your-name>.workers.dev/ice
   ```
   should print `"relay":"on"` and a list of `iceServers`. `"relay":"error"` with
   `"why":"usage"` means the usage token or account ID is wrong; `"why":"credentials"`
   means the TURN key ID or its token is wrong.
7. **Turn it on in the game:** put the address plus `/ice` in `TURN_CREDENTIALS_URL` in
   `src/AppHost.js` (or send it to Claude for a one-line PR).

## Changing the cap

Edit `CAP_GB` (a Worker variable) and redeploy. Usage is checked at most every
10 minutes, and credentials already handed out keep working until they expire
(`TTL_S`, 6 hours), so set the cap a little under what you're willing to use.

## Tests

`node qa/relay.mjs` runs this Worker against fake Cloudflare APIs (cap, fail
closed, origin check, port-53 cleanup, usage caching) and the page side.
