import { PageHeader } from "@/components/page-header";
import { TournamentWorkspace } from "@/components/tournament-workspace";
import { demoMatches, demoPlayers } from "@/lib/demo-data";

export const metadata = { title: "Aktives Turnier" };

export default function TournamentPage() {
  return (
    <>
      <PageHeader eyebrow="Aktives Turnier" title="softaware 2026 Q3" description="Gestartet am 1. Juli 2026" action={<div className="flex items-center gap-5"><span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em]"><i className="size-2 rounded-full bg-[#77B300] ring-4 ring-lime-100" /> Aktiv</span><button className="rounded-md border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold hover:bg-zinc-50">Turnier verwalten</button></div>} />
      <TournamentWorkspace initialPlayers={demoPlayers} initialMatches={demoMatches} />
    </>
  );
}
