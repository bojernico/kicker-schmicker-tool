import { describe, expect, it } from "vitest";
import { generatePairing } from "./pairing";
import { canGenerateMatch, isValidFinalScore } from "./rules";
import { calculateStatistics, rankPlayers } from "./statistics";
import type { CompletedMatch, Player } from "./types";

const players: Player[] = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase(), active: true }));

describe("match rules", () => {
  it("accepts only final scores with exactly one team at five", () => {
    expect(isValidFinalScore(5, 0)).toBe(true);
    expect(isValidFinalScore(4, 5)).toBe(true);
    expect(isValidFinalScore(5, 5)).toBe(false);
    expect(isValidFinalScore(4, 3)).toBe(false);
  });

  it("requires four active players and no pending match", () => {
    expect(canGenerateMatch(4, false)).toBe(true);
    expect(canGenerateMatch(3, false)).toBe(false);
    expect(canGenerateMatch(5, true)).toBe(false);
  });
});

describe("pairing", () => {
  it("returns null below four active players", () => {
    expect(generatePairing(players.slice(0, 3), [], 1)).toBeNull();
  });

  it("selects the four players with the fewest games", () => {
    const history: CompletedMatch[] = [{
      id: "m1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"],
      scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00Z",
    }];
    const pairing = generatePairing(players, history, 2, () => 0);
    expect([...pairing!.teamA, ...pairing!.teamB]).toContain("e");
  });

  it("avoids repeated partners before balancing team strength", () => {
    const history: CompletedMatch[] = [{
      id: "m1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"],
      scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00Z",
    }];
    const pairing = generatePairing(players.slice(0, 4), history, 2, () => 0)!;
    expect(pairing.teamA).not.toEqual(["a", "b"]);
    expect(pairing.teamB).not.toEqual(["c", "d"]);
  });
});

describe("statistics and ranking", () => {
  it("derives wins, goals, and goal difference", () => {
    const history: CompletedMatch[] = [{
      id: "m1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"],
      scoreA: 5, scoreB: 2, completedAt: "2026-07-01T10:00:00Z",
    }];
    const stats = calculateStatistics(players, history).get("a")!;
    expect(stats).toMatchObject({ games: 1, wins: 1, goalsFor: 5, goalsAgainst: 2, goalDifference: 3 });
  });

  it("keeps provisional players in order without an official rank", () => {
    const ranked = rankPlayers([
      { playerId: "a", games: 12, wins: 7, losses: 5, goalsFor: 50, goalsAgainst: 42, goalDifference: 8, goalDifferencePerGame: 0.67, winRate: 0.58, lastPlayedAt: null },
      { playerId: "b", games: 4, wins: 3, losses: 1, goalsFor: 18, goalsAgainst: 11, goalDifference: 7, goalDifferencePerGame: 1.75, winRate: 0.75, lastPlayedAt: null },
    ]);
    expect(ranked[0]).toMatchObject({ playerId: "b", rank: null, provisional: true });
    expect(ranked[1]).toMatchObject({ playerId: "a", rank: 1, provisional: false });
  });
});
