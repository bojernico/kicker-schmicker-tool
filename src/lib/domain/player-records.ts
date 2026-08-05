import type { CompletedMatch, PlayerId } from "./types";

export type PlayerRecord = {
  playerId: PlayerId;
  games: number;
  wins: number;
  losses: number;
};

export function derivePlayerRecords(playerId: PlayerId, matches: CompletedMatch[]): {
  partners: PlayerRecord[];
  opponents: PlayerRecord[];
} {
  const partners = new Map<PlayerId, PlayerRecord>();
  const opponents = new Map<PlayerId, PlayerRecord>();

  for (const match of matches) {
    const playsForA = match.teamA.includes(playerId);
    const ownTeam = playsForA ? match.teamA : match.teamB;
    if (!ownTeam.includes(playerId)) continue;

    const otherTeam = playsForA ? match.teamB : match.teamA;
    const won = playsForA ? match.scoreA > match.scoreB : match.scoreB > match.scoreA;
    updateRecord(partners, ownTeam.find((id) => id !== playerId)!, won);
    for (const opponentId of otherTeam) updateRecord(opponents, opponentId, won);
  }

  return { partners: sortRecords(partners), opponents: sortRecords(opponents) };
}

function updateRecord(records: Map<PlayerId, PlayerRecord>, playerId: PlayerId, won: boolean): void {
  const record = records.get(playerId) ?? { playerId, games: 0, wins: 0, losses: 0 };
  record.games += 1;
  record.wins += won ? 1 : 0;
  record.losses += won ? 0 : 1;
  records.set(playerId, record);
}

function sortRecords(records: Map<PlayerId, PlayerRecord>): PlayerRecord[] {
  return [...records.values()].sort((a, b) => b.games - a.games || b.wins - a.wins || a.playerId.localeCompare(b.playerId));
}
