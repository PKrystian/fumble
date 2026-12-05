export const NPCS_KEY = 'fumble-npcs';
export const NPCS_VERSION = 1;
export const NPC_LIMIT = 500;
export const LINK_LIMIT = 20;
export const MEETING_LIMIT = 200;
export const NAME_LIMIT = 80;
export const SHORT_LIMIT = 200;
export const TEXT_LIMIT = 2000;
export const DATE_LIMIT = 60;
export const ENTRY_LIMIT = 500;

export const STATUSES = ['alive', 'dead', 'missing', 'unknown'] as const;
export const ATTITUDES = [
  'hostile',
  'unfriendly',
  'neutral',
  'friendly',
  'allied',
] as const;
export const TRAITS = [
  'appearance',
  'voice',
  'personality',
  'motivation',
  'secret',
] as const;

export type NpcStatus = (typeof STATUSES)[number];
export type NpcAttitude = (typeof ATTITUDES)[number];
export type Trait = (typeof TRAITS)[number];

export interface NpcLink {
  id: string;
  npcId: string;
  label: string;
}

export interface NpcMeeting {
  id: string;
  date: string;
  text: string;
  at: number;
}

export interface Npc extends Record<Trait, string> {
  id: string;
  name: string;
  species: string;
  role: string;
  location: string;
  factionId: string;
  status: NpcStatus;
  attitude: NpcAttitude;
  statblock: string;
  statblockName: string;
  notes: string;
  links: NpcLink[];
  meetings: NpcMeeting[];
  createdAt: number;
  updatedAt: number;
}

export interface NpcsData {
  npcs: Npc[];
  activeId: string | null;
}

export type NpcTraits = Record<Trait, string[]>;

export function emptyNpcs(): NpcsData {
  return { npcs: [], activeId: null };
}

export function createNpc(patch: Partial<Npc> = {}, now = Date.now()): Npc {
  return {
    id: crypto.randomUUID(),
    name: '',
    species: '',
    role: '',
    location: '',
    factionId: '',
    status: 'alive',
    attitude: 'neutral',
    appearance: '',
    voice: '',
    personality: '',
    motivation: '',
    secret: '',
    statblock: '',
    statblockName: '',
    notes: '',
    links: [],
    meetings: [],
    ...patch,
    createdAt: now,
    updatedAt: now,
  };
}

export function rollTrait(
  traits: NpcTraits,
  trait: Trait,
  rng: () => number = Math.random,
): string {
  const list = traits[trait];
  return list[Math.floor(rng() * list.length)]!;
}

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
}

export function matchesNpc(npc: Npc, query: string): boolean {
  const needle = fold(query.trim());
  return (
    !needle ||
    [npc.name, npc.species, npc.role, npc.location, npc.notes].some((value) =>
      fold(value).includes(needle),
    )
  );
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

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return options.includes(value as T);
}

function unique(items: { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function isLink(value: unknown): value is NpcLink {
  return (
    record(value) && id(value.id) && id(value.npcId) && text(value.label, SHORT_LIMIT)
  );
}

function isMeeting(value: unknown): value is NpcMeeting {
  return (
    record(value) &&
    id(value.id) &&
    text(value.date, DATE_LIMIT) &&
    text(value.text, ENTRY_LIMIT) &&
    Number.isFinite(value.at)
  );
}

export function isNpc(value: unknown): value is Npc {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    text(value.species, SHORT_LIMIT) &&
    text(value.role, SHORT_LIMIT) &&
    text(value.location, SHORT_LIMIT) &&
    text(value.factionId, 100) &&
    oneOf(value.status, STATUSES) &&
    oneOf(value.attitude, ATTITUDES) &&
    TRAITS.every((trait) => text(value[trait], TEXT_LIMIT)) &&
    text(value.statblock, 200) &&
    text(value.statblockName, SHORT_LIMIT) &&
    text(value.notes, TEXT_LIMIT) &&
    Array.isArray(value.links) &&
    value.links.length <= LINK_LIMIT &&
    value.links.every(isLink) &&
    unique(value.links) &&
    Array.isArray(value.meetings) &&
    value.meetings.length <= MEETING_LIMIT &&
    value.meetings.every(isMeeting) &&
    unique(value.meetings) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

export function isNpcsData(value: unknown): value is NpcsData {
  return (
    record(value) &&
    Array.isArray(value.npcs) &&
    value.npcs.length <= NPC_LIMIT &&
    value.npcs.every(isNpc) &&
    unique(value.npcs) &&
    (value.activeId === null ||
      (typeof value.activeId === 'string' &&
        value.npcs.some((npc) => npc.id === value.activeId)))
  );
}

export function isNpcsBackup(
  value: unknown,
): value is { state: NpcsData; version: number } {
  return record(value) && value.version === NPCS_VERSION && isNpcsData(value.state);
}
