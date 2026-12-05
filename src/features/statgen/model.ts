import {
  ABILITY_KEYS,
  type AbilityKey,
  type Character,
} from '@/features/character/model';

export const STATGEN_KEY = 'fumble-statgen';
export const STATGEN_VERSION = 1;

export const METHODS = ['rolled', 'array', 'pointbuy', 'manual'] as const;
export type StatgenMethod = (typeof METHODS)[number];

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;
export const POINT_BUY_COSTS: Readonly<Record<number, number>> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};
export const POINT_BUY_RANGE = { min: 8, max: 15 } as const;
export const POINT_BUY_BUDGET = 27;
export const BUDGET_RANGE = { min: 0, max: 99 } as const;
export const MANUAL_RANGE = { min: 1, max: 30 } as const;
export const BONUS_RANGE = { min: -10, max: 10 } as const;
export const ROLL_LIMITS = {
  dice: { min: 1, max: 10 },
  sides: { min: 2, max: 20 },
  bonus: { min: -10, max: 10 },
  count: { min: 6, max: 12 },
} as const;
export const CREATION_MAX = 20;

export type Assignment = Record<AbilityKey, number | null>;
export type Scores = Record<AbilityKey, number>;

export interface RollSettings {
  dice: number;
  sides: number;
  drop: number;
  bonus: number;
  count: number;
  rerollOnes: boolean;
}

export interface RolledScore {
  rolls: number[];
  dropped: number[];
  total: number;
}

export type BackgroundMode = 'split' | 'spread';

export interface BackgroundChoice {
  id: string;
  abilities: AbilityKey[];
  mode: BackgroundMode;
  plus2: AbilityKey | null;
  plus1: AbilityKey | null;
}

export interface StatgenData {
  method: StatgenMethod;
  roll: RollSettings;
  rolled: RolledScore[];
  rolledAssign: Assignment;
  arrayAssign: Assignment;
  budget: number;
  pointBuy: Scores;
  manual: Scores;
  background: BackgroundChoice | null;
  bonus: Scores;
}

export function fill<T>(value: T): Record<AbilityKey, T> {
  return Object.fromEntries(ABILITY_KEYS.map((key) => [key, value])) as Record<
    AbilityKey,
    T
  >;
}

export function defaultStatgen(): StatgenData {
  return {
    method: 'rolled',
    roll: { dice: 4, sides: 6, drop: 1, bonus: 0, count: 6, rerollOnes: false },
    rolled: [],
    rolledAssign: fill(null),
    arrayAssign: fill(null),
    budget: POINT_BUY_BUDGET,
    pointBuy: fill(POINT_BUY_RANGE.min),
    manual: fill(10),
    background: null,
    bonus: fill(0),
  };
}

export type Rng = () => number;

function die(sides: number, rng: Rng): number {
  return Math.floor(rng() * sides) + 1;
}

export function rollScore(settings: RollSettings, rng: Rng = Math.random): RolledScore {
  const rolls = Array.from({ length: settings.dice }, () => {
    const first = die(settings.sides, rng);
    return settings.rerollOnes && first === 1 ? die(settings.sides, rng) : first;
  });
  const dropped = rolls
    .map((value, index) => ({ value, index }))
    .sort((a, b) => a.value - b.value || a.index - b.index)
    .slice(0, settings.drop)
    .map((item) => item.index)
    .sort((a, b) => a - b);
  const kept = rolls.filter((_, index) => !dropped.includes(index));
  return {
    rolls,
    dropped,
    total: kept.reduce((sum, value) => sum + value, 0) + settings.bonus,
  };
}

export function rollScores(
  settings: RollSettings,
  rng: Rng = Math.random,
): RolledScore[] {
  return Array.from({ length: settings.count }, () => rollScore(settings, rng));
}

export function assignValue(
  assign: Assignment,
  ability: AbilityKey,
  index: number | null,
): Assignment {
  const holder =
    index === null ? undefined : ABILITY_KEYS.find((key) => assign[key] === index);
  const next = { ...assign, [ability]: index };
  if (holder && holder !== ability) next[holder] = assign[ability];
  return next;
}

export function pointBuySpent(scores: Scores): number {
  return ABILITY_KEYS.reduce((sum, key) => sum + POINT_BUY_COSTS[scores[key]]!, 0);
}

export function canRaise(scores: Scores, ability: AbilityKey, budget: number): boolean {
  const score = scores[ability];
  return (
    score < POINT_BUY_RANGE.max &&
    pointBuySpent(scores) - POINT_BUY_COSTS[score]! + POINT_BUY_COSTS[score + 1]! <=
      budget
  );
}

export function baseScores(data: StatgenData): Record<AbilityKey, number | null> {
  if (data.method === 'pointbuy') return { ...data.pointBuy };
  if (data.method === 'manual') return { ...data.manual };
  const values: readonly number[] =
    data.method === 'array' ? STANDARD_ARRAY : data.rolled.map((score) => score.total);
  const assign = data.method === 'array' ? data.arrayAssign : data.rolledAssign;
  return Object.fromEntries(
    ABILITY_KEYS.map((key) => {
      const index = assign[key];
      return [key, index === null ? null : values[index]!];
    }),
  ) as Record<AbilityKey, number | null>;
}

export function backgroundBonus(choice: BackgroundChoice | null): Scores {
  const bonus = fill(0);
  if (!choice) return bonus;
  if (choice.mode === 'spread') {
    for (const key of choice.abilities) bonus[key] = 1;
    return bonus;
  }
  if (choice.plus2 && choice.abilities.includes(choice.plus2)) bonus[choice.plus2] = 2;
  if (
    choice.plus1 &&
    choice.plus1 !== choice.plus2 &&
    choice.abilities.includes(choice.plus1)
  )
    bonus[choice.plus1] = 1;
  return bonus;
}

export function totalScores(data: StatgenData): Record<AbilityKey, number | null> {
  const base = baseScores(data);
  const background = backgroundBonus(data.background);
  return Object.fromEntries(
    ABILITY_KEYS.map((key) => {
      const value = base[key];
      return [
        key,
        value === null
          ? null
          : Math.min(
              MANUAL_RANGE.max,
              Math.max(MANUAL_RANGE.min, value + background[key] + data.bonus[key]),
            ),
      ];
    }),
  ) as Record<AbilityKey, number | null>;
}

export function completeScores(data: StatgenData): Scores | null {
  const totals = totalScores(data);
  return ABILITY_KEYS.every((key) => totals[key] !== null) ? (totals as Scores) : null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function whole(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function isAbility(value: unknown): value is AbilityKey {
  return ABILITY_KEYS.includes(value as AbilityKey);
}

function scores(value: unknown, min: number, max: number): value is Scores {
  return record(value) && ABILITY_KEYS.every((key) => whole(value[key], min, max));
}

function assignment(value: unknown, size: number): value is Assignment {
  if (!record(value)) return false;
  const used = ABILITY_KEYS.map((key) => value[key]).filter((item) => item !== null);
  return (
    ABILITY_KEYS.every((key) => value[key] === null || whole(value[key], 0, size - 1)) &&
    new Set(used).size === used.length
  );
}

function rollSettings(value: unknown): value is RollSettings {
  return (
    record(value) &&
    whole(value.dice, ROLL_LIMITS.dice.min, ROLL_LIMITS.dice.max) &&
    whole(value.sides, ROLL_LIMITS.sides.min, ROLL_LIMITS.sides.max) &&
    whole(value.drop, 0, (value.dice as number) - 1) &&
    whole(value.bonus, ROLL_LIMITS.bonus.min, ROLL_LIMITS.bonus.max) &&
    whole(value.count, ROLL_LIMITS.count.min, ROLL_LIMITS.count.max) &&
    typeof value.rerollOnes === 'boolean'
  );
}

function rolledScore(value: unknown): value is RolledScore {
  return (
    record(value) &&
    Array.isArray(value.rolls) &&
    value.rolls.length >= ROLL_LIMITS.dice.min &&
    value.rolls.length <= ROLL_LIMITS.dice.max &&
    value.rolls.every((roll) => whole(roll, 1, ROLL_LIMITS.sides.max)) &&
    Array.isArray(value.dropped) &&
    value.dropped.every((index) =>
      whole(index, 0, (value.rolls as number[]).length - 1),
    ) &&
    whole(value.total, -100, 300)
  );
}

function backgroundChoice(value: unknown): value is BackgroundChoice {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    value.id !== '' &&
    value.id.length <= 200 &&
    Array.isArray(value.abilities) &&
    value.abilities.length >= 1 &&
    value.abilities.length <= ABILITY_KEYS.length &&
    value.abilities.every(isAbility) &&
    (value.mode === 'split' || value.mode === 'spread') &&
    (value.plus2 === null || isAbility(value.plus2)) &&
    (value.plus1 === null || isAbility(value.plus1))
  );
}

export function isStatgenData(value: unknown): value is StatgenData {
  return (
    record(value) &&
    METHODS.includes(value.method as StatgenMethod) &&
    rollSettings(value.roll) &&
    Array.isArray(value.rolled) &&
    value.rolled.length <= ROLL_LIMITS.count.max &&
    value.rolled.every(rolledScore) &&
    assignment(value.rolledAssign, value.rolled.length) &&
    assignment(value.arrayAssign, STANDARD_ARRAY.length) &&
    whole(value.budget, BUDGET_RANGE.min, BUDGET_RANGE.max) &&
    scores(value.pointBuy, POINT_BUY_RANGE.min, POINT_BUY_RANGE.max) &&
    scores(value.manual, MANUAL_RANGE.min, MANUAL_RANGE.max) &&
    (value.background === null || backgroundChoice(value.background)) &&
    scores(value.bonus, BONUS_RANGE.min, BONUS_RANGE.max)
  );
}

export function isStatgenBackup(
  value: unknown,
): value is { state: StatgenData; version: number } {
  return record(value) && value.version === STATGEN_VERSION && isStatgenData(value.state);
}

export function characterLabel(
  character: Pick<Character, 'name'>,
  t: (key: string) => string,
): string {
  return character.name.trim() || t('character.unnamed');
}
