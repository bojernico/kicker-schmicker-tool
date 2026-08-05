import { Archive } from "lucide-react";
import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Turnierarchiv" };

export default function ArchivePage() {
  return <><PageHeader eyebrow="Historie" title="Turnierarchiv" description="Abgeschlossene native und importierte Turniere." /><div className="p-10"><div className="flex min-h-80 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-white text-center"><span className="grid size-14 place-items-center rounded-full bg-zinc-100 text-zinc-400"><Archive /></span><h2 className="mt-4 text-xl font-black">Noch keine archivierten Turniere</h2><p className="mt-2 max-w-md text-sm text-zinc-500">Archive erscheinen hier nach dem ersten Turnierabschluss oder bestätigten Import.</p></div></div></>;
}
