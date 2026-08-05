"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Archive, ArrowRightLeft, ChartNoAxesColumnIncreasing, LogOut, Trophy, Users } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Logo } from "./logo";

const navigation = [
  { href: "/turnier", label: "Turnier", icon: Trophy },
  { href: "/rangliste", label: "Rangliste", icon: ChartNoAxesColumnIncreasing },
  { href: "/spieler", label: "Spielerpool", icon: Users },
  { href: "/archiv", label: "Archiv", icon: Archive },
  { href: "/import-export", label: "Import / Export", icon: ArrowRightLeft },
] as const;

export function AppShell({ username, children }: { username: string; children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="grid min-h-screen grid-cols-[220px_1fr] bg-[#f4f5f2]">
      <aside className="sticky top-0 flex h-screen flex-col border-r border-zinc-200 bg-white px-5 py-6">
        <div className="px-2 pb-8"><Logo /></div>
        <nav className="space-y-1" aria-label="Hauptnavigation">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link key={href} href={href} className={`flex items-center gap-3 rounded-md px-3 py-3 text-sm font-bold transition ${active ? "bg-lime-50 text-[#557f00] shadow-[inset_3px_0_#77B300]" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"}`}>
                <Icon size={19} strokeWidth={1.8} /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-zinc-200 pt-4">
          <div className="flex items-center gap-3 px-2">
            <span className="grid size-9 place-items-center rounded-full bg-zinc-900 text-[10px] font-black text-white">SA</span>
            <div className="min-w-0 flex-1"><strong className="block truncate text-sm">softaware</strong><span className="block truncate text-[10px] text-zinc-500">{username}</span></div>
            <form action={logout}><button aria-label="Abmelden" title="Abmelden" className="grid size-8 cursor-pointer place-items-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"><LogOut size={17} /></button></form>
          </div>
        </div>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
