import "server-only";

import { z } from "zod";
import { normalizePlayerName } from "../domain/player-names";
import { CSV_BUNDLE_MAX_BYTES, parseCsvZip } from "../importing/csv-bundle";

const inputSchema = z.object({
  zipBase64: z.string().min(4).max(Math.ceil(CSV_BUNDLE_MAX_BYTES * 4 / 3) + 8),
  mappings: z.record(z.string().min(1), z.string().min(1)),
  allowLocalMatchOverwrite: z.boolean().optional(),
});
export type CsvImportInput = z.infer<typeof inputSchema>;
export type CsvImportReport = { players: number; newPlayers: number; matches: number; updatedArchive: boolean; removedLocalMatches: number };
type PlayerRow = { id: string; normalized_name: string };
type AliasRow = { external_player_id: string; player_id: string };
type TournamentRow = { id: string; status: "active" | "completed" | "imported" };
type MatchRow = { external_id: string; id: string };

export class CsvImportOperationError extends Error {
  constructor(message: string) { super(message); this.name = "CsvImportOperationError"; }
}

export class CsvImportOverwriteConfirmationError extends CsvImportOperationError {
  constructor(public readonly localMatches: number) {
    super(`${localMatches} lokal ergänzte Spiele werden beim Re-Import gelöscht. Bestätige das Überschreiben ausdrücklich.`);
    this.name = "CsvImportOverwriteConfirmationError";
  }
}

export async function confirmCsvImport(database: D1Database, rawInput: CsvImportInput): Promise<CsvImportReport> {
  const input = inputSchema.parse(rawInput);
  const bytes = decodeBase64(input.zipBase64);
  const bundle = parseCsvZip(bytes);
  if (Object.keys(input.mappings).length !== bundle.players.length || bundle.players.some((player) => !input.mappings[player.externalId])) {
    throw new CsvImportOperationError("Nicht alle CSV-Spieler sind zugeordnet.");
  }
  const [playersResult, aliasesResult, tournament] = await Promise.all([
    database.prepare("SELECT id, normalized_name FROM players").all<PlayerRow>(),
    database.prepare("SELECT external_player_id, player_id FROM player_aliases WHERE source = 'csv'").all<AliasRow>(),
    database.prepare("SELECT id, status FROM tournaments WHERE source = 'csv' AND external_id = ?1 LIMIT 1")
      .bind(bundle.tournament.externalId).first<TournamentRow>(),
  ]);
  if (tournament?.status === "active") {
    throw new CsvImportOperationError("Ein aktives Turnier kann nicht erneut importiert werden. Schließe es zuerst ab.");
  }
  const playersById = new Map(playersResult.results.map((player) => [player.id, player]));
  const playersByName = new Map(playersResult.results.map((player) => [player.normalized_name, player.id]));
  const aliases = new Map(aliasesResult.results.map((alias) => [alias.external_player_id, alias.player_id]));
  const mappedIds = new Map<string, string>();
  const newPlayers: { id: string; name: string; normalizedName: string }[] = [];
  const newByName = new Map<string, string>();
  for (const player of bundle.players) {
    const requested = input.mappings[player.externalId];
    if (requested.startsWith("new:")) {
      const normalized = normalizePlayerName(player.displayName);
      const id = aliases.get(player.externalId) ?? playersByName.get(normalized) ?? newByName.get(normalized) ?? crypto.randomUUID();
      mappedIds.set(player.externalId, id);
      if (!playersById.has(id) && !newPlayers.some((entry) => entry.id === id)) {
        newByName.set(normalized, id);
        newPlayers.push({ id, name: player.displayName, normalizedName: normalized });
      }
    } else {
      if (!playersById.has(requested)) throw new CsvImportOperationError(`Die Zuordnung für „${player.displayName}“ existiert nicht mehr.`);
      mappedIds.set(player.externalId, requested);
    }
  }
  if (new Set(mappedIds.values()).size !== mappedIds.size) throw new CsvImportOperationError("Mehrere CSV-Spieler sind demselben Spieler zugeordnet.");
  const tournamentId = tournament?.id ?? crypto.randomUUID();
  const existingMatches = tournament ? (await database.prepare("SELECT id, external_id FROM matches WHERE tournament_id = ?1 AND external_id IS NOT NULL")
    .bind(tournamentId).all<MatchRow>()).results : [];
  const removedLocalMatches = tournament
    ? (await database.prepare(`
      SELECT count(*) AS count
      FROM matches
      WHERE tournament_id = ?1 AND external_id IS NULL
    `).bind(tournamentId).first<number>("count")) ?? 0
    : 0;
  if (removedLocalMatches > 0 && !input.allowLocalMatchOverwrite) {
    throw new CsvImportOverwriteConfirmationError(removedLocalMatches);
  }
  const matchIds = new Map(existingMatches.map((match) => [match.external_id, match.id]));
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  for (const player of newPlayers) statements.push(database.prepare(`
    INSERT INTO players (id, display_name, normalized_name, created_at) VALUES (?1, ?2, ?3, ?4)
  `).bind(player.id, player.name, player.normalizedName, now));
  if (tournament) statements.push(database.prepare(`
    UPDATE tournaments SET name = ?1, quarter = ?2, status = 'imported', started_at = ?3, ended_at = ?4
    WHERE id = ?5 AND source = 'csv'
  `).bind(bundle.tournament.name, bundle.tournament.quarter, bundle.tournament.startedAt, bundle.tournament.endedAt, tournamentId));
  else statements.push(database.prepare(`
    INSERT INTO tournaments (id, name, quarter, source, status, started_at, ended_at, external_id, created_at)
    VALUES (?1, ?2, ?3, 'csv', 'imported', ?4, ?5, ?6, ?7)
  `).bind(tournamentId, bundle.tournament.name, bundle.tournament.quarter, bundle.tournament.startedAt, bundle.tournament.endedAt, bundle.tournament.externalId, now));
  for (const player of bundle.players) statements.push(database.prepare(`
    INSERT INTO player_aliases (id, source, external_player_id, normalized_name, player_id, created_at)
    VALUES (?1, 'csv', ?2, ?3, ?4, ?5)
    ON CONFLICT(source, external_player_id) DO UPDATE SET normalized_name = excluded.normalized_name, player_id = excluded.player_id
  `).bind(crypto.randomUUID(), player.externalId, normalizePlayerName(player.displayName), requiredId(mappedIds, player.externalId), now));
  statements.push(database.prepare("DELETE FROM matches WHERE tournament_id = ?1").bind(tournamentId));
  statements.push(database.prepare("DELETE FROM tournament_players WHERE tournament_id = ?1").bind(tournamentId));
  for (const player of bundle.players) statements.push(database.prepare(`
    INSERT INTO tournament_players (tournament_id, player_id, active, joined_at) VALUES (?1, ?2, ?3, ?4)
  `).bind(tournamentId, requiredId(mappedIds, player.externalId), player.active ? 1 : 0, now));
  for (const match of bundle.matches) statements.push(database.prepare(`
    INSERT INTO matches (
      id, tournament_id, match_number, team_a_player_1_id, team_a_player_2_id,
      team_b_player_1_id, team_b_player_2_id, status, score_a, score_b, created_at, completed_at, external_id
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'completed', ?8, ?9, ?10, ?10, ?11)
  `).bind(
    matchIds.get(match.externalId) ?? crypto.randomUUID(), tournamentId, match.matchNumber,
    requiredId(mappedIds, match.teamA[0]), requiredId(mappedIds, match.teamA[1]),
    requiredId(mappedIds, match.teamB[0]), requiredId(mappedIds, match.teamB[1]),
    match.scoreA, match.scoreB, match.completedAt, match.externalId,
  ));
  const fingerprint = await sha256(bytes);
  const report = { players: bundle.players.length, newPlayers: newPlayers.length, matches: bundle.matches.length, updatedArchive: Boolean(tournament), removedLocalMatches };
  statements.push(database.prepare(`
    INSERT INTO import_runs (id, tournament_id, source, file_fingerprint, report, created_at)
    VALUES (?1, ?2, 'csv', ?3, ?4, ?5)
    ON CONFLICT(source, file_fingerprint) DO UPDATE SET tournament_id = excluded.tournament_id, report = excluded.report, created_at = excluded.created_at
  `).bind(crypto.randomUUID(), tournamentId, fingerprint, JSON.stringify(report), now));
  await database.batch(statements);
  return report;
}

function decodeBase64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new CsvImportOperationError("Das CSV-ZIP ist nicht korrekt übertragen worden.");
  try { return Uint8Array.from(atob(value), (character) => character.charCodeAt(0)); }
  catch { throw new CsvImportOperationError("Das CSV-ZIP ist nicht korrekt übertragen worden."); }
}

function requiredId(ids: Map<string, string>, externalId: string): string {
  const id = ids.get(externalId);
  if (!id) throw new CsvImportOperationError("Ein CSV-Spiel verweist auf einen nicht zugeordneten Spieler.");
  return id;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const stableBytes = Uint8Array.from(bytes);
  const digest = await crypto.subtle.digest("SHA-256", stableBytes.buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
