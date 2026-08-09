"use client";

import { useRef, useState, useTransition } from "react";
import { Check, CircleAlert, Download, FileArchive, LoaderCircle } from "lucide-react";
import { confirmCsvImportAction } from "@/app/(app)/import-export/actions";
import type { CsvExportOption } from "@/lib/data/csv-export";
import type { Player } from "@/lib/domain/types";
import { normalizePlayerName } from "@/lib/domain/player-names";
import { CsvBundleError, parseCsvZip, type CsvBundle } from "@/lib/importing/csv-bundle";

export function CsvWorkspace({ tournaments, existingPlayers }: { tournaments: CsvExportOption[]; existingPlayers: Player[] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedTournament, setSelectedTournament] = useState(tournaments[0]?.id ?? "");
  const [bundle, setBundle] = useState<CsvBundle | null>(null);
  const [fileName, setFileName] = useState("");
  const [zipBase64, setZipBase64] = useState("");
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [overwriteConfirmation, setOverwriteConfirmation] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  async function selectZip(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    setOverwriteConfirmation(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = parseCsvZip(bytes);
      const existingByName = new Map(existingPlayers.map((player) => [normalizePlayerName(player.name), player.id]));
      setMappings(Object.fromEntries(parsed.players.map((player) => [
        player.externalId, existingByName.get(normalizePlayerName(player.displayName)) ?? `new:${player.externalId}`,
      ])));
      setBundle(parsed);
      setZipBase64(toBase64(bytes));
      setFileName(file.name);
    } catch (error) {
      setBundle(null);
      setMessage({ ok: false, text: error instanceof CsvBundleError ? error.message : "Das CSV-ZIP konnte nicht gelesen werden." });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const mappedTargets = Object.values(mappings).filter((value) => !value.startsWith("new:"));
  const mappingConflict = new Set(mappedTargets).size !== mappedTargets.length;

  function confirmImport(allowLocalMatchOverwrite = false) {
    setMessage(null);
    startTransition(async () => {
      const result = await confirmCsvImportAction({ zipBase64, mappings, allowLocalMatchOverwrite });
      setMessage({ ok: result.ok, text: result.message });
      if (!result.ok && result.confirmationRequired) setOverwriteConfirmation(result.localMatches);
      else if (result.ok) setOverwriteConfirmation(null);
    });
  }

  return <section className="h-fit rounded-lg border border-zinc-200 bg-white p-6">
    <span className="grid size-12 place-items-center rounded bg-zinc-100 text-zinc-600"><Download /></span>
    <h2 className="mt-5 text-xl font-black">CSV-ZIP</h2>
    <p className="mt-2 text-sm leading-relaxed text-zinc-500">Archivierte Turniere als drei CSV-Dateien exportieren oder als fortsetzbares Turnierarchiv importieren.</p>

    <div className="mt-5">
      <label className="text-xs font-bold text-zinc-600">Turnier exportieren
        <select value={selectedTournament} onChange={(event) => setSelectedTournament(event.target.value)} disabled={!tournaments.length} className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm">
          {tournaments.length ? tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.quarter} · {tournament.name}</option>) : <option>Kein exportierbares Archiv</option>}
        </select>
      </label>
      <a href={selectedTournament ? `/api/export/${selectedTournament}` : undefined} aria-disabled={!selectedTournament} className={`mt-2 flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-bold ${selectedTournament ? "bg-zinc-900 text-white hover:bg-zinc-700" : "pointer-events-none bg-zinc-200 text-zinc-500"}`}>
        <Download size={17} /> CSV-ZIP herunterladen
      </a>
    </div>

    <div className="mt-6 border-t border-zinc-200 pt-5">
      <input ref={inputRef} className="sr-only" type="file" accept="application/zip,.zip" onChange={(event) => void selectZip(event.target.files?.[0])} />
      <button type="button" onClick={() => inputRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-md border border-zinc-300 px-4 py-2.5 text-sm font-bold text-zinc-700 hover:bg-zinc-50"><FileArchive size={17} /> CSV-ZIP auswählen</button>
    </div>

    {bundle ? <div className="mt-5 space-y-4">
      <div><p className="text-[10px] font-black uppercase tracking-wider text-[#77B300]">{fileName}</p><h3 className="mt-1 font-black">{bundle.tournament.name}</h3><p className="text-xs text-zinc-500">{bundle.tournament.quarter} · {bundle.players.length} Spieler · {bundle.matches.length} Spiele</p></div>
      <div className="max-h-64 divide-y divide-zinc-100 overflow-auto rounded-md border border-zinc-200">
        {bundle.players.map((player) => <div key={player.externalId} className="p-3"><p className="mb-1 text-xs font-bold">{player.displayName}</p><select value={mappings[player.externalId] ?? `new:${player.externalId}`} onChange={(event) => { setMappings({ ...mappings, [player.externalId]: event.target.value }); setMessage(null); setOverwriteConfirmation(null); }} className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-xs">
          <option value={`new:${player.externalId}`}>Als neuen Spieler anlegen</option>
          {existingPlayers.map((existing) => <option key={existing.id} value={existing.id}>Mit {existing.name} verknüpfen</option>)}
        </select></div>)}
      </div>
      {mappingConflict ? <p className="flex gap-2 text-xs font-bold text-red-700"><CircleAlert size={14} /> Doppelte Spielerzuordnung.</p> : null}
      {overwriteConfirmation ? <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800"><p className="font-bold">Achtung: {overwriteConfirmation} lokal ergänzte Spiele werden unwiderruflich gelöscht.</p><button type="button" disabled={isPending} onClick={() => confirmImport(true)} className="mt-3 w-full rounded-md bg-red-700 px-3 py-2 font-bold text-white disabled:opacity-50">Lokale Spiele löschen und importieren</button></div> : <button type="button" disabled={isPending || mappingConflict} onClick={() => confirmImport()} className="flex w-full items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 py-3 text-sm font-bold text-white hover:bg-zinc-700 disabled:bg-zinc-300">{isPending ? <LoaderCircle className="animate-spin" size={16} /> : <FileArchive size={16} />}{isPending ? "Archiv wird importiert …" : "CSV-Archiv atomar importieren"}</button>}
    </div> : null}
    {message ? <p className={`mt-4 flex items-center gap-2 rounded-md p-3 text-xs font-bold ${message.ok ? "bg-lime-50 text-lime-800" : "bg-red-50 text-red-800"}`}>{message.ok ? <Check size={16} /> : <CircleAlert size={16} />}{message.text}</p> : null}
  </section>;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 32_768;
  for (let index = 0; index < bytes.length; index += chunkSize) binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  return btoa(binary);
}
