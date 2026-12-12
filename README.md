# ACUSA Election

ACUSA Election is a full-stack student election platform for the Ajayi Crowther University Students' Association. It uses React on Vercel, a JavaScript Cloudflare Worker REST API, and Cloudflare D1.

## Architecture

- `src/` — React frontend and responsive UI
- `worker/src/` — Cloudflare Worker API
- `migrations/` — ordered D1 SQL migrations
- `wrangler.toml` — Worker and D1 binding configuration
- `docs/` — API, database, security, and deployment documentation

The browser calls the Worker API through `VITE_API_URL`. The Worker validates every request, manages server-side sessions, enforces election rules, runs database transactions, and accesses D1. The browser never receives database credentials.

## Phase 2 UI

The interface includes the public landing and About ACUSA pages, election guide, fictional public candidate directory and manifesto pages, student sign-in and registration screens, student dashboard, live ballot selection/review/confirmation, profile and results views, and administrator screens for election setup, positions/candidates, registration review, voters, results, audit history, and settings. Election, position, candidate, voter eligibility, and ballot operations use the Worker API. Navigation uses hash routes, so direct Vercel rewrites are not needed.

The public candidate directory still uses fictional preview records. The ballot loads approved candidates from the active election and submits votes to D1. Registration review and administrator election management are also connected to D1.

## Phase 3 authentication

- Student registration creates a disabled account with `verification_status = 'pending'`. It never accepts a client-provided role or grants election eligibility.
- Students cannot sign in until a full-permission administrator approves the request. Rejections keep the account disabled. Review decisions are stored in `registration_reviews`.
- Passwords use PBKDF2-HMAC-SHA-256 with a per-account random salt. Opaque session tokens are stored only as SHA-256 hashes, expire after eight hours, and can be revoked on logout.
- Mutating authenticated requests require a CSRF token. API CORS allows only the configured `CORS_ORIGIN`.
- `/admin/setup` creates the first and only bootstrap super-administrator, with a one-time server-side token. Configure the token before opening that page; the endpoint closes automatically after the first administrator exists.
- Student and administrator workspace routes are role-gated in the UI and re-authorized by the API. Election administration, ballot submission, results, publication, and audit workflows are implemented locally; remote migrations and deployment remain pending.

## Phase 4 election management

- Administrators can create and edit election drafts, then progress elections through draft, active, closed, and archived states. Activation requires opening/closing dates, at least one position, an approved candidate for every position, and at least one eligible voter.
- Administrators can add draft positions, submit candidate profiles, approve or reject pending candidates, and remove draft positions.
- Full-permission administrators can search approved active student accounts and set election-specific eligibility in batches of up to 50. Registration approval alone does not grant eligibility.
- Local end-to-end verification passed for election lifecycle/readiness, position and candidate management/review, voter eligibility/CSRF/batch limits, and public approved-candidate filtering. Lint, production build, and Worker dry-run also pass.
- These features use the existing D1 schema and `acusa_election_db` binding; Phase 4 added no migration. No remote migration or deployment was performed.
- The public candidate directory remains fictional preview content. Remote migrations and deployment remain separate actions; do not apply or deploy them until intentionally preparing production.

## Phase 5 confidential ballot submission

- Students can load the currently active ballot only while its voting window is open and their account is approved and eligible. Submission requires an authenticated student session and CSRF token. Before writing, the Worker validates election dates, eligibility, required positions, and approved-candidate membership; the final D1 receipt insert also rechecks the active election, voter eligibility, active session, and prior participation.
- Ballot creation, all position-level participation records, and the anonymous receipt are committed in one D1 batch. Database uniqueness constraints and the atomic batch reject duplicate and concurrent submissions.
- Candidate selections are stored against a random anonymous receipt. The identity-associated participation table records that a student submitted for each position but does not store candidate IDs; there is no voter-ID foreign key from ballot records to voter accounts. The API does not return selections after submission. Restrict raw D1 access and logs because infrastructure operators can still correlate activity by timing.
- Migration `0003_anonymous_ballots.sql` separates ballot receipts from voter identity and rebuilds the ballot tables. It is applied locally and has not been applied remotely.
- Local API and browser smoke tests verified eligibility, CSRF, required-position validation, approved-candidate filtering, receipt handling, and concurrent duplicate rejection.

## Phase 6 results, publication, and auditing

- Only closed or archived elections can be tallied. The Worker checks ballot-to-candidate/position relationships, accepted submissions, mandatory selections, voter participation, and eligible-voter counts before producing a tally; inconsistent data blocks publication.
- A full administrator can review the backend tally and publish it once with CSRF protection. Publication stores a JSON snapshot, per-candidate counts, and a SHA-256 tally hash in one D1 batch with the matching audit event. Duplicate publication is rejected.
- Student results expose only published snapshots, including turnout and position-level candidate totals. Public retrieval verifies the snapshot hash, persisted count rows, and matching publication audit entry; no voter identity or ballot receipt is exposed.
- Administrative changes to elections, positions, candidates, eligibility, registrations, and results append hash-chained audit entries. Database triggers reject audit-log updates and deletes and enforce the chain predecessor. Full-chain verification covers up to 10,000 entries; larger logs are explicitly reported as incomplete. The chain is tamper-evident, not a substitute for restricted database access and independent backups.
- Migration `0004_results_audit.sql` adds the publication snapshot and audit integrity triggers. It is applied locally and has not been applied remotely. Local API/browser checks covered preview, publication, privacy, CSRF and duplicate rejection, and audit-chain verification.

## Phase 7 security and concurrency verification

- Local tests confirmed unauthenticated and non-full-admin restrictions, CSRF enforcement, rejection of publication before closing, duplicate publication rejection, and exactly one successful publication under concurrent requests.
- Public results exposed no student identity or anonymous receipt. Tampered result snapshots failed integrity verification; audit-log updates and inserts with an incorrect predecessor were rejected by D1 triggers.
- Local project lint/build, Worker lint/deploy dry-run, migration status, and foreign-key checks passed. These checks do not constitute an independent security audit or production readiness approval.

## Local setup

Prerequisites:

- Node.js 20 or newer
- npm
- A Cloudflare account

```bash
npm install
Copy-Item .env.example .env
Copy-Item .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
npm run dev:api
```

Run the frontend and API in separate terminals. The local API is `http://localhost:8787`, and the frontend is `http://localhost:5173`. Update `CORS_ORIGIN` in `.dev.vars` to the exact frontend origin.

Replace the example `ADMIN_BOOTSTRAP_TOKEN` in `.dev.vars` with a random value of at least 32 characters. In PowerShell, generate one with:

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```

`.dev.vars` is gitignored. Do not commit the bootstrap token. With the API running, open `http://localhost:5173/#/admin/setup` to create the initial administrator. The token is not recoverable from the database; keep it private and rotate/remove it after bootstrap.

For production, configure `VITE_API_URL` on the frontend and `CORS_ORIGIN` on the Worker to the deployed origins. Session cookies use `SameSite=None; Secure` to support a separate frontend/API origin, with exact-origin CORS and CSRF validation. Browsers may block third-party cookies when using unrelated provider domains (for example, `vercel.app` and `workers.dev`); a custom frontend and API hostname under the same site, or a same-origin API proxy, is recommended for reliable sessions.

Before deploying, set `CORS_ORIGIN` to the exact public frontend origin in the Worker variables (for example, through `wrangler.toml` or the Cloudflare dashboard), and set `ADMIN_BOOTSTRAP_TOKEN` as a Worker secret with `npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN`. The local `.dev.vars` file is not uploaded by Wrangler. Remove the bootstrap secret after the first administrator has been created.

## Cloudflare D1 setup

The Cloudflare D1 database is `acusa-election-db`, bound to the Worker as
`acusa_election_db`. Set the database ID already assigned to your account in
`wrangler.toml`; do not run `wrangler d1 create` if the database exists.

```bash
npm run db:migrate:local
```

The initial schema was already applied to the existing remote database. When ready
to deploy authentication, election management, ballot submission, and results,
apply the pending migrations and deploy the Worker:

```bash
npm run db:migrate:remote
npx wrangler deploy
```

The local database has migrations `0001` through `0004` applied. Migrations `0002_auth_registration.sql`, `0003_anonymous_ballots.sql`, and `0004_results_audit.sql` have **not** been applied remotely; run `npm run db:migrate:remote` only when you are ready to change the existing Cloudflare D1 database. Do not create a replacement database.

Phase 8 deployment readiness is currently blocked: `wrangler.toml` still sets `ENVIRONMENT = "development"` and has no production `CORS_ORIGIN`; `.env.example` and `.dev.vars.example` contain localhost/example values, and no production `.env` or `.dev.vars` is present. Configure the actual frontend URL, Worker API URL, exact CORS origin, and `ADMIN_BOOTSTRAP_TOKEN` secret before applying the three pending remote migrations or deploying. The remote migration list was checked read-only; no remote schema or Worker changes were made.

## Frontend commands

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

## Development phases

1. Foundation and database — complete
2. Public and dashboard UI — complete
3. Authentication and authorization — implemented locally; remote migration/deployment pending
4. Election, position, candidate, and voter management — implemented and locally verified; deployment pending
5. Confidential atomic ballot submission — implemented and locally verified; deployment pending
6. Results, publication, and auditing — implemented and locally verified; deployment pending
7. Security and concurrency testing — verified locally; deployment pending
8. Production deployment — blocked pending production origins and secret configuration
