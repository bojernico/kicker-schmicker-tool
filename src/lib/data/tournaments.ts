import "server-only";

import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { calculateStatistics, rankPlayers } from "@/lib/domain/statistics";
import type {
  CompletedMatch,
  PendingMatch,
  Player,
  PlayerStats,
  RankedPlayer,
} from "@/lib/domain/types";

export type Tournament = {
  id: string;
  name: string;
  quarter: string;
  source: "native" | "kickertool" | "csv";
  status: "active" | "completed" | "imported";
  startedAt: string;
  endedAt: string | null;
};

export type TournamentMatches = {
  completed: CompletedMatch[];
  pending: PendingMatch | null;
};

export type TournamentStatistics = {
  statistics: PlayerStats[];
  ranking: RankedPlayer[];
};

export type ActiveTournamentReadModel = TournamentStatistics & {
  tournament: Tournament;
  participants: Player[];
  matches: CompletedMatch[];
  pendingMatch: PendingMatch | null;
  availablePlayers: Player[];
};

export type TournamentArchiveEntry = {
  tournament: Tournament;
  participantCount: number;
  matchCount: number;
};

export type PlayerPoolReadModel = {
  players: Player[];
  statistics: PlayerStats[];
  activeTournament: Tournament | null;
};

export type PlayerProfileReadModel = {
  player: Player;
  players: Player[];
  matches: PlayerProfileMatch[];
  quarters: string[];
};

export type PlayerProfileMatch = CompletedMatch & {
  tournamentId: string;
  tournamentName: string;
  quarter: string;
};

type TournamentRow = {
  id: string;
  name: string;
  quarter: string;
  source: Tournament["source"];
  status: Tournament["status"];
  started_at: string;
  ended_at: string | null;
};

type PlayerRow = {
  id: string;
  display_name: string;
  active: number;
};

type MatchRow = {
  id: string;
  match_number: number;
  team_a_player_1_id: string;
  team_a_player_2_id: string;
  team_b_player_1_id: string;
  team_b_player_2_id: string;
  status: "pending" | "completed";
  score_a: number | null;
  score_b: number | null;
  completed_at: string | null;
};

type TournamentArchiveRow = TournamentRow & {
  participant_count: number;
  match_count: number;
};

type PlayerProfileMatchRow = MatchRow & {
  tournament_id: string;
  tournament_name: string;
  tournament_quarter: string;
};

const uuidSchema = z.uuid();

export async function getActiveTournament(): Promise<Tournament | null> {
  await requireSession();
  return loadActiveTournament(await db());
}

export async function getTournamentParticipants(tournamentId: string): Promise<Player[]> {
  await requireSession();
  return loadTournamentParticipants(await db(), uuidSchema.parse(tournamentId));
}

export async function getCompletedAndPendingMatches(tournamentId: string): Promise<TournamentMatches> {
  await requireSession();
  return loadTournamentMatches(await db(), uuidSchema.parse(tournamentId));
}

export async function getPlayerPool(): Promise<Player[]> {
  await requireSession();
  const database = await db();
  const tournament = await loadActiveTournament(database);
  return loadPlayerPool(database, tournament?.id ?? null);
}

export async function getTournamentStatisticsAndRanking(tournamentId: string): Promise<TournamentStatistics> {
  await requireSession();
  const database = await db();
  const validTournamentId = uuidSchema.parse(tournamentId);
  const [participants, matches] = await Promise.all([
    loadTournamentParticipants(database, validTournamentId),
    loadTournamentMatches(database, validTournamentId),
  ]);
  return deriveStatistics(participants, matches.completed);
}

export async function getActiveTournamentReadModel(): Promise<ActiveTournamentReadModel | null> {
  await requireSession();
  const database = await db();
  const tournament = await loadActiveTournament(database);
  if (!tournament) return null;

  const [participants, matches, pool] = await Promise.all([
    loadTournamentParticipants(database, tournament.id),
    loadTournamentMatches(database, tournament.id),
    loadPlayerPool(database, tournament.id),
  ]);
  const derived = deriveStatistics(participants, matches.completed);

  return {
    tournament,
    participants,
    matches: matches.completed,
    pendingMatch: matches.pending,
    availablePlayers: pool.filter((player) => !participants.some((participant) => participant.id === player.id)),
    ...derived,
  };
}

export async function getTournamentArchive(): Promise<TournamentArchiveEntry[]> {
  await requireSession();
  const { results } = await (await db()).prepare(`
    SELECT
      t.id,
      t.name,
      t.quarter,
      t.source,
      t.status,
      t.started_at,
      t.ended_at,
      count(DISTINCT tp.player_id) AS participant_count,
      count(DISTINCT CASE WHEN m.status = 'completed' THEN m.id END) AS match_count
    FROM tournaments t
    LEFT JOIN tournament_players tp ON tp.tournament_id = t.id
    LEFT JOIN matches m ON m.tournament_id = t.id
    WHERE t.status IN ('completed', 'imported')
    GROUP BY t.id
    ORDER BY coalesce(t.ended_at, t.started_at) DESC, t.name
  `).all<TournamentArchiveRow>();

  return results.map((row) => ({
    tournament: mapTournament(row),
    participantCount: row.participant_count,
    matchCount: row.match_count,
  }));
}

export async function getPlayerPoolReadModel(): Promise<PlayerPoolReadModel> {
  await requireSession();
  const database = await db();
  const activeTournament = await loadActiveTournament(database);
  const [players, matches] = await Promise.all([
    loadPlayerPool(database, activeTournament?.id ?? null),
    loadAllCompletedMatches(database),
  ]);
  return {
    players,
    statistics: [...calculateStatistics(players, matches).values()],
    activeTournament,
  };
}

export async function getPlayerProfileReadModel(playerId: string): Promise<PlayerProfileReadModel | null> {
  await requireSession();
  const parsedId = uuidSchema.safeParse(playerId);
  if (!parsedId.success) return null;

  const database = await db();
  const players = await loadAllPlayers(database);
  const player = players.find((entry) => entry.id === parsedId.data);
  if (!player) return null;

  const matches = await loadCompletedMatchesForPlayer(database, parsedId.data);
  const quarters = [...new Set(matches.map((match) => match.quarter))].sort().reverse();
  return { player, players, matches, quarters };
}

export async function loadActiveTournament(database: D1Database): Promise<Tournament | null> {
  const row = await database.prepare(`
    SELECT id, name, quarter, source, status, started_at, ended_at
    FROM tournaments
    WHERE status = 'active'
    LIMIT 1
  `).first<TournamentRow>();
  return row ? mapTournament(row) : null;
}

export async function loadTournamentParticipants(database: D1Database, tournamentId: string): Promise<Player[]> {
  const { results } = await database.prepare(`
    SELECT p.id, p.display_name, tp.active
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ?
    ORDER BY p.display_name, p.id
  `).bind(tournamentId).all<PlayerRow>();
  return results.map(mapPlayer);
}

async function loadPlayerPool(database: D1Database, tournamentId: string | null): Promise<Player[]> {
  if (!tournamentId) {
    const { results } = await database.prepare(`
      SELECT id, display_name, 0 AS active
      FROM players
      WHERE archived_at IS NULL
      ORDER BY display_name, id
    `).all<PlayerRow>();
    return results.map(mapPlayer);
  }

  const { results } = await database.prepare(`
    SELECT p.id, p.display_name, coalesce(tp.active, 0) AS active
    FROM players p
    LEFT JOIN tournament_players tp
      ON tp.player_id = p.id AND tp.tournament_id = ?
    WHERE p.archived_at IS NULL
    ORDER BY p.display_name, p.id
  `).bind(tournamentId).all<PlayerRow>();
  return results.map(mapPlayer);
}

async function loadAllPlayers(database: D1Database): Promise<Player[]> {
  const { results } = await database.prepare(`
    SELECT id, display_name, archived_at IS NULL AS active
    FROM players
    ORDER BY display_name, id
  `).all<PlayerRow>();
  return results.map(mapPlayer);
}

export async function loadTournamentMatches(database: D1Database, tournamentId: string): Promise<TournamentMatches> {
  const { results } = await database.prepare(`
    SELECT
      id,
      match_number,
      team_a_player_1_id,
      team_a_player_2_id,
      team_b_player_1_id,
      team_b_player_2_id,
      status,
      score_a,
      score_b,
      completed_at
    FROM matches
    WHERE tournament_id = ?
    ORDER BY match_number
  `).bind(tournamentId).all<MatchRow>();
  return mapMatches(results);
}

async function loadAllCompletedMatches(database: D1Database): Promise<CompletedMatch[]> {
  const { results } = await database.prepare(`
    SELECT
      id,
      match_number,
      team_a_player_1_id,
      team_a_player_2_id,
      team_b_player_1_id,
      team_b_player_2_id,
      status,
      score_a,
      score_b,
      completed_at
    FROM matches
    WHERE status = 'completed'
    ORDER BY completed_at, match_number
  `).all<MatchRow>();
  return results.map(mapCompletedMatch);
}

async function loadCompletedMatchesForPlayer(database: D1Database, playerId: string): Promise<PlayerProfileMatch[]> {
  const { results } = await database.prepare(`
    SELECT
      m.id,
      m.tournament_id,
      t.name AS tournament_name,
      t.quarter AS tournament_quarter,
      m.match_number,
      m.team_a_player_1_id,
      m.team_a_player_2_id,
      m.team_b_player_1_id,
      m.team_b_player_2_id,
      m.status,
      m.score_a,
      m.score_b,
      m.completed_at
    FROM matches m
    JOIN tournaments t ON t.id = m.tournament_id
    WHERE m.status = 'completed'
      AND ? IN (
        m.team_a_player_1_id,
        m.team_a_player_2_id,
        m.team_b_player_1_id,
        m.team_b_player_2_id
      )
    ORDER BY m.completed_at, m.match_number
  `).bind(playerId).all<PlayerProfileMatchRow>();
  return results.map((row) => ({
    ...mapCompletedMatch(row),
    tournamentId: row.tournament_id,
    tournamentName: row.tournament_name,
    quarter: row.tournament_quarter,
  }));
}

function deriveStatistics(players: Player[], matches: CompletedMatch[]): TournamentStatistics {
  const statistics = [...calculateStatistics(players, matches).values()];
  return { statistics, ranking: rankPlayers(statistics) };
}

function mapTournament(row: TournamentRow): Tournament {
  return {
    id: row.id,
    name: row.name,
    quarter: row.quarter,
    source: row.source,
    status: row.status,
    startedAt: toIsoString(row.started_at),
    endedAt: row.ended_at ? toIsoString(row.ended_at) : null,
  };
}

function mapPlayer(row: PlayerRow): Player {
  return { id: row.id, name: row.display_name, active: Boolean(row.active) };
}

function mapMatches(rows: MatchRow[]): TournamentMatches {
  const completed: CompletedMatch[] = [];
  let pending: PendingMatch | null = null;

  for (const row of rows) {
    const teams = {
      number: row.match_number,
      teamA: [row.team_a_player_1_id, row.team_a_player_2_id] as [string, string],
      teamB: [row.team_b_player_1_id, row.team_b_player_2_id] as [string, string],
    };

    if (row.status === "pending") {
      pending = teams;
      continue;
    }

    if (row.score_a === null || row.score_b === null || row.completed_at === null) {
      throw new Error(`Abgeschlossenes Spiel ${row.id} enthält kein vollständiges Ergebnis.`);
    }

    completed.push(mapCompletedMatch(row));
  }

  return { completed, pending };
}

function mapCompletedMatch(row: MatchRow): CompletedMatch {
  if (row.score_a === null || row.score_b === null || row.completed_at === null) {
    throw new Error(`Abgeschlossenes Spiel ${row.id} enthält kein vollständiges Ergebnis.`);
  }
  return {
    id: row.id,
    number: row.match_number,
    teamA: [row.team_a_player_1_id, row.team_a_player_2_id],
    teamB: [row.team_b_player_1_id, row.team_b_player_2_id],
    scoreA: row.score_a,
    scoreB: row.score_b,
    completedAt: toIsoString(row.completed_at),
  };
}

function toIsoString(value: string): string {
  return new Date(value).toISOString();
}
