"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, CircleAlert, Plus, Trash2, Trophy } from "lucide-react";
import { canGenerateMatch, isValidFinalScore } from "@/lib/domain/rules";
import { calculateStatistics, rankPlayers } from "@/lib/domain/statistics";
import type { CompletedMatch, PendingMatch, Player } from "@/lib/domain/types";
import {
  deleteLatestMatchAction,
  generatePendingMatchAction,
  recordFinalScoreAction,
  setParticipantActiveAction,
  type TournamentActionResult,
} from "@/app/(app)/turnier/actions";

export function TournamentWorkspace({
  tournamentId,
  initialPlayers,
  initialMatches,
  initialPending,
}: {
  tournamentId: string;
  initialPlayers: Player[];
  initialMatches: CompletedMatch[];
  initialPending: PendingMatch | null;
}) {
  const [isMutating, startMutation] = useTransition();
  const players = initialPlayers;
  const matches = initialMatches;
  const pending = initialPending;
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [notice, setNotice] = useState<{ kind: "info" | "pending" | "success" | "error"; message: string }>({
    kind: "info",
    message: initialPending ? `Offenes Spiel #${initialPending.number} aus der Datenbank geladen.` : "Bereit für das nächste Spiel",
  });
  const playerById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const stats = useMemo(() => calculateStatistics(players, matches), [players, matches]);
  const ranking = useMemo(() => rankPlayers(stats.values()), [stats]);
  const activeCount = players.filter((player) => player.active).length;
  const canGenerate = canGenerateMatch(activeCount, Boolean(pending));

  function createMatch() {
    runMutation(() => generatePendingMatchAction());
  }

  function togglePlayer(playerId: string) {
    const player = playerById.get(playerId)!;
    if (pending) {
      setNotice({ kind: "error", message: "Aktivstatus gesperrt: offenes Spiel zuerst abschließen oder löschen." });
      return;
    }
    runMutation(() => setParticipantActiveAction(tournamentId, playerId, !player.active));
  }

  function completeMatch() {
    if (!pending || !isValidFinalScore(scoreA, scoreB)) return;
    runMutation(() => recordFinalScoreAction(scoreA, scoreB));
  }

  function deleteLast() {
    runMutation(() => deleteLatestMatchAction());
  }

  function runMutation(operation: () => Promise<TournamentActionResult>) {
    setNotice({ kind: "pending", message: "Änderung wird gespeichert …" });
    startMutation(async () => {
      const result = await operation();
      setNotice({ kind: result.ok ? "success" : "error", message: result.message });
      if (result.ok) {
        setScoreA(0);
        setScoreB(0);
      }
    });
  }

  return (
    <div className="mx-auto max-w-[1450px] p-10">
      <div aria-live="polite" aria-busy={isMutating} className={`mb-4 flex items-center gap-3 rounded-md border px-4 py-3 text-sm ${notice.kind === "error" ? "border-red-200 bg-red-50 text-red-800" : notice.kind === "success" ? "border-lime-200 bg-lime-50 text-lime-900" : "border-zinc-200 bg-white text-zinc-700"}`}>
        <CircleAlert size={17} /><span>{notice.message}</span><span className="ml-auto text-xs font-bold">{activeCount} aktiv · {matches.length} Spiele</span>
      </div>
      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-[0_12px_40px_rgba(30,35,30,.05)]">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
          <div><span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#77B300]">Spiel #{pending?.number ?? ((matches.at(-1)?.number ?? 0) + 1)}</span><h2 className="mt-1 text-xl font-black">{pending ? "Offenes Spiel" : "Nächste Paarung"}</h2></div>
          <span className="rounded bg-zinc-100 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">Faire Paarung · ein Tisch</span>
        </div>
        {pending ? (
          <div className="p-8">
            <div className="grid grid-cols-[1fr_230px_1fr] items-center gap-8">
              <Team label="Team Limette" ids={pending.teamA} playerById={playerById} />
              <div className="text-center"><div className="flex justify-center gap-5 text-8xl font-black tabular-nums tracking-[-0.1em]"><span>{scoreA}</span><span className="text-zinc-200">:</span><span>{scoreB}</span></div><span className="mt-2 block text-xs text-zinc-400">Ergebnis bis 5</span></div>
              <Team label="Team Anthrazit" ids={pending.teamB} playerById={playerById} align="right" />
            </div>
            <div className="mt-7 flex justify-center gap-8"><ScorePicker label="Team Limette" value={scoreA} onChange={(value) => { setScoreA(value); if (value === 5 && scoreB === 5) setScoreB(4); }} /><ScorePicker label="Team Anthrazit" value={scoreB} onChange={(value) => { setScoreB(value); if (value === 5 && scoreA === 5) setScoreA(4); }} /></div>
            <div className="mt-7 flex justify-center gap-3 border-t border-zinc-200 pt-6"><button onClick={deleteLast} disabled={isMutating} className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35"><Trash2 size={17} /> {isMutating ? "Speichert …" : "Löschen"}</button><button onClick={completeMatch} disabled={isMutating || !isValidFinalScore(scoreA, scoreB)} className="flex cursor-pointer items-center gap-2 rounded-md bg-[#77B300] px-5 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-35"><Check size={17} /> {isMutating ? "Speichert …" : "Spiel abschließen"}</button></div>
          </div>
        ) : (
          <div className="flex min-h-72 flex-col items-center justify-center p-10 text-center"><span className="grid size-16 place-items-center rounded-full bg-lime-50 text-[#77B300]"><Trophy size={31} /></span><h3 className="mt-5 text-2xl font-black">Kein offenes Spiel</h3><p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-500">Die nächste Paarung bevorzugt ausgeglichene Einsätze und vermeidet wiederholte Partner und Gegner.</p><button onClick={createMatch} disabled={isMutating || !canGenerate} className="mt-5 flex cursor-pointer items-center gap-2 rounded-md bg-[#77B300] px-5 py-3 text-sm font-black text-white shadow-lg shadow-lime-900/10 disabled:cursor-not-allowed disabled:opacity-35"><Plus size={18} /> {isMutating ? "Paarung wird erzeugt …" : "Nächstes Spiel erzeugen"}</button>{activeCount < 4 ? <span className="mt-3 text-xs font-bold text-red-600">Mindestens vier aktive Spieler erforderlich.</span> : null}</div>
        )}
      </section>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <section className="rounded-lg border border-zinc-200 bg-white p-5"><div className="mb-4 flex items-end justify-between"><div><span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#77B300]">Teilnehmer</span><h2 className="mt-1 text-lg font-black">Heute dabei</h2></div><strong className="text-xl text-[#77B300]">{activeCount}/{players.length}</strong></div><div className="grid grid-cols-2 gap-1">{players.map((player, index) => { const item = stats.get(player.id)!; return <button key={player.id} onClick={() => togglePlayer(player.id)} disabled={isMutating} className="flex cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"><Avatar name={player.name} index={index} /><span className="min-w-0 flex-1"><strong className="block text-sm">{player.name}</strong><small className="block text-[10px] text-zinc-500">{item.games} Spiele · {Math.round(item.winRate * 100)} %</small></span><i className={`size-2.5 rounded-full ${player.active ? "bg-[#77B300] ring-4 ring-lime-100" : "border border-zinc-300"}`} /></button>; })}</div></section>
        <section className="rounded-lg border border-zinc-200 bg-white p-5"><div className="mb-4"><span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#77B300]">Zwischenstand</span><h2 className="mt-1 text-lg font-black">Rangliste</h2></div><div>{ranking.slice(0, 5).map((entry, index) => { const player = playerById.get(entry.playerId)!; return <div key={entry.playerId} className="grid min-h-12 grid-cols-[28px_34px_1fr_55px_45px] items-center gap-2 border-t border-zinc-100 text-xs"><span className="text-center font-black text-zinc-400">{entry.rank ?? "—"}</span><Avatar name={player.name} index={index} small /><span><strong className="block">{player.name}</strong>{entry.provisional ? <small className="rounded bg-amber-100 px-1.5 py-0.5 text-[8px] font-black uppercase text-amber-800">Vorläufig</small> : null}</span><strong>{Math.round(entry.winRate * 100)} %</strong><span className={`text-right ${entry.goalDifference >= 0 ? "text-[#659900]" : "text-zinc-500"}`}>{entry.goalDifference > 0 ? "+" : ""}{entry.goalDifference}</span></div>; })}</div></section>
      </div>
      <button onClick={deleteLast} disabled={isMutating || (!pending && matches.length === 0)} className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-500 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-35"><Trash2 size={15} /> Letztes Spiel löschen</button>
    </div>
  );
}

function Team({ label, ids, playerById, align = "left" }: { label: string; ids: [string, string]; playerById: Map<string, Player>; align?: "left" | "right" }) {
  const entries = ids.map((id) => playerById.get(id)!);
  return <div className={align === "right" ? "text-right" : ""}><span className="text-[10px] font-black uppercase tracking-[0.15em] text-zinc-400">{label}</span><div className="mt-3 space-y-3">{entries.map((player, index) => <div key={player.id} className={`flex items-center gap-3 text-2xl font-black ${align === "right" ? "justify-end" : ""}`}>{align === "left" ? <Avatar name={player.name} index={index} /> : null}{player.name}{align === "right" ? <Avatar name={player.name} index={index + 2} /> : null}</div>)}</div></div>;
}

function ScorePicker({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <fieldset><legend className="sr-only">{label}</legend><div className="flex overflow-hidden rounded-md border border-zinc-200">{[0, 1, 2, 3, 4, 5].map((score) => <button key={score} onClick={() => onChange(score)} aria-pressed={value === score} className={`size-9 cursor-pointer border-r border-zinc-200 text-xs font-black last:border-0 ${value === score ? "bg-zinc-900 text-white" : "bg-white hover:bg-zinc-50"}`}>{score}</button>)}</div></fieldset>;
}

export function Avatar({ name, index, small = false }: { name: string; index: number; small?: boolean }) {
  const colors = ["bg-lime-100 text-lime-800", "bg-sky-100 text-sky-800", "bg-orange-100 text-orange-800", "bg-violet-100 text-violet-800", "bg-yellow-100 text-yellow-800", "bg-rose-100 text-rose-800"];
  return <span className={`grid shrink-0 place-items-center rounded-full text-[10px] font-black ${small ? "size-8" : "size-10"} ${colors[index % colors.length]}`}>{name.slice(0, 1).toUpperCase()}</span>;
}
