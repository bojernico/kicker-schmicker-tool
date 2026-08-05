"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import {
  archivePlayer,
  createPlayer,
  PlayerOperationError,
} from "@/lib/data/player-operations";

export type PlayerActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const initialPlayerActionState: PlayerActionState = { status: "idle", message: "" };

export async function createPlayerAction(
  _previousState: PlayerActionState,
  formData: FormData,
): Promise<PlayerActionState> {
  return authenticatedPlayerMutation((database) => createPlayer(database, String(formData.get("name") ?? "")));
}

export async function archivePlayerAction(
  playerId: string,
  previousState: PlayerActionState,
  formData: FormData,
): Promise<PlayerActionState> {
  void previousState;
  void formData;
  return authenticatedPlayerMutation((database) => archivePlayer(database, playerId));
}

async function authenticatedPlayerMutation(
  operation: (database: D1Database) => Promise<string>,
): Promise<PlayerActionState> {
  await requireSession();

  try {
    const message = await operation(await db());
    revalidatePath("/spieler");
    revalidatePath("/turnier");
    return { status: "success", message };
  } catch (error) {
    if (error instanceof PlayerOperationError) return { status: "error", message: error.message };
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Der Name muss zwischen 2 und 80 Zeichen lang sein." };
    }

    console.error(JSON.stringify({ message: "unhandled player action error", error: String(error) }));
    return { status: "error", message: "Die Änderung konnte nicht gespeichert werden." };
  }
}
