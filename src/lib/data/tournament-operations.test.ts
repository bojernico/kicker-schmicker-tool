import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./tournaments", () => ({
  loadActiveTournament: vi.fn(),
  loadTournamentMatches: vi.fn(),
  loadTournamentParticipants: vi.fn(),
}));

import {
  TournamentOperationError,
  recordFinalScore,
  translateTournamentDatabaseError,
} from "./tournament-operations";

describe("tournament operations", () => {
  it.each([
    [5, 5],
    [4, 4],
    [6, 4],
    [5, -1],
  ])("rejects invalid final score %i:%i before touching D1", async (scoreA, scoreB) => {
    const database = {} as D1Database;

    await expect(recordFinalScore(database, scoreA, scoreB)).rejects.toEqual(
      new TournamentOperationError("Gültig sind nur Ergebnisse von 5:0 bis 5:4 oder umgekehrt."),
    );
  });

  it.each([
    ["UNIQUE constraint failed: tournaments.status", "Es gibt bereits ein aktives Turnier."],
    ["UNIQUE constraint failed: matches.tournament_id", "Es gibt bereits ein offenes Spiel."],
    ["FOREIGN KEY constraint failed", "Verknüpfte Turnier- oder Spielerdaten wurden nicht gefunden."],
    ["CHECK constraint failed: completed_match_has_valid_score", "Die Eingabe verletzt eine Turnierregel."],
  ])("translates D1 constraint errors", (databaseMessage, expectedMessage) => {
    expect(translateTournamentDatabaseError(new Error(databaseMessage)).message).toBe(expectedMessage);
  });
});
