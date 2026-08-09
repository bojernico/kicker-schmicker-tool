"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import {
  confirmKickertoolImport,
  ImportOperationError,
  ImportOverwriteConfirmationError,
  previewKickertoolImport,
  type ImportChangeReport,
  type ImportConfirmationInput,
} from "@/lib/data/import-operations";
import { KickertoolImportError } from "@/lib/importing/kickertool";
import {
  confirmCsvImport,
  CsvImportOperationError,
  CsvImportOverwriteConfirmationError,
  type CsvImportInput,
} from "@/lib/data/csv-import";
import { CsvBundleError } from "@/lib/importing/csv-bundle";

export type ImportActionResult =
  | { ok: true; message: string; report: ImportChangeReport }
  | { ok: false; message: string; confirmationRequired?: false }
  | { ok: false; message: string; confirmationRequired: true; localMatches: number };

export async function previewKickertoolImportAction(input: ImportConfirmationInput): Promise<ImportActionResult> {
  await requireSession();
  try {
    const result = await previewKickertoolImport(await db(), input);
    return { ok: true, message: result.tournamentId ? "Bestehendes Archiv wird aktualisiert." : "Neues Archiv wird angelegt.", report: result.report };
  } catch (error) {
    return importErrorResult(error, "Die Vorschau konnte nicht mit der Datenbank verglichen werden.");
  }
}

export async function confirmKickertoolImportAction(input: ImportConfirmationInput): Promise<ImportActionResult> {
  await requireSession();
  try {
    const report = await confirmKickertoolImport(await db(), input);
    revalidatePath("/", "layout");
    return { ok: true, message: "Das Kickertool-Archiv wurde vollständig gespeichert.", report };
  } catch (error) {
    return importErrorResult(error, "Der Import konnte nicht gespeichert werden.");
  }
}

export async function confirmCsvImportAction(input: CsvImportInput): Promise<ImportActionResult> {
  await requireSession();
  try {
    const report = await confirmCsvImport(await db(), input);
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `${report.updatedArchive ? "CSV-Archiv aktualisiert" : "CSV-Archiv angelegt"}: ${report.matches} Spiele, ${report.players} Spieler.`,
      report: {
        newMatches: report.updatedArchive ? 0 : report.matches, changedMatches: report.updatedArchive ? report.matches : 0,
        removedMatches: 0, unchangedMatches: 0, skippedMatches: 0, invalidMatches: 0, newPlayers: report.newPlayers,
        removedLocalMatches: report.removedLocalMatches,
      },
    };
  } catch (error) {
    if (error instanceof CsvImportOverwriteConfirmationError) {
      return { ok: false, message: error.message, confirmationRequired: true, localMatches: error.localMatches };
    }
    if (error instanceof CsvImportOperationError || error instanceof CsvBundleError) return { ok: false, message: error.message };
    return importErrorResult(error, "Das CSV-Archiv konnte nicht gespeichert werden.");
  }
}

function importErrorResult(error: unknown, fallback: string): ImportActionResult {
  if (error instanceof ImportOverwriteConfirmationError) {
    return { ok: false, message: error.message, confirmationRequired: true, localMatches: error.localMatches };
  }
  if (error instanceof ImportOperationError || error instanceof KickertoolImportError) return { ok: false, message: error.message };
  if (error instanceof z.ZodError) return { ok: false, message: "Die Importdaten oder das Quartal sind ungültig." };
  console.error(JSON.stringify({ message: "import operation failed", error: String(error) }));
  return { ok: false, message: fallback };
}
