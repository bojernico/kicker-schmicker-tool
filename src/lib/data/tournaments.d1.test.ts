import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: vi.fn() }));

import { db } from "@/lib/db/client";
import { getPlayerPoolReadModel } from "./tournaments";

const playerIds = [
  "70000000-0000-4000-8000-000000000001",
  "70000000-0000-4000-8000-000000000002",
  "70000000-0000-4000-8000-000000000003",
  "70000000-0000-4000-8000-000000000004",
  "70000000-0000-4000-8000-000000000005",
];

describe("player pool read model", () => {
  beforeEach(async () => {
    vi.mocked(db).mockResolvedValue(env.DB);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM import_runs"),
      env.DB.prepare("DELETE FROM player_aliases"),
      env.DB.prepare("DELETE FROM matches"),
      env.DB.prepare("DELETE FROM tournament_players"),
      env.DB.prepare("DELETE FROM tournaments"),
      env.DB.prepare("DELETE FROM players"),
    ]);
  });

  it("aggregates completed matches from all tournaments even when none is active", async () => {
    const now = "2026-08-09T10:00:00.000Z";
    const statements: D1PreparedStatement[] = [];
    for (const [index, id] of playerIds.entries()) {
      statements.push(env.DB.prepare(`
        INSERT INTO players (id, display_name, normalized_name, created_at)
        VALUES (?1, ?2, ?3, ?4)
      `).bind(id, `Spieler ${index + 1}`, `spieler ${index + 1}`, now));
    }
    statements.push(
      env.DB.prepare(`
        INSERT INTO tournaments (id, name, quarter, source, status, started_at, ended_at)
        VALUES ('80000000-0000-4000-8000-000000000001', 'Nativ', '2026-Q1', 'native', 'completed', ?1, ?1)
      `).bind(now),
      env.DB.prepare(`
        INSERT INTO tournaments (id, name, quarter, source, status, started_at, ended_at)
        VALUES ('80000000-0000-4000-8000-000000000002', 'Import', '2026-Q2', 'kickertool', 'imported', ?1, ?1)
      `).bind(now),
      completedMatch("90000000-0000-4000-8000-000000000001", "80000000-0000-4000-8000-000000000001", 1, 5, 2, now),
      completedMatch("90000000-0000-4000-8000-000000000002", "80000000-0000-4000-8000-000000000002", 1, 3, 5, now),
    );
    await env.DB.batch(statements);

    const model = await getPlayerPoolReadModel();
    const stats = new Map(model.statistics.map((entry) => [entry.playerId, entry]));

    expect(model.activeTournament).toBeNull();
    expect(stats.get(playerIds[0])).toMatchObject({ games: 2, wins: 1, losses: 1, winRate: 0.5 });
    expect(stats.get(playerIds[4])).toMatchObject({ games: 0, wins: 0, losses: 0, winRate: 0.5 });
  });
});

function completedMatch(
  id: string,
  tournamentId: string,
  number: number,
  scoreA: number,
  scoreB: number,
  completedAt: string,
): D1PreparedStatement {
  return env.DB.prepare(`
    INSERT INTO matches (
      id, tournament_id, match_number,
      team_a_player_1_id, team_a_player_2_id, team_b_player_1_id, team_b_player_2_id,
      status, score_a, score_b, created_at, completed_at
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'completed', ?8, ?9, ?10, ?10)
  `).bind(id, tournamentId, number, ...playerIds.slice(0, 4), scoreA, scoreB, completedAt);
}
