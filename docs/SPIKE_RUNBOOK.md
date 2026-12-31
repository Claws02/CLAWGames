# Spike runbook: what breaks first, and what to do

One page. Prices and limits read Dec 31, 2026 from GitHub's and Cloudflare's own documents. **Bold numbers are measured; the rest follow from the guesses under the table.**

| Players a day | Hosting (GitHub Pages, about 100 GB a month) | Relay for phones on different networks (900 GB a month) | ELEMENTAL online (about 115 long rooms a day) | Worker requests (100,000 a day) | Cost a month |
|---|---|---|---|---|---|
| 1,000 | 36 GB. Fine | 20 GB. Fine | 13 rooms. Fine | 2,300. Fine | **$0** |
| 10,000 | **Breaks first.** 360 GB: over the soft limit at about 2,800 new players a day | 200 GB. Fine | 125 rooms. Full by evening | 23,000. Fine | $0 with the site on Cloudflare; $5 to lift ELEMENTAL's rooms |
| 100,000 | 3.6 TB | 2 TB. Used up around the 13th | 1,250 rooms. Full by about 2 AM UTC | 225,000 wanted. Counting stops itself at 40,000 | About $55 to $86: $5 plan, up to $31 for rooms, $50 for relay |

Guesses: 1.2 MB for a first visit (**CLAW Games 1.36, Hundred Block Dash 1.09, ELEMENTAL 0.73 plus a scene, Snarlwood 0.42**), every player new, players spread evenly over the four games, one in five opens or joins a room, one room in seven needs the relay for 20 minutes, one ELEMENTAL player in ten goes online, two counting messages a visit. Real use will differ: change the row you're on, not the plan.

## What players see at each limit
- Solo, pass-and-play and bots never need a server. They keep working through everything but the site itself being down.
- Relay used up: rooms still open on the same Wi-Fi, and the room screen says why others can't get in.
- ELEMENTAL's rooms used up: "That's all the online duels for today", with the bots offered. The same if Cloudflare's own daily limit is reached.
- Counting: nothing is ever shown.

## Signs, and what to do

1. **A video takes off, or the numbers page shows over 2,500 visits in a day.** Check GitHub's email (Pages warns the owner). Move the site to Cloudflare's static hosting: free, no limit on traffic (`docs/GO_LIVE.md`). Do this before planned publicity, not during.
2. **"That's all the online duels for today" before evening.** Cloudflare dashboard, Workers & Pages, Plans: Workers Paid, $5 a month. Then ELEMENTAL's cap (`server/src/rules.js`, `CAP`) can go up. Both are Caleb's to decide. Nothing here raises a cap by itself.
3. **Relay near 900 GB** (Cloudflare, Realtime, TURN). Leave it: rooms still work on one Wi-Fi. Or raise `CAP_GB`: past 1,000 GB it costs $0.05 a GB.
4. **Workers over 80,000 requests today.** Set `on.counts: false` in each game's `src/site.js` and merge. If it's something else (StudioR shares the same allowance), the Workers page shows which.
5. **Rooms won't connect for anyone, and Cloudflare looks fine.** Rooms find each other through public services run by others (Nostr relays, WebTorrent trackers). Check their state with `.github/workflows/online.yml` (it runs daily; it can be started by hand). They have no agreement with us: this is the least predictable part of a spike.
6. **The site itself is down.** githubstatus.com or cloudflarestatus.com. Say so where people came from, and wait. Players who have been before can still open CLAW Games from their device's copy.
7. **Something we shipped broke it.** Revert the last merge on GitHub (the pull request's Revert button). Saves are on players' devices and aren't touched.

On the $5 plan Cloudflare bills for what goes over what's included, instead of stopping: requests $0.30 a million after 10 million, room time $12.50 a million GB-seconds after 400,000. Set a billing alert (dashboard, Notifications) the same day.
