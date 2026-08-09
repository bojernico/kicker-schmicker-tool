"use client";

import { useRef, useState, useTransition } from "react";
import { Check, CircleAlert, FileJson, LoaderCircle, Upload } from "lucide-react";
import { confirmKickertoolImportAction, previewKickertoolImportAction } from "@/app/(app)/import-export/actions";
import type { ImportChangeReport } from "@/lib/data/import-operations";
import type { Player } from "@/lib/domain/types";
import {
  KickertoolImportError,
  parseKickertoolJson,
  suggestPlayerMappings,
  type KickertoolImport,
} from "@/lib/importing/kickertool";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export function ImportWorkspace({ existingPlayers }: { existingPlayers: Player[] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<KickertoolImport | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [rawJson, setRawJson] = useState("");
  const [quarter, setQuarter] = useState("");
  const [databaseReport, setDatabaseReport] = useState<ImportChangeReport | null>(null);
  const [actionMessage, setActionMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [allowLocalMatchOverwrite, setAllowLocalMatchOverwrite] = useState(false);
  const [pendingAction, setPendingAction] = useState<"preview" | "confirm" | null>(null);
  const [isPending, startTransition] = useTransition();

  async function selectFile(file: File | undefined) {
    if (!file) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      if (file.size > MAX_FILE_SIZE) throw new KickertoolImportError("Die Datei ist größer als 10 MB.");
      const contents = await file.text();
      const parsed = parseKickertoolJson(contents);
      const suggestions = suggestPlayerMappings(parsed.players, existingPlayers);
      setMappings(Object.fromEntries(suggestions.map((entry) => [
        entry.importedPlayer.externalId,
        entry.playerId ?? `new:${entry.importedPlayer.externalId}`,
      ])));
      setFileName(file.name);
      setPreview(parsed);
      setRawJson(contents);
      setQuarter(parsed.suggestedQuarter ?? "");
      setDatabaseReport(null);
      setActionMessage(null);
      setAllowLocalMatchOverwrite(false);
    } catch (caught) {
      setFileName(file.name);
      setError(caught instanceof KickertoolImportError ? caught.message : "Die Datei konnte nicht gelesen werden.");
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function runAction(kind: "preview" | "confirm") {
    setPendingAction(kind);
    setActionMessage(null);
    startTransition(async () => {
      const input = { rawJson, quarter, mappings, allowLocalMatchOverwrite: kind === "confirm" && allowLocalMatchOverwrite };
      const result = kind === "preview"
        ? await previewKickertoolImportAction(input)
        : await confirmKickertoolImportAction(input);
      if (result.ok) {
        setDatabaseReport(result.report);
        setActionMessage({ ok: true, text: result.message });
        if (kind === "preview") setAllowLocalMatchOverwrite(false);
      } else {
        setDatabaseReport(null);
        setActionMessage({ ok: false, text: result.message });
      }
      setPendingAction(null);
    });
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-6">
      <span className="grid size-12 place-items-center rounded bg-lime-50 text-[#77B300]"><Upload /></span>
      <h2 className="mt-5 text-xl font-black">Kickertool-Archiv importieren</h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-500">JSON-Datei prüfen, Spieler zuordnen und problematische Spiele vor der Übernahme kontrollieren.</p>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="application/json,.json,.ktool"
        onChange={(event) => void selectFile(event.target.files?.[0])}
      />
      <button
        type="button"
        disabled={loading}
        onClick={() => inputRef.current?.click()}
        className="mt-5 flex items-center gap-2 rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-zinc-700 disabled:cursor-wait disabled:bg-zinc-400"
      >
        {loading ? <LoaderCircle className="animate-spin" size={17} /> : <FileJson size={17} />}
        {loading ? "Datei wird geprüft …" : "Kickertool JSON auswählen"}
      </button>

      {error ? <div className="mt-5 flex gap-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800"><CircleAlert className="mt-0.5 shrink-0" size={18} /><div><p className="font-bold">{fileName}</p><p>{error}</p></div></div> : null}
      {preview ? <ImportPreview
        preview={preview} existingPlayers={existingPlayers} mappings={mappings}
        setMappings={(value) => { setMappings(value); setDatabaseReport(null); setActionMessage(null); }}
        fileName={fileName} quarter={quarter}
        setQuarter={(value) => { setQuarter(value); setDatabaseReport(null); setActionMessage(null); }}
        databaseReport={databaseReport} actionMessage={actionMessage}
        allowLocalMatchOverwrite={allowLocalMatchOverwrite}
        setAllowLocalMatchOverwrite={setAllowLocalMatchOverwrite}
        isPending={isPending} pendingAction={pendingAction} runAction={runAction}
      /> : null}
    </section>
  );
}

function ImportPreview({
  preview,
  existingPlayers,
  mappings,
  setMappings,
  fileName,
  quarter,
  setQuarter,
  databaseReport,
  actionMessage,
  allowLocalMatchOverwrite,
  setAllowLocalMatchOverwrite,
  isPending,
  pendingAction,
  runAction,
}: {
  preview: KickertoolImport;
  existingPlayers: Player[];
  mappings: Record<string, string>;
  setMappings: (value: Record<string, string>) => void;
  fileName: string | null;
  quarter: string;
  setQuarter: (value: string) => void;
  databaseReport: ImportChangeReport | null;
  actionMessage: { ok: boolean; text: string } | null;
  allowLocalMatchOverwrite: boolean;
  setAllowLocalMatchOverwrite: (value: boolean) => void;
  isPending: boolean;
  pendingAction: "preview" | "confirm" | null;
  runAction: (kind: "preview" | "confirm") => void;
}) {
  const invalid = preview.issues.filter((issue) => issue.kind === "invalid");
  const skipped = preview.issues.filter((issue) => issue.kind === "skipped");
  const targetCounts = new Map<string, number>();
  for (const target of Object.values(mappings)) {
    if (!target.startsWith("new:")) targetCounts.set(target, (targetCounts.get(target) ?? 0) + 1);
  }
  const mappingConflict = [...targetCounts.values()].some((count) => count > 1);

  return <div className="mt-6 space-y-5 border-t border-zinc-200 pt-6">
    <div>
      <p className="text-[10px] font-black uppercase tracking-wider text-[#77B300]">Vorschau · {fileName}</p>
      <h3 className="mt-1 text-lg font-black">{preview.name}</h3>
      <p className="mt-1 text-xs text-zinc-500">Externe ID {preview.externalId}</p>
      <label className="mt-3 block max-w-44 text-xs font-bold text-zinc-600">Quartal
        <input value={quarter} onChange={(event) => setQuarter(event.target.value)} placeholder="2026-Q3" pattern="\d{4}-Q[1-4]" required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm" />
      </label>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Metric label="Spieler" value={preview.players.length} />
      <Metric label="Gültig" value={preview.matches.length} tone="success" />
      <Metric label="Übersprungen" value={skipped.length} />
      <Metric label="Ungültig" value={invalid.length} tone={invalid.length ? "danger" : "default"} />
    </div>

    <div>
      <h4 className="text-sm font-black">Spielerzuordnung</h4>
      <p className="mt-1 text-xs text-zinc-500">Namensgleiche Spieler wurden automatisch erkannt. Jede Zuordnung kann manuell geändert werden.</p>
      <div className="mt-3 divide-y divide-zinc-100 rounded-md border border-zinc-200">
        {preview.players.map((player) => <div key={player.externalId} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(190px,1fr)] sm:items-center">
          <div className="min-w-0"><p className="truncate text-sm font-bold">{player.displayName}</p><p className="text-[11px] text-zinc-400">{player.inactive ? "Im Export inaktiv" : "Aktiv"}</p></div>
          <select
            aria-label={`Zuordnung für ${player.displayName}`}
            value={mappings[player.externalId] ?? `new:${player.externalId}`}
            onChange={(event) => setMappings({ ...mappings, [player.externalId]: event.target.value })}
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value={`new:${player.externalId}`}>Als neuen Spieler anlegen</option>
            {existingPlayers.map((existing) => <option key={existing.id} value={existing.id}>Mit {existing.name} verknüpfen</option>)}
          </select>
        </div>)}
      </div>
      {mappingConflict ? <p className="mt-2 flex items-center gap-2 text-xs font-bold text-red-700"><CircleAlert size={14} /> Zwei importierte Spieler sind demselben bestehenden Spieler zugeordnet.</p> : null}
    </div>

    {preview.issues.length ? <div>
      <h4 className="text-sm font-black">Nicht übernommene Spiele</h4>
      <div className="mt-3 max-h-56 overflow-auto rounded-md border border-zinc-200">
        {preview.issues.map((issue) => <div key={`${issue.externalId}-${issue.sourceNumber}`} className="flex gap-3 border-b border-zinc-100 p-3 text-xs last:border-b-0">
          <CircleAlert className={issue.kind === "invalid" ? "shrink-0 text-red-600" : "shrink-0 text-amber-600"} size={16} />
          <div><p className="font-bold">Spiel {issue.sourceNumber} · {issue.kind === "invalid" ? "Ungültig" : "Übersprungen"}</p><p className="mt-0.5 text-zinc-500">{issue.reason}</p></div>
        </div>)}
      </div>
    </div> : <p className="flex items-center gap-2 rounded-md bg-lime-50 p-3 text-xs font-bold text-lime-800"><Check size={16} /> Alle Spiele sind gültig.</p>}

    {databaseReport ? <div>
      <h4 className="text-sm font-black">Änderungen in D1</h4>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric label="Neue Spiele" value={databaseReport.newMatches} tone="success" />
        <Metric label="Geändert" value={databaseReport.changedMatches} />
        <Metric label="Entfernt" value={databaseReport.removedMatches} tone={databaseReport.removedMatches ? "danger" : "default"} />
        <Metric label="Unverändert" value={databaseReport.unchangedMatches} />
        <Metric label="Neue Spieler" value={databaseReport.newPlayers} tone="success" />
        <Metric label="Übersprungen" value={databaseReport.skippedMatches} />
        <Metric label="Ungültig" value={databaseReport.invalidMatches} tone={databaseReport.invalidMatches ? "danger" : "default"} />
        <Metric label="Lokale betroffen" value={databaseReport.removedLocalMatches} tone={databaseReport.removedLocalMatches ? "danger" : "default"} />
      </div>
      {databaseReport.removedLocalMatches > 0 ? <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800"><input type="checkbox" checked={allowLocalMatchOverwrite} onChange={(event) => setAllowLocalMatchOverwrite(event.target.checked)} className="mt-0.5" />Ich bestätige, dass {databaseReport.removedLocalMatches} lokal ergänzte Spiele unwiderruflich durch den Importstand ersetzt werden.</label> : null}
    </div> : null}

    {actionMessage ? <p className={`flex items-center gap-2 rounded-md p-3 text-xs font-bold ${actionMessage.ok ? "bg-lime-50 text-lime-800" : "bg-red-50 text-red-800"}`}>
      {actionMessage.ok ? <Check size={16} /> : <CircleAlert size={16} />}{actionMessage.text}
    </p> : null}

    <div className="grid gap-2 sm:grid-cols-2">
      <button
        type="button" onClick={() => runAction("preview")}
        disabled={isPending || mappingConflict || !/^\d{4}-Q[1-4]$/.test(quarter)}
        className="rounded-md border border-zinc-300 px-4 py-3 text-sm font-bold text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:text-zinc-400"
      >{pendingAction === "preview" ? "Vergleich läuft …" : "Mit Datenbank vergleichen"}</button>
      <button
        type="button" onClick={() => runAction("confirm")}
        disabled={isPending || mappingConflict || !databaseReport || (databaseReport.removedLocalMatches > 0 && !allowLocalMatchOverwrite)}
        className="rounded-md bg-zinc-900 px-4 py-3 text-sm font-bold text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
      >{pendingAction === "confirm" ? "Import wird gespeichert …" : "Import atomar bestätigen"}</button>
    </div>
  </div>;
}

function Metric({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "success" | "danger" }) {
  const color = tone === "success" ? "text-lime-700" : tone === "danger" ? "text-red-700" : "text-zinc-900";
  return <div className="rounded-md bg-zinc-50 p-3"><p className={`text-xl font-black ${color}`}>{value}</p><p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">{label}</p></div>;
}
