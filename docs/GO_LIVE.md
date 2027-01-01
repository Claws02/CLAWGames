# Going live on a new address, step by step

For when Caleb has a domain. Every step marked **you** is his; the rest Claude can do after a yes. `play.example.com` stands for the real address. Do it a day when nothing else is going on.

**Why not just point the domain at GitHub Pages?** Two reasons. Pages would redirect the old address to the new one at once, and every player's progress, which lives in their browser under the old address, would be out of reach. And Pages' rules don't allow selling. So the new address goes on Cloudflare's static hosting (free, no traffic limit), and the old one stays up as the door that brings progress across.

## 1. The address
1. **You:** buy the domain (about $10 to $15 a year), and add it to your Cloudflare account.
2. Make one Cloudflare static site per game (Workers & Pages, from its GitHub repository, no build command). Give each its own name: `play.`, `dash.`, `snarlwood.`, `elemental.` Its own name matters: games on one name share one browser store.
3. Add the new addresses beside the old one, never instead of it:
   - `ALLOWED_ORIGINS` in `cloudflare/turn-worker/wrangler.toml` (and count-worker, pass-worker if they're up)
   - `ORIGINS` in ELEMENTAL's `server/wrangler.toml`
   - upload those Workers again
4. Open each new address. Play a round, open a room with a phone that uses the old address. Both should work together.

## 2. Move the games
5. In each game's `src/site.js`, change `home` to the new address. Leave `old` as it is. Push: `.github/workflows/address.yml` rewrites the previews and play links on the branch.
6. `node qa/biz.mjs` and the checks on GitHub say whether every server lets the new address in. Merge.
7. Invites, QR codes, shared links and previews now say the new address. Old links keep working.

## 3. Bring saved progress across
8. Set `on.move: true` in `src/site.js`, and merge. The old address now offers players the way over, with their progress. They're asked, their old copy stays, and nothing newer is overwritten.
9. **You:** try it on your own phone first, with a real save, before telling anyone.
10. Leave the old address up for at least a year.

## 4. See how many play
11. The counting Worker is up since Dec 31 (`cloudflare/count-worker/README.md`). When the address changes, add the new one to its `ALLOWED_ORIGINS`.

## 5. Sell the Host Pass
12. **You:** the questions in the list at the end of this page, then a Paddle account. Try it in the sandbox first (`cloudflare/pass-worker/README.md`).
13. Fill in the brackets in `terms.html` and `refunds.html`, have a lawyer read them, take off DRAFT.
14. **You:** ask Paddle to approve the exact address the checkout is on.
15. `SANDBOX = "0"`, `env: 'live'`, the live token, price and webhook secret. `on.pass: true`. Merge. Drinking mode leaves that address by itself.
16. **You:** buy one yourself with a real card, use it, and refund it.

To undo any of it: change the switch or the address back in `src/site.js` and merge.

## Only you can do
- Domain, Paddle account, Cloudflare plan.
- Any paperwork of your own that has to come before earning money.
- An accountant: how sales income is reported, and whether to have a company first.
- A lawyer: the draft terms, refunds, and that children play.
- Trademark checks on the names in `docs/STATUS.md`, "Names to check".
