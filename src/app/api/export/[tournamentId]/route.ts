import { getSession } from "@/lib/auth/session";
import { loadCsvExport } from "@/lib/data/csv-export";
import { db } from "@/lib/db/client";
import { createCsvZip } from "@/lib/importing/csv-bundle";

export async function GET(_request: Request, context: { params: Promise<{ tournamentId: string }> }) {
  if (!await getSession()) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    const { tournamentId } = await context.params;
    const bundle = await loadCsvExport(await db(), tournamentId);
    const zip = createCsvZip(bundle);
    const body = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
    return new Response(body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${safeFileName(bundle.tournament.quarter)}-kickertool.csv.zip"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(JSON.stringify({ message: "csv export failed", error: String(error) }));
    return Response.json({ error: "Der CSV-Export konnte nicht erstellt werden." }, { status: 400 });
  }
}

function safeFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-");
}
