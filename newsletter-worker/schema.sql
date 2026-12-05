-- 神經前沿電子報訂戶與發信紀錄 Schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'both')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active')),
  consent_version TEXT NOT NULL,
  consented_at TEXT NOT NULL,
  verify_token TEXT,
  verify_expires_at TEXT,
  manage_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subscribers_status_cadence
  ON subscribers (status, cadence);

CREATE INDEX IF NOT EXISTS idx_subscribers_verify_token
  ON subscribers (verify_token);

CREATE TABLE IF NOT EXISTS rate_limits (
  ip_hash TEXT NOT NULL,
  bucket TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, bucket)
);

CREATE TABLE IF NOT EXISTS dispatch_logs (
  issue_key TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('daily', 'weekly')),
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
