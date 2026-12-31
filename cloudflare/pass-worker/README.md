# CLAW PASS Worker: who has a Host Pass

**Not on Cloudflare, and nothing is on sale (Dec 31, 2026).** What it is, how it's tested and what the shops say: `docs/HOST_PASS.md`.

It believes Paddle's signed messages and nothing a browser says. Its database (Cloudflare D1, `schema.sql`) holds Paddle's number for a purchase, whether it stands, and a scrambled form (SHA-256) of the restore code. No names, emails, cards or codes.

## Putting it up with Paddle's sandbox (Caleb's yes first)

1. Paddle: make a sandbox account at sandbox-login.paddle.com (it is separate from the real one). Make a product "Host Pass" with one price, $4.99, one time. Note the price id (`pri_…`) and make a client-side token (`test_…`).
2. Cloudflare: make a D1 database `claw-pass`, run `schema.sql` in it, put its id in `wrangler.toml`, put the price id in `PRICE_IDS`, and deploy the folder.
3. Paddle, **Developer tools**, **Notifications**: add `https://claw-pass.<name>.workers.dev/paddle` with `transaction.completed`, `adjustment.created` and `adjustment.updated`. Copy its secret.
4. Secrets on the Worker: `PADDLE_SECRET` (step 3) and `SIGN_KEY` (`node cloudflare/pass-worker/keys.mjs` prints the pair; the public half goes in `src/site.js`, `pass.key`).
5. In `src/site.js` on a branch: `pass.url`, `pass.key`, `pass.paddle.token`, `pass.paddle.price`, and `on.pass: true`. Run `node qa/biz/stamp.mjs`. Don't merge it: look at it on a test address.
6. Buy with Paddle's test card, open a room, dress it, refund it in Paddle, approve the refund, and see it end.

Going live is the same with a real Paddle account, `SANDBOX = "0"`, `env: 'live'` and a live token: `docs/GO_LIVE.md`. A pass bought with a test card is worth nothing there.

Tests: `node qa/passworker.mjs` (35 checks against a real SQLite database with messages signed the way Paddle's documentation describes: forged, late, repeated, out of order, refunded, disputed). Paddle itself has not confirmed any of it: its sandbox needs an account.
