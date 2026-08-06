"use client";

import { useActionState } from "react";
import { Trophy } from "lucide-react";
import {
  createTournamentFormAction,
  type TournamentFormState,
} from "@/app/(app)/turnier/actions";

const initialTournamentFormState: TournamentFormState = { status: "idle", message: "" };

export function CreateTournamentForm({ defaultName, quarter }: { defaultName: string; quarter: string }) {
  const [state, formAction, pending] = useActionState(createTournamentFormAction, initialTournamentFormState);

  return (
    <form action={formAction} className="mx-auto max-w-xl rounded-lg border border-zinc-200 bg-white p-8 text-left shadow-[0_12px_40px_rgba(30,35,30,.05)]">
      <span className="grid size-14 place-items-center rounded-full bg-lime-50 text-[#77B300]"><Trophy size={27} /></span>
      <h2 className="mt-5 text-2xl font-black">Quartalsturnier anlegen</h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-500">Danach kannst du Spieler aus dem zentralen Pool hinzufügen und die erste Paarung erzeugen.</p>
      <div className="mt-6 grid grid-cols-[1fr_130px] gap-3">
        <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Turniername<input name="name" defaultValue={defaultName} required maxLength={100} className="mt-2 block w-full rounded-md border border-zinc-300 px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-zinc-900" /></label>
        <label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Quartal<input name="quarter" defaultValue={quarter} required pattern="\d{4}-Q[1-4]" className="mt-2 block w-full rounded-md border border-zinc-300 px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-zinc-900" /></label>
      </div>
      {state.message ? <p aria-live="polite" className={`mt-4 rounded-md px-3 py-2 text-xs ${state.status === "error" ? "bg-red-50 text-red-700" : "bg-lime-50 text-lime-800"}`}>{state.message}</p> : null}
      <button type="submit" disabled={pending} className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#77B300] px-5 py-3 text-sm font-black text-white disabled:cursor-wait disabled:opacity-50">
        <Trophy size={17} /> {pending ? "Turnier wird angelegt …" : "Turnier anlegen"}
      </button>
    </form>
  );
}
