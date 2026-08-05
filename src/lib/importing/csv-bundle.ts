import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { z } from "zod";
import { isValidFinalScore } from "../domain/rules";

export const CSV_BUNDLE_MAX_BYTES = 7 * 1024 * 1024;
const FORMAT_VERSION = "1";

const tournamentSchema = z.object({
  format_version: z.literal(FORMAT_VERSION),
  external_id: z.string().min(1),
  name: z.string().min(1).max(200),
  quarter: z.string().regex(/^\d{4}-Q[1-4]$/),
  started_at: z.iso.datetime({ offset: true }),
  ended_at: z.iso.datetime({ offset: true }),
});
const playerSchema = z.object({
  external_id: z.string().min(1),
  display_name: z.string().min(1).max(200),
  active: z.enum(["0", "1"]),
});
const matchSchema = z.object({
  external_id: z.string().min(1),
  match_number: z.coerce.number().int().positive(),
  team_a_player_1_external_id: z.string().min(1),
  team_a_player_2_external_id: z.string().min(1),
  team_b_player_1_external_id: z.string().min(1),
  team_b_player_2_external_id: z.string().min(1),
  score_a: z.coerce.number().int().nonnegative(),
  score_b: z.coerce.number().int().nonnegative(),
  completed_at: z.iso.datetime({ offset: true }),
}).refine((row) => isValidFinalScore(row.score_a, row.score_b), "Ungültiges Endergebnis");

export type CsvBundle = {
  tournament: {
    externalId: string;
    name: string;
    quarter: string;
    startedAt: string;
    endedAt: string;
  };
  players: { externalId: string; displayName: string; active: boolean }[];
  matches: {
    externalId: string;
    matchNumber: number;
    teamA: [string, string];
    teamB: [string, string];
    scoreA: number;
    scoreB: number;
    completedAt: string;
  }[];
};

export class CsvBundleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvBundleError";
  }
}

export function createCsvZip(bundle: CsvBundle): Uint8Array {
  validateBundle(bundle);
  const tournamentRows = [{
    format_version: FORMAT_VERSION,
    external_id: bundle.tournament.externalId,
    name: bundle.tournament.name,
    quarter: bundle.tournament.quarter,
    started_at: bundle.tournament.startedAt,
    ended_at: bundle.tournament.endedAt,
  }];
  const playerRows = bundle.players.map((player) => ({
    external_id: player.externalId,
    display_name: player.displayName,
    active: player.active ? "1" : "0",
  }));
  const matchRows = bundle.matches.map((match) => ({
    external_id: match.externalId,
    match_number: String(match.matchNumber),
    team_a_player_1_external_id: match.teamA[0],
    team_a_player_2_external_id: match.teamA[1],
    team_b_player_1_external_id: match.teamB[0],
    team_b_player_2_external_id: match.teamB[1],
    score_a: String(match.scoreA),
    score_b: String(match.scoreB),
    completed_at: match.completedAt,
  }));
  const zip = zipSync({
    "tournament.csv": strToU8(writeCsv(tournamentRows)),
    "players.csv": strToU8(writeCsv(playerRows)),
    "matches.csv": strToU8(writeCsv(matchRows)),
  }, { level: 6 });
  if (zip.byteLength > CSV_BUNDLE_MAX_BYTES) throw new CsvBundleError("Das CSV-ZIP ist größer als 7 MB.");
  return zip;
}

export function parseCsvZip(bytes: Uint8Array): CsvBundle {
  if (bytes.byteLength === 0 || bytes.byteLength > CSV_BUNDLE_MAX_BYTES) throw new CsvBundleError("Das CSV-ZIP ist leer oder größer als 7 MB.");
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); }
  catch { throw new CsvBundleError("Die Datei ist kein gültiges ZIP-Archiv."); }
  const required = ["tournament.csv", "players.csv", "matches.csv"];
  if (Object.keys(files).some((name) => !required.includes(name)) || required.some((name) => !files[name])) {
    throw new CsvBundleError("Das ZIP muss genau tournament.csv, players.csv und matches.csv enthalten.");
  }
  const tournamentRows = parseCsv(strFromU8(files["tournament.csv"]));
  const playerRows = parseCsv(strFromU8(files["players.csv"]));
  const matchRows = parseCsv(strFromU8(files["matches.csv"]));
  if (tournamentRows.length !== 1) throw new CsvBundleError("tournament.csv muss genau eine Datenzeile enthalten.");
  try {
    const tournament = tournamentSchema.parse(tournamentRows[0]);
    const players = playerRows.map((row) => playerSchema.parse(row));
    const matches = matchRows.map((row) => matchSchema.parse(row));
    const playerIds = new Set(players.map((player) => player.external_id));
    assertUnique(players.map((player) => player.external_id), "Spieler-ID");
    assertUnique(matches.map((match) => match.external_id), "Spiel-ID");
    assertUnique(matches.map((match) => String(match.match_number)), "Spielnummer");
    for (const match of matches) {
      const participants = [match.team_a_player_1_external_id, match.team_a_player_2_external_id, match.team_b_player_1_external_id, match.team_b_player_2_external_id];
      if (new Set(participants).size !== 4 || participants.some((id) => !playerIds.has(id))) {
        throw new CsvBundleError(`Spiel ${match.match_number} verweist nicht auf vier verschiedene vorhandene Spieler.`);
      }
    }
    return {
      tournament: { externalId: tournament.external_id, name: tournament.name, quarter: tournament.quarter, startedAt: tournament.started_at, endedAt: tournament.ended_at },
      players: players.map((player) => ({ externalId: player.external_id, displayName: player.display_name, active: player.active === "1" })),
      matches: matches.sort((a, b) => a.match_number - b.match_number).map((match) => ({
        externalId: match.external_id, matchNumber: match.match_number,
        teamA: [match.team_a_player_1_external_id, match.team_a_player_2_external_id],
        teamB: [match.team_b_player_1_external_id, match.team_b_player_2_external_id],
        scoreA: match.score_a, scoreB: match.score_b, completedAt: match.completed_at,
      })),
    };
  } catch (error) {
    if (error instanceof CsvBundleError) throw error;
    throw new CsvBundleError("Mindestens eine CSV-Datei enthält ungültige oder unvollständige Daten.");
  }
}

function validateBundle(bundle: CsvBundle): void {
  const roundTrip = {
    format_version: FORMAT_VERSION, external_id: bundle.tournament.externalId, name: bundle.tournament.name,
    quarter: bundle.tournament.quarter, started_at: bundle.tournament.startedAt, ended_at: bundle.tournament.endedAt,
  };
  tournamentSchema.parse(roundTrip);
  if (bundle.players.length === 0) throw new CsvBundleError("Das Turnier enthält keine Spieler.");
  if (bundle.matches.length === 0) throw new CsvBundleError("Das Turnier enthält keine abgeschlossenen Spiele.");
}

function writeCsv(rows: Record<string, string>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  return `\uFEFF${[headers, ...rows.map((row) => headers.map((header) => row[header] ?? ""))].map((row) => row.map(escapeCsv).join(",")).join("\r\n")}\r\n`;
}

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function parseCsv(raw: string): Record<string, string>[] {
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"' && field === "") quoted = true;
    else if (character === ",") { row.push(field); field = ""; }
    else if (character === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += character;
  }
  if (quoted) throw new CsvBundleError("Eine CSV-Datei enthält ein nicht geschlossenes Anführungszeichen.");
  if (field || row.length) { row.push(field); rows.push(row); }
  const nonEmpty = rows.filter((entry) => entry.some((value) => value !== ""));
  if (nonEmpty.length === 0) return [];
  const headers = nonEmpty[0];
  if (new Set(headers).size !== headers.length || headers.some((header) => !header)) throw new CsvBundleError("Eine CSV-Datei enthält ungültige Spaltennamen.");
  return nonEmpty.slice(1).map((values) => {
    if (values.length !== headers.length) throw new CsvBundleError("Eine CSV-Zeile hat nicht die erwartete Spaltenzahl.");
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  });
}

function assertUnique(values: string[], label: string): void {
  if (new Set(values).size !== values.length) throw new CsvBundleError(`Das CSV-ZIP enthält eine doppelte ${label}.`);
}
