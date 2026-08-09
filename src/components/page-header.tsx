import type { Route } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  backHref,
  backLabel,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  backHref?: Route;
  backLabel?: string;
}) {
  return (
    <header className="flex items-end justify-between border-b border-zinc-200 bg-white px-10 py-7">
      <div>{backHref ? <Link href={backHref} className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 hover:text-zinc-900"><ArrowLeft size={15} />{backLabel ?? "Zurück"}</Link> : null}<p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#77B300]">{eyebrow}</p><h1 className="mt-1 text-3xl font-black tracking-[-0.045em]">{title}</h1>{description ? <p className="mt-2 text-sm text-zinc-500">{description}</p> : null}</div>
      {action}
    </header>
  );
}
