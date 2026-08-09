import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { ArchivePlayerControl, CreatePlayerControl } from "@/components/player-controls";
import { Avatar } from "@/components/tournament-workspace";
import { getPlayerPoolReadModel } from "@/lib/data/tournaments";

export const metadata = { title: "Spielerpool" };

export default async function PlayersPage() {
  const model = await getPlayerPoolReadModel();
  const stats = new Map(model.statistics.map((entry) => [entry.playerId, entry]));
  return <><PageHeader eyebrow="Zentraler Pool" title="Spieler" description="Spieler bleiben über alle Quartale erhalten und werden nur archiviert." action={<CreatePlayerControl />} /><div className="p-10">{model.players.length === 0 ? <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-12 text-center"><h2 className="text-xl font-black">Noch keine Spieler</h2><p className="mt-2 text-sm text-zinc-500">Lege den ersten Spieler über die Schaltfläche oben an.</p></div> : <div className="grid grid-cols-3 gap-4">{model.players.map((player, index) => { const item = stats.get(player.id); if (!item) return null; return <article key={player.id} className="group rounded-lg border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-lime-300 hover:shadow-lg"><div className="flex items-center gap-3"><Avatar name={player.name} index={index} /><Link href={`/spieler/${player.id}`} className="min-w-0 flex-1 rounded"><h2 className="font-black">{player.name}</h2><span className="text-[10px] text-zinc-500">{player.active ? "Im aktuellen Turnier aktiv" : model.activeTournament ? "Derzeit nicht aktiv" : "Im Spielerpool"}</span></Link><ArchivePlayerControl playerId={player.id} playerName={player.name} /></div><Link href={`/spieler/${player.id}`} className="mt-5 grid grid-cols-3 rounded border-t border-zinc-100 pt-4 text-center"><Metric label="Spiele" value={item.games} /><Metric label="Siege" value={item.wins} /><Metric label="Quote" value={item.games === 0 ? "—" : `${Math.round(item.winRate * 100)} %`} /></Link></article>; })}</div>}</div></>;
}

function Metric({ label, value }: { label: string; value: string | number }) { return <div><strong className="block text-lg">{value}</strong><span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">{label}</span></div>; }
