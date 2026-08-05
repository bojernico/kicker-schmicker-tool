import { Archive } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ReopenTournamentControl } from "@/components/tournament-management";
import { getTournamentArchive } from "@/lib/data/tournaments";

export const metadata = { title: "Turnierarchiv" };

export default async function ArchivePage() {
  const entries = await getTournamentArchive();

  return <><PageHeader eyebrow="Historie" title="Turnierarchiv" description="Abgeschlossene native und importierte Turniere." /><div className="p-10">{entries.length === 0 ? <div className="flex min-h-80 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-white text-center"><span className="grid size-14 place-items-center rounded-full bg-zinc-100 text-zinc-400"><Archive /></span><h2 className="mt-4 text-xl font-black">Noch keine archivierten Turniere</h2><p className="mt-2 max-w-md text-sm text-zinc-500">Archive erscheinen hier nach dem ersten Turnierabschluss oder bestätigten Import.</p></div> : <div className="space-y-3">{entries.map(({ tournament, participantCount, matchCount }) => <article key={tournament.id} className="grid grid-cols-[1fr_130px_130px_180px] items-center rounded-lg border border-zinc-200 bg-white p-5"><div><span className="text-[10px] font-black uppercase tracking-wider text-[#77B300]">{tournament.quarter} · {sourceLabel(tournament.source)}</span><h2 className="mt-1 text-lg font-black">{tournament.name}</h2><p className="mt-1 text-xs text-zinc-500">{formatDate(tournament.startedAt)} – {tournament.endedAt ? formatDate(tournament.endedAt) : "importiert"}</p></div><Metric label="Teilnehmer" value={participantCount} /><Metric label="Spiele" value={matchCount} /><div className="justify-self-end">{tournament.source === "native" && tournament.status === "completed" ? <ReopenTournamentControl tournamentId={tournament.id} /> : <span className="rounded bg-zinc-100 px-2 py-1 text-[10px] font-black uppercase text-zinc-500">Unveränderlich</span>}</div></article>)}</div>}</div></>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div><strong className="block text-xl">{value}</strong><span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">{label}</span></div>;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("de-AT", { dateStyle: "medium" }).format(new Date(value));
}

function sourceLabel(source: "native" | "kickertool" | "csv"): string {
  return source === "native" ? "Nativ" : source === "kickertool" ? "Kickertool" : "CSV";
}
