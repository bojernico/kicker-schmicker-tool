export type PlayerId = string;

export type Player = {
  id: PlayerId;
  name: string;
  active: boolean;
};

export type CompletedMatch = {
  id: string;
  number: number;
  teamA: [PlayerId, PlayerId];
  teamB: [PlayerId, PlayerId];
  scoreA: number;
  scoreB: number;
  completedAt: string;
};

export type PendingMatch = {
  number: number;
  teamA: [PlayerId, PlayerId];
  teamB: [PlayerId, PlayerId];
};

export type PlayerStats = {
  playerId: PlayerId;
  games: number;
  wins: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  goalDifferencePerGame: number;
  winRate: number;
  lastPlayedAt: string | null;
};

export type RankedPlayer = PlayerStats & {
  rank: number | null;
  provisional: boolean;
};
