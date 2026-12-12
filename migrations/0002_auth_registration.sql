ALTER TABLE users
ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'approved'
CHECK (verification_status IN ('pending', 'approved', 'rejected'));

CREATE INDEX idx_users_verification_role
ON users(role, verification_status, account_status);

ALTER TABLE login_attempts
ADD COLUMN attempt_type TEXT NOT NULL DEFAULT 'login'
CHECK (attempt_type IN ('login', 'registration', 'bootstrap'));

CREATE INDEX idx_login_attempts_type_ip_time
ON login_attempts(attempt_type, ip_address, attempted_at);

CREATE TABLE registration_reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  administrator_id TEXT NOT NULL REFERENCES administrators(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_registration_reviews_admin_time
ON registration_reviews(administrator_id, created_at);

CREATE TABLE rate_limit_buckets (
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (scope, key_hash, window_start)
);
CREATE INDEX idx_rate_limit_buckets_window
ON rate_limit_buckets(window_start);
