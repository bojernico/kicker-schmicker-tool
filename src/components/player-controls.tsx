"use client";

import { useActionState, useEffect, useRef } from "react";
import { Archive, Plus } from "lucide-react";
import {
  archivePlayerAction,
  createPlayerAction,
  type PlayerActionState,
} from "@/app/(app)/spieler/actions";

const initialPlayerActionState: PlayerActionState = { status: "idle", message: "" };

export function CreatePlayerControl() {
  const [state, formAction, pending] = useActionState(createPlayerAction, initialPlayerActionState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md bg-[#77B300] px-4 py-2.5 text-sm font-bold text-white">
        <Plus size={17} /> Spieler anlegen
      </summary>
      <form ref={formRef} action={formAction} className="absolute right-0 z-20 mt-2 w-80 rounded-lg border border-zinc-200 bg-white p-4 shadow-xl">
        <label htmlFor="player-name" className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Name</label>
        <input id="player-name" name="name" required minLength={2} maxLength={80} autoComplete="off" autoFocus className="mt-2 w-full rounded-md border border-zinc-300 px-3 py-2.5 text-sm" />
        {state.message ? <p aria-live="polite" className={`mt-3 text-xs ${state.status === "error" ? "text-red-700" : "text-lime-700"}`}>{state.message}</p> : null}
        <button type="submit" disabled={pending} className="mt-4 w-full cursor-pointer rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-50">
          {pending ? "Wird angelegt …" : "Spieler speichern"}
        </button>
      </form>
    </details>
  );
}

export function ArchivePlayerControl({ playerId, playerName }: { playerId: string; playerName: string }) {
  const archiveAction = archivePlayerAction.bind(null, playerId);
  const [state, formAction, pending] = useActionState(archiveAction, initialPlayerActionState);

  return (
    <details className="relative">
      <summary aria-label={`${playerName} archivieren`} title="Spieler archivieren" className="grid size-8 cursor-pointer list-none place-items-center rounded text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600">
        <Archive size={17} />
      </summary>
      <form action={formAction} className="absolute right-0 z-10 mt-2 w-72 rounded-lg border border-zinc-200 bg-white p-4 text-left shadow-xl">
        <strong className="text-sm">{playerName} archivieren?</strong>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">Vergangene Spiele bleiben erhalten. Der Spieler verschwindet aus dem zentralen Pool.</p>
        {state.message ? <p aria-live="polite" className="mt-2 text-xs text-red-700">{state.message}</p> : null}
        <button type="submit" disabled={pending} className="mt-3 w-full cursor-pointer rounded-md bg-red-700 px-3 py-2 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-50">
          {pending ? "Wird archiviert …" : "Archivierung bestätigen"}
        </button>
      </form>
    </details>
  );
}
