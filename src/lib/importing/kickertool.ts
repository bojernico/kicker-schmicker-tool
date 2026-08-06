import { z } from "zod";
import { normalizePlayerName } from "../domain/player-names";
import { isValidFinalScore } from "../domain/rules";

const idSchema = z.string().trim().min(1);
const playerSchema = z.object({
  _id: idSchema,
  _name: z.string().trim().min(1).max(200),
  removed: z.boolean().optional().default(false),
  deactivated: z.boolean().optional().default(false),
  markedForRemoval: z.boolean().optional().default(false),
});
const sideSchema = z.object({
  _id: idSchema,
  players: z.array(z.object({ _id: idSchema })).optional(),
  Players: z.array(z.object({ _id: idSchema })).optional(),
});
const teamSchema = sideSchema;
const setSchema = z.object({ team1: z.number().int().optional(), team2: z.number().int().optional() });
const disciplineSchema = z.object({ sets: z.array(setSchema).optional().default([]) });
const playSchema = z.object({
  _id: idSchema,
  valid: z.boolean().optional().default(false),
  deactivated: z.boolean().optional().default(false),
  skipped: z.boolean().optional().default(false),
  timeEnd: z.number().int().nonnegative().optional(),
  team1Result: z.number().int().nonnegative().optional(),
  team2Result: z.number().int().nonnegative().optional(),
  team1: sideSchema.optional(),
  team2: sideSchema.optional(),
  disciplines: z.array(disciplineSchema).optional().default([]),
});
const roundSchema = z.object({ name: z.string().optional().default(""), plays: z.array(playSchema).optional().default([]) });
const levelSchema = z.object({ name: z.string().optional().default(""), plays: z.array(playSchema).optional().default([]) });
const knockOutSchema = z.object({
  levels: z.array(levelSchema).optional().default([]),
  leftLevels: z.array(levelSchema).optional().default([]),
  third: levelSchema.optional(),
});
const legacyTournamentSchema = z.object({
  _id: idSchema,
  type: z.literal("Tournament").optional(),
  name: z.string().trim().min(1).max(200),
  created: z.iso.datetime({ offset: true }).optional(),
  players: z.array(playerSchema).min(1),
  teams: z.array(teamSchema).optional().default([]),
  rounds: z.array(roundSchema).optional().default([]),
  ko: z.array(knockOutSchema).optional().default([]),
});

const modernPersonSchema = z.object({
  _id: idSchema,
  name: z.string().trim().min(1).max(200),
  removed: z.boolean().optional().default(false),
  deactivated: z.boolean().optional().default(false),
  markedForRemoval: z.boolean().optional().default(false),
});
const modernParticipantSchema = modernPersonSchema.extend({
  players: z.array(modernPersonSchema).optional().default([]),
});
const modernSetSchema = z.object({
  scores: z.tuple([
    z.number().int().nonnegative().nullable(),
    z.number().int().nonnegative().nullable(),
  ]).nullish().transform((value) => value ?? undefined),
});
const modernDisciplineSchema = z.object({ sets: z.array(modernSetSchema).optional().default([]) });
const modernMatchSchema = z.object({
  _id: idSchema,
  valid: z.boolean().optional().default(false),
  deactivated: z.boolean().optional().default(false),
  skipped: z.boolean().optional().default(false),
  timeEnd: z.number().int().nonnegative().nullish().transform((value) => value ?? undefined),
  result: z.tuple([
    z.number().int().nonnegative().nullable(),
    z.number().int().nonnegative().nullable(),
  ]).nullish().transform((value) => value ?? undefined),
  team1: modernParticipantSchema.nullish().transform((value) => value ?? undefined),
  team2: modernParticipantSchema.nullish().transform((value) => value ?? undefined),
  disciplines: z.array(modernDisciplineSchema).optional().default([]),
});
const modernRoundSchema = z.object({
  name: z.string().nullish().transform((value) => value ?? ""),
  matches: z.array(modernMatchSchema).optional().default([]),
});
const modernGroupSchema = z.object({
  name: z.string().nullish().transform((value) => value ?? ""),
  participants: z.array(modernParticipantSchema).optional().default([]),
  rounds: z.array(modernRoundSchema).optional().default([]),
});
const modernTournamentSchema = z.object({
  _id: idSchema,
  name: z.string().trim().min(1).max(200),
  createdAt: z.iso.datetime({ offset: true }).optional(),
  qualifying: z.array(modernGroupSchema).min(1),
});

export type KickertoolImportedPlayer = {
  externalId: string;
  displayName: string;
  normalizedName: string;
  inactive: boolean;
};

export type KickertoolImportedMatch = {
  externalId: string;
  sourceNumber: number;
  round: string;
  teamA: [string, string];
  teamB: [string, string];
  scoreA: number;
  scoreB: number;
  completedAt: string;
};

export type KickertoolImportIssue = {
  externalId: string;
  sourceNumber: number;
  kind: "skipped" | "invalid";
  reason: string;
};

export type KickertoolImport = {
  externalId: string;
  name: string;
  createdAt: string | null;
  suggestedQuarter: string | null;
  players: KickertoolImportedPlayer[];
  matches: KickertoolImportedMatch[];
  issues: KickertoolImportIssue[];
};

export class KickertoolImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KickertoolImportError";
  }
}

type ParsedPlay = z.infer<typeof playSchema>;
type ParsedSide = z.infer<typeof sideSchema>;
type LegacyTournament = z.infer<typeof legacyTournamentSchema>;
type ModernTournament = z.infer<typeof modernTournamentSchema>;

export function parseKickertoolJson(raw: string): KickertoolImport {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new KickertoolImportError("Die Datei enthält kein gültiges JSON.");
  }

  const legacyParsed = legacyTournamentSchema.safeParse(json);
  if (legacyParsed.success) return buildImport(legacyParsed.data);

  const modernParsed = modernTournamentSchema.safeParse(json);
  if (modernParsed.success) return buildImport(normalizeModernTournament(modernParsed.data));

  const preferredError = isModernTournamentCandidate(json) ? modernParsed.error : legacyParsed.error;
  const detail = preferredError.issues[0];
    const path = detail?.path.length ? ` (${detail.path.join(".")})` : "";
    throw new KickertoolImportError(`Die Datei ist kein unterstützter Kickertool-Export${path}.`);
}

function buildImport(tournament: LegacyTournament): KickertoolImport {
  const players = tournament.players.map((player) => ({
    externalId: player._id,
    displayName: player._name.replace(/\s+/g, " ").trim(),
    normalizedName: normalizePlayerName(player._name),
    inactive: player.removed || player.deactivated || player.markedForRemoval,
  }));
  assertUniqueIds(players.map((player) => player.externalId), "Spieler-ID");

  const playerIds = new Set(players.map((player) => player.externalId));
  const teamPlayers = new Map<string, string[]>();
  for (const team of tournament.teams) {
    const members = team.players ?? team.Players ?? [];
    teamPlayers.set(team._id, members.map((member) => member._id));
  }

  const sourcePlays = collectPlays(tournament.rounds, tournament.ko);
  const seenPlayIds = new Set<string>();
  const matches: KickertoolImportedMatch[] = [];
  const issues: KickertoolImportIssue[] = [];

  for (const [index, entry] of sourcePlays.entries()) {
    const sourceNumber = index + 1;
    const play = entry.play;
    if (seenPlayIds.has(play._id)) {
      issues.push({ externalId: play._id, sourceNumber, kind: "invalid", reason: "Doppelte Spiel-ID im Export." });
      continue;
    }
    seenPlayIds.add(play._id);

    if (play.skipped || play.deactivated || !play.valid) {
      issues.push({ externalId: play._id, sourceNumber, kind: "skipped", reason: skippedReason(play) });
      continue;
    }

    const teamA = resolveSide(play.team1, teamPlayers, playerIds);
    const teamB = resolveSide(play.team2, teamPlayers, playerIds);
    if (!teamA || !teamB) {
      issues.push({ externalId: play._id, sourceNumber, kind: "invalid", reason: "Eine Mannschaft ist nicht eindeutig zwei Spielern zugeordnet." });
      continue;
    }
    if (new Set([...teamA, ...teamB]).size !== 4) {
      issues.push({ externalId: play._id, sourceNumber, kind: "invalid", reason: "Das Spiel enthält nicht vier verschiedene Spieler." });
      continue;
    }

    const score = resolveScore(play);
    if (!score || !isValidFinalScore(score[0], score[1])) {
      issues.push({ externalId: play._id, sourceNumber, kind: "invalid", reason: "Das Ergebnis ist kein gültiges Endergebnis von 5:0 bis 5:4." });
      continue;
    }
    if (!play.timeEnd) {
      issues.push({ externalId: play._id, sourceNumber, kind: "invalid", reason: "Dem abgeschlossenen Spiel fehlt ein Endzeitpunkt." });
      continue;
    }

    matches.push({
      externalId: play._id,
      sourceNumber,
      round: entry.round,
      teamA,
      teamB,
      scoreA: score[0],
      scoreB: score[1],
      completedAt: new Date(play.timeEnd).toISOString(),
    });
  }

  return {
    externalId: tournament._id,
    name: tournament.name,
    createdAt: tournament.created ?? null,
    suggestedQuarter: tournament.created ? quarterFromDate(tournament.created) : null,
    players,
    matches,
    issues,
  };
}

function normalizeModernTournament(tournament: ModernTournament): LegacyTournament {
  const playersById = new Map<string, z.infer<typeof modernPersonSchema>>();
  for (const group of tournament.qualifying) {
    for (const participant of group.participants) {
      const people = participant.players.length > 0 ? participant.players : [participant];
      for (const person of people) {
        const existing = playersById.get(person._id);
        if (existing && normalizePlayerName(existing.name) !== normalizePlayerName(person.name)) {
          throw new KickertoolImportError("Der Export enthält widersprüchliche Angaben zu einer Spieler-ID.");
        }
        playersById.set(person._id, person);
      }
    }
  }

  const multipleGroups = tournament.qualifying.length > 1;
  return legacyTournamentSchema.parse({
    _id: tournament._id,
    name: tournament.name,
    created: tournament.createdAt,
    players: [...playersById.values()].map((player) => ({
      _id: player._id,
      _name: player.name,
      removed: player.removed,
      deactivated: player.deactivated,
      markedForRemoval: player.markedForRemoval,
    })),
    rounds: tournament.qualifying.flatMap((group) => group.rounds.map((round) => ({
      name: multipleGroups && group.name ? `${group.name}: ${round.name}` : round.name,
      plays: round.matches.map((match) => ({
        _id: match._id,
        valid: match.valid,
        deactivated: match.deactivated,
        skipped: match.skipped,
        timeEnd: match.timeEnd,
        team1Result: match.result?.[0] ?? undefined,
        team2Result: match.result?.[1] ?? undefined,
        team1: modernSideToLegacy(match.team1),
        team2: modernSideToLegacy(match.team2),
        disciplines: match.disciplines.map((discipline) => ({
          sets: discipline.sets.map((set) => ({
            team1: set.scores?.[0] ?? undefined,
            team2: set.scores?.[1] ?? undefined,
          })),
        })),
      })),
    }))),
  });
}

function modernSideToLegacy(side: z.infer<typeof modernParticipantSchema> | undefined) {
  if (!side) return undefined;
  return { _id: side._id, players: side.players.map((player) => ({ _id: player._id })) };
}

function isModernTournamentCandidate(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && "qualifying" in value;
}

function collectPlays(rounds: z.infer<typeof roundSchema>[], knockOuts: z.infer<typeof knockOutSchema>[]) {
  const entries: { round: string; play: ParsedPlay }[] = [];
  for (const round of rounds) for (const play of round.plays) entries.push({ round: round.name, play });
  for (const knockOut of knockOuts) {
    const levels = [...knockOut.levels, ...knockOut.leftLevels, ...(knockOut.third ? [knockOut.third] : [])];
    for (const level of levels) for (const play of level.plays) entries.push({ round: level.name, play });
  }
  return entries;
}

function resolveSide(side: ParsedSide | undefined, teams: Map<string, string[]>, playerIds: Set<string>): [string, string] | null {
  if (!side) return null;
  const embeddedMembers = side.players ?? side.Players;
  const members = embeddedMembers?.map((member) => member._id) ?? teams.get(side._id) ?? (playerIds.has(side._id) ? [side._id] : []);
  if (members.length !== 2 || members.some((id) => !playerIds.has(id)) || members[0] === members[1]) return null;
  return [members[0], members[1]];
}

function resolveScore(play: ParsedPlay): [number, number] | null {
  if (play.team1Result !== undefined && play.team2Result !== undefined) return [play.team1Result, play.team2Result];
  if (play.disciplines.length !== 1 || play.disciplines[0].sets.length !== 1) return null;
  const set = play.disciplines[0].sets[0];
  return set.team1 === undefined || set.team2 === undefined ? null : [set.team1, set.team2];
}

function skippedReason(play: ParsedPlay): string {
  if (play.skipped) return "Das Spiel ist im Kickertool als übersprungen markiert.";
  if (play.deactivated) return "Das Spiel ist im Kickertool deaktiviert.";
  return "Das Spiel ist im Kickertool nicht als gültig markiert.";
}

function assertUniqueIds(ids: string[], label: string): void {
  if (new Set(ids).size !== ids.length) throw new KickertoolImportError(`Der Export enthält eine doppelte ${label}.`);
}

function quarterFromDate(value: string): string {
  const date = new Date(value);
  return `${date.getUTCFullYear()}-Q${Math.floor(date.getUTCMonth() / 3) + 1}`;
}

export type ExistingPlayerForImport = { id: string; name: string };
export type PlayerMappingSuggestion = {
  importedPlayer: KickertoolImportedPlayer;
  status: "matched" | "new" | "duplicate-source-name";
  playerId: string | null;
};

export function suggestPlayerMappings(
  importedPlayers: KickertoolImportedPlayer[],
  existingPlayers: ExistingPlayerForImport[],
): PlayerMappingSuggestion[] {
  const existingByName = new Map(existingPlayers.map((player) => [normalizePlayerName(player.name), player]));
  const sourceNameCounts = new Map<string, number>();
  for (const player of importedPlayers) sourceNameCounts.set(player.normalizedName, (sourceNameCounts.get(player.normalizedName) ?? 0) + 1);

  return importedPlayers.map((importedPlayer) => {
    const existing = existingByName.get(importedPlayer.normalizedName);
    if ((sourceNameCounts.get(importedPlayer.normalizedName) ?? 0) > 1) {
      return { importedPlayer, status: "duplicate-source-name", playerId: existing?.id ?? null };
    }
    return existing
      ? { importedPlayer, status: "matched", playerId: existing.id }
      : { importedPlayer, status: "new", playerId: null };
  });
}
