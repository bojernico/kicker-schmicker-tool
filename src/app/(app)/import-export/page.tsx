import { PageHeader } from "@/components/page-header";
import { ImportWorkspace } from "@/components/import-workspace";
import { getPlayerPool } from "@/lib/data/tournaments";
import { CsvWorkspace } from "@/components/csv-workspace";
import { getCsvExportOptions } from "@/lib/data/csv-export";

export const metadata = { title: "Import und Export" };

export default async function ImportExportPage() {
  const [players, tournaments] = await Promise.all([getPlayerPool(), getCsvExportOptions()]);
  return <><PageHeader eyebrow="Datenaustausch" title="Import / Export" description="Kickertool-JSON und das eigene CSV-ZIP-Format." /><div className="grid gap-4 p-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.6fr)] lg:p-10"><ImportWorkspace existingPlayers={players} /><CsvWorkspace tournaments={tournaments} existingPlayers={players} /></div></>;
}
