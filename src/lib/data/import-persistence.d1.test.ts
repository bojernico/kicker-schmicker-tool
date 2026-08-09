import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: vi.fn() }));

import { confirmCsvImport, CsvImportOverwriteConfirmationError } from "./csv-import";
import { loadCsvExport } from "./csv-export";
import { confirmKickertoolImport, ImportOperationError, ImportOverwriteConfirmationError } from "./import-operations";
import { createCsvZip } from "../importing/csv-bundle";
import {
  activateTournament,
  completeTournament,
  generatePendingMatch,
  recordFinalScore,
} from "./tournament-operations";

const nativeTournamentId = "40000000-0000-4000-8000-000000000001";
const nativeMatchId = "50000000-0000-4000-8000-000000000001";
const nativePlayerIds = [
  "60000000-0000-4000-8000-000000000001",
  "60000000-0000-4000-8000-000000000002",
  "60000000-0000-4000-8000-000000000003",
  "60000000-0000-4000-8000-000000000004",
];

describe("D1 import persistence", () => {
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM import_runs"),
      env.DB.prepare("DELETE FROM player_aliases"),
      env.DB.prepare("DELETE FROM matches"),
      env.DB.prepare("DELETE FROM tournament_players"),
      env.DB.prepare("DELETE FROM tournaments"),
      env.DB.prepare("DELETE FROM players"),
    ]);
  });

  it("reports invalid records and re-imports a Kickertool archive without duplicates", async () => {
    const rawJson = kickertoolJson();
    const input = {
      rawJson,
      quarter: "2026-Q3",
      mappings: Object.fromEntries(["p1", "p2", "p3", "p4"].map((id) => [id, `new:${id}`])),
    };

    await expect(confirmKickertoolImport(env.DB, input)).resolves.toEqual({
      newMatches: 1,
      changedMatches: 0,
      removedMatches: 0,
      unchangedMatches: 0,
      skippedMatches: 1,
      invalidMatches: 1,
      newPlayers: 4,
      removedLocalMatches: 0,
    });
    await expect(confirmKickertoolImport(env.DB, input)).resolves.toEqual({
      newMatches: 0,
      changedMatches: 0,
      removedMatches: 0,
      unchangedMatches: 1,
      skippedMatches: 1,
      invalidMatches: 1,
      newPlayers: 0,
      removedLocalMatches: 0,
    });

    expect(await tableCount("players")).toBe(4);
    expect(await tableCount("tournaments", "source = 'kickertool'")).toBe(1);
    expect(await tableCount("matches")).toBe(1);
    expect(await tableCount("player_aliases", "source = 'kickertool'")).toBe(4);
    expect(await tableCount("import_runs", "source = 'kickertool'")).toBe(1);
    expect(await tableCount("tournament_players", "active = 1")).toBe(4);
  });

  it("continues an activated Kickertool import with the next match number", async () => {
    const rawJson = kickertoolJson();
    await confirmKickertoolImport(env.DB, {
      rawJson,
      quarter: "2026-Q3",
      mappings: Object.fromEntries(["p1", "p2", "p3", "p4"].map((id) => [id, `new:${id}`])),
    });
    const tournamentId = await env.DB.prepare("SELECT id FROM tournaments WHERE source = 'kickertool'").first<string>("id");
    expect(tournamentId).not.toBeNull();

    await activateTournament(env.DB, tournamentId!);
    await expect(generatePendingMatch(env.DB)).resolves.toBe("Spiel #2 wurde erzeugt.");
    await expect(recordFinalScore(env.DB, 5, 4)).resolves.toBe("Spiel #2 wurde abgeschlossen.");
    await expect(completeTournament(env.DB, tournamentId!)).resolves.toBe("Turnier wurde abgeschlossen.");

    expect(await env.DB.prepare("SELECT source FROM tournaments WHERE id = ?1").bind(tournamentId).first<string>("source")).toBe("kickertool");
    expect(await env.DB.prepare("SELECT status FROM tournaments WHERE id = ?1").bind(tournamentId).first<string>("status")).toBe("completed");
    expect(await tableCount("matches", `tournament_id = '${tournamentId}'`)).toBe(2);
  });

  it("rejects mapping two imported players to the same stored player without changing the archive", async () => {
    const rawJson = kickertoolJson();
    const initialInput = {
      rawJson,
      quarter: "2026-Q3",
      mappings: Object.fromEntries(["p1", "p2", "p3", "p4"].map((id) => [id, `new:${id}`])),
    };
    await confirmKickertoolImport(env.DB, initialInput);
    const storedIds = await env.DB.prepare("SELECT id FROM players ORDER BY normalized_name").all<{ id: string }>();
    const [first, , third, fourth] = storedIds.results;

    await expect(confirmKickertoolImport(env.DB, {
      rawJson,
      quarter: "2026-Q3",
      mappings: { p1: first.id, p2: first.id, p3: third.id, p4: fourth.id },
    })).rejects.toEqual(new ImportOperationError("Mehrere importierte Spieler sind demselben Spieler zugeordnet."));

    expect(await tableCount("tournaments", "source = 'kickertool'")).toBe(1);
    expect(await tableCount("matches")).toBe(1);
    expect(await tableCount("import_runs", "source = 'kickertool'")).toBe(1);
  });

  it("round-trips a completed tournament through CSV ZIP and updates the same archive on repeat", async () => {
    await seedCompletedNativeTournament();
    const original = await loadCsvExport(env.DB, nativeTournamentId);
    const zipBase64 = bytesToBase64(createCsvZip(original));
    const mappings = Object.fromEntries(nativePlayerIds.map((id) => [id, id]));

    await expect(confirmCsvImport(env.DB, { zipBase64, mappings })).resolves.toEqual({
      players: 4,
      newPlayers: 0,
      matches: 1,
      updatedArchive: false,
      removedLocalMatches: 0,
    });
    const importedTournamentId = await env.DB.prepare(`
      SELECT id FROM tournaments WHERE source = 'csv' AND external_id = ?
    `).bind(nativeTournamentId).first<string>("id");
    expect(importedTournamentId).not.toBeNull();
    await expect(loadCsvExport(env.DB, importedTournamentId!)).resolves.toEqual(original);

    await expect(confirmCsvImport(env.DB, { zipBase64, mappings })).resolves.toEqual({
      players: 4,
      newPlayers: 0,
      matches: 1,
      updatedArchive: true,
      removedLocalMatches: 0,
    });
    expect(await tableCount("tournaments", "source = 'csv'")).toBe(1);
    expect(await tableCount("matches", `tournament_id = '${importedTournamentId}'`)).toBe(1);
    expect(await tableCount("import_runs", "source = 'csv'")).toBe(1);
    await expect(activateTournament(env.DB, importedTournamentId!)).resolves.toBe("Turnier wurde als aktives Turnier geöffnet.");
    expect(await env.DB.prepare("SELECT source FROM tournaments WHERE id = ?1").bind(importedTournamentId).first<string>("source")).toBe("csv");
  });

  it("blocks active re-imports and requires confirmation before deleting local Kickertool matches", async () => {
    const rawJson = kickertoolJson();
    const input = {
      rawJson,
      quarter: "2026-Q3",
      mappings: Object.fromEntries(["p1", "p2", "p3", "p4"].map((id) => [id, `new:${id}`])),
    };
    await confirmKickertoolImport(env.DB, input);
    const tournamentId = await env.DB.prepare("SELECT id FROM tournaments WHERE source = 'kickertool'").first<string>("id");
    expect(tournamentId).not.toBeNull();

    await env.DB.prepare("UPDATE tournaments SET status = 'active', ended_at = NULL WHERE id = ?1").bind(tournamentId).run();
    await expect(confirmKickertoolImport(env.DB, input)).rejects.toEqual(
      new ImportOperationError("Ein aktives Turnier kann nicht erneut importiert werden. Schließe es zuerst ab."),
    );

    await env.DB.prepare("UPDATE tournaments SET status = 'completed', ended_at = ?1 WHERE id = ?2")
      .bind("2026-08-09T10:00:00.000Z", tournamentId).run();
    await insertLocalMatch(tournamentId!, 2);
    await expect(confirmKickertoolImport(env.DB, input)).rejects.toEqual(new ImportOverwriteConfirmationError(1));
    expect(await tableCount("matches", `tournament_id = '${tournamentId}'`)).toBe(2);

    await expect(confirmKickertoolImport(env.DB, { ...input, allowLocalMatchOverwrite: true })).resolves.toMatchObject({
      removedLocalMatches: 1,
    });
    expect(await tableCount("matches", `tournament_id = '${tournamentId}'`)).toBe(1);
  });

  it("requires confirmation before a CSV re-import deletes local matches", async () => {
    await seedCompletedNativeTournament();
    const original = await loadCsvExport(env.DB, nativeTournamentId);
    const zipBase64 = bytesToBase64(createCsvZip(original));
    const mappings = Object.fromEntries(nativePlayerIds.map((id) => [id, id]));
    await confirmCsvImport(env.DB, { zipBase64, mappings });
    const tournamentId = await env.DB.prepare("SELECT id FROM tournaments WHERE source = 'csv'").first<string>("id");
    expect(tournamentId).not.toBeNull();
    await insertLocalMatch(tournamentId!, 2);

    await expect(confirmCsvImport(env.DB, { zipBase64, mappings })).rejects.toEqual(new CsvImportOverwriteConfirmationError(1));
    expect(await tableCount("matches", `tournament_id = '${tournamentId}'`)).toBe(2);

    await expect(confirmCsvImport(env.DB, { zipBase64, mappings, allowLocalMatchOverwrite: true })).resolves.toMatchObject({
      removedLocalMatches: 1,
    });
    expect(await tableCount("matches", `tournament_id = '${tournamentId}'`)).toBe(1);
  });
});

function kickertoolJson(): string {
  return JSON.stringify({
    _id: "kickertool-q3",
    type: "Tournament",
    name: "Kickertool Q3",
    created: "2026-07-01T08:00:00.000Z",
    players: [
      { _id: "p1", _name: "Anna" },
      { _id: "p2", _name: "Berta" },
      { _id: "p3", _name: "Carla" },
      { _id: "p4", _name: "Dora" },
    ],
    teams: [
      { _id: "a", players: [{ _id: "p1" }, { _id: "p2" }] },
      { _id: "b", players: [{ _id: "p3" }, { _id: "p4" }] },
    ],
    rounds: [{
      name: "1",
      plays: [
        {
          _id: "valid", valid: true, team1: { _id: "a" }, team2: { _id: "b" }, timeEnd: 1783168200000,
          disciplines: [{ sets: [{ team1: 5, team2: 3 }] }],
        },
        { _id: "skipped", valid: true, skipped: true },
        {
          _id: "invalid", valid: true, team1: { _id: "a" }, team2: { _id: "b" }, timeEnd: 1783168200000,
          disciplines: [{ sets: [{ team1: 7, team2: 3 }] }],
        },
      ],
    }],
  });
}

async function seedCompletedNativeTournament(): Promise<void> {
  const startedAt = "2026-07-01T08:00:00.000Z";
  const endedAt = "2026-07-03T18:00:00.000Z";
  const statements = [
    env.DB.prepare(`
      INSERT INTO tournaments (id, name, quarter, source, status, started_at, ended_at)
      VALUES (?, 'Sommerfinale', '2026-Q3', 'native', 'completed', ?, ?)
    `).bind(nativeTournamentId, startedAt, endedAt),
  ];
  const names = ["Anna", "Berta", "Carla", "Dora"];
  for (const [index, id] of nativePlayerIds.entries()) {
    statements.push(env.DB.prepare(`
      INSERT INTO players (id, display_name, normalized_name, created_at) VALUES (?, ?, ?, ?)
    `).bind(id, names[index], names[index].toLocaleLowerCase("de"), startedAt));
    statements.push(env.DB.prepare(`
      INSERT INTO tournament_players (tournament_id, player_id, active, joined_at) VALUES (?, ?, ?, ?)
    `).bind(nativeTournamentId, id, index === 2 ? 0 : 1, startedAt));
  }
  statements.push(env.DB.prepare(`
    INSERT INTO matches (
      id, tournament_id, match_number, team_a_player_1_id, team_a_player_2_id,
      team_b_player_1_id, team_b_player_2_id, status, score_a, score_b, created_at, completed_at
    ) VALUES (?, ?, 1, ?, ?, ?, ?, 'completed', 5, 3, ?, ?)
  `).bind(nativeMatchId, nativeTournamentId, ...nativePlayerIds, endedAt, endedAt));
  await env.DB.batch(statements);
}

async function insertLocalMatch(tournamentId: string, number: number): Promise<void> {
  const participants = await env.DB.prepare(`
    SELECT player_id
    FROM tournament_players
    WHERE tournament_id = ?1
    ORDER BY player_id
    LIMIT 4
  `).bind(tournamentId).all<{ player_id: string }>();
  const playerIds = participants.results.map((participant) => participant.player_id);
  if (playerIds.length !== 4) throw new Error("Testturnier benötigt vier Teilnehmer.");
  await env.DB.prepare(`
    INSERT INTO matches (
      id, tournament_id, match_number, team_a_player_1_id, team_a_player_2_id,
      team_b_player_1_id, team_b_player_2_id, status, score_a, score_b, created_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', 5, 2, ?, ?)
  `).bind(
    crypto.randomUUID(), tournamentId, number, ...playerIds,
    "2026-08-08T18:00:00.000Z", "2026-08-08T18:00:00.000Z",
  ).run();
}

async function tableCount(table: string, where?: string): Promise<number> {
  const sql = `SELECT count(*) AS count FROM ${table}${where ? ` WHERE ${where}` : ""}`;
  return (await env.DB.prepare(sql).first<number>("count")) ?? 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}
