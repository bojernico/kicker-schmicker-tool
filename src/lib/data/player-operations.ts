import "server-only";

import { z } from "zod";

const uuidSchema = z.uuid();
const playerNameSchema = z.string().trim().min(2).max(80);

export class PlayerOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlayerOperationError";
  }
}

export async function createPlayer(database: D1Database, rawName: string): Promise<string> {
  const name = playerNameSchema.parse(rawName).replace(/\s+/g, " ");

  try {
    await database.prepare(`
      INSERT INTO players (id, display_name, normalized_name, created_at)
      VALUES (?, ?, ?, ?)
    `).bind(crypto.randomUUID(), name, normalizePlayerName(name), new Date().toISOString()).run();
  } catch (error) {
    throw translatePlayerDatabaseError(error);
  }

  return `Spieler „${name}“ wurde angelegt.`;
}

export async function archivePlayer(database: D1Database, rawPlayerId: string): Promise<string> {
  const playerId = uuidSchema.parse(rawPlayerId);

  try {
    const result = await database.prepare(`
      UPDATE players
      SET archived_at = ?
      WHERE id = ? AND archived_at IS NULL
    `).bind(new Date().toISOString(), playerId).run();

    if ((result.meta.changes ?? 0) === 0) {
      throw new PlayerOperationError("Der Spieler wurde nicht gefunden oder ist bereits archiviert.");
    }
  } catch (error) {
    if (error instanceof PlayerOperationError) throw error;
    throw translatePlayerDatabaseError(error);
  }

  return "Spieler wurde archiviert. Vergangene Turniere und Spiele bleiben erhalten.";
}

export function normalizePlayerName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("de");
}

export function translatePlayerDatabaseError(error: unknown): PlayerOperationError {
  const message = error instanceof Error ? error.message : String(error);

  if (message.includes("players.normalized_name")) {
    return new PlayerOperationError("Ein Spieler mit diesem Namen ist bereits vorhanden.");
  }

  console.error(JSON.stringify({ message: "player mutation failed", error: message }));
  return new PlayerOperationError("Der Spieler konnte nicht gespeichert werden.");
}
