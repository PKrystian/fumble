export const DPR_KEY = 'fumble-dpr';
export const DPR_VERSION = 1;
export const SETUP_LIMIT = 4;
export const ATTACK_LIMIT = 12;
export const RIDER_LIMIT = 6;
export const NAME_LIMIT = 80;
export const DAMAGE_LIMIT = 80;

export const ATTACK_KINDS = ['attack', 'save', 'auto'] as const;
export const ROLL_MODES = ['normal', 'advantage', 'disadvantage', 'elven'] as const;
export const SAVE_MODES = ['normal', 'advantage', 'disadvantage'] as const;
export const DIE_RULES = ['none', 'gwf', 'gwf2014', 'adept'] as const;
export const DEFENSES = ['normal', 'resistant', 'vulnerable'] as const;
export const CRIT_RANGES = [20, 19, 18, 17, 16, 15] as const;
export const AC_RANGE = Array.from({ length: 16 }, (_, index) => index + 10);

export type AttackKind = (typeof ATTACK_KINDS)[number];
export type RollMode = (typeof ROLL_MODES)[number];
export type SaveMode = (typeof SAVE_MODES)[number];
export type DieRule = (typeof DIE_RULES)[number];
export type Defense = (typeof DEFENSES)[number];

export const RANGES = {
  count: [1, 20],
  bonus: [-10, 30],
  critMin: [15, 20],
  miss: [0, 999],
  dc: [1, 40],
  targets: [1, 20],
  ac: [1, 40],
  save: [-10, 30],
  hp: [0, 99999],
} as const satisfies Record<string, readonly [number, number]>;

export interface DprAttack {
  id: string;
  name: string;
  kind: AttackKind;
  count: number;
  bonus: number;
  mode: RollMode;
  critMin: number;
  damage: string;
  critExtra: string;
  miss: number;
  dc: number;
  half: boolean;
  targets: number;
  rule: DieRule;
}

export type AttackDraft = Omit<DprAttack, 'id'>;

export interface DprRider {
  id: string;
  name: string;
  damage: string;
}

export interface DprSetup {
  id: string;
  name: string;
  lucky: boolean;
  attacks: DprAttack[];
  riders: DprRider[];
}

export interface DprTarget {
  ac: number;
  save: number;
  saveMode: SaveMode;
  defense: Defense;
  hp: number;
}

export interface DprData {
  setups: DprSetup[];
  active: string;
  target: DprTarget;
}

export interface DiceTerm {
  sign: 1 | -1;
  count: number;
  sides: number;
}

export interface ParsedDamage {
  terms: DiceTerm[];
  flat: number;
}

const DAMAGE_SHAPE = /^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/;
const DAMAGE_PART = /([+-]?)(?:(\d*)d(\d+)|(\d+))/g;

export function parseDamage(text: string, allowEmpty = false): ParsedDamage | null {
  const compact = text.replace(/\s+/g, '').toLowerCase().replace(/k/g, 'd');
  if (!compact) return allowEmpty ? { terms: [], flat: 0 } : null;
  if (compact.length > DAMAGE_LIMIT || !DAMAGE_SHAPE.test(compact)) return null;
  const terms: DiceTerm[] = [];
  let flat = 0;
  for (const [, sign, count, sides, number] of compact.matchAll(DAMAGE_PART)) {
    const direction = sign === '-' ? -1 : 1;
    if (number !== undefined) {
      flat += direction * Number(number);
      continue;
    }
    const term = {
      sign: direction,
      count: count ? Number(count) : 1,
      sides: Number(sides),
    };
    if (term.count < 1 || term.count > 100 || term.sides < 1 || term.sides > 100)
      return null;
    terms.push(term as DiceTerm);
  }
  return terms.length <= 12 && Math.abs(flat) <= 999 ? { terms, flat } : null;
}

export function attackDefaults(kind: AttackKind = 'attack'): AttackDraft {
  return {
    name: '',
    kind,
    count: kind === 'auto' ? 3 : 1,
    bonus: 5,
    mode: 'normal',
    critMin: 20,
    damage: kind === 'save' ? '8d6' : kind === 'auto' ? '1d4 + 1' : '1d8 + 3',
    critExtra: '',
    miss: 0,
    dc: 13,
    half: kind === 'save',
    targets: 1,
    rule: 'none',
  };
}

export function newAttack(draft: AttackDraft = attackDefaults()): DprAttack {
  return { id: crypto.randomUUID(), ...draft };
}

export function newSetup(): DprSetup {
  return {
    id: crypto.randomUUID(),
    name: '',
    lucky: false,
    attacks: [newAttack()],
    riders: [],
  };
}

export function isSample({ attacks }: Pick<DprSetup, 'attacks'>): boolean {
  if (attacks.length !== 1) return false;
  const sample = Object.entries(attackDefaults());
  return sample.every(([key, value]) => attacks[0]![key as keyof AttackDraft] === value);
}

export function copySetup(setup: DprSetup, name: string): DprSetup {
  return {
    ...setup,
    id: crypto.randomUUID(),
    name,
    attacks: setup.attacks.map((attack) => ({ ...attack, id: crypto.randomUUID() })),
    riders: setup.riders.map((rider) => ({ ...rider, id: crypto.randomUUID() })),
  };
}

export function defaultTarget(): DprTarget {
  return { ac: 15, save: 2, saveMode: 'normal', defense: 'normal', hp: 0 };
}

export function defaultDprData(): DprData {
  const setup = newSetup();
  return { setups: [setup], active: setup.id, target: defaultTarget() };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function inRange(value: unknown, [min, max]: readonly [number, number]): boolean {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return options.includes(value as T);
}

function id(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}

export function isDprAttack(value: unknown): value is DprAttack {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    oneOf(value.kind, ATTACK_KINDS) &&
    inRange(value.count, RANGES.count) &&
    inRange(value.bonus, RANGES.bonus) &&
    oneOf(value.mode, ROLL_MODES) &&
    inRange(value.critMin, RANGES.critMin) &&
    text(value.damage, DAMAGE_LIMIT) &&
    text(value.critExtra, DAMAGE_LIMIT) &&
    inRange(value.miss, RANGES.miss) &&
    inRange(value.dc, RANGES.dc) &&
    typeof value.half === 'boolean' &&
    inRange(value.targets, RANGES.targets) &&
    oneOf(value.rule, DIE_RULES)
  );
}

export function isDprRider(value: unknown): value is DprRider {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    text(value.damage, DAMAGE_LIMIT)
  );
}

export function isDprSetup(value: unknown): value is DprSetup {
  return (
    record(value) &&
    id(value.id) &&
    text(value.name, NAME_LIMIT) &&
    typeof value.lucky === 'boolean' &&
    Array.isArray(value.attacks) &&
    value.attacks.length <= ATTACK_LIMIT &&
    value.attacks.every(isDprAttack) &&
    Array.isArray(value.riders) &&
    value.riders.length <= RIDER_LIMIT &&
    value.riders.every(isDprRider)
  );
}

export function isDprTarget(value: unknown): value is DprTarget {
  return (
    record(value) &&
    inRange(value.ac, RANGES.ac) &&
    inRange(value.save, RANGES.save) &&
    oneOf(value.saveMode, SAVE_MODES) &&
    oneOf(value.defense, DEFENSES) &&
    inRange(value.hp, RANGES.hp)
  );
}

export function isDprData(value: unknown): value is DprData {
  if (
    !record(value) ||
    !Array.isArray(value.setups) ||
    value.setups.length < 1 ||
    value.setups.length > SETUP_LIMIT ||
    !value.setups.every(isDprSetup) ||
    !isDprTarget(value.target)
  )
    return false;
  const ids = value.setups.map((setup) => setup.id);
  return new Set(ids).size === ids.length && ids.includes(value.active as string);
}

export function isDprBackup(
  value: unknown,
): value is { state: DprData; version: number } {
  return record(value) && value.version === DPR_VERSION && isDprData(value.state);
}
