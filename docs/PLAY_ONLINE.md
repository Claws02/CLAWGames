# Play Together: setup and how to play

The web build lives at **https://claws02.github.io/CLAWGames/**. Phones find
each other through free public relays, then talk phone to phone (WebRTC).
There's no game server.

## One-time setup (owner)

1. **Turn on the Pages deploy.** Go to repo **Settings → Pages → Build and deployment → Source** and choose
   **GitHub Actions**. `.github/workflows/pages.yml` then deploys on every push to
   `claude/arcade-v0`. To deploy by hand: **Actions → Deploy to GitHub Pages → Run workflow**.
2. **Optional but recommended: add a TURN relay.** About one network in ten (cellular carriers, guest or
   school Wi-Fi) can't connect phone to phone directly. A TURN relay rescues those connections.
   GitHub Pages has no server, so use a provider whose credentials URL the page can call directly:
   - Sign up for Metered's free TURN tier (metered.ca), then create a TURN app.
   - Copy its **credentials URL**. It looks like
     `https://<your-app>.metered.live/api/v1/turn/credentials?apiKey=<key>`.
     Check the exact format in their dashboard.
   - Paste it into `src/AppHost.js` → `RELEASE.turnCredentialsUrl`, then commit and push.
   - The key is visible to anyone who opens the page. Stay on the free plan with no card on file, so the
     worst case is the relay running out of quota (games fall back to direct connections), never a bill.
   - With it empty, the game uses free public STUN only.

## How to play (everyone)

1. **Host:** open the link, tap **Together → HOST A ROOM**. A big QR code appears.
2. **Friends:** open the phone **Camera**, point it at the QR, and tap the link that pops up.
   They're in the room (first time, they type a name and tap **JOIN ROOM**).
   No camera handy? Tap **SHARE INVITE LINK** and text it, or type the 4-letter code.
3. **Host** picks a game. Everyone taps **I'M READY**, plays the same challenge at once, and the top score wins.

Up to 4 phones. Anyone who arrives mid-round gets a seat when that round ends.

### Make it an app (Home Screen icon)

No phone lets a website (or a QR scan) install itself, so it takes a couple of taps. The game shows
these steps on the Play Together screen. On iPhone/iPad, a bouncing arrow also points at Safari's Share
button (or at the ⋯ bar on iOS 26) when you enter a room:

| Phone | Steps |
|---|---|
| **iPhone** (Safari, iOS 26+) | Tap **⋯** in Safari's bar, tap **Share**, then **Add to Home Screen**, then **Add** |
| **iPhone / iPad** (Safari, older iOS / iPad) | Tap **Share** (square with an up arrow), scroll down, tap **Add to Home Screen**, tap **Add** |
| **iPhone** (Chrome) | Tap **Share** next to the address bar, then **Add to Home Screen** |
| **Android** (Chrome) | Tap the green **📲 INSTALL** button in the game, or **⋮ → Install app** |

The installed app opens full screen and keeps working offline for solo and same-phone play.
If you install it while you're in a room, keep playing in the browser. Use the icon next time.

## When it doesn't connect

| Symptom | Fix |
|---|---|
| "Still looking for room…" | Is the host's screen on? (The app keeps it awake, but low-power mode can override that.) Try every phone on the same Wi-Fi, or every phone on cellular. If that fixes it, add the TURN relay above. |
| "Online play needs the https link" | The page was opened over plain `http://` (e.g. a laptop dev server). Use the GitHub Pages link. |
| A player shows "reconnecting…" | Their phone dropped for a moment. They keep their seat and points for 30 s. |
| "Lost the host" | The host's phone dropped for more than 30 s. The host makes a new room and everyone scans again. |
| Room is full | 4 phones max. |

The shareable claude.ai artifact build (`npm run build:artifact`) can't do online play at all: that page
blocks phone-to-phone connections. Use the GitHub Pages link.

## Testing

```
npm run serve
node qa/together.js   # host + guest, 2 rounds, leave
node qa/invite.js     # QR link join, nameless join, mid-round queue, drop + reconnect, leave
```

Both run over the loopback transport (`?net=local`) in one browser. They prove the protocol and the
screens, **not** that two real phones can reach each other. Only a real phone test proves that.
