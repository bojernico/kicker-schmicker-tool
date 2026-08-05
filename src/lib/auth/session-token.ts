import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "kickertool_session";

export type SessionPayload = {
  username: string;
  expiresAt: string;
};

function key(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET muss mindestens 32 Zeichen lang sein.");
  }
  return new TextEncoder().encode(value);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ username: payload.username, expiresAt: payload.expiresAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(new Date(payload.expiresAt).getTime() / 1000))
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (typeof payload.username !== "string" || typeof payload.expiresAt !== "string") return null;
    return { username: payload.username, expiresAt: payload.expiresAt };
  } catch {
    return null;
  }
}
