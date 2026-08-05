import { PageHeader } from "@/components/page-header";
import { TournamentWorkspace } from "@/components/tournament-workspace";
import { getActiveTournamentReadModel } from "@/lib/data/tournaments";

export const metadata = { title: "Aktives Turnier" };

export default async function TournamentPage() {
  const model = await getActiveTournamentReadModel();

  if (!model) {
    return (
      <>
        <PageHeader eyebrow="Aktives Turnier" title="Kein aktives Turnier" description="Lege ein Turnier an, um Teilnehmer und Spiele zu verwalten." />
        <div className="p-10">
          <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500">
            In der Datenbank wurde kein aktives natives Turnier gefunden.
          </div>
        </div>
      </>
    );
  }

  const startedAt = new Intl.DateTimeFormat("de-AT", { dateStyle: "long" }).format(new Date(model.tournament.startedAt));

  return (
    <>
      <PageHeader eyebrow="Aktives Turnier" title={model.tournament.name} description={`Gestartet am ${startedAt}`} action={<div className="flex items-center gap-5"><span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em]"><i className="size-2 rounded-full bg-[#77B300] ring-4 ring-lime-100" /> Aktiv</span><button className="rounded-md border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold hover:bg-zinc-50">Turnier verwalten</button></div>} />
      <TournamentWorkspace
        tournamentId={model.tournament.id}
        initialPlayers={model.participants}
        initialMatches={model.matches}
        initialPending={model.pendingMatch}
      />
    </>
  );
}
