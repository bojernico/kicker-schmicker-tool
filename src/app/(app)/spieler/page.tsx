import Link from "next/link";
import { Archive, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/tournament-workspace";
import { getPlayerPoolReadModel } from "@/lib/data/tournaments";

export const metadata = { title: "Spielerpool" };

export default async function PlayersPage() {
  const model = await getPlayerPoolReadModel();
  const stats = new Map(model.statistics.map((entry) => [entry.playerId, entry]));
  return <><PageHeader eyebrow="Zentraler Pool" title="Spieler" description="Spieler bleiben über alle Quartale erhalten und werden nur archiviert." action={<button className="flex items-center gap-2 rounded-md bg-[#77B300] px-4 py-2.5 text-sm font-bold text-white"><Plus size={17} /> Spieler anlegen</button>} /><div className="grid grid-cols-3 gap-4 p-10">{model.players.map((player, index) => { const item = stats.get(player.id); if (!item) return null; return <Link key={player.id} href={`/spieler/${player.id}`} className="group rounded-lg border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-lime-300 hover:shadow-lg"><div className="flex items-center gap-3"><Avatar name={player.name} index={index} /><div className="min-w-0 flex-1"><h2 className="font-black">{player.name}</h2><span className="text-[10px] text-zinc-500">{player.active ? "Im aktuellen Turnier aktiv" : "Heute inaktiv"}</span></div><Archive size={17} className="text-zinc-300 group-hover:text-zinc-500" /></div><div className="mt-5 grid grid-cols-3 border-t border-zinc-100 pt-4 text-center"><Metric label="Spiele" value={item.games} /><Metric label="Siege" value={item.wins} /><Metric label="Quote" value={`${Math.round(item.winRate * 100)} %`} /></div></Link>; })}</div></>;
}

function Metric({ label, value }: { label: string; value: string | number }) { return <div><strong className="block text-lg">{value}</strong><span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">{label}</span></div>; }
