"use client";

import { useState, useTransition } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Check, Settings, UserPlus } from "lucide-react";
import type { Player } from "@/lib/domain/types";
import {
  addPlayersAction,
  activateTournamentAction,
  completeTournamentAction,
  renameTournamentAction,
  type TournamentActionResult,
} from "@/app/(app)/turnier/actions";

export function TournamentManagement({ tournamentId, name, availablePlayers, hasPendingMatch }: { tournamentId: string; name: string; availablePlayers: Player[]; hasPendingMatch: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<TournamentActionResult | null>(null);

  function run(operation: () => Promise<TournamentActionResult>, destination?: Route) {
    setResult(null);
    startTransition(async () => {
      const nextResult = await operation();
      setResult(nextResult);
      if (nextResult.ok && destination) router.push(destination);
    });
  }

  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold hover:bg-zinc-50"><Settings size={16} /> Turnier verwalten</summary>
      <div className="absolute right-0 z-30 mt-2 w-[420px] rounded-lg border border-zinc-200 bg-white p-5 shadow-xl">
        <form action={(formData) => run(() => renameTournamentAction(tournamentId, String(formData.get("name") ?? "")))}>
          <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Turniername</label>
          <div className="mt-2 flex gap-2"><input name="name" defaultValue={name} required maxLength={100} className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm" /><button disabled={pending} className="cursor-pointer rounded-md bg-zinc-900 px-3 text-xs font-bold text-white disabled:opacity-50">Speichern</button></div>
        </form>
        <div className="my-5 border-t border-zinc-200" />
        <form action={(formData) => run(() => addPlayersAction(tournamentId, formData.getAll("playerIds").map(String)))}>
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Spieler hinzufügen</span>
          {availablePlayers.length === 0 ? <p className="mt-2 text-xs text-zinc-500">Alle verfügbaren Spieler nehmen bereits teil.</p> : <><div className="mt-2 grid max-h-40 grid-cols-2 gap-1 overflow-auto">{availablePlayers.map((player) => <label key={player.id} className="flex cursor-pointer items-center gap-2 rounded p-2 text-xs hover:bg-zinc-50"><input type="checkbox" name="playerIds" value={player.id} /> {player.name}</label>)}</div><button disabled={pending} className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-zinc-300 px-3 py-2 text-xs font-bold disabled:opacity-50"><UserPlus size={15} /> Auswahl hinzufügen</button></>}
        </form>
        <div className="my-5 border-t border-zinc-200" />
        <details>
          <summary className={`cursor-pointer text-xs font-bold ${hasPendingMatch ? "text-zinc-400" : "text-red-700"}`}>Turnier abschließen</summary>
          <p className="mt-2 text-xs leading-relaxed text-zinc-500">{hasPendingMatch ? "Das offene Spiel muss zuerst abgeschlossen oder gelöscht werden." : "Das Turnier wandert ins Archiv und kann dort wieder geöffnet werden."}</p>
          <button type="button" onClick={() => run(() => completeTournamentAction(tournamentId), "/archiv")} disabled={pending || hasPendingMatch} className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-red-700 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"><Check size={15} /> Abschluss bestätigen</button>
        </details>
        {result ? <p aria-live="polite" className={`mt-4 rounded-md px-3 py-2 text-xs ${result.ok ? "bg-lime-50 text-lime-800" : "bg-red-50 text-red-700"}`}>{result.message}</p> : null}
        {pending ? <p aria-live="polite" className="mt-3 text-xs font-bold text-zinc-500">Änderung wird gespeichert …</p> : null}
      </div>
    </details>
  );
}

export function ActivateTournamentControl({ tournamentId, imported }: { tournamentId: string; imported: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function activate() {
    setError("");
    startTransition(async () => {
      const result = await activateTournamentAction(tournamentId);
      if (result.ok) router.push("/turnier");
      else setError(result.message);
    });
  }

  const label = imported ? "Als aktives Turnier setzen" : "Wieder öffnen";
  return <div><button onClick={activate} disabled={pending} className="cursor-pointer rounded-md border border-zinc-300 px-3 py-2 text-xs font-bold hover:bg-zinc-50 disabled:cursor-wait disabled:opacity-50">{pending ? "Wird geöffnet …" : label}</button>{error ? <p aria-live="polite" className="mt-2 max-w-52 text-xs text-red-700">{error}</p> : null}</div>;
}
