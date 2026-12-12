CREATE TABLE anonymous_ballot_receipts (
  anonymous_receipt_id TEXT PRIMARY KEY,
  election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_anonymous_ballot_receipts_election
ON anonymous_ballot_receipts(election_id, created_at);

INSERT INTO anonymous_ballot_receipts (anonymous_receipt_id, election_id, created_at)
SELECT anonymous_receipt_id, election_id, created_at
FROM voter_receipts;

INSERT OR IGNORE INTO voter_participation (id, election_id, user_id, position_id, voted_at)
SELECT lower(hex(randomblob(16))), r.election_id, r.user_id, p.id, r.created_at
FROM voter_receipts r
JOIN positions p ON p.election_id = r.election_id;

DROP INDEX idx_ballots_tally;
ALTER TABLE ballots RENAME TO ballots_with_voter_receipt;
ALTER TABLE vote_submissions RENAME TO vote_submissions_with_voter_receipt;

CREATE TABLE ballots (
  id TEXT PRIMARY KEY,
  election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  position_id TEXT NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  anonymous_receipt_id TEXT NOT NULL REFERENCES anonymous_ballot_receipts(anonymous_receipt_id),
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (anonymous_receipt_id, election_id, position_id)
);
CREATE INDEX idx_ballots_tally ON ballots(election_id, position_id, candidate_id);

INSERT INTO ballots (id, election_id, position_id, candidate_id, anonymous_receipt_id, submitted_at)
SELECT id, election_id, position_id, candidate_id, anonymous_receipt_id, submitted_at
FROM ballots_with_voter_receipt;

CREATE TABLE vote_submissions (
  id TEXT PRIMARY KEY,
  election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  anonymous_receipt_id TEXT NOT NULL REFERENCES anonymous_ballot_receipts(anonymous_receipt_id),
  status TEXT NOT NULL CHECK (status IN ('accepted', 'rejected')),
  rejection_reason TEXT,
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (election_id, anonymous_receipt_id)
);

INSERT INTO vote_submissions (id, election_id, anonymous_receipt_id, status, rejection_reason, submitted_at)
SELECT id, election_id, anonymous_receipt_id, status, rejection_reason, submitted_at
FROM vote_submissions_with_voter_receipt;

DROP TABLE ballots_with_voter_receipt;
DROP TABLE vote_submissions_with_voter_receipt;
DROP TABLE voter_receipts;
