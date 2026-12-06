-- Rakkeb Pro accounts (Cloudflare D1), read and written by src/auth/accounts.ts.
-- Stores no session content: no audio, images, questions or answers. Only ids, times and counters.

-- One row per Apple account that signed in to Pro.
CREATE TABLE IF NOT EXISTS users (
  user_id           TEXT PRIMARY KEY,           -- Sign in with Apple `sub`
  original_tx_id    TEXT UNIQUE,                -- App Store originalTransactionId: one subscription, one account
  product_id        TEXT,                       -- plan (src/auth/plans.ts)
  environment       TEXT,                       -- 'Production' or 'Sandbox' (App Review, TestFlight)
  period_start      INTEGER,                    -- unix ms; start of the billing period being metered
  entitlement_until INTEGER,                    -- unix ms; 0 once Apple reports no access
  next_check_at     INTEGER,                    -- unix ms; ask the App Store Server API again from here
  created_at        INTEGER NOT NULL
);

-- Live time used per billing period, checked against the plan's cap.
CREATE TABLE IF NOT EXISTS usage_periods (
  user_id      TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  period_start INTEGER NOT NULL,                -- users.period_start when the time was used; 0 for sandbox plans
  used_ms      INTEGER NOT NULL DEFAULT 0,      -- milliseconds, so closely spaced requests are not rounded away
  last_seen_at INTEGER NOT NULL,                -- unix ms of the account's latest metered request
  PRIMARY KEY (user_id, period_start)
);
