"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import {
  addPlayersToTournament,
  completeTournament,
  createQuarterlyTournament,
  deleteLatestMatch,
  generatePendingMatch,
  recordFinalScore,
  renameTournament,
  reopenTournament,
  setParticipantActive,
  TournamentOperationError,
} from "@/lib/data/tournament-operations";

export type TournamentActionResult = { ok: true; message: string } | { ok: false; message: string };

export type TournamentFormState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const initialTournamentFormState: TournamentFormState = { status: "idle", message: "" };

export async function createTournamentFormAction(
  previousState: TournamentFormState,
  formData: FormData,
): Promise<TournamentFormState> {
  void previousState;
  const result = await createTournamentAction({
    name: String(formData.get("name") ?? ""),
    quarter: String(formData.get("quarter") ?? ""),
  });
  return { status: result.ok ? "success" : "error", message: result.message };
}

export async function createTournamentAction(input: { name: string; quarter: string }): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => createQuarterlyTournament(database, input));
}

export async function renameTournamentAction(tournamentId: string, name: string): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => renameTournament(database, tournamentId, name));
}

export async function addPlayersAction(tournamentId: string, playerIds: string[]): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => addPlayersToTournament(database, tournamentId, playerIds));
}

export async function setParticipantActiveAction(
  tournamentId: string,
  playerId: string,
  active: boolean,
): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => setParticipantActive(database, tournamentId, playerId, active));
}

export async function generatePendingMatchAction(): Promise<TournamentActionResult> {
  return authenticatedMutation(generatePendingMatch);
}

export async function recordFinalScoreAction(scoreA: number, scoreB: number): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => recordFinalScore(database, scoreA, scoreB));
}

export async function deleteLatestMatchAction(): Promise<TournamentActionResult> {
  return authenticatedMutation(deleteLatestMatch);
}

export async function completeTournamentAction(tournamentId: string): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => completeTournament(database, tournamentId));
}

export async function reopenTournamentAction(tournamentId: string): Promise<TournamentActionResult> {
  return authenticatedMutation((database) => reopenTournament(database, tournamentId));
}

async function authenticatedMutation(
  operation: (database: D1Database) => Promise<string>,
): Promise<TournamentActionResult> {
  await requireSession();

  try {
    const message = await operation(await db());
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof TournamentOperationError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) return { ok: false, message: "Die Eingabe ist ungültig oder unvollständig." };

    console.error(JSON.stringify({ message: "unhandled tournament action error", error: String(error) }));
    return { ok: false, message: "Die Änderung konnte nicht gespeichert werden." };
  }
}
