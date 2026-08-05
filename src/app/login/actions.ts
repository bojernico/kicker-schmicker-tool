"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSession, deleteSession } from "@/lib/auth/session";

export type LoginState = { error?: string };

const credentialsSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function login(_: LoginState, formData: FormData): Promise<LoginState> {
  const credentials = credentialsSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!credentials.success) return { error: "Benutzername und Passwort sind erforderlich." };

  const expectedUsername = process.env.APP_USERNAME;
  const passwordHash = process.env.APP_PASSWORD_HASH;
  if (!expectedUsername || !passwordHash) {
    return { error: "Der gemeinsame Zugang ist noch nicht konfiguriert." };
  }

  const usernameMatches = credentials.data.username === expectedUsername;
  const passwordMatches = await bcrypt.compare(credentials.data.password, passwordHash);
  if (!usernameMatches || !passwordMatches) return { error: "Benutzername oder Passwort ist falsch." };

  await createSession(expectedUsername);
  redirect("/turnier");
}

export async function logout(): Promise<void> {
  await deleteSession();
  redirect("/login");
}
