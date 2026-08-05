import type { CompletedMatch, Player } from "./domain/types";

export const demoPlayers: Player[] = [
  { id: "anna", name: "Anna", active: true },
  { id: "david", name: "David", active: true },
  { id: "mira", name: "Mira", active: true },
  { id: "jonas", name: "Jonas", active: true },
  { id: "leonie", name: "Leonie", active: true },
  { id: "paul", name: "Paul", active: false },
];

const rawMatches: Array<[[string, string], [string, string], number, number]> = [
  [["anna", "jonas"], ["mira", "david"], 5, 3],
  [["leonie", "david"], ["anna", "paul"], 4, 5],
  [["mira", "paul"], ["jonas", "leonie"], 5, 2],
  [["anna", "mira"], ["david", "jonas"], 5, 4],
  [["leonie", "jonas"], ["paul", "david"], 3, 5],
  [["anna", "david"], ["mira", "leonie"], 5, 1],
  [["paul", "jonas"], ["anna", "mira"], 2, 5],
  [["david", "leonie"], ["mira", "jonas"], 5, 4],
  [["anna", "leonie"], ["paul", "mira"], 5, 2],
  [["david", "mira"], ["jonas", "anna"], 3, 5],
  [["leonie", "paul"], ["david", "jonas"], 1, 5],
  [["mira", "jonas"], ["anna", "david"], 4, 5],
  [["anna", "paul"], ["leonie", "david"], 5, 0],
  [["jonas", "david"], ["mira", "leonie"], 5, 3],
  [["anna", "leonie"], ["mira", "paul"], 5, 4],
];

export const demoMatches: CompletedMatch[] = rawMatches.map(([teamA, teamB, scoreA, scoreB], index) => ({
  id: `demo-${index + 1}`,
  number: index + 17,
  teamA: teamA as [string, string],
  teamB: teamB as [string, string],
  scoreA,
  scoreB,
  completedAt: new Date(Date.UTC(2026, 6, 1 + index, 9 + (index % 7), 15)).toISOString(),
}));
