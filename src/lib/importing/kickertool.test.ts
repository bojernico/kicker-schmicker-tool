import { describe, expect, it } from "vitest";
import { KickertoolImportError, parseKickertoolJson, suggestPlayerMappings } from "./kickertool";

function exportJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    _id: "tournament-1",
    type: "Tournament",
    name: "Quartal 3",
    created: "2026-07-04T12:00:00.000Z",
    players: [
      { _id: "p1", _name: "  Anna   Ähren  " },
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
      plays: [{
        _id: "m1", valid: true, team1: { _id: "a" }, team2: { _id: "b" }, timeEnd: 1783168200000,
        disciplines: [{ sets: [{ team1: 5, team2: 3 }] }],
      }],
    }],
    ...overrides,
  });
}

describe("Kickertool import parser", () => {
  it("parses a completed two-versus-two game and normalizes player names", () => {
    const result = parseKickertoolJson(exportJson());
    expect(result).toMatchObject({ externalId: "tournament-1", name: "Quartal 3", suggestedQuarter: "2026-Q3" });
    expect(result.players[0]).toMatchObject({ displayName: "Anna Ähren", normalizedName: "anna ähren" });
    expect(result.matches).toEqual([{
      externalId: "m1", sourceNumber: 1, round: "1", teamA: ["p1", "p2"], teamB: ["p3", "p4"],
      scoreA: 5, scoreB: 3, completedAt: "2026-07-04T12:30:00.000Z",
    }]);
    expect(result.issues).toEqual([]);
  });

  it("reports skipped and invalid games without discarding valid games", () => {
    const base = JSON.parse(exportJson()) as { rounds: { name: string; plays: Record<string, unknown>[] }[] };
    base.rounds[0].plays.push(
      { _id: "m2", valid: true, skipped: true },
      { _id: "m3", valid: true, team1: { _id: "a" }, team2: { _id: "b" }, timeEnd: 1783168200000, disciplines: [{ sets: [{ team1: 7, team2: 3 }] }] },
    );
    const result = parseKickertoolJson(JSON.stringify(base));
    expect(result.matches).toHaveLength(1);
    expect(result.issues).toEqual([
      expect.objectContaining({ externalId: "m2", kind: "skipped" }),
      expect.objectContaining({ externalId: "m3", kind: "invalid" }),
    ]);
  });

  it("rejects malformed JSON and duplicate player IDs", () => {
    expect(() => parseKickertoolJson("{")) .toThrow(KickertoolImportError);
    const duplicatePlayers = [{ _id: "same", _name: "A" }, { _id: "same", _name: "B" }];
    expect(() => parseKickertoolJson(exportJson({ players: duplicatePlayers }))).toThrow("doppelte Spieler-ID");
  });

  it("parses current exports with qualifying groups, embedded teams and score arrays", () => {
    const people = ["Ada", "Berta", "Carla", "Dora"].map((name, index) => ({
      _id: `p${index + 1}`,
      name,
      removed: false,
      deactivated: false,
      markedForRemoval: false,
      players: [],
    }));
    const currentExport = {
      _id: "current-tournament",
      name: "Aktuelles Exportformat",
      createdAt: "2026-07-04T12:00:00.000Z",
      qualifying: [{
        name: "Vorrunde",
        participants: people,
        rounds: [{
          name: "Runde 1",
          matches: [{
            _id: "current-match",
            valid: true,
            timeEnd: 1783168200000,
            result: [5, 2],
            team1: { _id: "team-a", name: "A", players: people.slice(0, 2) },
            team2: { _id: "team-b", name: "B", players: people.slice(2, 4) },
          }],
        }],
      }],
    };

    const result = parseKickertoolJson(JSON.stringify(currentExport));

    expect(result).toMatchObject({ externalId: "current-tournament", suggestedQuarter: "2026-Q3" });
    expect(result.players).toHaveLength(4);
    expect(result.matches).toEqual([expect.objectContaining({
      externalId: "current-match",
      round: "Runde 1",
      teamA: ["p1", "p2"],
      teamB: ["p3", "p4"],
      scoreA: 5,
      scoreB: 2,
    })]);
    expect(result.issues).toEqual([]);
  });
});

describe("player mapping suggestions", () => {
  it("matches case and whitespace variants and marks new players", () => {
    const imported = parseKickertoolJson(exportJson()).players;
    const suggestions = suggestPlayerMappings(imported, [{ id: "existing-1", name: "ANNA ÄHREN" }]);
    expect(suggestions[0]).toMatchObject({ status: "matched", playerId: "existing-1" });
    expect(suggestions[1]).toMatchObject({ status: "new", playerId: null });
  });

  it("flags duplicate normalized names in the source", () => {
    const imported = [
      { externalId: "1", displayName: "Eva", normalizedName: "eva", inactive: false },
      { externalId: "2", displayName: " EVA ", normalizedName: "eva", inactive: false },
    ];
    expect(suggestPlayerMappings(imported, [])).toEqual([
      expect.objectContaining({ status: "duplicate-source-name" }),
      expect.objectContaining({ status: "duplicate-source-name" }),
    ]);
  });
});
