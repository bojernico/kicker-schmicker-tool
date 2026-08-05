import "server-only";

import { z } from "zod";
import type { CsvBundle } from "../importing/csv-bundle";
import { requireSession } from "../auth/session";
import { db } from "../db/client";

const uuidSchema = z.uuid();
type TournamentRow = { id: string; external_id: string | null; name: string; quarter: string; started_at: string; ended_at: string | null };
type PlayerRow = { id: string; display_name: string; active: number };
type MatchRow = {
  id: string; external_id: string | null; match_number: number;
  team_a_player_1_id: string; team_a_player_2_id: string; team_b_player_1_id: string; team_b_player_2_id: string;
  score_a: number; score_b: number; completed_at: string;
};

export type CsvExportOption = { id: string; name: string; quarter: string };

export async function getCsvExportOptions(): Promise<CsvExportOption[]> {
  await requireSession();
  return listCsvExportOptions(await db());
}

export async function listCsvExportOptions(database: D1Database): Promise<CsvExportOption[]> {
  const { results } = await database.prepare(`
    SELECT id, name, quarter
    FROM tournaments
    WHERE status IN ('completed', 'imported')
      AND EXISTS (SELECT 1 FROM matches WHERE matches.tournament_id = tournaments.id AND matches.status = 'completed')
    ORDER BY coalesce(ended_at, started_at) DESC, name
  `).all<CsvExportOption>();
  return results;
}

export async function loadCsvExport(database: D1Database, rawTournamentId: string): Promise<CsvBundle> {
  const tournamentId = uuidSchema.parse(rawTournamentId);
  const tournament = await database.prepare(`
    SELECT id, external_id, name, quarter, started_at, ended_at
    FROM tournaments WHERE id = ?1 AND status IN ('completed', 'imported') LIMIT 1
  `).bind(tournamentId).first<TournamentRow>();
  if (!tournament) throw new Error("Das archivierte Turnier wurde nicht gefunden.");
  const [playersResult, matchesResult] = await Promise.all([
    database.prepare(`
      SELECT p.id, p.display_name, tp.active
      FROM tournament_players tp JOIN players p ON p.id = tp.player_id
      WHERE tp.tournament_id = ?1 ORDER BY p.display_name, p.id
    `).bind(tournamentId).all<PlayerRow>(),
    database.prepare(`
      SELECT id, external_id, match_number,
        team_a_player_1_id, team_a_player_2_id, team_b_player_1_id, team_b_player_2_id,
        score_a, score_b, completed_at
      FROM matches WHERE tournament_id = ?1 AND status = 'completed' ORDER BY match_number
    `).bind(tournamentId).all<MatchRow>(),
  ]);
  const completedAt = matchesResult.results.map((match) => new Date(match.completed_at).toISOString());
  return {
    tournament: {
      externalId: tournament.external_id ?? tournament.id,
      name: tournament.name,
      quarter: tournament.quarter,
      startedAt: new Date(tournament.started_at).toISOString(),
      endedAt: tournament.ended_at ? new Date(tournament.ended_at).toISOString() : completedAt.at(-1)!,
    },
    players: playersResult.results.map((player) => ({ externalId: player.id, displayName: player.display_name, active: Boolean(player.active) })),
    matches: matchesResult.results.map((match) => ({
      externalId: match.external_id ?? match.id,
      matchNumber: match.match_number,
      teamA: [match.team_a_player_1_id, match.team_a_player_2_id],
      teamB: [match.team_b_player_1_id, match.team_b_player_2_id],
      scoreA: match.score_a, scoreB: match.score_b, completedAt: new Date(match.completed_at).toISOString(),
    })),
  };
}
