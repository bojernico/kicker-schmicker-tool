export function Logo({ compact = false, inverted = false }: { compact?: boolean; inverted?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`grid size-10 -skew-x-6 place-items-center text-xl font-black ${inverted ? "bg-white text-zinc-950" : "bg-zinc-900 text-white"}`}>S<span className="text-[#77B300]">/</span></span>
      {!compact ? <span className="text-xl font-black leading-[0.78] tracking-[-0.05em]">softaware<span className="mt-1 block text-[10px] uppercase tracking-[0.32em] text-[#77B300]">kick</span></span> : null}
    </div>
  );
}
