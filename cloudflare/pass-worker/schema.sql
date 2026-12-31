-- The Host Pass's whole database (Cloudflare D1). No names, no e-mails, no codes.
CREATE TABLE IF NOT EXISTS passes (
    txn       TEXT PRIMARY KEY,                                          -- Paddle's number for the purchase (txn_…)
    code_hash TEXT,                                                      -- SHA-256 of the restore code; NULL when it hasn't come. Two purchases may share one: either will do
    state     TEXT NOT NULL CHECK (state IN ('active', 'refunded')),
    state_at  INTEGER NOT NULL,                                          -- when that became so, by Paddle's clock
    sandbox   INTEGER NOT NULL DEFAULT 0,                                -- 1: bought with a test card
    at        INTEGER NOT NULL,
    used_day  TEXT,                                                      -- rooms opened today with it
    used      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS passes_code ON passes (code_hash);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, type TEXT NOT NULL, at INTEGER NOT NULL);
