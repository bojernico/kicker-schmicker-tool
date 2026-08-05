import { describe, expect, it } from "vitest";
import type { CompletedMatch } from "./types";
import { derivePlayerRecords } from "./player-records";

const matches: CompletedMatch[] = [
  { id: "1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"], scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00Z" },
  { id: "2", number: 2, teamA: ["a", "c"], teamB: ["b", "d"], scoreA: 2, scoreB: 5, completedAt: "2026-07-02T10:00:00Z" },
];

describe("player records", () => {
  it("counts shared games and the selected player's result against every opponent", () => {
    expect(derivePlayerRecords("a", matches)).toEqual({
      partners: [
        { playerId: "b", games: 1, wins: 1, losses: 0 },
        { playerId: "c", games: 1, wins: 0, losses: 1 },
      ],
      opponents: [
        { playerId: "d", games: 2, wins: 1, losses: 1 },
        { playerId: "c", games: 1, wins: 1, losses: 0 },
        { playerId: "b", games: 1, wins: 0, losses: 1 },
      ],
    });
  });
});
