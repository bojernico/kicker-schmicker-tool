"use client";

import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initialState);

  return (
    <form action={action} className="mt-8 space-y-5">
      <label className="block">
        <span className="mb-2 block text-xs font-extrabold uppercase tracking-[0.14em] text-zinc-500">Benutzername</span>
        <input name="username" autoComplete="username" required className="w-full rounded-md border border-zinc-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-lime-600 focus:ring-4 focus:ring-lime-600/10" />
      </label>
      <label className="block">
        <span className="mb-2 block text-xs font-extrabold uppercase tracking-[0.14em] text-zinc-500">Passwort</span>
        <input name="password" type="password" autoComplete="current-password" required className="w-full rounded-md border border-zinc-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-lime-600 focus:ring-4 focus:ring-lime-600/10" />
      </label>
      {state.error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</p> : null}
      <button disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-md bg-[#77B300] px-4 py-3 font-bold text-white shadow-lg shadow-lime-900/10 transition hover:bg-[#659900] disabled:cursor-wait disabled:opacity-60">
        <LogIn size={18} /> {pending ? "Anmeldung läuft …" : "Anmelden"}
      </button>
    </form>
  );
}
