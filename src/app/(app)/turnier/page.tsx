import { PageHeader } from "@/components/page-header";
import { CreateTournamentForm } from "@/components/create-tournament-form";
import { TournamentManagement } from "@/components/tournament-management";
import { TournamentWorkspace } from "@/components/tournament-workspace";
import { getActiveTournamentReadModel } from "@/lib/data/tournaments";

export const metadata = { title: "Aktives Turnier" };

export default async function TournamentPage() {
  const model = await getActiveTournamentReadModel();

  if (!model) {
    const now = new Date();
    const quarter = `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
    return (
      <>
        <PageHeader eyebrow="Aktives Turnier" title="Kein aktives Turnier" description="Lege ein Turnier an, um Teilnehmer und Spiele zu verwalten." />
        <div className="p-10"><CreateTournamentForm defaultName={`softaware ${quarter.replace("-", " ")}`} quarter={quarter} /></div>
      </>
    );
  }

  const startedAt = new Intl.DateTimeFormat("de-AT", { dateStyle: "long" }).format(new Date(model.tournament.startedAt));

  return (
    <>
      <PageHeader eyebrow="Aktives Turnier" title={model.tournament.name} description={`Gestartet am ${startedAt}`} action={<div className="flex items-center gap-5"><span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em]"><i className="size-2 rounded-full bg-[#77B300] ring-4 ring-lime-100" /> Aktiv</span><TournamentManagement tournamentId={model.tournament.id} name={model.tournament.name} availablePlayers={model.availablePlayers} hasPendingMatch={Boolean(model.pendingMatch)} /></div>} />
      <TournamentWorkspace
        tournamentId={model.tournament.id}
        initialPlayers={model.participants}
        initialMatches={model.matches}
        initialPending={model.pendingMatch}
      />
    </>
  );
}
