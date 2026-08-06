# softaware Kickertool — Implementation Plan

Last updated: 2026-08-06

## Current position

**Milestones 1–6 are complete. Milestone 7 is in progress.**

The authenticated Cloudflare D1 read and mutation paths, SQLite migration, development seed, and production tournament/player UI are implemented. Native tournaments can be created, managed, completed, archived, and reopened; player profiles support quarter and all-time statistics with game and relationship records. Kickertool JSON import supports validation, mapping, database comparison, and atomic idempotent confirmation. The versioned CSV ZIP bundle exports and re-imports archived tournaments without data loss; imported tournaments remain immutable and excluded from native pairing. Expanded verification, including an isolated run against a private real Kickertool export, is complete. The release branch is verified locally; production deployment through GitHub Actions, browser acceptance, and the controlled import remain.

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

### 5. Import and export — Completed

- [x] Implement Kickertool JSON parsing and validation
- [x] Normalize and match player names
- [x] Build the import preview and manual player mapping flow
- [x] Report new, changed, removed, skipped, and invalid matches
- [x] Implement atomic, idempotent import confirmation
- [x] Implement the CSV ZIP export bundle
- [x] Implement CSV ZIP import as an immutable archive tournament
- [x] Keep imported tournaments out of future pairing calculations

Definition of done: repeated imports update the same archive without duplicates, and an exported CSV ZIP can be imported again without data loss.

### 6. Verification

- [x] Expand pairing tests for fairness, pauses, new players, repeats, and strength
- [x] Expand statistics and ranking tie-breaker tests
- [x] Add D1 integration tests for transactional invariants
- [x] Add import mapping, invalid-record, idempotency, and round-trip tests
- [x] Add the authenticated end-to-end workflow
- [x] Verify the anonymized fixture and the private real export separately
  - [x] Verify the committed anonymized fixture
  - [x] Run the isolated verifier against the private real export

Definition of done: automated tests cover the acceptance paths from the MVP plan, including rollback and recalculation behavior.

### 7. Production release

- [x] Prepare an optional isolated Preview D1 database
  - [x] Create and bind the Preview D1 database
  - [x] Apply the initial migration
  - [x] Seed it with anonymized acceptance-test data
- [x] Defer Preview Worker credentials and browser testing for the initial release
- [x] Apply the production D1 migration with Wrangler
- [x] Configure production credentials and session secret
- [ ] Merge the release PR and deploy to production through GitHub Actions
- [ ] Run browser acceptance testing on production
- [ ] Remove the anonymized development seed before the controlled import
- [ ] Run the first controlled Kickertool import
- [ ] Verify the imported count and skipped placeholder

Definition of done: the protected Cloudflare Workers production application is live, the controlled import is verified, and all production mutations use D1.

## Explicitly outside the MVP

- Multiple tables
- Tournament modes other than the ongoing quarterly 2-vs-2 tournament
- Personal user accounts
- A global all-time ranking
- Large analytics dashboards

## Working rule

Only one milestone should be actively implemented at a time. Update this file when a milestone starts, when its scope changes, and when its definition of done is satisfied.
