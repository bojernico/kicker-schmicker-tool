export function isValidFinalScore(scoreA: number, scoreB: number): boolean {
  return (
    (scoreA === 5 && scoreB >= 0 && scoreB <= 4) ||
    (scoreB === 5 && scoreA >= 0 && scoreA <= 4)
  );
}

export function canGenerateMatch(activePlayerCount: number, hasPendingMatch: boolean): boolean {
  return activePlayerCount >= 4 && !hasPendingMatch;
}
