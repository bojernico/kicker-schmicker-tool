import type { CompletedMatch, Player, PlayerId, PlayerStats, RankedPlayer } from "./types";

export function calculateStatistics(players: Player[], matches: CompletedMatch[]): Map<PlayerId, PlayerStats> {
  const stats = new Map<PlayerId, PlayerStats>(
    players.map((player) => [player.id, {
      playerId: player.id,
      games: 0,
      wins: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      goalDifferencePerGame: 0,
      winRate: 0.5,
      lastPlayedAt: null,
    }]),
  );

  for (const match of matches) {
    const aWon = match.scoreA > match.scoreB;
    updateTeam(stats, match.teamA, match.scoreA, match.scoreB, aWon, match.completedAt);
    updateTeam(stats, match.teamB, match.scoreB, match.scoreA, !aWon, match.completedAt);
  }

  for (const playerStats of stats.values()) {
    playerStats.winRate = playerStats.games === 0 ? 0.5 : playerStats.wins / playerStats.games;
    playerStats.goalDifference = playerStats.goalsFor - playerStats.goalsAgainst;
    playerStats.goalDifferencePerGame = playerStats.games === 0 ? 0 : playerStats.goalDifference / playerStats.games;
  }

  return stats;
}

function updateTeam(
  stats: Map<PlayerId, PlayerStats>,
  team: [PlayerId, PlayerId],
  goalsFor: number,
  goalsAgainst: number,
  won: boolean,
  completedAt: string,
) {
  for (const playerId of team) {
    const player = stats.get(playerId);
    if (!player) continue;
    player.games += 1;
    player.wins += won ? 1 : 0;
    player.losses += won ? 0 : 1;
    player.goalsFor += goalsFor;
    player.goalsAgainst += goalsAgainst;
    if (!player.lastPlayedAt || completedAt > player.lastPlayedAt) player.lastPlayedAt = completedAt;
  }
}

export function rankPlayers(stats: Iterable<PlayerStats>, minimumOfficialGames = 10): RankedPlayer[] {
  const sorted = [...stats].sort((a, b) =>
    b.winRate - a.winRate ||
    b.goalDifferencePerGame - a.goalDifferencePerGame ||
    b.games - a.games ||
    a.playerId.localeCompare(b.playerId),
  );

  let officialRank = 0;
  return sorted.map((player) => {
    const provisional = player.games < minimumOfficialGames;
    if (!provisional) officialRank += 1;
    return { ...player, provisional, rank: provisional ? null : officialRank };
  });
}
