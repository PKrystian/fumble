import type { Entry } from '@/data/compendium/entry';
import type { SpellPlace, StatBlockSection } from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';

type SpellRef = string | { entry: string; hidden?: boolean };
type SpellGroups = Record<string, SpellRef[]>;

export interface RawSpellcasting {
  name?: string;
  headerEntries?: Entry[];
  footerEntries?: Entry[];
  will?: SpellRef[];
  daily?: SpellGroups;
  rest?: SpellGroups;
  restLong?: SpellGroups;
  weekly?: SpellGroups;
  charges?: SpellGroups;
  recharge?: SpellGroups;
  ritual?: SpellRef[];
  spells?: Record<string, { slots?: number; lower?: number; spells?: SpellRef[] }>;
  hidden?: string[];
  displayAs?: string;
}

const PLACES: readonly SpellPlace[] = [
  'action',
  'bonus',
  'reaction',
  'legendary',
  'mythic',
];

function spellNames(list: unknown): string {
  return (Array.isArray(list) ? (list as SpellRef[]) : [])
    .flatMap((spell) =>
      typeof spell === 'string' ? [spell] : spell.hidden ? [] : [spell.entry],
    )
    .join(', ');
}

export function polishPlaces(count: number): string {
  if (count === 1) return 'miejsce';
  const last = count % 10;
  return last >= 2 && last <= 4 && Math.floor(count / 10) % 10 !== 1
    ? 'miejsca'
    : 'miejsc';
}

function countedLabel(
  unit: [english: string, polish: string],
  key: string,
  locale: Locale,
): string {
  const each = key.endsWith('e');
  const count = key.replace(/e$/, '');
  return locale === 'pl'
    ? `${count}/${unit[1]}${each ? ' każde' : ''}`
    : `${count}/${unit[0]}${each ? ' each' : ''}`;
}

export const formatDailyLabel = (key: string, locale: Locale = 'en'): string =>
  countedLabel(['day', 'dzień'], key, locale);

const chargeLabel = (key: string, locale: Locale): string => {
  const each = key.endsWith('e');
  const count = Number(key.replace(/e$/, ''));
  if (locale === 'pl') return `Ładunki: ${count}${each ? ' za każde' : ''}`;
  return `${count} ${count === 1 ? 'charge' : 'charges'}${each ? ' each' : ''}`;
};

const rechargeLabel = (key: string, locale: Locale): string => {
  const range = key === '6' ? '6' : `${key}-6`;
  return `${locale === 'pl' ? 'Ładowanie' : 'Recharge'} ${range}`;
};

const GROUPS: ReadonlyArray<
  [
    field: 'daily' | 'rest' | 'restLong' | 'weekly' | 'charges' | 'recharge',
    label: (key: string, locale: Locale) => string,
  ]
> = [
  ['daily', formatDailyLabel],
  ['rest', (key, locale) => countedLabel(['rest', 'odpoczynek'], key, locale)],
  [
    'restLong',
    (key, locale) => countedLabel(['Long Rest', 'długi odpoczynek'], key, locale),
  ],
  ['weekly', (key, locale) => countedLabel(['week', 'tydzień'], key, locale)],
  ['charges', chargeLabel],
  ['recharge', rechargeLabel],
];

function levelLabel(
  level: string,
  { slots, lower }: { slots?: number; lower?: number },
  locale: Locale,
): string {
  const pl = locale === 'pl';
  if (level === '0') return pl ? 'Sztuczki (do woli)' : 'Cantrips (at will)';
  if (lower && slots)
    return pl
      ? `Poziomy ${lower}-${level} (${slots} ${polishPlaces(slots)} poziomu ${level})`
      : `Levels ${lower}-${level} (${slots} level ${level} slots)`;
  const count = !slots
    ? ''
    : pl
      ? ` (${slots} ${polishPlaces(slots)})`
      : ` (${slots} ${slots === 1 ? 'slot' : 'slots'})`;
  return `${pl ? 'Poziom' : 'Level'} ${level}${count}`;
}

export function spellcastingEntries(raw: RawSpellcasting, locale: Locale): Entry[] {
  const pl = locale === 'pl';
  const hidden = new Set(raw.hidden);
  const lines: Entry[] = [];
  const add = (label: string, spells: unknown) => {
    const names = spellNames(spells);
    if (names) lines.push(`${label}: ${names}`);
  };
  if (!hidden.has('will')) add(pl ? 'Do woli' : 'At will', raw.will);
  for (const [field, label] of GROUPS)
    if (!hidden.has(field))
      for (const [key, spells] of Object.entries(raw[field] ?? {}))
        add(label(key, locale), spells);
  if (!hidden.has('ritual')) add(pl ? 'Rytuały' : 'Rituals', raw.ritual);
  if (!hidden.has('spells'))
    for (const [level, group] of Object.entries(raw.spells ?? {}))
      add(levelLabel(level, group, locale), group.spells);
  return [...(raw.headerEntries ?? []), ...lines, ...(raw.footerEntries ?? [])];
}

export function spellcastingSections(
  list: RawSpellcasting[] | undefined,
  locale: Locale = 'en',
): StatBlockSection[] {
  return (list ?? []).map((raw) => {
    const place = PLACES.find((value) => value === raw.displayAs);
    return {
      name: raw.name ?? (locale === 'pl' ? 'Rzucanie zaklęć' : 'Spellcasting'),
      entries: spellcastingEntries(raw, locale),
      ...(place ? { displayAs: place } : {}),
    };
  });
}
