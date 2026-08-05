import { calculateStatistics } from "./statistics";
import type { CompletedMatch, PendingMatch, Player, PlayerId } from "./types";

type Candidate = PendingMatch & {
  partnerRepeats: number;
  opponentRepeats: number;
  strengthDelta: number;
};

export function generatePairing(
  players: Player[],
  matches: CompletedMatch[],
  nextMatchNumber: number,
  random: () => number = Math.random,
): PendingMatch | null {
  const active = players.filter((player) => player.active);
  if (active.length < 4) return null;

  const stats = calculateStatistics(players, matches);
  const selected = [...active]
    .sort((a, b) => {
      const aStats = stats.get(a.id)!;
      const bStats = stats.get(b.id)!;
      return aStats.games - bStats.games || compareLastPlayed(aStats.lastPlayedAt, bStats.lastPlayedAt) || a.id.localeCompare(b.id);
    })
    .slice(0, 4)
    .map((player) => player.id) as [PlayerId, PlayerId, PlayerId, PlayerId];

  const [a, b, c, d] = selected;
  const splits: Array<[[PlayerId, PlayerId], [PlayerId, PlayerId]]> = [
    [[a, b], [c, d]],
    [[a, c], [b, d]],
    [[a, d], [b, c]],
  ];

  const candidates = splits.map(([teamA, teamB]): Candidate => ({
    number: nextMatchNumber,
    teamA,
    teamB,
    partnerRepeats: pairCount(matches, teamA, "partner") + pairCount(matches, teamB, "partner"),
    opponentRepeats: crossOpponentCount(matches, teamA, teamB),
    strengthDelta: Math.abs(teamStrength(teamA, stats) - teamStrength(teamB, stats)),
  }));

  candidates.sort((left, right) =>
    left.partnerRepeats - right.partnerRepeats ||
    left.opponentRepeats - right.opponentRepeats ||
    left.strengthDelta - right.strengthDelta,
  );

  const best = candidates[0];
  const equivalent = candidates.filter((candidate) =>
    candidate.partnerRepeats === best.partnerRepeats &&
    candidate.opponentRepeats === best.opponentRepeats &&
    Math.abs(candidate.strengthDelta - best.strengthDelta) < Number.EPSILON,
  );
  const selectedCandidate = equivalent[Math.floor(random() * equivalent.length)];

  return {
    number: selectedCandidate.number,
    teamA: selectedCandidate.teamA,
    teamB: selectedCandidate.teamB,
  };
}

function compareLastPlayed(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a.localeCompare(b);
}

function teamStrength(team: [PlayerId, PlayerId], stats: ReturnType<typeof calculateStatistics>): number {
  return (stats.get(team[0])!.winRate + stats.get(team[1])!.winRate) / 2;
}

function pairCount(matches: CompletedMatch[], pair: [PlayerId, PlayerId], mode: "partner"): number {
  void mode;
  return matches.filter((match) => samePair(match.teamA, pair) || samePair(match.teamB, pair)).length;
}

function crossOpponentCount(matches: CompletedMatch[], teamA: [PlayerId, PlayerId], teamB: [PlayerId, PlayerId]): number {
  let total = 0;
  for (const match of matches) {
    const sides = new Map<PlayerId, "a" | "b">([
      ...match.teamA.map((id) => [id, "a"] as const),
      ...match.teamB.map((id) => [id, "b"] as const),
    ]);
    for (const left of teamA) {
      for (const right of teamB) {
        if (sides.has(left) && sides.has(right) && sides.get(left) !== sides.get(right)) total += 1;
      }
    }
  }
  return total;
}

function samePair(left: [PlayerId, PlayerId], right: [PlayerId, PlayerId]): boolean {
  return left.includes(right[0]) && left.includes(right[1]);
}
