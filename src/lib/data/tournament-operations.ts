import "server-only";

import { z } from "zod";
import { generatePairing } from "../domain/pairing";
import { isValidFinalScore } from "../domain/rules";
import {
  loadActiveTournament,
  loadTournamentMatches,
  loadTournamentParticipants,
} from "./tournaments";

const uuidSchema = z.uuid();
const tournamentNameSchema = z.string().trim().min(1).max(100);
const quarterSchema = z.string().regex(/^\d{4}-Q[1-4]$/);
const playerIdsSchema = z.array(uuidSchema).min(1).max(100).transform((ids) => [...new Set(ids)]);

export class TournamentOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TournamentOperationError";
  }
}

export async function createQuarterlyTournament(
  database: D1Database,
  input: { name: string; quarter: string },
): Promise<string> {
  const name = tournamentNameSchema.parse(input.name);
  const quarter = quarterSchema.parse(input.quarter);
  const id = crypto.randomUUID();

  await runMutation(() => database.prepare(`
    INSERT INTO tournaments (id, name, quarter, source, status, started_at)
    VALUES (?, ?, ?, 'native', 'active', ?)
  `).bind(id, name, quarter, new Date().toISOString()).run());

  return `Turnier „${name}“ wurde erstellt.`;
}

export async function renameTournament(
  database: D1Database,
  tournamentId: string,
  nextName: string,
): Promise<string> {
  const id = uuidSchema.parse(tournamentId);
  const name = tournamentNameSchema.parse(nextName);
  const result = await runMutation(() => database.prepare(`
    UPDATE tournaments
    SET name = ?
    WHERE id = ? AND status = 'active'
  `).bind(name, id).run());

  requireChange(result, "Das Turnier wurde nicht gefunden.");
  return `Turnier wurde in „${name}“ umbenannt.`;
}

export async function addPlayersToTournament(
  database: D1Database,
  tournamentId: string,
  playerIds: string[],
): Promise<string> {
  const id = uuidSchema.parse(tournamentId);
  const ids = playerIdsSchema.parse(playerIds);
  const placeholders = ids.map(() => "?").join(", ");
  const existing = await database.prepare(`
    SELECT p.id
    FROM players p
    JOIN tournaments t ON t.id = ? AND t.status = 'active'
    WHERE p.archived_at IS NULL AND p.id IN (${placeholders})
  `).bind(id, ...ids).all<{ id: string }>();

  if (existing.results.length !== ids.length) {
    throw new TournamentOperationError("Mindestens ein ausgewählter Spieler ist nicht verfügbar.");
  }

  const statements = ids.map((playerId) => database.prepare(`
    INSERT INTO tournament_players (tournament_id, player_id, active, joined_at)
    SELECT ?, id, 1, ?
    FROM players
    WHERE id = ? AND archived_at IS NULL
    ON CONFLICT (tournament_id, player_id) DO NOTHING
  `).bind(id, new Date().toISOString(), playerId));
  const results = await runMutation(() => database.batch(statements));
  const added = results.reduce((sum, result) => sum + changes(result), 0);

  return added === 1 ? "Ein Spieler wurde hinzugefügt." : `${added} Spieler wurden hinzugefügt.`;
}

export async function setParticipantActive(
  database: D1Database,
  tournamentId: string,
  playerId: string,
  active: boolean,
): Promise<string> {
  const validTournamentId = uuidSchema.parse(tournamentId);
  const validPlayerId = uuidSchema.parse(playerId);
  const result = await runMutation(() => database.prepare(`
    UPDATE tournament_players
    SET active = ?
    WHERE tournament_id = ?
      AND player_id = ?
      AND EXISTS (
        SELECT 1 FROM tournaments
        WHERE id = ? AND status = 'active'
      )
      AND NOT EXISTS (
        SELECT 1 FROM matches
        WHERE tournament_id = ? AND status = 'pending'
      )
  `).bind(active ? 1 : 0, validTournamentId, validPlayerId, validTournamentId, validTournamentId).run());

  if (changes(result) === 0) {
    const pending = await database.prepare(`
      SELECT 1 FROM matches WHERE tournament_id = ? AND status = 'pending'
    `).bind(validTournamentId).first();
    throw new TournamentOperationError(
      pending
        ? "Der Aktivstatus ist während eines offenen Spiels gesperrt."
        : "Der Teilnehmer wurde nicht gefunden.",
    );
  }

  return `Spieler ist jetzt ${active ? "aktiv" : "inaktiv"}.`;
}

export async function generatePendingMatch(database: D1Database): Promise<string> {
  const tournament = await loadActiveTournament(database);
  if (!tournament) throw new TournamentOperationError("Es gibt kein aktives Turnier.");

  const [players, matches] = await Promise.all([
    loadTournamentParticipants(database, tournament.id),
    loadTournamentMatches(database, tournament.id),
  ]);
  if (matches.pending) throw new TournamentOperationError("Es gibt bereits ein offenes Spiel.");

  const pairing = generatePairing(players, matches.completed, (matches.completed.at(-1)?.number ?? 0) + 1);
  if (!pairing) throw new TournamentOperationError("Mindestens vier aktive Spieler sind erforderlich.");

  const row = await runMutation(() => database.prepare(`
    INSERT INTO matches (
      id, tournament_id, match_number,
      team_a_player_1_id, team_a_player_2_id,
      team_b_player_1_id, team_b_player_2_id,
      status, created_at
    )
    SELECT
      ?, ?, coalesce(max(match_number), 0) + 1,
      ?, ?, ?, ?, 'pending', ?
    FROM matches
    WHERE tournament_id = ?
    HAVING NOT EXISTS (
      SELECT 1 FROM matches WHERE tournament_id = ? AND status = 'pending'
    )
    RETURNING match_number
  `).bind(
    crypto.randomUUID(), tournament.id,
    pairing.teamA[0], pairing.teamA[1], pairing.teamB[0], pairing.teamB[1],
    new Date().toISOString(), tournament.id, tournament.id,
  ).first<{ match_number: number }>());

  if (!row) throw new TournamentOperationError("Es gibt bereits ein offenes Spiel.");
  return `Spiel #${row.match_number} wurde erzeugt.`;
}

export async function recordFinalScore(
  database: D1Database,
  scoreA: number,
  scoreB: number,
): Promise<string> {
  if (!isValidFinalScore(scoreA, scoreB)) {
    throw new TournamentOperationError("Gültig sind nur Ergebnisse von 5:0 bis 5:4 oder umgekehrt.");
  }

  const row = await runMutation(() => database.prepare(`
    UPDATE matches
    SET status = 'completed', score_a = ?, score_b = ?, completed_at = ?
    WHERE id = (
      SELECT m.id
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE t.status = 'active' AND m.status = 'pending'
      LIMIT 1
    )
    RETURNING match_number
  `).bind(scoreA, scoreB, new Date().toISOString()).first<{ match_number: number }>());

  if (!row) throw new TournamentOperationError("Es gibt kein offenes Spiel.");
  return `Spiel #${row.match_number} wurde abgeschlossen.`;
}

export async function deleteLatestMatch(database: D1Database): Promise<string> {
  const row = await runMutation(() => database.prepare(`
    DELETE FROM matches
    WHERE id = (
      SELECT m.id
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE t.status = 'active'
      ORDER BY m.match_number DESC
      LIMIT 1
    )
    RETURNING match_number, status
  `).first<{ match_number: number; status: "pending" | "completed" }>());

  if (!row) throw new TournamentOperationError("Es gibt kein Spiel zum Löschen.");
  return row.status === "pending"
    ? `Offenes Spiel #${row.match_number} wurde gelöscht.`
    : `Spiel #${row.match_number} wurde gelöscht.`;
}

export async function completeTournament(database: D1Database, tournamentId: string): Promise<string> {
  const id = uuidSchema.parse(tournamentId);
  const result = await runMutation(() => database.prepare(`
    UPDATE tournaments
    SET status = 'completed', ended_at = ?
    WHERE id = ?
      AND status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM matches WHERE tournament_id = ? AND status = 'pending'
      )
  `).bind(new Date().toISOString(), id, id).run());

  if (changes(result) === 0) {
    const pending = await database.prepare(`
      SELECT 1 FROM matches WHERE tournament_id = ? AND status = 'pending'
    `).bind(id).first();
    throw new TournamentOperationError(
      pending ? "Das offene Spiel muss zuerst abgeschlossen oder gelöscht werden." : "Das aktive Turnier wurde nicht gefunden.",
    );
  }

  return "Turnier wurde abgeschlossen.";
}

export async function activateTournament(database: D1Database, tournamentId: string): Promise<string> {
  const id = uuidSchema.parse(tournamentId);
  const result = await runMutation(() => database.prepare(`
    UPDATE tournaments
    SET status = 'active', ended_at = NULL
    WHERE id = ? AND status IN ('completed', 'imported')
  `).bind(id).run());

  requireChange(result, "Das archivierte Turnier wurde nicht gefunden.");
  return "Turnier wurde als aktives Turnier geöffnet.";
}

async function runMutation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TournamentOperationError || error instanceof z.ZodError) throw error;
    throw translateTournamentDatabaseError(error);
  }
}

function requireChange(result: D1Result, message: string): void {
  if (changes(result) === 0) throw new TournamentOperationError(message);
}

function changes(result: D1Result): number {
  return result.meta.changes ?? 0;
}

export function translateTournamentDatabaseError(error: unknown): TournamentOperationError {
  const message = error instanceof Error ? error.message : String(error);

  if (message.includes("one_active_tournament") || message.includes("one_active_native_tournament") || message.includes("UNIQUE constraint failed: tournaments.status")) {
    return new TournamentOperationError("Es gibt bereits ein aktives Turnier.");
  }
  if (message.includes("one_pending_match_per_tournament") || message.includes("UNIQUE constraint failed: matches.tournament_id")) {
    return new TournamentOperationError("Es gibt bereits ein offenes Spiel.");
  }
  if (message.includes("matches.tournament_id, matches.match_number")) {
    return new TournamentOperationError("Die Spielnummer wurde gleichzeitig vergeben. Bitte erneut versuchen.");
  }
  if (message.includes("FOREIGN KEY constraint failed")) {
    return new TournamentOperationError("Verknüpfte Turnier- oder Spielerdaten wurden nicht gefunden.");
  }
  if (message.includes("CHECK constraint failed")) {
    return new TournamentOperationError("Die Eingabe verletzt eine Turnierregel.");
  }

  console.error(JSON.stringify({ message: "tournament mutation failed", error: message }));
  return new TournamentOperationError("Die Änderung konnte nicht gespeichert werden.");
}
