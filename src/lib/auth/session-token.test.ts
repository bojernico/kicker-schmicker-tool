import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signSession, verifySession } from "./session-token";

const previousSecret = process.env.SESSION_SECRET;

describe("session token", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-session-secret-with-at-least-32-characters";
  });

  afterAll(() => {
    if (previousSecret === undefined) Reflect.deleteProperty(process.env, "SESSION_SECRET");
    else process.env.SESSION_SECRET = previousSecret;
  });

  it("round-trips the username and ISO expiry", async () => {
    const payload = { username: "softaware", expiresAt: new Date(Date.now() + 60_000).toISOString() };
    const token = await signSession(payload);
    await expect(verifySession(token)).resolves.toEqual(payload);
  });

  it("rejects an invalid token", async () => {
    await expect(verifySession("not-a-token")).resolves.toBeNull();
  });
});
