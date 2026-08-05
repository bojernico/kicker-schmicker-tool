BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE tournament_source AS ENUM ('native', 'kickertool', 'csv');
CREATE TYPE tournament_status AS ENUM ('active', 'completed', 'imported');
CREATE TYPE match_status AS ENUM ('pending', 'completed');

CREATE TABLE players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  normalized_name text NOT NULL UNIQUE,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  quarter text NOT NULL,
  source tournament_source NOT NULL DEFAULT 'native',
  status tournament_status NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  external_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imported_tournaments_are_archived CHECK (source = 'native' OR status = 'imported'),
  CONSTRAINT completed_tournaments_have_end CHECK (status = 'active' OR ended_at IS NOT NULL)
);

CREATE UNIQUE INDEX tournaments_external_source_id
  ON tournaments (source, external_id)
  WHERE external_id IS NOT NULL;

CREATE UNIQUE INDEX one_active_native_tournament
  ON tournaments ((status))
  WHERE status = 'active' AND source = 'native';

CREATE TABLE tournament_players (
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players(id),
  active boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tournament_id, player_id)
);

CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  match_number integer NOT NULL CHECK (match_number > 0),
  team_a_player_1_id uuid NOT NULL REFERENCES players(id),
  team_a_player_2_id uuid NOT NULL REFERENCES players(id),
  team_b_player_1_id uuid NOT NULL REFERENCES players(id),
  team_b_player_2_id uuid NOT NULL REFERENCES players(id),
  status match_status NOT NULL DEFAULT 'pending',
  score_a smallint,
  score_b smallint,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  external_id text,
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
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source tournament_source NOT NULL,
  external_player_id text NOT NULL,
  normalized_name text NOT NULL,
  player_id uuid NOT NULL REFERENCES players(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_player_id)
);

CREATE TABLE import_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid REFERENCES tournaments(id),
  source tournament_source NOT NULL,
  file_fingerprint text NOT NULL,
  report jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, file_fingerprint)
);

COMMIT;
