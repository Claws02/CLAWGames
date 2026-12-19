# The relay for phones on different networks (TURN)

Phones in a room talk to each other directly over WebRTC. Public STUN servers help
them find a direct path, and that works on most home Wi-Fi. It fails when there is no
direct path:

- a phone on mobile data (carrier NAT);
- a guest Wi-Fi or mesh router that keeps devices apart ("AP/client isolation");
- some office and school networks.

A **TURN relay** is the fallback: when a direct path can't be found, that phone's
traffic goes through the relay instead.

## How CLAW Games does it (Caleb's pick, Dec 19, 2026: Cloudflare)

- **Cloudflare Realtime TURN**, through CLAW's own Worker in `cloudflare/turn-worker/`.
  The relay key stays in Cloudflare; the game only knows the Worker's address
  (`TURN_CREDENTIALS_URL` in `src/AppHost.js`).
- Each phone gets credentials that last 6 hours (`src/net/Relay.js` asks once per join and
  reuses them).
- **Monthly cap:** the Worker reads the month's relay egress from Cloudflare's analytics
  API and stops handing out credentials at `CAP_GB` (900 GB; the free allowance is
  1,000 GB a month). After that, rooms still form directly; a phone that needs the relay
  is told it's used up for the month. If usage can't be read, the Worker hands out no relay
  rather than risk the cap.
- **How much play that is** (estimate from the game's own message sizes, not measured):
  racing rounds are the heaviest. Four phones that all need the relay, racing nonstop,
  use roughly 0.07 GB an hour; a full 12-phone room roughly 0.8 GB an hour. So 900 GB
  is well over 1,000 hours of the worst case.

Setup steps (Cloudflare account, TURN key, Worker, check): `cloudflare/turn-worker/README.md`.

## Matchmaking is separate

Before two phones can link (directly or through the relay), they find each other
through public Nostr relays (`NOSTR_RELAYS` in `src/AppHost.js`). `qa/relays.mjs`
checks they answer; the room screen shows a banner when this phone can't reach any.

## Checking it on phones

Test-sheet line 12 in `ONLINE_AUDIT.md`: one phone on mobile data joins a room on Wi-Fi.
The online CI job proves a whole match over a relay alone (a local TURN server with
direct links forbidden), which no phone test can force.
