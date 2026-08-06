import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseKickertoolJson } from "./kickertool";

const fixtureUrl = new URL("../../../test/fixtures/kickertool-anonymized.json", import.meta.url);

describe("anonymized Kickertool fixture", () => {
  it("parses the representative round, knockout, inactive-player and placeholder records", () => {
    const parsed = parseKickertoolJson(readFileSync(fixtureUrl, "utf8"));

    expect(parsed).toMatchObject({
      externalId: "anonymized-2026-q3",
      name: "Anonymisiertes Quartal 3",
      suggestedQuarter: "2026-Q3",
    });
    expect(parsed.players).toHaveLength(6);
    expect(parsed.players.filter((player) => player.inactive).map((player) => player.externalId)).toEqual(["p06"]);
    expect(parsed.matches).toEqual([
      expect.objectContaining({ externalId: "m01", sourceNumber: 1, round: "Vorrunde", scoreA: 5, scoreB: 4 }),
      expect.objectContaining({ externalId: "m02", sourceNumber: 3, round: "Finale", scoreA: 2, scoreB: 5 }),
    ]);
    expect(parsed.issues).toEqual([
      expect.objectContaining({ externalId: "placeholder", sourceNumber: 2, kind: "skipped" }),
    ]);
  });
});
