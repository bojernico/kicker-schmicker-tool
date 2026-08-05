PRAGMA foreign_keys = ON;

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tournaments (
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
  CONSTRAINT imported_tournaments_are_archived
    CHECK (source = 'native' OR status = 'imported'),
  CONSTRAINT completed_tournaments_have_end
    CHECK (status = 'active' OR ended_at IS NOT NULL)
);

CREATE UNIQUE INDEX tournaments_external_source_id
  ON tournaments (source, external_id)
  WHERE external_id IS NOT NULL;

CREATE UNIQUE INDEX one_active_native_tournament
  ON tournaments (status)
  WHERE status = 'active' AND source = 'native';

CREATE TABLE tournament_players (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tournament_id, player_id)
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  match_number INTEGER NOT NULL CHECK (match_number > 0),
  team_a_player_1_id TEXT NOT NULL REFERENCES players(id),
  team_a_player_2_id TEXT NOT NULL REFERENCES players(id),
  team_b_player_1_id TEXT NOT NULL REFERENCES players(id),
  team_b_player_2_id TEXT NOT NULL REFERENCES players(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed')),
  score_a INTEGER,
  score_b INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT,
  external_id TEXT,
  UNIQUE (tournament_id, match_number),
  CONSTRAINT four_distinct_players CHECK (
    team_a_player_1_id <> team_a_player_2_id AND
    team_a_player_1_id <> team_b_player_1_id AND
    team_a_player_1_id <> team_b_player_2_id AND
    team_a_player_2_id <> team_b_player_1_id AND
    team_a_player_2_id <> team_b_player_2_id AND
    team_b_player_1_id <> team_b_player_2_id
  ),
  CONSTRAINT completed_match_has_valid_score CHECK (
    (status = 'pending' AND score_a IS NULL AND score_b IS NULL AND completed_at IS NULL) OR
    (status = 'completed' AND completed_at IS NOT NULL AND (
      (score_a = 5 AND score_b BETWEEN 0 AND 4) OR
      (score_b = 5 AND score_a BETWEEN 0 AND 4)
    ))
  )
);

CREATE UNIQUE INDEX one_pending_match_per_tournament
  ON matches (tournament_id)
  WHERE status = 'pending';

CREATE UNIQUE INDEX matches_external_id
  ON matches (tournament_id, external_id)
  WHERE external_id IS NOT NULL;

CREATE TABLE player_aliases (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('native', 'kickertool', 'csv')),
  external_player_id TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (source, external_player_id)
);

CREATE TABLE import_runs (
  id TEXT PRIMARY KEY,
  tournament_id TEXT REFERENCES tournaments(id),
  source TEXT NOT NULL CHECK (source IN ('native', 'kickertool', 'csv')),
  file_fingerprint TEXT NOT NULL,
  report TEXT NOT NULL CHECK (json_valid(report)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (source, file_fingerprint)
);
