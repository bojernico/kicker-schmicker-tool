export default function AppLoading() {
  return (
    <div aria-label="Inhalte werden geladen" aria-busy="true">
      <div className="border-b border-zinc-200 bg-white px-10 py-7">
        <div className="h-3 w-28 animate-pulse rounded bg-lime-100" />
        <div className="mt-3 h-9 w-64 animate-pulse rounded bg-zinc-200" />
        <div className="mt-3 h-4 w-96 animate-pulse rounded bg-zinc-100" />
      </div>
      <div className="grid grid-cols-2 gap-4 p-10">
        <div className="h-72 animate-pulse rounded-lg border border-zinc-200 bg-white" />
        <div className="h-72 animate-pulse rounded-lg border border-zinc-200 bg-white" />
      </div>
    </div>
  );
}
