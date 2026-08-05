import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen grid-cols-[1.15fr_0.85fr] bg-zinc-950 text-white">
      <section className="relative flex flex-col justify-between overflow-hidden p-14">
        <div className="absolute -right-40 top-1/2 size-[620px] -translate-y-1/2 rounded-full border border-white/5" />
        <div className="absolute -right-20 top-1/2 size-[420px] -translate-y-1/2 rounded-full border border-[#77B300]/20" />
        <Logo inverted />
        <div className="relative max-w-xl">
          <p className="mb-4 text-xs font-black uppercase tracking-[0.24em] text-[#9dd41c]">Ein Tisch. Ein Quartal. Faire Spiele.</p>
          <h1 className="text-6xl font-black leading-[0.95] tracking-[-0.06em]">Das laufende Turnier im Griff.</h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-zinc-400">Automatische Paarungen, schnelle Ergebniseingabe und Statistiken, die mehr erzählen als nur Siege.</p>
        </div>
        <p className="text-xs text-zinc-600">softaware Kickertool · interner Zugang</p>
      </section>
      <section className="flex items-center justify-center bg-zinc-100 p-12 text-zinc-900">
        <div className="w-full max-w-sm">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-[#77B300]">Geschützter Bereich</span>
          <h2 className="mt-3 text-4xl font-black tracking-[-0.04em]">Willkommen zurück</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-500">Melde dich mit dem gemeinsamen softaware-Zugang an.</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
