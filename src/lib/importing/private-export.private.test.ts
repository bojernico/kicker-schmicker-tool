import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseKickertoolJson } from "./kickertool";

describe("private real Kickertool export", () => {
  it("parses separately and reports only aggregate verification counts", () => {
    const configuredPath = process.env.KICKERTOOL_PRIVATE_EXPORT;
    if (!configuredPath) {
      throw new Error("KICKERTOOL_PRIVATE_EXPORT muss auf den privaten Kickertool-JSON-Export zeigen.");
    }

    const parsed = parseKickertoolJson(readFileSync(path.resolve(configuredPath), "utf8"));
    const skipped = parsed.issues.filter((issue) => issue.kind === "skipped").length;
    const invalid = parsed.issues.filter((issue) => issue.kind === "invalid").length;

    expect(parsed.players.length).toBeGreaterThanOrEqual(4);
    expect(parsed.matches.length).toBeGreaterThan(0);
    expect(skipped).toBeGreaterThan(0);
    expect(invalid).toBe(0);

    console.info(JSON.stringify({
      verification: "private Kickertool export",
      players: parsed.players.length,
      matches: parsed.matches.length,
      skipped,
      invalid,
    }));
  });
});
