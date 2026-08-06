import { describe, expect, it } from "vitest";
import { generatePairing } from "./pairing";
import { canGenerateMatch, isValidFinalScore } from "./rules";
import { calculateStatistics, rankPlayers } from "./statistics";
import type { CompletedMatch, Player, PlayerStats } from "./types";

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

  it("selects the four active players with the fewest games", () => {
    const history: CompletedMatch[] = [{
      id: "m1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"],
      scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00Z",
    }];
    const playerPool = [
      ...players,
      { id: "f", name: "F", active: false },
    ];

    const pairing = generatePairing(playerPool, history, 2, () => 0)!;
    const selected = [...pairing.teamA, ...pairing.teamB];

    expect(selected).toContain("e");
    expect(selected).not.toContain("f");
    expect(selected).toHaveLength(4);
    expect(new Set(selected)).toHaveLength(4);
  });

  it("prioritizes players who have waited longest when game counts are equal", () => {
    const playerPool: Player[] = ["a", "b", "c", "d", "e", "f"].map((id) => ({
      id,
      name: id.toUpperCase(),
      active: true,
    }));
    const history: CompletedMatch[] = [
      {
        id: "m1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"],
        scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00Z",
      },
      {
        id: "m2", number: 2, teamA: ["a", "b"], teamB: ["e", "f"],
        scoreA: 2, scoreB: 5, completedAt: "2026-07-02T10:00:00Z",
      },
      {
        id: "m3", number: 3, teamA: ["c", "d"], teamB: ["e", "f"],
        scoreA: 5, scoreB: 4, completedAt: "2026-07-03T10:00:00Z",
      },
    ];

    const pairing = generatePairing(playerPool, history, 4, () => 0)!;
    const selected = [...pairing.teamA, ...pairing.teamB];

    expect(selected).toEqual(expect.arrayContaining(["a", "b"]));
    expect(selected).toHaveLength(4);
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

  it("avoids repeated opponents after partner repetitions are tied", () => {
    const history: CompletedMatch[] = [
      {
        id: "m1", number: 1, teamA: ["a", "x"], teamB: ["b", "y"],
        scoreA: 5, scoreB: 3, completedAt: "2026-07-01T10:00:00Z",
      },
      {
        id: "m2", number: 2, teamA: ["c", "u"], teamB: ["d", "v"],
        scoreA: 3, scoreB: 5, completedAt: "2026-07-01T11:00:00Z",
      },
    ];
    const pairing = generatePairing(players.slice(0, 4), history, 3, () => 0)!;

    expect(pairing.teamA).toEqual(["a", "b"]);
    expect(pairing.teamB).toEqual(["c", "d"]);
  });

  it("balances team strength after repeat counts are tied", () => {
    const history: CompletedMatch[] = [
      {
        id: "m1", number: 1, teamA: ["a", "w"], teamB: ["x", "y"],
        scoreA: 5, scoreB: 0, completedAt: "2026-07-01T10:00:00Z",
      },
      {
        id: "m2", number: 2, teamA: ["b", "w"], teamB: ["x", "y"],
        scoreA: 5, scoreB: 0, completedAt: "2026-07-01T11:00:00Z",
      },
      {
        id: "m3", number: 3, teamA: ["c", "w"], teamB: ["x", "y"],
        scoreA: 0, scoreB: 5, completedAt: "2026-07-01T12:00:00Z",
      },
      {
        id: "m4", number: 4, teamA: ["d", "w"], teamB: ["x", "y"],
        scoreA: 0, scoreB: 5, completedAt: "2026-07-01T13:00:00Z",
      },
    ];
    const pairing = generatePairing(players.slice(0, 4), history, 5, () => 0)!;

    expect(pairing.teamA).toEqual(["a", "c"]);
    expect(pairing.teamB).toEqual(["b", "d"]);
  });
});

describe("statistics and ranking", () => {
  it("initializes players without matches with neutral statistics", () => {
    const stats = calculateStatistics(players, []).get("a");

    expect(stats).toEqual({
      playerId: "a",
      games: 0,
      wins: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      goalDifferencePerGame: 0,
      winRate: 0.5,
      lastPlayedAt: null,
    });
  });

  it("aggregates both sides and retains the latest match timestamp", () => {
    const history: CompletedMatch[] = [
      {
        id: "m2", number: 2, teamA: ["c", "b"], teamB: ["a", "d"],
        scoreA: 5, scoreB: 4, completedAt: "2026-07-03T10:00:00Z",
      },
      {
        id: "m1", number: 1, teamA: ["a", "b"], teamB: ["c", "d"],
        scoreA: 5, scoreB: 2, completedAt: "2026-07-01T10:00:00Z",
      },
    ];
    const stats = calculateStatistics(players, history).get("a");

    expect(stats).toEqual({
      playerId: "a",
      games: 2,
      wins: 1,
      losses: 1,
      goalsFor: 9,
      goalsAgainst: 7,
      goalDifference: 2,
      goalDifferencePerGame: 1,
      winRate: 0.5,
      lastPlayedAt: "2026-07-03T10:00:00Z",
    });
  });

  it("orders ranking ties by goal difference per game, games, then player id", () => {
    const ranked = rankPlayers([
      playerStats("e", { games: 12, winRate: 0.6, goalDifferencePerGame: 0.2 }),
      playerStats("a", { games: 12, winRate: 0.6, goalDifferencePerGame: 0.2 }),
      playerStats("d", { games: 14, winRate: 0.6, goalDifferencePerGame: 0.2 }),
      playerStats("c", { games: 10, winRate: 0.6, goalDifferencePerGame: 0.5 }),
      playerStats("b", { games: 10, winRate: 0.7, goalDifferencePerGame: -1 }),
    ]);

    expect(ranked.map((entry) => entry.playerId)).toEqual(["b", "c", "d", "a", "e"]);
    expect(ranked.map((entry) => entry.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it("makes players official at the minimum-game boundary without counting provisional positions", () => {
    const ranked = rankPlayers([
      playerStats("provisional", { games: 9, winRate: 0.9 }),
      playerStats("boundary", { games: 10, winRate: 0.8 }),
      playerStats("official", { games: 11, winRate: 0.7 }),
    ]);

    expect(ranked).toEqual([
      expect.objectContaining({ playerId: "provisional", rank: null, provisional: true }),
      expect.objectContaining({ playerId: "boundary", rank: 1, provisional: false }),
      expect.objectContaining({ playerId: "official", rank: 2, provisional: false }),
    ]);
  });
});

function playerStats(playerId: string, overrides: Partial<PlayerStats> = {}): PlayerStats {
  return {
    playerId,
    games: 10,
    wins: 5,
    losses: 5,
    goalsFor: 30,
    goalsAgainst: 30,
    goalDifference: 0,
    goalDifferencePerGame: 0,
    winRate: 0.5,
    lastPlayedAt: null,
    ...overrides,
  };
}
