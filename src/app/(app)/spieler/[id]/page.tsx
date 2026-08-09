import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { calculateStatistics } from "@/lib/domain/statistics";
import { derivePlayerRecords, type PlayerRecord } from "@/lib/domain/player-records";
import { getPlayerProfileReadModel } from "@/lib/data/tournaments";

export default async function PlayerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ zeitraum?: string | string[] }>;
}) {
  const { id } = await params;
  const model = await getPlayerProfileReadModel(id);
  if (!model) notFound();

  const requestedPeriod = (await searchParams).zeitraum;
  const period = typeof requestedPeriod === "string" && model.quarters.includes(requestedPeriod) ? requestedPeriod : "gesamt";
  const matches = period === "gesamt" ? model.matches : model.matches.filter((match) => match.quarter === period);
  const stats = calculateStatistics([model.player], matches).get(model.player.id)!;
  const playerById = new Map(model.players.map((entry) => [entry.id, entry]));
  const records = derivePlayerRecords(model.player.id, matches);
  const games = matches.toReversed();
  const periodLabel = period === "gesamt" ? "Gesamte Zeit" : formatQuarter(period);

  return (
    <>
      <PageHeader backHref="/spieler" backLabel="Zurück zum Spielerpool" eyebrow={`Spielerprofil · ${periodLabel}`} title={model.player.name} description={`${stats.games} abgeschlossene Spiele`} action={<PeriodFilter playerId={model.player.id} period={period} quarters={model.quarters} />} />
      <div className="grid grid-cols-[1fr_1.5fr] gap-4 p-10">
        <div className="space-y-4">
          <section className="rounded-lg border border-zinc-200 bg-white p-6">
            <h2 className="text-lg font-black">Kennzahlen</h2>
            <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded border border-zinc-200 bg-zinc-200">
              {[["Spiele", stats.games], ["Siege", stats.wins], ["Siegquote", `${Math.round(stats.winRate * 100)} %`], ["Tordifferenz", `${stats.goalDifference > 0 ? "+" : ""}${stats.goalDifference}`], ["Tore", stats.goalsFor], ["Gegentore", stats.goalsAgainst]].map(([label, value]) => <div key={label} className="bg-white p-4"><span className="block text-[9px] font-black uppercase tracking-wider text-zinc-400">{label}</span><strong className="mt-1 block text-2xl">{value}</strong></div>)}
            </div>
          </section>
          <RecordList title="Partnerbilanz" records={records.partners} playerById={playerById} />
          <RecordList title="Gegnerbilanz" records={records.opponents} playerById={playerById} />
        </div>
        <section className="rounded-lg border border-zinc-200 bg-white p-6">
          <h2 className="text-lg font-black">Spiele · neueste zuerst</h2>
          {games.length === 0 ? <div className="mt-4 rounded-md border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500">Für diesen Zeitraum wurden keine abgeschlossenen Spiele gefunden.</div> : <div className="mt-4">{games.map((game) => <div key={game.id} className="grid min-h-20 grid-cols-[75px_1fr_60px_1fr] items-center border-t border-zinc-100 text-xs"><span className="text-zinc-400"><strong className="block text-zinc-600">#{game.number}</strong>{new Intl.DateTimeFormat("de-AT", { day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date(game.completedAt))}<small className="mt-1 block">{game.quarter}</small></span><strong>{game.teamA.map((playerId) => playerById.get(playerId)?.name).join(" · ")}</strong><span className="text-center text-lg font-black">{game.scoreA}:{game.scoreB}</span><strong>{game.teamB.map((playerId) => playerById.get(playerId)?.name).join(" · ")}</strong></div>)}</div>}
        </section>
      </div>
    </>
  );
}

function PeriodFilter({ playerId, period, quarters }: { playerId: string; period: string; quarters: string[] }) {
  return <nav aria-label="Zeitraum" className="flex overflow-hidden rounded-md border border-zinc-200 bg-white">{["gesamt", ...quarters].map((value) => <Link key={value} href={value === "gesamt" ? `/spieler/${playerId}` : `/spieler/${playerId}?zeitraum=${value}`} aria-current={period === value ? "page" : undefined} className={`px-3 py-2 text-xs font-bold ${period === value ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-50"}`}>{value === "gesamt" ? "Gesamte Zeit" : formatQuarter(value)}</Link>)}</nav>;
}

function RecordList({ title, records, playerById }: { title: string; records: PlayerRecord[]; playerById: Map<string, { name: string }> }) {
  return <section className="rounded-lg border border-zinc-200 bg-white p-6"><h2 className="text-lg font-black">{title}</h2>{records.length === 0 ? <p className="mt-3 text-sm text-zinc-500">Noch keine Daten in diesem Zeitraum.</p> : <div className="mt-3">{records.map((record) => <div key={record.playerId} className="grid min-h-11 grid-cols-[1fr_60px_70px] items-center border-t border-zinc-100 text-xs"><strong>{playerById.get(record.playerId)?.name ?? "Unbekannt"}</strong><span>{record.games} Spiele</span><span className="text-right font-bold text-zinc-600">{record.wins}:{record.losses}</span></div>)}</div>}</section>;
}

function formatQuarter(quarter: string): string {
  const [year, value] = quarter.split("-");
  return `${value} ${year}`;
}
