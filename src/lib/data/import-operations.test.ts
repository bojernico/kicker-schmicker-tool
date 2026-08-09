import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { compareImportedMatches, type ImportedMatchRow } from "./import-operations";
import type { KickertoolImport } from "../importing/kickertool";

const parsed: KickertoolImport = {
  externalId: "t1",
  name: "Q3",
  createdAt: "2026-07-01T10:00:00.000Z",
  suggestedQuarter: "2026-Q3",
  players: [],
  matches: [
    { externalId: "same", sourceNumber: 1, round: "1", teamA: ["a", "b"], teamB: ["c", "d"], scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00.000Z" },
    { externalId: "changed", sourceNumber: 2, round: "2", teamA: ["a", "c"], teamB: ["b", "d"], scoreA: 5, scoreB: 2, completedAt: "2026-07-02T10:00:00.000Z" },
    { externalId: "new", sourceNumber: 3, round: "3", teamA: ["a", "d"], teamB: ["b", "c"], scoreA: 1, scoreB: 5, completedAt: "2026-07-03T10:00:00.000Z" },
  ],
  issues: [
    { externalId: "skip", sourceNumber: 4, kind: "skipped", reason: "skip" },
    { externalId: "bad", sourceNumber: 5, kind: "invalid", reason: "bad" },
  ],
};

function row(externalId: string, number: number, scoreB = 3): ImportedMatchRow {
  return {
    id: `db-${externalId}`, external_id: externalId, match_number: number,
    team_a_player_1_id: "pa", team_a_player_2_id: "pb", team_b_player_1_id: "pc", team_b_player_2_id: "pd",
    score_a: 5, score_b: scoreB, completed_at: `2026-07-0${number}T10:00:00.000Z`,
  };
}

describe("import change report", () => {
  it("separates new, changed, removed, unchanged, skipped and invalid games", () => {
    const playerIds = new Map([["a", "pa"], ["b", "pb"], ["c", "pc"], ["d", "pd"]]);
    const existing = [row("same", 1), row("changed", 2, 4), row("removed", 4)] as ImportedMatchRow[];
    expect(compareImportedMatches(parsed, playerIds, existing, 2)).toEqual({
      newMatches: 1,
      changedMatches: 1,
      removedMatches: 1,
      unchangedMatches: 1,
      skippedMatches: 1,
      invalidMatches: 1,
      newPlayers: 2,
      removedLocalMatches: 0,
    });
  });
});
