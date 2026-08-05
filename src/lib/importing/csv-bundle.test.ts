import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { createCsvZip, CsvBundleError, parseCsvZip, type CsvBundle } from "./csv-bundle";

const bundle: CsvBundle = {
  tournament: {
    externalId: "turnier-1",
    name: "Sommer, \"Finale\"",
    quarter: "2026-Q3",
    startedAt: "2026-07-01T08:00:00.000Z",
    endedAt: "2026-07-03T18:00:00.000Z",
  },
  players: [
    { externalId: "p1", displayName: "Anna, Ähren", active: true },
    { externalId: "p2", displayName: "Berta \"B\"", active: true },
    { externalId: "p3", displayName: "Carla", active: false },
    { externalId: "p4", displayName: "Dora", active: true },
  ],
  matches: [{
    externalId: "m1", matchNumber: 1, teamA: ["p1", "p2"], teamB: ["p3", "p4"],
    scoreA: 5, scoreB: 3, completedAt: "2026-07-03T18:00:00.000Z",
  }],
};

describe("CSV ZIP bundle", () => {
  it("round-trips tournament, players, games, Unicode and CSV quoting without data loss", () => {
    expect(parseCsvZip(createCsvZip(bundle))).toEqual(bundle);
  });

  it("rejects ZIP files with missing or unexpected files", () => {
    const incomplete = zipSync({ "tournament.csv": strToU8("format_version\r\n1\r\n") });
    expect(() => parseCsvZip(incomplete)).toThrow("genau tournament.csv, players.csv und matches.csv");
  });

  it("rejects invalid final scores during import", () => {
    const files = {
      "tournament.csv": strToU8("format_version,external_id,name,quarter,started_at,ended_at\r\n1,t,T,2026-Q3,2026-07-01T08:00:00.000Z,2026-07-03T18:00:00.000Z\r\n"),
      "players.csv": strToU8("external_id,display_name,active\r\na,A,1\r\nb,B,1\r\nc,C,1\r\nd,D,1\r\n"),
      "matches.csv": strToU8("external_id,match_number,team_a_player_1_external_id,team_a_player_2_external_id,team_b_player_1_external_id,team_b_player_2_external_id,score_a,score_b,completed_at\r\nm,1,a,b,c,d,7,2,2026-07-03T18:00:00.000Z\r\n"),
    };
    expect(() => parseCsvZip(zipSync(files))).toThrow(CsvBundleError);
  });
});
