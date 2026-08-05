import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  normalizePlayerName,
  translatePlayerDatabaseError,
} from "./player-operations";

describe("player operations", () => {
  it("normalizes casing, unicode width, and whitespace for duplicate detection", () => {
    expect(normalizePlayerName("  ＡNNA   Müller  ")).toBe("anna müller");
  });

  it("translates duplicate normalized names", () => {
    expect(
      translatePlayerDatabaseError(new Error("UNIQUE constraint failed: players.normalized_name")).message,
    ).toBe("Ein Spieler mit diesem Namen ist bereits vorhanden.");
  });
});
