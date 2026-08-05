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
};

export type PlayerPoolReadModel = {
  players: Player[];
  statistics: PlayerStats[];
  activeTournament: Tournament | null;
};

export type PlayerProfileReadModel = {
  player: Player;
  players: Player[];
  matches: CompletedMatch[];
  statistics: PlayerStats;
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

  const [participants, matches] = await Promise.all([
    loadTournamentParticipants(database, tournament.id),
    loadTournamentMatches(database, tournament.id),
  ]);
  const derived = deriveStatistics(participants, matches.completed);

  return {
    tournament,
    participants,
    matches: matches.completed,
    pendingMatch: matches.pending,
    ...derived,
  };
}

export async function getPlayerPoolReadModel(): Promise<PlayerPoolReadModel> {
  await requireSession();
  const database = await db();
  const activeTournament = await loadActiveTournament(database);
  const players = await loadPlayerPool(database, activeTournament?.id ?? null);

  if (!activeTournament) {
    return {
      players,
      statistics: [...calculateStatistics(players, []).values()],
      activeTournament,
    };
  }

  const matches = await loadTournamentMatches(database, activeTournament.id);
  return {
    players,
    statistics: [...calculateStatistics(players, matches.completed).values()],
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
  const statistics = calculateStatistics([player], matches).get(player.id);
  if (!statistics) return null;

  return { player, players, matches, statistics };
}

export async function loadActiveTournament(database: D1Database): Promise<Tournament | null> {
  const row = await database.prepare(`
    SELECT id, name, quarter, source, status, started_at, ended_at
    FROM tournaments
    WHERE source = 'native' AND status = 'active'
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

async function loadCompletedMatchesForPlayer(database: D1Database, playerId: string): Promise<CompletedMatch[]> {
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
      AND ? IN (
        team_a_player_1_id,
        team_a_player_2_id,
        team_b_player_1_id,
        team_b_player_2_id
      )
    ORDER BY completed_at, match_number
  `).bind(playerId).all<MatchRow>();
  return mapMatches(results).completed;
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

    completed.push({
      id: row.id,
      ...teams,
      scoreA: row.score_a,
      scoreB: row.score_b,
      completedAt: toIsoString(row.completed_at),
    });
  }

  return { completed, pending };
}

function toIsoString(value: string): string {
  return new Date(value).toISOString();
}
