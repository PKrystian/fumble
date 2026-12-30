export const SAFETY_KEY = 'fumble-session-zero';
export const SAFETY_VERSION = 1;
export const RESPONSE_LIMIT = 12;
export const CUSTOM_LIMIT = 30;
export const NAME_LIMIT = 80;
export const LABEL_LIMIT = 120;
export const TEXT_LIMIT = 4000;

export const RATINGS = ['ok', 'discuss', 'veil', 'line'] as const;
export const TONES = ['lighthearted', 'heroic', 'gritty', 'horror'] as const;
export const DEATHS = ['none', 'rare', 'possible', 'frequent'] as const;
export const PVP = ['no', 'consent', 'yes'] as const;
export const PILLARS = ['combat', 'social', 'exploration'] as const;
export const TOOLS = [
  'linesVeils',
  'xCard',
  'scriptChange',
  'openDoor',
  'checkIn',
  'starsWishes',
] as const;

export const TOPIC_GROUPS = {
  violence: [
    'graphicViolence',
    'torture',
    'bodyHorror',
    'harmToChildren',
    'harmToAnimals',
  ],
  fears: ['insects', 'confinement', 'drowning', 'mindControl', 'disease'],
  society: ['bigotry', 'slavery', 'abuse', 'realReligion', 'realPolitics'],
  personal: ['selfHarm', 'addiction', 'mentalIllness'],
  relationships: ['romance', 'sexualContent', 'sexualViolence'],
  play: ['characterDeath', 'playerConflict'],
} as const;

export const TOPICS: readonly string[] = Object.values(TOPIC_GROUPS).flat();

export type Rating = (typeof RATINGS)[number];
export type Tone = (typeof TONES)[number];
export type Death = (typeof DEATHS)[number];
export type Pvp = (typeof PVP)[number];
export type Pillar = (typeof PILLARS)[number];
export type Tool = (typeof TOOLS)[number];

export interface CustomTopic {
  id: string;
  label: string;
}

export interface SafetySheet {
  name: string;
  ratings: Record<string, Rating>;
  custom: CustomTopic[];
  notes: string;
}

export interface Expectations {
  tone: Tone;
  death: Death;
  pvp: Pvp;
  pillars: Record<Pillar, number>;
  tools: Tool[];
  houseRules: string;
  schedule: string;
  notes: string;
}

export interface ResponseSheet extends SafetySheet {
  id: string;
  receivedAt: number;
}

export interface SafetyData {
  sheet: SafetySheet;
  responses: ResponseSheet[];
  expectations: Expectations;
}

export function emptySheet(): SafetySheet {
  return { name: '', ratings: {}, custom: [], notes: '' };
}

export function defaultExpectations(): Expectations {
  return {
    tone: 'heroic',
    death: 'possible',
    pvp: 'consent',
    pillars: { combat: 3, social: 3, exploration: 3 },
    tools: ['linesVeils', 'xCard'],
    houseRules: '',
    schedule: '',
    notes: '',
  };
}

export function defaultSafety(): SafetyData {
  return { sheet: emptySheet(), responses: [], expectations: defaultExpectations() };
}

export function rating(sheet: SafetySheet, topic: string): Rating | null {
  return sheet.ratings[topic] ?? null;
}

export function unanswered(sheet: SafetySheet): number {
  return [...TOPICS, ...sheet.custom.map((topic) => topic.id)].filter(
    (topic) => rating(sheet, topic) === null,
  ).length;
}

export interface CombinedTopic {
  topic: string;
  label: string | null;
  rating: Rating | null;
  counts: Record<Rating, number>;
  missing: number;
}

export function combine(sheets: SafetySheet[]): CombinedTopic[] {
  const custom = new Map<string, string>();
  for (const sheet of sheets)
    for (const topic of sheet.custom) {
      const key = topic.label.trim().toLowerCase();
      if (key && !custom.has(key)) custom.set(key, topic.label.trim());
    }
  const valueOf = (
    sheet: SafetySheet,
    topic: string,
    label: string | null,
  ): Rating | null => {
    if (label === null) return rating(sheet, topic);
    const match = sheet.custom.find((item) => item.label.trim().toLowerCase() === topic);
    return match ? rating(sheet, match.id) : null;
  };
  const rows: { topic: string; label: string | null }[] = [
    ...TOPICS.map((topic) => ({ topic, label: null })),
    ...[...custom].map(([topic, label]) => ({ topic, label })),
  ];
  return rows.map(({ topic, label }) => {
    const counts: Record<Rating, number> = { ok: 0, discuss: 0, veil: 0, line: 0 };
    let missing = 0;
    for (const sheet of sheets) {
      const value = valueOf(sheet, topic, label);
      if (value) counts[value] += 1;
      else missing += 1;
    }
    const strictest = (['line', 'veil', 'discuss'] as const).find(
      (value) => counts[value] > 0,
    );
    return {
      topic,
      label,
      rating: strictest ?? (missing > 0 ? null : 'ok'),
      counts,
      missing,
    };
  });
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return options.includes(value as T);
}

export function isSafetySheet(value: unknown): value is SafetySheet {
  if (
    !record(value) ||
    !text(value.name, NAME_LIMIT) ||
    !text(value.notes, TEXT_LIMIT) ||
    !Array.isArray(value.custom) ||
    value.custom.length > CUSTOM_LIMIT ||
    !value.custom.every(
      (item) =>
        record(item) &&
        text(item.id, 100) &&
        item.id !== '' &&
        text(item.label, LABEL_LIMIT),
    ) ||
    !record(value.ratings)
  )
    return false;
  const ids = new Set([
    ...TOPICS,
    ...value.custom.map((item) => (item as CustomTopic).id),
  ]);
  return (
    ids.size === TOPICS.length + value.custom.length &&
    Object.entries(value.ratings).every(
      ([key, item]) => ids.has(key) && oneOf(item, RATINGS),
    )
  );
}

export function isExpectations(value: unknown): value is Expectations {
  return (
    record(value) &&
    oneOf(value.tone, TONES) &&
    oneOf(value.death, DEATHS) &&
    oneOf(value.pvp, PVP) &&
    record(value.pillars) &&
    PILLARS.every((pillar) => {
      const level = (value.pillars as Record<string, unknown>)[pillar];
      return Number.isInteger(level) && (level as number) >= 1 && (level as number) <= 5;
    }) &&
    Array.isArray(value.tools) &&
    value.tools.every((tool) => oneOf(tool, TOOLS)) &&
    new Set(value.tools).size === value.tools.length &&
    text(value.houseRules, TEXT_LIMIT) &&
    text(value.schedule, TEXT_LIMIT) &&
    text(value.notes, TEXT_LIMIT)
  );
}

export function isSafetyData(value: unknown): value is SafetyData {
  return (
    record(value) &&
    isSafetySheet(value.sheet) &&
    isExpectations(value.expectations) &&
    Array.isArray(value.responses) &&
    value.responses.length <= RESPONSE_LIMIT &&
    value.responses.every(
      (item) =>
        isSafetySheet(item) &&
        text((item as ResponseSheet).id, 100) &&
        (item as ResponseSheet).id !== '' &&
        Number.isFinite((item as ResponseSheet).receivedAt),
    )
  );
}

export function isSafetyBackup(
  value: unknown,
): value is { state: SafetyData; version: number } {
  return record(value) && value.version === SAFETY_VERSION && isSafetyData(value.state);
}

export function repeatedResponse(
  responses: ResponseSheet[],
  sheet: SafetySheet,
): ResponseSheet | undefined {
  const name = sheet.name.trim().toLowerCase();
  if (name) return responses.find((item) => item.name.trim().toLowerCase() === name);
  const answers = (item: SafetySheet) =>
    JSON.stringify([item.name.trim(), item.ratings, item.custom, item.notes]);
  return responses.find((item) => answers(item) === answers(sheet));
}
