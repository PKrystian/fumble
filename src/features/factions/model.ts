export const FACTIONS_KEY = 'fumble-factions';
export const FACTIONS_VERSION = 1;
export const FACTION_LIMIT = 100;
export const MEMBER_LIMIT = 50;
export const CLOCK_LIMIT = 10;
export const RANK_LIMIT = 10;
export const LOG_LIMIT = 200;
export const NAME_LIMIT = 80;
export const SHORT_LIMIT = 200;
export const TEXT_LIMIT = 2000;
export const ENTRY_LIMIT = 500;
export const DATE_LIMIT = 60;
export const STANDING_RANGE = [-10, 10] as const;
export const RENOWN_RANGE = [0, 999] as const;

export const COLORS = [
  'arcane',
  'ember',
  'cyan',
  'violet',
  'emerald',
  'rose',
  'amber',
  'slate',
] as const;
export const SEGMENTS = [4, 6, 8, 12] as const;
export const RELATIONS = ['allied', 'friendly', 'neutral', 'rival', 'war'] as const;
export const LOG_KINDS = ['note', 'standing', 'renown', 'clock'] as const;
export const ATTITUDES = [
  'hostile',
  'unfriendly',
  'neutral',
  'friendly',
  'allied',
] as const;

export type FactionColor = (typeof COLORS)[number];
export type Relation = (typeof RELATIONS)[number];
export type LogKind = (typeof LOG_KINDS)[number];
export type Attitude = (typeof ATTITUDES)[number];

export interface FactionMember {
  id: string;
  name: string;
  role: string;
  note: string;
}

export interface FactionClock {
  id: string;
  name: string;
  segments: number;
  filled: number;
}

export interface FactionRank {
  id: string;
  name: string;
  renown: number;
}

export interface FactionLog {
  id: string;
  date: string;
  text: string;
  kind: LogKind;
  at: number;
}

export interface Faction {
  id: string;
  name: string;
  color: FactionColor;
  leader: string;
  base: string;
  goal: string;
  description: string;
  standing: number;
  renown: number;
  ranks: FactionRank[];
  members: FactionMember[];
  clocks: FactionClock[];
  log: FactionLog[];
  createdAt: number;
  updatedAt: number;
}

export interface FactionRelation {
  a: string;
  b: string;
  value: Relation;
}

export interface FactionsData {
  factions: Faction[];
  relations: FactionRelation[];
  activeId: string | null;
}

export function emptyFactions(): FactionsData {
  return { factions: [], relations: [], activeId: null };
}

export function createFaction(
  name: string,
  color: FactionColor,
  now = Date.now(),
): Faction {
  return {
    id: crypto.randomUUID(),
    name,
    color,
    leader: '',
    base: '',
    goal: '',
    description: '',
    standing: 0,
    renown: 0,
    ranks: [],
    members: [],
    clocks: [],
    log: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function copyFaction(faction: Faction, now = Date.now()): Faction {
  const fresh = <T extends { id: string }>(items: T[]) =>
    items.map((item) => ({ ...item, id: crypto.randomUUID() }));
  return {
    ...faction,
    id: crypto.randomUUID(),
    ranks: fresh(faction.ranks),
    members: fresh(faction.members),
    clocks: fresh(faction.clocks),
    log: fresh(faction.log),
    createdAt: now,
    updatedAt: now,
  };
}

export function attitude(standing: number): Attitude {
  if (standing <= -6) return 'hostile';
  if (standing <= -2) return 'unfriendly';
  if (standing < 2) return 'neutral';
  if (standing < 6) return 'friendly';
  return 'allied';
}

export function currentRank(faction: Faction): FactionRank | null {
  return (
    [...faction.ranks]
      .sort((a, b) => b.renown - a.renown)
      .find((rank) => rank.renown <= faction.renown) ?? null
  );
}

export function nextRank(faction: Faction): FactionRank | null {
  return (
    [...faction.ranks]
      .sort((a, b) => a.renown - b.renown)
      .find((rank) => rank.renown > faction.renown) ?? null
  );
}

export function relationOf(data: FactionsData, a: string, b: string): Relation {
  return (
    data.relations.find(
      (relation) =>
        (relation.a === a && relation.b === b) || (relation.a === b && relation.b === a),
    )?.value ?? 'neutral'
  );
}

export function turnAdvance(roll: number): number {
  if (roll <= 3) return 0;
  return roll === 6 ? 2 : 1;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function id(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 100;
}

function integer(value: unknown, [min, max]: readonly [number, number]): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return options.includes(value as T);
}

function list<T>(
  value: unknown,
  limit: number,
  item: (value: unknown) => value is T,
): value is T[] {
  return Array.isArray(value) && value.length <= limit && value.every(item);
}

function unique(items: { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function isMember(value: unknown): value is FactionMember {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    text(value.role, SHORT_LIMIT) &&
    text(value.note, ENTRY_LIMIT)
  );
}

function isClock(value: unknown): value is FactionClock {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    oneOf(String(value.segments), SEGMENTS.map(String)) &&
    integer(value.filled, [0, value.segments as number])
  );
}

function isRank(value: unknown): value is FactionRank {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    integer(value.renown, RENOWN_RANGE)
  );
}

function isLog(value: unknown): value is FactionLog {
  return (
    record(value) &&
    id(value.id) &&
    text(value.date, DATE_LIMIT) &&
    text(value.text, ENTRY_LIMIT) &&
    oneOf(value.kind, LOG_KINDS) &&
    Number.isFinite(value.at)
  );
}

export function isFaction(value: unknown): value is Faction {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    oneOf(value.color, COLORS) &&
    text(value.leader, SHORT_LIMIT) &&
    text(value.base, SHORT_LIMIT) &&
    text(value.goal, TEXT_LIMIT) &&
    text(value.description, TEXT_LIMIT) &&
    integer(value.standing, STANDING_RANGE) &&
    integer(value.renown, RENOWN_RANGE) &&
    list(value.ranks, RANK_LIMIT, isRank) &&
    unique(value.ranks) &&
    list(value.members, MEMBER_LIMIT, isMember) &&
    unique(value.members) &&
    list(value.clocks, CLOCK_LIMIT, isClock) &&
    unique(value.clocks) &&
    list(value.log, LOG_LIMIT, isLog) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

function isRelation(value: unknown): value is FactionRelation {
  return (
    record(value) &&
    id(value.a) &&
    id(value.b) &&
    value.a !== value.b &&
    oneOf(value.value, RELATIONS)
  );
}

export function isFactionsData(value: unknown): value is FactionsData {
  if (
    !record(value) ||
    !list(value.factions, FACTION_LIMIT, isFaction) ||
    !unique(value.factions) ||
    !Array.isArray(value.relations) ||
    value.relations.length > (FACTION_LIMIT * (FACTION_LIMIT - 1)) / 2 ||
    !value.relations.every(isRelation)
  )
    return false;
  const ids = new Set(value.factions.map((faction) => faction.id));
  return (
    value.relations.every((relation) => ids.has(relation.a) && ids.has(relation.b)) &&
    (value.activeId === null ||
      (typeof value.activeId === 'string' && ids.has(value.activeId)))
  );
}

export function isFactionsBackup(
  value: unknown,
): value is { state: FactionsData; version: number } {
  return (
    record(value) && value.version === FACTIONS_VERSION && isFactionsData(value.state)
  );
}
