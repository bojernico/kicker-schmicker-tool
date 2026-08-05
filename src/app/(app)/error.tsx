"use client";

import { useEffect } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="p-10">
      <div className="flex min-h-80 flex-col items-center justify-center rounded-lg border border-red-200 bg-white p-10 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-red-50 text-red-700"><CircleAlert size={27} /></span>
        <h1 className="mt-5 text-2xl font-black">Die Daten konnten nicht geladen werden</h1>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-500">Bitte versuche es erneut. Falls der Fehler bestehen bleibt, kann die Fehler-ID im Serverprotokoll geprüft werden.</p>
        {error.digest ? <code className="mt-3 rounded bg-zinc-100 px-2 py-1 text-xs text-zinc-600">Fehler-ID: {error.digest}</code> : null}
        <button onClick={() => retry()} className="mt-5 flex cursor-pointer items-center gap-2 rounded-md bg-zinc-900 px-5 py-3 text-sm font-bold text-white"><RefreshCw size={17} /> Erneut versuchen</button>
      </div>
    </div>
  );
}
