import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { demoMatches, demoPlayers } from "@/lib/demo-data";
import { calculateStatistics } from "@/lib/domain/statistics";

export default async function PlayerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = demoPlayers.find((entry) => entry.id === id);
  if (!player) notFound();
  const stats = calculateStatistics(demoPlayers, demoMatches).get(id)!;
  const playerById = new Map(demoPlayers.map((entry) => [entry.id, entry]));
  const games = demoMatches.filter((match) => [...match.teamA, ...match.teamB].includes(id)).reverse();
  return <><PageHeader eyebrow="Spielerprofil · Gesamte Zeit" title={player.name} description={`${stats.games} Spiele im aktuellen Datenstand`} /><div className="grid grid-cols-[1fr_1.5fr] gap-4 p-10"><section className="rounded-lg border border-zinc-200 bg-white p-6"><h2 className="text-lg font-black">Kennzahlen</h2><div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded border border-zinc-200 bg-zinc-200">{[["Spiele",stats.games],["Siege",stats.wins],["Siegquote",`${Math.round(stats.winRate*100)} %`],["Tordifferenz",`${stats.goalDifference>0?"+":""}${stats.goalDifference}`],["Tore",stats.goalsFor],["Gegentore",stats.goalsAgainst]].map(([label,value])=><div key={label} className="bg-white p-4"><span className="block text-[9px] font-black uppercase tracking-wider text-zinc-400">{label}</span><strong className="mt-1 block text-2xl">{value}</strong></div>)}</div></section><section className="rounded-lg border border-zinc-200 bg-white p-6"><h2 className="text-lg font-black">Spiele</h2><div className="mt-4">{games.map((game)=><div key={game.id} className="grid min-h-14 grid-cols-[55px_1fr_60px_1fr] items-center border-t border-zinc-100 text-xs"><span className="text-zinc-400">#{game.number}</span><strong>{game.teamA.map((playerId)=>playerById.get(playerId)?.name).join(" · ")}</strong><span className="text-center text-lg font-black">{game.scoreA}:{game.scoreB}</span><strong>{game.teamB.map((playerId)=>playerById.get(playerId)?.name).join(" · ")}</strong></div>)}</div></section></div></>;
}
