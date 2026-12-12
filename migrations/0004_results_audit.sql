ALTER TABLE result_publications
ADD COLUMN snapshot_json TEXT NOT NULL DEFAULT '{}';

CREATE TRIGGER audit_logs_append_only_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit logs are append-only');
END;

CREATE TRIGGER audit_logs_append_only_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit logs are append-only');
END;

CREATE TRIGGER audit_logs_chain_guard
BEFORE INSERT ON audit_logs
WHEN NEW.previous_hash IS NOT (
  SELECT integrity_hash FROM audit_logs ORDER BY rowid DESC LIMIT 1
)
BEGIN
  SELECT RAISE(ABORT, 'audit log chain mismatch');
END;
