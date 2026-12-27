import type { ClassEntry } from '@/data/compendium/types';
import { classLevel, type Character } from '@/features/character/model';
import type {
  SpellbookClass,
  SpellbookEdition,
  SpellbookSettings,
} from '@/features/spellbook/model';

export const PLANS_KEY = 'fumble-plans';
export const PLANS_VERSION = 1;
export const PLAN_LIMIT = 100;
export const MAX_LEVEL = 20;
export const NAME_LIMIT = 80;
export const NOTE_LIMIT = 2000;
export const CON_RANGE = { min: -5, max: 10 } as const;

export interface PlanLevel {
  classId: string;
  notes: string;
}

export interface Plan {
  id: string;
  name: string;
  edition: SpellbookEdition;
  characterId: string;
  con: number;
  subclasses: Record<string, string>;
  levels: PlanLevel[];
  createdAt: number;
  updatedAt: number;
}

export interface PlansData {
  plans: Plan[];
}

export type PlanSettings = Pick<Plan, 'name' | 'edition' | 'characterId' | 'con'>;

export function emptyPlans(): PlansData {
  return { plans: [] };
}

export type PlanStart = Pick<Plan, 'levels' | 'subclasses'>;

export function matchingClass(
  options: readonly ClassEntry[],
  value: string,
): ClassEntry | undefined {
  const wanted = value.trim().toLowerCase();
  return options.find(
    (item) =>
      item.id === wanted ||
      item.name.toLowerCase() === wanted ||
      item.englishName?.toLowerCase() === wanted,
  );
}

export function planStart(
  character: Character,
  options: readonly ClassEntry[],
  mainClass: string,
): PlanStart {
  const rows = [
    {
      classId: mainClass,
      subclass:
        matchingClass(options, character.className)?.id === mainClass
          ? character.subclass
          : '',
      level: classLevel(character),
    },
    ...character.multiclass.flatMap((entry) => {
      const cls = matchingClass(options, entry.className);
      return cls
        ? [{ classId: cls.id, subclass: entry.subclass, level: entry.level }]
        : [];
    }),
  ];
  return {
    levels: rows
      .flatMap(({ classId, level }) =>
        Array.from({ length: Math.max(1, level) }, () => ({ classId, notes: '' })),
      )
      .slice(0, MAX_LEVEL),
    subclasses: Object.fromEntries(
      rows
        .filter(({ subclass }) => subclass.includes('|'))
        .map(({ classId, subclass }) => [classId, subclass]),
    ),
  };
}

export function createPlan(
  id: string,
  settings: PlanSettings,
  classId: string,
  now: number,
  start?: PlanStart,
): Plan {
  return {
    id,
    ...settings,
    subclasses: start?.subclasses ?? {},
    levels: start?.levels ?? (classId ? [{ classId, notes: '' }] : []),
    createdAt: now,
    updatedAt: now,
  };
}

export function classLevels(
  levels: PlanLevel[],
  upTo = levels.length,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const level of levels.slice(0, upTo))
    totals.set(level.classId, (totals.get(level.classId) ?? 0) + 1);
  return totals;
}

export function classLevelAt(levels: PlanLevel[], index: number): number {
  return levels
    .slice(0, index + 1)
    .filter((level) => level.classId === levels[index]!.classId).length;
}

export function spellbookSettings(
  plan: Plan,
  upTo: number,
  name: string,
): SpellbookSettings | null {
  const totals = [...classLevels(plan.levels, upTo)].map(
    ([classId, level]): SpellbookClass => ({
      classId,
      subclass: plan.subclasses[classId] ?? '',
      level,
      modifier: 3,
    }),
  );
  const [primary, ...multiclass] = totals;
  if (!primary) return null;
  return { name, edition: plan.edition, ...primary, multiclass };
}

export function dieSize(hitDie: string): number {
  return Number(/d(\d+)/i.exec(hitDie)?.[1] ?? 0);
}

export function hitPointGain(die: number, con: number, first: boolean): number {
  if (!die) return 0;
  return Math.max(1, (first ? die : die / 2 + 1) + con);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function isLevel(value: unknown): value is PlanLevel {
  return (
    record(value) &&
    text(value.classId, 100) &&
    value.classId !== '' &&
    text(value.notes, NOTE_LIMIT)
  );
}

export function isPlan(value: unknown): value is Plan {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.name, NAME_LIMIT) &&
    (value.edition === '2024' || value.edition === '2014') &&
    text(value.characterId, 100) &&
    Number.isInteger(value.con) &&
    (value.con as number) >= CON_RANGE.min &&
    (value.con as number) <= CON_RANGE.max &&
    record(value.subclasses) &&
    Object.keys(value.subclasses).length <= MAX_LEVEL &&
    Object.values(value.subclasses).every((item) => text(item, 200)) &&
    Array.isArray(value.levels) &&
    value.levels.length <= MAX_LEVEL &&
    value.levels.every(isLevel) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

export function isPlansData(value: unknown): value is PlansData {
  if (
    !record(value) ||
    !Array.isArray(value.plans) ||
    value.plans.length > PLAN_LIMIT ||
    !value.plans.every(isPlan)
  )
    return false;
  const ids = value.plans.map((plan) => plan.id);
  return new Set(ids).size === ids.length;
}

export function readPlansBackup(value: unknown): PlansData | null {
  if (!record(value) || value.version !== PLANS_VERSION) return null;
  return isPlansData(value.state) ? value.state : null;
}

export function isPlansBackup(
  value: unknown,
): value is { state: PlansData; version: number } {
  return readPlansBackup(value) !== null;
}

export function serializePlans(data: PlansData): string {
  return JSON.stringify({ state: data, version: PLANS_VERSION });
}

export function hitPoints(
  levels: PlanLevel[],
  die: (classId: string) => number,
  con: number,
): Array<{ gain: number; total: number }> {
  let total = 0;
  return levels.map((level, index) => {
    const gain = hitPointGain(die(level.classId), con, index === 0);
    total += gain;
    return { gain, total };
  });
}
