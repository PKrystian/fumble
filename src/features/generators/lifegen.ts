import { cachedLoader } from './useLocalizedData';

export interface LifeRow {
  min: number;
  max: number;
  text: string[];
}

export interface LifeTable {
  caption: string;
  dice: string;
  rows: LifeRow[];
}

export type LifeTables = Record<string, LifeTable>;

interface LifeOverlay {
  tables?: Record<string, { caption?: string; rows?: string[][] }>;
}

export function mergeLifeTables(
  tables: LifeTables,
  overlay: LifeOverlay | null,
): LifeTables {
  if (!overlay?.tables) return tables;
  return Object.fromEntries(
    Object.entries(tables).map(([key, table]) => {
      const local = overlay.tables![key];
      const rows =
        local?.rows && local.rows.length === table.rows.length
          ? table.rows.map((row, index) => ({ ...row, text: local.rows![index]! }))
          : table.rows;
      return [key, { ...table, caption: local?.caption ?? table.caption, rows }];
    }),
  );
}

export const loadLifeTables = cachedLoader(async (locale) => {
  const english = (await import('@/data/generated/lifegen.json')).default as unknown as {
    tables: LifeTables;
  };
  const overlay =
    locale === 'pl'
      ? ((await import('@/data/generated/pl/lifegen.json')).default as LifeOverlay)
      : null;
  return mergeLifeTables(english.tables, overlay);
});

export type Rng = () => number;

export function rollDice(expression: string, rng: Rng = Math.random): number {
  const match = /(\d*)d(\d+)\s*([+-]\s*\d+)?/.exec(expression);
  if (!match) return Number.parseInt(expression, 10) || 0;
  const count = Number(match[1] || 1);
  const sides = Number(match[2]);
  let total = Number((match[3] ?? '0').replace(/\s/g, ''));
  for (let index = 0; index < count; index++) total += Math.floor(rng() * sides) + 1;
  return total;
}

export function rollOn(table: LifeTable, rng: Rng, modifier = 0): number {
  const first = table.rows[0]!;
  const last = table.rows[table.rows.length - 1]!;
  const total = Math.min(
    last.max,
    Math.max(first.min, rollDice(table.dice, rng) + modifier),
  );
  return Math.max(
    0,
    table.rows.findIndex((row) => total >= row.min && total <= row.max),
  );
}

export const RACES = [
  'human',
  'dwarf',
  'elf',
  'halfling',
  'dragonborn',
  'gnome',
  'half-elf',
  'half-orc',
  'tiefling',
] as const;
export type LifeRace = (typeof RACES)[number];

export const BACKGROUNDS = [
  'acolyte',
  'charlatan',
  'criminal',
  'entertainer',
  'folk-hero',
  'guild-artisan',
  'hermit',
  'noble',
  'outlander',
  'sage',
  'sailor',
  'soldier',
  'urchin',
] as const;

export const CLASSES = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
] as const;

export interface LifeOptions {
  race: LifeRace | '';
  background: string;
  className: string;
  charisma: number;
  age: number | null;
}

export interface LifeLine {
  label: string;
  ref?: [string, number];
  value?: string;
  number?: number;
  half?: 0 | 1;
  children?: LifeLine[];
}

export interface LifeResult {
  race: LifeRace;
  background: string;
  className: string;
  origins: LifeLine[];
  decisions: LifeLine[];
  events: LifeLine[];
}

const MIXED_PARENTS: Partial<Record<LifeRace, string>> = {
  'half-elf': 'half-elf-parents',
  'half-orc': 'half-orc-parents',
  tiefling: 'tiefling-parents',
};

function line(tables: LifeTables, label: string, key: string, rng: Rng, modifier = 0) {
  const table = tables[key]!;
  const row = rollOn(table, rng, modifier);
  const halves = table.rows[row]!.text[0]!.includes('(50%)');
  return {
    label,
    ref: [key, row],
    ...(halves ? { half: rng() < 0.5 ? 0 : 1 } : {}),
  } as LifeLine & { ref: [string, number] };
}

function withCause(
  tables: LifeTables,
  entry: LifeLine,
  dead: boolean,
  rng: Rng,
): LifeLine {
  return dead
    ? { ...entry, children: [line(tables, 'causeOfDeath', 'cause-of-death', rng)] }
    : entry;
}

function person(tables: LifeTables, rng: Rng, relationship: boolean): LifeLine[] {
  const occupation = line(tables, 'occupation', 'occupation', rng);
  const status = line(tables, 'status', 'status', rng);
  const lines: LifeLine[] = [
    line(tables, 'race', 'race', rng),
    occupation.ref[1] === 1
      ? { ...occupation, children: [line(tables, 'class', 'class', rng)] }
      : occupation,
    line(tables, 'alignment', 'alignment', rng),
    withCause(tables, status, status.ref[1] === 0, rng),
  ];
  if (relationship) lines.push(line(tables, 'relationship', 'relationship', rng));
  return lines;
}

const EVENT_TABLES: Record<number, string> = {
  0: 'tragedies',
  1: 'boons',
  7: 'adventures',
  8: 'supernatural-events',
  9: 'war',
  11: 'arcane-matters',
  12: 'weird-stuff',
};

function lifeEvent(tables: LifeTables, rng: Rng): LifeLine {
  const event = line(tables, 'event', 'life-events', rng);
  const index = event.ref[1];
  const table = EVENT_TABLES[index];
  if (table) {
    const detail = line(tables, 'detail', table, rng);
    const dead = table === 'tragedies' && (detail.ref[1] === 0 || detail.ref[1] === 10);
    return { ...event, children: [withCause(tables, detail, dead, rng)] };
  }
  if (index === 3 || index === 4 || index === 6)
    return {
      ...event,
      children: [{ label: 'person', children: person(tables, rng, index === 6) }],
    };
  if (index === 10)
    return {
      ...event,
      children: [
        line(tables, 'crime', 'crime', rng),
        line(tables, 'punishment', 'punishment', rng),
      ],
    };
  return event;
}

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)]!;
}

export function lifestyleModifier(text: string): number {
  return Number(/\(([+-]?\d+)\)/.exec(text)?.[1] ?? 0);
}

export function generateLife(
  tables: LifeTables,
  options: LifeOptions,
  rng: Rng = Math.random,
): LifeResult {
  let race = options.race;
  for (let attempt = 0; !race && attempt < 20; attempt++)
    race = RACES[rollOn(tables.race!, rng)] ?? '';
  const finalRace: LifeRace = race || 'human';
  const background = options.background || pick(BACKGROUNDS, rng);
  const className = options.className || pick(CLASSES, rng);

  const origins: LifeLine[] = [];
  const parents = line(tables, 'parents', 'parents', rng);
  const known = parents.ref[1] === 0;
  const mixed = MIXED_PARENTS[finalRace];
  origins.push(
    known && mixed
      ? { ...parents, children: [line(tables, 'heritage', mixed, rng)] }
      : parents,
  );
  origins.push(line(tables, 'birthplace', 'birthplace', rng));

  const siblingRow = line(
    tables,
    'siblings',
    'number-of-siblings',
    rng,
    finalRace === 'dwarf' || finalRace === 'elf' ? -2 : 0,
  );
  const siblingCount =
    siblingRow.ref[1] === 0
      ? 0
      : rollDice(tables['number-of-siblings']!.rows[siblingRow.ref[1]]!.text[0]!, rng);
  origins.push({
    label: 'siblings',
    value: String(siblingCount),
    children: Array.from({ length: siblingCount }, (_, index) => ({
      label: 'sibling',
      number: index + 1,
      children: [
        line(tables, 'birthOrder', 'birth-order', rng),
        ...person(tables, rng, true).slice(1),
      ],
    })),
  });

  const family = line(tables, 'family', 'family', rng);
  const absent: LifeLine[] = [];
  if (known && family.ref[1] !== 10) {
    const missing =
      family.ref[1] === 8
        ? ['absentMother']
        : family.ref[1] === 9
          ? ['absentFather']
          : ['absentMother', 'absentFather'];
    for (const label of missing) {
      const fate = line(tables, label, 'absent-parent', rng);
      absent.push(withCause(tables, fate, fate.ref[1] === 0, rng));
    }
  }
  origins.push(absent.length ? { ...family, children: absent } : family);
  const lifestyle = line(tables, 'lifestyle', 'family-lifestyle', rng);
  origins.push(lifestyle);
  origins.push(
    line(
      tables,
      'home',
      'childhood-home',
      rng,
      lifestyleModifier(tables['family-lifestyle']!.rows[lifestyle.ref[1]]!.text[0]!),
    ),
  );
  origins.push(line(tables, 'memories', 'childhood-memories', rng, options.charisma));

  const decisions: LifeLine[] = [
    line(tables, 'backgroundReason', `background-${background}`, rng),
    line(tables, 'classReason', `class-${className}`, rng),
  ];

  const ageTable = tables['life-events-by-age']!;
  const ageIndex =
    options.age === null
      ? rollOn(ageTable, rng)
      : Math.min(options.age, ageTable.rows.length - 1);
  const eventCount = rollDice(ageTable.rows[ageIndex]!.text[1]!, rng);
  const events: LifeLine[] = [
    { label: 'age', ref: ['life-events-by-age', ageIndex] },
    ...Array.from({ length: eventCount }, () => lifeEvent(tables, rng)),
  ];

  return { race: finalRace, background, className, origins, decisions, events };
}

const TABLE_HINT =
  /\s*(?:(?:Roll on|Rzuć na|Use the supplemental tables|Użyj tabel dodatkowych) ?[^.]*\.(?=\s|$)|\((?:roll on|rzuć na) [^)]*\))/g;

function chosenHalf(text: string, half: 0 | 1): string {
  const chosen = text.split(/ (?:or|lub) /)[half]!.replace(' (50%)', '');
  return chosen.charAt(0).toUpperCase() + chosen.slice(1);
}

export function lineText(tables: LifeTables, entry: LifeLine): string {
  if (!entry.ref) return entry.value ?? '';
  const text = tables[entry.ref[0]]?.rows[entry.ref[1]]?.text[0] ?? '';
  if (entry.half !== undefined && text.includes('(50%)'))
    return chosenHalf(text, entry.half);
  if (entry.ref[0] === 'family-lifestyle') return text.replace(/\s*\([+-]\d+\)$/, '');
  return entry.children?.length ? text.replace(TABLE_HINT, '').trim() : text;
}

export function lifeSummary(tables: LifeTables, result: LifeResult) {
  return {
    race: tables.race!.rows[RACES.indexOf(result.race)]!.text[0]!,
    background: tables[`background-${result.background}`]!.caption,
    className: tables[`class-${result.className}`]!.caption,
  };
}

export function lifeText(
  tables: LifeTables,
  result: LifeResult,
  label: (key: string, number?: number) => string,
  clean: (text: string) => string,
): string {
  const summary = lifeSummary(tables, result);
  const lines = [
    `${label('race')}: ${summary.race}`,
    `${label('background')}: ${summary.background}`,
    `${label('class')}: ${summary.className}`,
  ];
  const walk = (entries: LifeLine[], depth: number) => {
    for (const entry of entries) {
      const text = clean(lineText(tables, entry));
      lines.push(
        `${'  '.repeat(depth)}- ${label(entry.label, entry.number)}${text ? `: ${text}` : ''}`,
      );
      if (entry.children) walk(entry.children, depth + 1);
    }
  };
  for (const section of ['origins', 'decisions', 'events'] as const) {
    lines.push('', label(section));
    walk(result[section], 0);
  }
  return lines.join('\n');
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLifeLine(value: unknown, depth = 0): value is LifeLine {
  if (!record(value) || typeof value.label !== 'string' || value.label.length > 40)
    return false;
  if (
    value.ref !== undefined &&
    !(
      Array.isArray(value.ref) &&
      value.ref.length === 2 &&
      typeof value.ref[0] === 'string' &&
      Number.isInteger(value.ref[1])
    )
  )
    return false;
  if (value.value !== undefined && typeof value.value !== 'string') return false;
  if (value.number !== undefined && !Number.isInteger(value.number)) return false;
  if (value.half !== undefined && value.half !== 0 && value.half !== 1) return false;
  return (
    value.children === undefined ||
    (depth < 4 &&
      Array.isArray(value.children) &&
      value.children.length <= 50 &&
      value.children.every((child) => isLifeLine(child, depth + 1)))
  );
}

function isLines(value: unknown): value is LifeLine[] {
  return (
    Array.isArray(value) && value.length <= 50 && value.every((item) => isLifeLine(item))
  );
}

export function isLifeResult(value: unknown): value is LifeResult {
  return (
    record(value) &&
    RACES.includes(value.race as LifeRace) &&
    (BACKGROUNDS as readonly unknown[]).includes(value.background) &&
    (CLASSES as readonly unknown[]).includes(value.className) &&
    isLines(value.origins) &&
    isLines(value.decisions) &&
    isLines(value.events)
  );
}

export const CHARISMA_RANGE = { min: -5, max: 10 } as const;

export function isLifeOptions(value: unknown): value is LifeOptions {
  return (
    record(value) &&
    (value.race === '' || RACES.includes(value.race as LifeRace)) &&
    (value.background === '' ||
      (BACKGROUNDS as readonly unknown[]).includes(value.background)) &&
    (value.className === '' ||
      (CLASSES as readonly unknown[]).includes(value.className)) &&
    Number.isInteger(value.charisma) &&
    (value.charisma as number) >= CHARISMA_RANGE.min &&
    (value.charisma as number) <= CHARISMA_RANGE.max &&
    (value.age === null ||
      (Number.isInteger(value.age) &&
        (value.age as number) >= 0 &&
        (value.age as number) < 6))
  );
}

export const DEFAULT_LIFE_OPTIONS: LifeOptions = {
  race: '',
  background: '',
  className: '',
  charisma: 0,
  age: null,
};

export function appendNotes(notes: string, text: string): string {
  return notes.trim() ? `${notes.trimEnd()}\n\n${text}` : text;
}
