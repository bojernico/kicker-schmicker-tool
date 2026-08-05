# softaware Kickertool — Implementation Plan

Last updated: 2026-08-05

## Current position

**Milestones 1–4 are complete. Milestone 5 is next.**

The authenticated Cloudflare D1 read and mutation paths, SQLite migration, development seed, and production tournament/player UI are implemented. Native tournaments can be created, managed, completed, archived, and reopened; player profiles support quarter and all-time statistics with game and relationship records. The Western Europe D1 database is created, bound, migrated, seeded, and verified remotely. Import and export is the next active scope.

## Milestones

### 1. Application foundation — Completed

- [x] Next.js App Router, TypeScript, and Tailwind CSS
- [x] Shared username/password login
- [x] Signed HttpOnly session and protected routes
- [x] Application navigation and German UI shell
- [x] Active-tournament interface based on the selected prototype direction
- [x] Pure pairing, score-validation, statistics, and ranking logic
- [x] Initial Cloudflare D1 migration and database constraints
- [x] Initial ranking, player, profile, archive, and import/export pages
- [x] Unit tests, typecheck, lint, and production build

Reference commit: `831e2f7` (`feat: establish Kickertool MVP foundation`)

### 2. Cloudflare D1 persistence — Completed

- [x] Create the remote `softaware-kickertool` D1 database
- [x] Bind the remote database to `DB` in `wrangler.jsonc`
- [x] Configure the local `DB` binding and generated Cloudflare types
- [x] Apply `db/migrations/0001_initial.sql` locally
- [x] Apply `db/migrations/0001_initial.sql` remotely
- [x] Add a small development seed with anonymized players and matches
- [x] Create authenticated data-access functions for:
  - [x] active tournament
  - [x] tournament participants
  - [x] completed and pending matches
  - [x] player pool
  - [x] derived statistics and rankings
- [x] Replace page-level demo reads with database read models

Definition of done: after login, refreshing the application loads the seeded tournament, players, matches, and ranking from D1 rather than `demo-data.ts`.

### 3. Transactional tournament operations — Completed

- [x] Create and rename a quarterly tournament
- [x] Add players from the central pool
- [x] Change participant active status
- [x] Generate a fair pending match
- [x] Record only valid final scores from `5:0` through `5:4`, or the reverse
- [x] Delete the latest pending or completed match repeatedly
- [x] Complete a tournament
- [x] Reopen a native completed tournament
- [x] Require a valid session inside every Server Action
- [x] Use atomic statements, transactional D1 batches, and uniqueness constraints for concurrent operations
- [x] Translate database constraint failures into German UI errors

Definition of done: the active-tournament workflow survives refreshes and cannot create two active tournaments or two pending matches for one tournament.

### 4. Production tournament and player UI — Completed

- [x] Replace client-only tournament state with Server Action results
- [x] Complete empty, loading, pending, success, and error states
- [x] Implement player creation and archiving
- [x] Complete the current-quarter ranking
- [x] Complete player profiles with quarter and “Gesamte Zeit” filters
- [x] Add chronological games and partner/opponent records
- [x] Complete the tournament archive
- [x] Implement tournament completion and reopening controls

Definition of done: all native-tournament and player workflows in the MVP plan are usable without demo data or placeholder controls.

### 5. Import and export

- [ ] Implement Kickertool JSON parsing and validation
- [ ] Normalize and match player names
- [ ] Build the import preview and manual player mapping flow
- [ ] Report new, changed, removed, skipped, and invalid matches
- [ ] Implement atomic, idempotent import confirmation
- [ ] Implement the CSV ZIP export bundle
- [ ] Implement CSV ZIP import as an immutable archive tournament
- [ ] Keep imported tournaments out of future pairing calculations

Definition of done: repeated imports update the same archive without duplicates, and an exported CSV ZIP can be imported again without data loss.

### 6. Verification

- [ ] Expand pairing tests for fairness, pauses, new players, repeats, and strength
- [ ] Expand statistics and ranking tie-breaker tests
- [ ] Add D1 integration tests for transactional invariants
- [ ] Add import mapping, invalid-record, idempotency, and round-trip tests
- [ ] Add the authenticated end-to-end workflow
- [ ] Verify the anonymized fixture and the private real export separately

Definition of done: automated tests cover the acceptance paths from the MVP plan, including rollback and recalculation behavior.

### 7. Preview and production release

- [x] Configure and deploy a Cloudflare Workers preview
- [ ] Configure Preview D1 and Cloudflare Worker secrets
- [ ] Run browser acceptance testing on Preview
- [ ] Apply the production D1 migration with Wrangler
- [ ] Configure production credentials and session secret
- [ ] Run the first controlled Kickertool import
- [ ] Verify the imported count and skipped placeholder
- [ ] Promote the verified deployment to production

Definition of done: the protected Cloudflare Workers production application is live, the controlled import is verified, and all production mutations use D1.

## Explicitly outside the MVP

- Multiple tables
- Tournament modes other than the ongoing quarterly 2-vs-2 tournament
- Personal user accounts
- A global all-time ranking
- Large analytics dashboards

## Working rule

Only one milestone should be actively implemented at a time. Update this file when a milestone starts, when its scope changes, and when its definition of done is satisfied.
