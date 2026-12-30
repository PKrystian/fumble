import type { FacilityOrder, FacilitySpace } from '@/data/compendium/types';

export const BASTIONS_KEY = 'fumble-bastions';
export const BASTIONS_VERSION = 1;
export const BASTION_LIMIT = 50;
export const BASTION_NAME_LIMIT = 80;
export const BASTION_NOTES_LIMIT = 20000;
export const FACILITY_NOTES_LIMIT = 2000;
export const FACILITY_LIMIT = 60;
export const TURN_LIMIT = 200;
export const DEFENDER_LIMIT = 999;
export const LEVEL_RANGE = { min: 5, max: 20 } as const;

export const SPACES: readonly FacilitySpace[] = ['cramped', 'roomy', 'vast'];
export const ORDERS: readonly FacilityOrder[] = [
  'craft',
  'empower',
  'harvest',
  'recruit',
  'research',
  'trade',
];

export const SPECIAL_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [17, 6],
  [13, 5],
  [9, 4],
  [5, 2],
];

export const SPACE_SQUARES: Record<FacilitySpace, number> = {
  cramped: 4,
  roomy: 16,
  vast: 36,
};

export const BUILD_COST: Record<FacilitySpace, { gold: number; days: number }> = {
  cramped: { gold: 500, days: 20 },
  roomy: { gold: 1000, days: 45 },
  vast: { gold: 3000, days: 125 },
};

export const ENLARGE_COST: Partial<
  Record<FacilitySpace, { gold: number; days: number }>
> = {
  cramped: { gold: 500, days: 25 },
  roomy: { gold: 2000, days: 80 },
};

export type FacilityKind = 'basic' | 'special';

export interface BastionFacility {
  id: string;
  facilityId: string;
  kind: FacilityKind;
  space: FacilitySpace;
  notes: string;
  closedUntil?: number;
}

export interface BastionOrder {
  facility: string;
  order: FacilityOrder;
  option?: number;
  defenders?: number;
}

export const RECRUIT_LIMITS: Readonly<Record<string, number>> = {
  barrack: 4,
  'red-wizard-necropolis': 4,
  'construct-forge': 1,
  'emerald-enclave-grove': 1,
  'liminal-space': 1,
  menagerie: 1,
};

export function recruitLimit(facilityId: string, order: FacilityOrder): number {
  return order === 'recruit' ? (RECRUIT_LIMITS[facilityId] ?? 0) : 0;
}

export interface BastionDraft {
  maintain: boolean;
  orders: BastionOrder[];
}

export interface BastionEventRecord {
  key: string;
  roll: number;
  detail?: number;
  dice?: number[];
  gold?: number;
  count?: number;
  lost?: number;
  gained?: number;
  facility?: string;
  sent?: number;
  accepted?: boolean;
  resolved?: boolean;
}

export interface BastionTurn {
  number: number;
  maintain: boolean;
  orders: BastionOrder[];
  events: BastionEventRecord[];
}

export interface Bastion {
  id: string;
  name: string;
  characterId: string;
  level: number;
  defenders: number;
  walls: boolean;
  facilities: BastionFacility[];
  draft: BastionDraft;
  turns: BastionTurn[];
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface BastionSettings {
  name: string;
  characterId: string;
  level: number;
}

export interface BastionData {
  bastions: Bastion[];
}

export function emptyBastions(): BastionData {
  return { bastions: [] };
}

export function specialSlots(level: number): number {
  return SPECIAL_SLOTS.find(([min]) => level >= min)?.[1] ?? 0;
}

export function nextSpace(space: FacilitySpace): FacilitySpace | null {
  return SPACES[SPACES.indexOf(space) + 1] ?? null;
}

export function currentTurn(bastion: Bastion): number {
  return (bastion.turns[0]?.number ?? 0) + 1;
}

export function isClosed(facility: BastionFacility, turn: number): boolean {
  return facility.closedUntil !== undefined && facility.closedUntil >= turn;
}

export function createBastion(
  settings: BastionSettings,
  id: string,
  now: number,
  basics: Array<Pick<BastionFacility, 'id' | 'facilityId' | 'space'>> = [],
): Bastion {
  return {
    id,
    ...settings,
    defenders: 0,
    walls: false,
    facilities: basics.map((item) => ({ ...item, kind: 'basic', notes: '' })),
    draft: { maintain: false, orders: [] },
    turns: [],
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function optional(value: unknown, check: (item: unknown) => boolean): boolean {
  return value === undefined || check(value);
}

function isOrder(value: unknown): value is BastionOrder {
  return (
    record(value) &&
    text(value.facility, 100) &&
    ORDERS.includes(value.order as FacilityOrder) &&
    optional(value.option, (item) => integer(item, 0, 99)) &&
    optional(value.defenders, (item) => integer(item, 0, DEFENDER_LIMIT))
  );
}

function isFacility(value: unknown): value is BastionFacility {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.facilityId, 200) &&
    (value.kind === 'basic' || value.kind === 'special') &&
    SPACES.includes(value.space as FacilitySpace) &&
    text(value.notes, FACILITY_NOTES_LIMIT) &&
    optional(value.closedUntil, (item) => integer(item, 0, 100000))
  );
}

function isEvent(value: unknown): value is BastionEventRecord {
  const small = (item: unknown) => integer(item, 0, 100000);
  return (
    record(value) &&
    text(value.key, 60) &&
    integer(value.roll, 1, 100) &&
    optional(value.detail, small) &&
    optional(
      value.dice,
      (item) =>
        Array.isArray(item) &&
        item.length <= 100 &&
        item.every((die) => integer(die, 1, 6)),
    ) &&
    optional(value.gold, small) &&
    optional(value.count, small) &&
    optional(value.lost, small) &&
    optional(value.gained, small) &&
    optional(value.facility, (item) => text(item, 100)) &&
    optional(value.sent, small) &&
    optional(value.accepted, (item) => typeof item === 'boolean') &&
    optional(value.resolved, (item) => typeof item === 'boolean')
  );
}

function isTurn(value: unknown): value is BastionTurn {
  return (
    record(value) &&
    integer(value.number, 1, 100000) &&
    typeof value.maintain === 'boolean' &&
    Array.isArray(value.orders) &&
    value.orders.length <= FACILITY_LIMIT &&
    value.orders.every(isOrder) &&
    Array.isArray(value.events) &&
    value.events.length <= 10 &&
    value.events.every(isEvent)
  );
}

export function isBastion(value: unknown): value is Bastion {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.name, BASTION_NAME_LIMIT) &&
    text(value.characterId, 100) &&
    integer(value.level, LEVEL_RANGE.min, LEVEL_RANGE.max) &&
    integer(value.defenders, 0, DEFENDER_LIMIT) &&
    typeof value.walls === 'boolean' &&
    Array.isArray(value.facilities) &&
    value.facilities.length <= FACILITY_LIMIT &&
    value.facilities.every(isFacility) &&
    record(value.draft) &&
    typeof value.draft.maintain === 'boolean' &&
    Array.isArray(value.draft.orders) &&
    value.draft.orders.length <= FACILITY_LIMIT &&
    value.draft.orders.every(isOrder) &&
    Array.isArray(value.turns) &&
    value.turns.length <= TURN_LIMIT &&
    value.turns.every(isTurn) &&
    text(value.notes, BASTION_NOTES_LIMIT) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

export function isBastionData(value: unknown): value is BastionData {
  if (
    !record(value) ||
    !Array.isArray(value.bastions) ||
    value.bastions.length > BASTION_LIMIT ||
    !value.bastions.every(isBastion)
  )
    return false;
  const ids = value.bastions.map((bastion) => bastion.id);
  return new Set(ids).size === ids.length;
}

export function readBastionBackup(value: unknown): BastionData | null {
  if (!record(value) || value.version !== BASTIONS_VERSION) return null;
  return isBastionData(value.state) ? value.state : null;
}

export function isBastionBackup(
  value: unknown,
): value is { state: BastionData; version: number } {
  return readBastionBackup(value) !== null;
}

export function serializeBastions(data: BastionData): string {
  return JSON.stringify({ state: data, version: BASTIONS_VERSION });
}
