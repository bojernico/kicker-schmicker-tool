import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./tournaments", () => ({
  loadActiveTournament: vi.fn(),
  loadTournamentMatches: vi.fn(),
  loadTournamentParticipants: vi.fn(),
}));

import {
  activateTournament,
  completeTournament,
  createQuarterlyTournament,
  generatePendingMatch,
  recordFinalScore,
  TournamentOperationError,
} from "./tournament-operations";
import {
  loadActiveTournament,
  loadTournamentMatches,
  loadTournamentParticipants,
} from "./tournaments";

const tournamentId = "10000000-0000-4000-8000-000000000001";
const playerIds = [
  "20000000-0000-4000-8000-000000000001",
  "20000000-0000-4000-8000-000000000002",
  "20000000-0000-4000-8000-000000000003",
  "20000000-0000-4000-8000-000000000004",
];

describe("D1 transactional invariants", () => {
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

  it("allows only one active tournament under concurrent creation", async () => {
    const results = await Promise.allSettled([
      createQuarterlyTournament(env.DB, { name: "Q3 Eins", quarter: "2026-Q3" }),
      createQuarterlyTournament(env.DB, { name: "Q3 Zwei", quarter: "2026-Q3" }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: new TournamentOperationError("Es gibt bereits ein aktives Turnier."),
    });
    expect(await count("tournaments", "status = 'active'")).toBe(1);
  });

  it("activates an imported tournament but never displaces an existing active tournament", async () => {
    const importedId = "10000000-0000-4000-8000-000000000099";
    await env.DB.prepare(`
      INSERT INTO tournaments (id, name, quarter, source, status, started_at, ended_at)
      VALUES (?, 'Import', '2026-Q2', 'kickertool', 'imported', ?, ?)
    `).bind(importedId, "2026-04-01T08:00:00.000Z", "2026-06-30T18:00:00.000Z").run();

    await expect(activateTournament(env.DB, importedId)).resolves.toBe("Turnier wurde als aktives Turnier geöffnet.");
    expect(await tournamentStatus(importedId)).toBe("active");

    await env.DB.prepare("UPDATE tournaments SET status = 'completed', ended_at = ?1 WHERE id = ?2")
      .bind("2026-08-09T10:00:00.000Z", importedId).run();
    await seedActiveTournament();
    await expect(activateTournament(env.DB, importedId)).rejects.toEqual(
      new TournamentOperationError("Es gibt bereits ein aktives Turnier."),
    );
    expect(await tournamentStatus(importedId)).toBe("completed");
  });

  it("creates at most one pending match and locks tournament completion", async () => {
    await seedActiveTournament();
    vi.mocked(loadActiveTournament).mockResolvedValue({ id: tournamentId } as Awaited<ReturnType<typeof loadActiveTournament>>);
    vi.mocked(loadTournamentParticipants).mockResolvedValue(playerIds.map((id, index) => ({
      id,
      name: `Spieler ${index + 1}`,
      active: true,
    })));
    vi.mocked(loadTournamentMatches).mockResolvedValue({ completed: [], pending: null });

    const generated = await Promise.allSettled([
      generatePendingMatch(env.DB),
      generatePendingMatch(env.DB),
    ]);

    expect(generated.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(generated.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await count("matches", "status = 'pending'")).toBe(1);

    await expect(completeTournament(env.DB, tournamentId)).rejects.toEqual(
      new TournamentOperationError("Das offene Spiel muss zuerst abgeschlossen oder gelöscht werden."),
    );
    expect(await tournamentStatus(tournamentId)).toBe("active");

    await recordFinalScore(env.DB, 5, 3);
    await completeTournament(env.DB, tournamentId);
    expect(await tournamentStatus(tournamentId)).toBe("completed");
  });

  it("rolls back every statement when a D1 batch violates a constraint", async () => {
    const firstId = "30000000-0000-4000-8000-000000000001";
    const secondId = "30000000-0000-4000-8000-000000000002";

    await expect(env.DB.batch([
      env.DB.prepare(`
        INSERT INTO players (id, display_name, normalized_name)
        VALUES (?, 'Anna', 'anna')
      `).bind(firstId),
      env.DB.prepare(`
        INSERT INTO players (id, display_name, normalized_name)
        VALUES (?, 'ANNA', 'anna')
      `).bind(secondId),
    ])).rejects.toThrow(/UNIQUE constraint failed/);

    expect(await count("players")).toBe(0);
  });
});

async function seedActiveTournament(): Promise<void> {
  const now = "2026-08-06T10:00:00.000Z";
  const statements = [
    env.DB.prepare(`
      INSERT INTO tournaments (id, name, quarter, source, status, started_at)
      VALUES (?, 'Q3 Test', '2026-Q3', 'native', 'active', ?)
    `).bind(tournamentId, now),
  ];

  for (const [index, playerId] of playerIds.entries()) {
    statements.push(env.DB.prepare(`
      INSERT INTO players (id, display_name, normalized_name, created_at)
      VALUES (?, ?, ?, ?)
    `).bind(playerId, `Spieler ${index + 1}`, `spieler ${index + 1}`, now));
    statements.push(env.DB.prepare(`
      INSERT INTO tournament_players (tournament_id, player_id, active, joined_at)
      VALUES (?, ?, 1, ?)
    `).bind(tournamentId, playerId, now));
  }

  await env.DB.batch(statements);
}

async function count(table: string, where?: string): Promise<number> {
  const query = `SELECT count(*) AS count FROM ${table}${where ? ` WHERE ${where}` : ""}`;
  return (await env.DB.prepare(query).first<number>("count")) ?? 0;
}

async function tournamentStatus(id: string): Promise<string | null> {
  return env.DB.prepare("SELECT status FROM tournaments WHERE id = ?").bind(id).first<string>("status");
}
