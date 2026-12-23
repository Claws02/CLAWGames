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

## A full room (12 phones)

`qa/netscale.js` (CI job `netscale`, daily) puts 12 browsers in one room over the real
relays, direct and relay-only, 5 attempts each, with a drop and rejoin in every attempt.
Dec 23: 10 of 10 passed after the reconnect fix; joins took 2 to 4 s. A whole room that
loses its links at once can take up to about 2 minutes to come back, because the public
matchmaking relays slow down a dozen phones re-handshaking from one address.

## Checking it on phones (about 10 minutes, two phones)

The online CI job (`.github/workflows/online.yml`, `qa/netreal.js`) proves a whole match
over a relay alone, real matchmaking included, and a relay drop and rejoin. Only phones
prove carrier networks. Use the website link, after the relay is turned on:

1. **Wi-Fi + cellular:** phone A on home Wi-Fi hosts; phone B with Wi-Fi **off** (cellular)
   joins by code. B is seated within about 20 s. Play one round; both see the same result.
2. **Two cellular phones:** both with Wi-Fi off. Same as 1.
3. **Lock and come back:** in the room, lock phone B for 30 s, unlock. B shows
   "Reconnecting…" then "Back in the room!" with its points.
4. **Switch networks mid-room:** on phone B turn Wi-Fi on (or off) between rounds. B comes
   back by itself within a minute, same seat.
5. **Host drops:** lock phone A (the host) for 30 s. B stays in the room and finds the host
   again when A unlocks; the next round plays.
6. **Guest Wi-Fi** (if you can): a guest or school network on one phone, home Wi-Fi on the
   other. Same as 1.

If 1 or 2 fails with "Still looking for that room", check the Worker answers (README step 6).
