import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/tournament-workspace";
import { getActiveTournamentReadModel } from "@/lib/data/tournaments";

export const metadata = { title: "Rangliste" };

export default async function RankingPage() {
  const model = await getActiveTournamentReadModel();
  const ranking = model?.ranking ?? [];
  const players = new Map(model?.participants.map((player) => [player.id, player]) ?? []);

  return <><PageHeader eyebrow={model?.tournament.quarter ?? "Aktuelles Quartal"} title="Rangliste" description="Siegquote, Tordifferenz pro Spiel und Spielanzahl entscheiden die Reihenfolge." /><div className="p-10">{ranking.length === 0 ? <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-12 text-center"><h2 className="text-xl font-black">Noch keine Rangliste</h2><p className="mt-2 text-sm text-zinc-500">Sobald ein aktives Turnier Teilnehmer hat, erscheinen sie hier.</p></div> : <><div className="overflow-hidden rounded-lg border border-zinc-200 bg-white"><div className="grid grid-cols-[70px_1fr_repeat(6,110px)] bg-zinc-100 px-5 py-3 text-[9px] font-black uppercase tracking-[0.12em] text-zinc-500"><span>Platz</span><span>Spieler</span><span>Spiele</span><span>Siege</span><span>Siegquote</span><span>Tore</span><span>Gegentore</span><span>Diff./Spiel</span></div>{ranking.map((entry, index) => { const player = players.get(entry.playerId); if (!player) return null; return <div key={entry.playerId} className="grid min-h-16 grid-cols-[70px_1fr_repeat(6,110px)] items-center border-t border-zinc-100 px-5 text-sm"><strong className="text-lg">{entry.rank ?? "—"}</strong><div className="flex items-center gap-3"><Avatar name={player.name} index={index} /><span><strong className="block">{player.name}</strong>{entry.provisional ? <small className="rounded bg-amber-100 px-1.5 py-0.5 text-[8px] font-black uppercase text-amber-800">Vorläufig</small> : null}</span></div><span>{entry.games}</span><span>{entry.wins}</span><strong>{Math.round(entry.winRate * 100)} %</strong><span>{entry.goalsFor}</span><span>{entry.goalsAgainst}</span><span className={entry.goalDifferencePerGame >= 0 ? "font-bold text-[#659900]" : "text-zinc-500"}>{entry.goalDifferencePerGame > 0 ? "+" : ""}{entry.goalDifferencePerGame.toFixed(2)}</span></div>; })}</div><p className="mt-4 text-xs text-zinc-500">Spieler mit weniger als zehn Spielen erscheinen an ihrer rechnerischen Position, erhalten aber noch keine offizielle Platznummer.</p></>}</div></>;
}
