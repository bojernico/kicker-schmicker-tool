# softaware Kickertool — Implementation Plan

Last updated: 2026-08-05

## Current position

**Milestone 1 is complete. Milestone 2 is next.**

The application foundation is implemented and committed in `831e2f7`. The UI currently uses local demo tournament data. The next milestone connects the application to a development Supabase/PostgreSQL database.

## Milestones

### 1. Application foundation — Completed

- [x] Next.js App Router, TypeScript, and Tailwind CSS
- [x] Shared username/password login
- [x] Signed HttpOnly session and protected routes
- [x] Application navigation and German UI shell
- [x] Active-tournament interface based on the selected prototype direction
- [x] Pure pairing, score-validation, statistics, and ranking logic
- [x] Initial PostgreSQL migration and database constraints
- [x] Initial ranking, player, profile, archive, and import/export pages
- [x] Unit tests, typecheck, lint, and production build

Reference commit: `831e2f7` (`feat: establish Kickertool MVP foundation`)

### 2. Supabase persistence — Next

- [ ] Create or select the development Supabase project
- [ ] Configure `DATABASE_URL` for the serverless pooler
- [ ] Configure `DIRECT_URL` for migrations
- [ ] Apply `db/migrations/0001_initial.sql`
- [ ] Add a small development seed with anonymized players and matches
- [ ] Create authenticated data-access functions for:
  - [ ] active tournament
  - [ ] tournament participants
  - [ ] completed and pending matches
  - [ ] player pool
  - [ ] derived statistics and rankings
- [ ] Replace page-level demo reads with database read models

Definition of done: after login, refreshing the application loads the seeded tournament, players, matches, and ranking from PostgreSQL rather than `demo-data.ts`.

### 3. Transactional tournament operations

- [ ] Create and rename a quarterly tournament
- [ ] Add players from the central pool
- [ ] Change participant active status
- [ ] Generate a fair pending match
- [ ] Record only valid final scores from `5:0` through `5:4`, or the reverse
- [ ] Delete the latest pending or completed match repeatedly
- [ ] Complete a tournament
- [ ] Reopen a native completed tournament
- [ ] Require a valid session inside every Server Action
- [ ] Use database transactions and locking for concurrent operations
- [ ] Translate database constraint failures into German UI errors

Definition of done: the active-tournament workflow survives refreshes and cannot create two active tournaments or two pending matches for one tournament.

### 4. Production tournament and player UI

- [ ] Replace client-only tournament state with Server Action results
- [ ] Complete empty, loading, pending, success, and error states
- [ ] Implement player creation and archiving
- [ ] Complete the current-quarter ranking
- [ ] Complete player profiles with quarter and “Gesamte Zeit” filters
- [ ] Add chronological games and partner/opponent records
- [ ] Complete the tournament archive
- [ ] Implement tournament completion and reopening controls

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
- [ ] Add PostgreSQL integration tests for transactional invariants
- [ ] Add import mapping, invalid-record, idempotency, and round-trip tests
- [ ] Add the authenticated end-to-end workflow
- [ ] Verify the anonymized fixture and the private real export separately

Definition of done: automated tests cover the acceptance paths from the MVP plan, including rollback and recalculation behavior.

### 7. Preview and production release

- [ ] Deploy a Vercel Preview
- [ ] Configure Preview Supabase and environment variables
- [ ] Run browser acceptance testing on Preview
- [ ] Apply the production migration through the direct connection
- [ ] Configure production credentials and session secret
- [ ] Run the first controlled Kickertool import
- [ ] Verify the imported count and skipped placeholder
- [ ] Promote the verified deployment to production

Definition of done: the protected production application is live, the controlled import is verified, and all production mutations use the Supabase pooler.

## Explicitly outside the MVP

- Multiple tables
- Tournament modes other than the ongoing quarterly 2-vs-2 tournament
- Personal user accounts
- A global all-time ranking
- Large analytics dashboards

## Working rule

Only one milestone should be actively implemented at a time. Update this file when a milestone starts, when its scope changes, and when its definition of done is satisfied.
