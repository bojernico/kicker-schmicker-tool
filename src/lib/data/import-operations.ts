import "server-only";

import { z } from "zod";
import { normalizePlayerName } from "../domain/player-names";
import { parseKickertoolJson, type KickertoolImport, type KickertoolImportedMatch } from "../importing/kickertool";

const MAX_JSON_LENGTH = 10 * 1024 * 1024;
const inputSchema = z.object({
  rawJson: z.string().min(2).max(MAX_JSON_LENGTH),
  quarter: z.string().regex(/^\d{4}-Q[1-4]$/),
  mappings: z.record(z.string().min(1), z.string().min(1)),
  allowLocalMatchOverwrite: z.boolean().optional(),
});

export type ImportConfirmationInput = z.infer<typeof inputSchema>;
export type ImportChangeReport = {
  newMatches: number;
  changedMatches: number;
  removedMatches: number;
  unchangedMatches: number;
  skippedMatches: number;
  invalidMatches: number;
  newPlayers: number;
  removedLocalMatches: number;
};

export type ImportPreviewResult = {
  report: ImportChangeReport;
  tournamentId: string | null;
};

type PlayerRow = { id: string; normalized_name: string };
type AliasRow = { external_player_id: string; player_id: string };
type TournamentRow = { id: string; status: "active" | "completed" | "imported" };
export type ImportedMatchRow = {
  id: string;
  external_id: string;
  match_number: number;
  team_a_player_1_id: string;
  team_a_player_2_id: string;
  team_b_player_1_id: string;
  team_b_player_2_id: string;
  score_a: number;
  score_b: number;
  completed_at: string;
};

type ImportPlan = {
  parsed: KickertoolImport;
  tournamentId: string;
  existingTournament: boolean;
  playerIds: Map<string, string>;
  newPlayers: { id: string; name: string; normalizedName: string }[];
  existingMatches: ImportedMatchRow[];
  report: ImportChangeReport;
};

export class ImportOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportOperationError";
  }
}

export class ImportOverwriteConfirmationError extends ImportOperationError {
  constructor(public readonly localMatches: number) {
    super(`${localMatches} lokal ergänzte Spiele werden beim Re-Import gelöscht. Bestätige das Überschreiben ausdrücklich.`);
    this.name = "ImportOverwriteConfirmationError";
  }
}

export async function previewKickertoolImport(database: D1Database, rawInput: ImportConfirmationInput): Promise<ImportPreviewResult> {
  const plan = await buildImportPlan(database, rawInput);
  return { report: plan.report, tournamentId: plan.existingTournament ? plan.tournamentId : null };
}

export async function confirmKickertoolImport(database: D1Database, rawInput: ImportConfirmationInput): Promise<ImportChangeReport> {
  const input = inputSchema.parse(rawInput);
  const plan = await buildImportPlan(database, input);
  if (plan.report.removedLocalMatches > 0 && !input.allowLocalMatchOverwrite) {
    throw new ImportOverwriteConfirmationError(plan.report.removedLocalMatches);
  }
  const now = new Date().toISOString();
  const completedTimes = plan.parsed.matches.map((match) => match.completedAt).sort();
  const startedAt = plan.parsed.createdAt ?? completedTimes[0] ?? now;
  const endedAt = completedTimes.at(-1) ?? plan.parsed.createdAt ?? now;
  const existingMatchIds = new Map(plan.existingMatches.map((match) => [match.external_id, match.id]));
  const participantIds = [...new Set(plan.playerIds.values())];
  const participantActive = new Map(plan.parsed.players.map((player) => [
    requiredPlayerId(plan, player.externalId),
    !player.inactive,
  ]));
  const statements: D1PreparedStatement[] = [];

  for (const player of plan.newPlayers) {
    statements.push(database.prepare(`
      INSERT INTO players (id, display_name, normalized_name, created_at)
      VALUES (?1, ?2, ?3, ?4)
    `).bind(player.id, player.name, player.normalizedName, now));
  }

  if (plan.existingTournament) {
    statements.push(database.prepare(`
      UPDATE tournaments
      SET name = ?1, quarter = ?2, status = 'imported', started_at = ?3, ended_at = ?4
      WHERE id = ?5 AND source = 'kickertool'
    `).bind(plan.parsed.name, input.quarter, startedAt, endedAt, plan.tournamentId));
  } else {
    statements.push(database.prepare(`
      INSERT INTO tournaments (id, name, quarter, source, status, started_at, ended_at, external_id, created_at)
      VALUES (?1, ?2, ?3, 'kickertool', 'imported', ?4, ?5, ?6, ?7)
    `).bind(plan.tournamentId, plan.parsed.name, input.quarter, startedAt, endedAt, plan.parsed.externalId, now));
  }

  for (const player of plan.parsed.players) {
    statements.push(database.prepare(`
      INSERT INTO player_aliases (id, source, external_player_id, normalized_name, player_id, created_at)
      VALUES (?1, 'kickertool', ?2, ?3, ?4, ?5)
      ON CONFLICT(source, external_player_id) DO UPDATE SET
        normalized_name = excluded.normalized_name,
        player_id = excluded.player_id
    `).bind(crypto.randomUUID(), player.externalId, player.normalizedName, requiredPlayerId(plan, player.externalId), now));
  }

  statements.push(database.prepare("DELETE FROM matches WHERE tournament_id = ?1").bind(plan.tournamentId));
  statements.push(database.prepare("DELETE FROM tournament_players WHERE tournament_id = ?1").bind(plan.tournamentId));
  for (const playerId of participantIds) {
    statements.push(database.prepare(`
      INSERT INTO tournament_players (tournament_id, player_id, active, joined_at)
      VALUES (?1, ?2, ?3, ?4)
    `).bind(plan.tournamentId, playerId, participantActive.get(playerId) ? 1 : 0, now));
  }
  for (const [index, match] of plan.parsed.matches.entries()) {
    const mapped = mapMatch(match, plan.playerIds);
    statements.push(database.prepare(`
      INSERT INTO matches (
        id, tournament_id, match_number,
        team_a_player_1_id, team_a_player_2_id, team_b_player_1_id, team_b_player_2_id,
        status, score_a, score_b, created_at, completed_at, external_id
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'completed', ?8, ?9, ?10, ?10, ?11)
    `).bind(
      existingMatchIds.get(match.externalId) ?? crypto.randomUUID(), plan.tournamentId, index + 1,
      mapped.teamA[0], mapped.teamA[1], mapped.teamB[0], mapped.teamB[1],
      match.scoreA, match.scoreB, match.completedAt, match.externalId,
    ));
  }

  const fingerprint = await sha256(input.rawJson);
  statements.push(database.prepare(`
    INSERT INTO import_runs (id, tournament_id, source, file_fingerprint, report, created_at)
    VALUES (?1, ?2, 'kickertool', ?3, ?4, ?5)
    ON CONFLICT(source, file_fingerprint) DO UPDATE SET
      tournament_id = excluded.tournament_id,
      report = excluded.report,
      created_at = excluded.created_at
  `).bind(crypto.randomUUID(), plan.tournamentId, fingerprint, JSON.stringify(plan.report), now));

  await database.batch(statements);
  return plan.report;
}

async function buildImportPlan(database: D1Database, rawInput: ImportConfirmationInput): Promise<ImportPlan> {
  const input = inputSchema.parse(rawInput);
  const parsed = parseKickertoolJson(input.rawJson);
  if (parsed.matches.length === 0) throw new ImportOperationError("Der Export enthält keine importierbaren Spiele.");
  if (Object.keys(input.mappings).length !== parsed.players.length || parsed.players.some((player) => !input.mappings[player.externalId])) {
    throw new ImportOperationError("Nicht alle importierten Spieler sind zugeordnet.");
  }

  const [playersResult, aliasesResult, tournament] = await Promise.all([
    database.prepare("SELECT id, normalized_name FROM players").all<PlayerRow>(),
    database.prepare("SELECT external_player_id, player_id FROM player_aliases WHERE source = 'kickertool'").all<AliasRow>(),
    database.prepare("SELECT id, status FROM tournaments WHERE source = 'kickertool' AND external_id = ?1 LIMIT 1")
      .bind(parsed.externalId).first<TournamentRow>(),
  ]);
  if (tournament?.status === "active") {
    throw new ImportOperationError("Ein aktives Turnier kann nicht erneut importiert werden. Schließe es zuerst ab.");
  }
  const playersById = new Map(playersResult.results.map((player) => [player.id, player]));
  const playersByName = new Map(playersResult.results.map((player) => [player.normalized_name, player]));
  const aliases = new Map(aliasesResult.results.map((alias) => [alias.external_player_id, alias.player_id]));
  const playerIds = new Map<string, string>();
  const newPlayers: ImportPlan["newPlayers"] = [];
  const newPlayersByName = new Map<string, string>();

  for (const imported of parsed.players) {
    const requested = input.mappings[imported.externalId];
    if (requested.startsWith("new:")) {
      const existingId = aliases.get(imported.externalId) ?? playersByName.get(imported.normalizedName)?.id;
      if (existingId) playerIds.set(imported.externalId, existingId);
      else {
        const id = newPlayersByName.get(imported.normalizedName) ?? crypto.randomUUID();
        playerIds.set(imported.externalId, id);
        if (!newPlayersByName.has(imported.normalizedName)) {
          newPlayersByName.set(imported.normalizedName, id);
          newPlayers.push({ id, name: imported.displayName, normalizedName: normalizePlayerName(imported.displayName) });
        }
      }
    } else {
      if (!playersById.has(requested)) throw new ImportOperationError(`Die Zuordnung für „${imported.displayName}“ existiert nicht mehr.`);
      playerIds.set(imported.externalId, requested);
    }
  }
  if (new Set(playerIds.values()).size !== playerIds.size) {
    throw new ImportOperationError("Mehrere importierte Spieler sind demselben Spieler zugeordnet.");
  }
  for (const match of parsed.matches) {
    const mapped = mapMatch(match, playerIds);
    if (new Set([...mapped.teamA, ...mapped.teamB]).size !== 4) {
      throw new ImportOperationError(`Spiel ${match.sourceNumber} enthält nach der Zuordnung nicht vier verschiedene Spieler.`);
    }
  }

  const tournamentId = tournament?.id ?? crypto.randomUUID();
  const existingMatches = tournament ? (await database.prepare(`
    SELECT id, external_id, match_number,
      team_a_player_1_id, team_a_player_2_id, team_b_player_1_id, team_b_player_2_id,
      score_a, score_b, completed_at
    FROM matches WHERE tournament_id = ?1 AND external_id IS NOT NULL
  `).bind(tournamentId).all<ImportedMatchRow>()).results : [];
  const removedLocalMatches = tournament
    ? (await database.prepare(`
      SELECT count(*) AS count
      FROM matches
      WHERE tournament_id = ?1 AND external_id IS NULL
    `).bind(tournamentId).first<number>("count")) ?? 0
    : 0;

  return {
    parsed, tournamentId, existingTournament: Boolean(tournament), playerIds, newPlayers, existingMatches,
    report: compareImportedMatches(parsed, playerIds, existingMatches, newPlayers.length, removedLocalMatches),
  };
}

export function compareImportedMatches(
  parsed: KickertoolImport,
  playerIds: Map<string, string>,
  existingMatches: ImportedMatchRow[],
  newPlayers: number,
  removedLocalMatches = 0,
): ImportChangeReport {
  const existingByExternalId = new Map(existingMatches.map((match) => [match.external_id, match]));
  let newMatches = 0;
  let changedMatches = 0;
  let unchangedMatches = 0;
  for (const [index, match] of parsed.matches.entries()) {
    const existing = existingByExternalId.get(match.externalId);
    if (!existing) { newMatches += 1; continue; }
    const mapped = mapMatch(match, playerIds);
    const changed = existing.match_number !== index + 1 || existing.score_a !== match.scoreA || existing.score_b !== match.scoreB
      || new Date(existing.completed_at).toISOString() !== match.completedAt
      || existing.team_a_player_1_id !== mapped.teamA[0] || existing.team_a_player_2_id !== mapped.teamA[1]
      || existing.team_b_player_1_id !== mapped.teamB[0] || existing.team_b_player_2_id !== mapped.teamB[1];
    if (changed) changedMatches += 1; else unchangedMatches += 1;
  }
  const importedIds = new Set(parsed.matches.map((match) => match.externalId));
  return {
    newMatches, changedMatches,
    removedMatches: existingMatches.filter((match) => !importedIds.has(match.external_id)).length,
    unchangedMatches,
    skippedMatches: parsed.issues.filter((issue) => issue.kind === "skipped").length,
    invalidMatches: parsed.issues.filter((issue) => issue.kind === "invalid").length,
    newPlayers,
    removedLocalMatches,
  };
}

function mapMatch(match: KickertoolImportedMatch, playerIds: Map<string, string>) {
  return {
    teamA: match.teamA.map((id) => requiredMappedId(playerIds, id)) as [string, string],
    teamB: match.teamB.map((id) => requiredMappedId(playerIds, id)) as [string, string],
  };
}

function requiredMappedId(playerIds: Map<string, string>, externalId: string): string {
  const id = playerIds.get(externalId);
  if (!id) throw new ImportOperationError("Ein Spiel verweist auf einen nicht zugeordneten Spieler.");
  return id;
}

function requiredPlayerId(plan: ImportPlan, externalId: string): string {
  return requiredMappedId(plan.playerIds, externalId);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
