PRAGMA defer_foreign_keys = ON;

CREATE TABLE tournament_players_backup AS
  SELECT * FROM tournament_players;

CREATE TABLE matches_backup AS
  SELECT * FROM matches;

CREATE TABLE tournaments_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  quarter TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'native'
    CHECK (source IN ('native', 'kickertool', 'csv')),
  status TEXT NOT NULL
    CHECK (status IN ('active', 'completed', 'imported')),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TEXT,
  external_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT completed_tournaments_have_end
    CHECK (status = 'active' OR ended_at IS NOT NULL)
);

INSERT INTO tournaments_new (
  id, name, quarter, source, status, started_at, ended_at, external_id, created_at
)
SELECT
  id, name, quarter, source, status, started_at, ended_at, external_id, created_at
FROM tournaments;

DROP TABLE tournaments;
ALTER TABLE tournaments_new RENAME TO tournaments;

INSERT INTO tournament_players (
  tournament_id, player_id, active, joined_at
)
SELECT
  tournament_id, player_id, active, joined_at
FROM tournament_players_backup;

INSERT INTO matches (
  id, tournament_id, match_number,
  team_a_player_1_id, team_a_player_2_id,
  team_b_player_1_id, team_b_player_2_id,
  status, score_a, score_b, created_at, completed_at, external_id
)
SELECT
  id, tournament_id, match_number,
  team_a_player_1_id, team_a_player_2_id,
  team_b_player_1_id, team_b_player_2_id,
  status, score_a, score_b, created_at, completed_at, external_id
FROM matches_backup;

DROP TABLE tournament_players_backup;
DROP TABLE matches_backup;

CREATE UNIQUE INDEX tournaments_external_source_id
  ON tournaments (source, external_id)
  WHERE external_id IS NOT NULL;

CREATE UNIQUE INDEX one_active_tournament
  ON tournaments (status)
  WHERE status = 'active';

PRAGMA defer_foreign_keys = OFF;
