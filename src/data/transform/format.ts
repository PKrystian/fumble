import { XP_BY_CR } from '../../features/dm/xp';
import { polishArmorNote } from './armorNotes';
import { PL_SHAPES } from './rangeShapes';
import { stripMarkup } from './util';
import type { Locale } from '../../i18n/locales';

const PLURAL_UNITS: Record<string, [string, string]> = {
  action: ['akcję', 'akcje'],
  bonus: ['akcję dodatkową', 'akcje dodatkowe'],
  reaction: ['reakcję', 'reakcje'],
  round: ['rundę', 'rundy'],
  minute: ['minutę', 'minuty'],
  hour: ['godzinę', 'godziny'],
  day: ['dzień', 'dni'],
  week: ['tydzień', 'tygodnie'],
  month: ['miesiąc', 'miesiące'],
  year: ['rok', 'lata'],
};

const PL_ABILITIES: Record<string, string> = {
  str: 'Siła',
  dex: 'Zręczność',
  con: 'Kondycja',
  int: 'Inteligencja',
  wis: 'Mądrość',
  cha: 'Charyzma',
};

const PL_SIZES: Record<string, string> = {
  V: 'Zmienny',
  T: 'Malutki',
  S: 'Mały',
  M: 'Średni',
  L: 'Duży',
  H: 'Wielki',
  G: 'Gigantyczny',
};

const PL_FEAT_CATEGORIES: Record<string, string> = {
  O: 'Pochodzenie',
  G: 'Ogólny',
  FS: 'Styl walki',
  EB: 'Epicki dar',
  V: 'Wariant',
};

const PL_RULE_TYPES: Record<string, string> = {
  C: 'Podstawowe',
  O: 'Opcjonalne',
  V: 'Wariantowe',
  VO: 'Opcjonalne wariantowe',
};

const PL_DISTANCE_UNITS: Record<string, [string, string]> = {
  feet: ['stopa', 'stóp'],
  foot: ['stopa', 'stóp'],
  meter: ['metr', 'metrów'],
  meters: ['metr', 'metrów'],
  mile: ['mila', 'mil'],
  miles: ['mila', 'mil'],
};

const PL_DAMAGE_TYPES: Record<string, string> = {
  B: 'obuchowe',
  P: 'kłute',
  S: 'sieczne',
  A: 'kwas',
  C: 'zimno',
  F: 'ogień',
  O: 'moc',
  L: 'piorun',
  N: 'nekrotyczne',
  I: 'trucizna',
  Y: 'psychiczne',
  R: 'promieniste',
  T: 'gromu',
};

const PL_MONSTER_TYPES: Record<string, string> = {
  aberration: 'aberracja',
  beast: 'bestia',
  celestial: 'niebianin',
  construct: 'konstrukt',
  dragon: 'smok',
  elemental: 'żywiołak',
  fey: 'fej',
  fiend: 'czart',
  giant: 'olbrzym',
  humanoid: 'humanoid',
  monstrosity: 'monstrum',
  ooze: 'maź',
  plant: 'roślina',
  undead: 'nieumarły',
};

const PL_CREATURE_TAGS: Record<string, string> = {
  'any race': 'dowolna rasa',
  demon: 'demon',
  devil: 'diabeł',
  dragonborn: 'smocze dziecię',
  dwarf: 'krasnolud',
  elf: 'elf',
  fey: 'fej',
  goblinoid: 'goblinoid',
  gnome: 'gnom',
  halfling: 'niziołek',
  human: 'człowiek',
  shapechanger: 'zmiennokształtny',
};

interface TimeEntry {
  number: number;
  unit: string;
  condition?: string;
}

export function formatCastingTime(
  time: (TimeEntry | string)[] | undefined,
  locale: Locale = 'en',
): string {
  if (!time?.length) return '-';
  return time
    .map((t) => {
      if (typeof t === 'string')
        return locale === 'pl'
          ? t === 'Free'
            ? 'Bez akcji'
            : t === 'Varies'
              ? 'Zmienny'
              : t
          : t;
      const units = PLURAL_UNITS[t.unit];
      if (locale === 'pl' && units) {
        const [singular, plural] = units;
        const unit = t.number === 1 ? singular : plural;
        const base = `${t.number} ${unit}`;
        return t.condition ? `${base}, ${t.condition}` : base;
      }
      const name = t.unit === 'bonus' ? 'bonus action' : t.unit;
      const unit = t.number === 1 ? name : `${name}s`;
      const base = `${t.number} ${unit}`;
      return t.condition ? `${base}, ${t.condition}` : base;
    })
    .join(locale === 'pl' ? ' lub ' : ' or ');
}

interface Range {
  type: string;
  distance?: { type: string; amount?: number };
}

export function formatRange(range: Range | undefined, locale: Locale = 'en'): string {
  if (!range) return '-';
  const dist = range.distance;
  if (!dist)
    return locale === 'pl'
      ? capitalize(PL_RANGE_TYPES[range.type] ?? range.type)
      : capitalize(range.type);

  switch (dist.type) {
    case 'self':
      return dist.amount == null || range.type === 'point'
        ? selfLabel(locale)
        : `${selfLabel(locale)} (${shapeLabel(range.type, 'feet', dist.amount, locale)})`;
    case 'touch':
      return locale === 'pl' ? 'Dotyk' : 'Touch';
    case 'sight':
      return locale === 'pl' ? 'Zasięg wzroku' : 'Sight';
    case 'unlimited':
      return locale === 'pl' ? 'Nieograniczony' : 'Unlimited';
    default: {
      return range.type === 'point'
        ? formatDistance(dist.type, dist.amount, locale)
        : `${selfLabel(locale)} (${shapeLabel(range.type, dist.type, dist.amount, locale)})`;
    }
  }
}

const PL_RANGE_TYPES: Record<string, string> = {
  point: 'punkt',
  cone: 'stożek',
  cube: 'sześcian',
  cylinder: 'walec',
  line: 'linia',
  sphere: 'sfera',
};

function selfLabel(locale: Locale): string {
  return locale === 'pl' ? 'Własny' : 'Self';
}

function shapeLabel(
  shape: string,
  unit: string,
  amount: number | undefined,
  locale: Locale,
): string {
  if (amount == null) return locale === 'pl' ? (PL_RANGE_TYPES[shape] ?? shape) : shape;
  if (locale === 'pl')
    return `${PL_SHAPES[shape] ?? shape} ${formatDistance(unit, amount, locale)}`;
  return `${amount}-${formatDistance(unit, 1, locale).slice(2)} ${shape}`;
}

export function formatWeaponRange(
  range: string | undefined,
  locale: Locale = 'en',
): string {
  if (!range) return '';
  return locale === 'pl' ? `${range} stóp` : `${range} ft.`;
}

function formatDistance(
  type: string,
  amount: number | undefined,
  locale: Locale,
): string {
  if (locale !== 'pl') {
    const unit =
      amount === 1 ? (type === 'feet' ? 'foot' : type.replace(/s$/, '')) : type;
    return `${amount} ${unit}`;
  }
  const units = PL_DISTANCE_UNITS[type];
  if (!units) return `${amount} ${amount === 1 ? type.replace(/s$/, '') : type}`;
  return `${amount} ${amount === 1 ? units[0] : units[1]}`;
}

interface Components {
  v?: boolean;
  s?: boolean;
  m?: boolean | string | { text?: string };
}

export function formatComponents(components: Components | undefined): string {
  if (!components) return '-';
  const parts: string[] = [];
  if (components.v) parts.push('V');
  if (components.s) parts.push('S');
  if (components.m) {
    if (typeof components.m === 'string') parts.push(`M (${components.m})`);
    else if (typeof components.m === 'object' && components.m.text)
      parts.push(`M (${components.m.text})`);
    else parts.push('M');
  }
  return parts.join(', ') || '-';
}

interface Duration {
  type: string;
  duration?: { type: string; amount?: number; upTo?: boolean };
  concentration?: boolean;
  ends?: string[];
}

const PL_DURATION_LIMITS: Record<string, [string, string]> = {
  round: ['rundy', 'rund'],
  minute: ['minuty', 'minut'],
  hour: ['godziny', 'godzin'],
  day: ['dnia', 'dni'],
  week: ['tygodnia', 'tygodni'],
  month: ['miesiąca', 'miesięcy'],
  year: ['roku', 'lat'],
};

function permanentDuration(ends: string[] | undefined, locale: Locale): string {
  const triggered = ends?.includes('trigger');
  if (locale === 'pl')
    return triggered ? 'Do rozproszenia lub wyzwolenia' : 'Do rozproszenia';
  return triggered ? 'Until dispelled or triggered' : 'Until dispelled';
}

export function formatDuration(
  duration: Duration[] | undefined,
  locale: Locale = 'en',
): string {
  if (!duration?.length) return '-';
  return duration
    .map((d) => {
      switch (d.type) {
        case 'instant':
          return locale === 'pl' ? 'Natychmiastowa' : 'Instantaneous';
        case 'permanent':
          return permanentDuration(d.ends, locale);
        case 'special':
          return locale === 'pl' ? 'Specjalna' : 'Special';
        case 'timed': {
          if (!d.duration) return locale === 'pl' ? 'Specjalna' : 'Special';
          const units = PLURAL_UNITS[d.duration.type];
          if (locale === 'pl' && units) {
            const [singular, plural] = units;
            const measure = `${d.duration.amount} ${d.duration.amount === 1 ? singular : plural}`;
            const limits = PL_DURATION_LIMITS[d.duration.type];
            const limit = limits
              ? `${d.duration.amount} ${d.duration.amount === 1 ? limits[0] : limits[1]}`
              : measure;
            if (d.concentration) return `Koncentracja, do ${limit}`;
            return d.duration.upTo ? `Do ${limit}` : measure;
          }
          const unit = d.duration.amount === 1 ? d.duration.type : `${d.duration.type}s`;
          const measure = `${d.duration.amount} ${unit}`;
          if (d.concentration) return `Concentration, up to ${measure}`;
          return d.duration.upTo ? `Up to ${measure}` : measure;
        }
        default:
          return capitalize(d.type);
      }
    })
    .join(locale === 'pl' ? ' lub ' : ' or ');
}

export function hasConcentration(duration: Duration[] | undefined): boolean {
  return Boolean(duration?.some((d) => d.concentration));
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const ABILITIES: Record<string, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

const SIZES: Record<string, string> = {
  T: 'Tiny',
  S: 'Small',
  M: 'Medium',
  L: 'Large',
  H: 'Huge',
  G: 'Gargantuan',
  V: 'Varies',
};

export const FEAT_CATEGORIES: Record<string, string> = {
  O: 'Origin',
  G: 'General',
  FS: 'Fighting Style',
  EB: 'Epic Boon',
  V: 'Variant',
};

export const RULE_TYPES: Record<string, string> = {
  C: 'Core',
  O: 'Optional',
  V: 'Variant',
  VO: 'Variant Optional',
};

export function formatSize(size: string[] | undefined, locale: Locale = 'en'): string {
  if (!size?.length) return '-';
  return size
    .map((s) => (locale === 'pl' ? (PL_SIZES[s] ?? SIZES[s] ?? s) : (SIZES[s] ?? s)))
    .join(locale === 'pl' ? ' lub ' : ' or ');
}

type Speed = number | Record<string, unknown> | undefined;

const PL_SPEED_MODES: Record<string, string> = {
  burrow: 'kopanie',
  climb: 'wspinaczka',
  fly: 'lot',
  swim: 'pływanie',
  walk: 'chód',
};

export function formatSpeed(speed: Speed, locale: Locale = 'en'): string {
  if (speed == null) return '-';
  if (typeof speed === 'number')
    return locale === 'pl' ? `${speed} stóp` : `${speed} ft.`;
  const parts: string[] = [];
  for (const [mode, value] of Object.entries(speed)) {
    if (typeof value === 'number') {
      if (locale === 'pl') {
        parts.push(
          mode === 'walk'
            ? `${value} stóp`
            : `${PL_SPEED_MODES[mode] ?? mode} ${value} stóp`,
        );
      } else {
        parts.push(mode === 'walk' ? `${value} ft.` : `${mode} ${value} ft.`);
      }
      continue;
    }
    if (!value || typeof value !== 'object') continue;
    if (mode === 'choose') {
      const choose = value as { from?: unknown[]; amount?: number; note?: string };
      if (typeof choose.amount !== 'number' || !Array.isArray(choose.from)) continue;
      const from = choose.from.filter(
        (entry): entry is string => typeof entry === 'string',
      );
      if (!from.length) continue;
      parts.push(
        `${choose.amount} ${locale === 'pl' ? '\u0073t\u00f3p' : 'ft.'} (${from
          .map((mode) => (locale === 'pl' ? (PL_SPEED_MODES[mode] ?? mode) : mode))
          .join(locale === 'pl' ? ' lub ' : ' or ')}${
          choose.note ? `; ${choose.note}` : ''
        })`,
      );
      continue;
    }
    const entries: Array<[string, unknown]> =
      mode === 'alternate' ? Object.entries(value) : [[mode, value]];
    for (const [entryMode, entryValue] of entries) {
      const values = Array.isArray(entryValue) ? entryValue : [entryValue];
      for (const item of values) {
        if (!item || typeof item !== 'object') continue;
        const detail = item as { number?: number; condition?: string };
        if (typeof detail.number !== 'number') continue;
        const label =
          locale === 'pl'
            ? entryMode === 'walk'
              ? `${detail.number} \u0073t\u00f3p`
              : `${PL_SPEED_MODES[entryMode] ?? entryMode} ${detail.number} \u0073t\u00f3p`
            : entryMode === 'walk'
              ? `${detail.number} ft.`
              : `${entryMode} ${detail.number} ft.`;
        parts.push(`${label}${detail.condition ? ` ${detail.condition}` : ''}`);
      }
    }
  }
  return parts.join(', ') || '-';
}

const ALL_SKILLS = 18;

export function formatProficiencies(
  list: Array<Record<string, unknown>> | undefined,
  locale: Locale = 'en',
): string {
  if (!list?.length) return '';
  const out: string[] = [];
  for (const group of list) {
    const fixed: string[] = [];
    for (const [key, value] of Object.entries(group)) {
      if (key === 'any' && typeof value === 'number')
        out.push(locale === 'pl' ? `wybierz dowolne ${value}` : `choose any ${value}`);
      else if (key === 'choose' && value && typeof value === 'object') {
        const choose = value as { from?: string[]; count?: number };
        const count = choose.count ?? 1;
        if (choose.from?.length === ALL_SKILLS) {
          out.push(locale === 'pl' ? `wybierz dowolne ${count}` : `choose any ${count}`);
          continue;
        }
        const from = (choose.from ?? [])
          .map((value) => titleizeProf(value, locale))
          .join(', ');
        out.push(
          locale === 'pl' ? `wybierz ${count} z ${from}` : `choose ${count} from ${from}`,
        );
      } else if (value === true) {
        fixed.push(titleizeProf(key, locale));
      }
    }
    if (fixed.length) out.push(fixed.join(', '));
  }
  return out.join('; ');
}

export function formatAbilityChoices(
  ability: Array<Record<string, unknown>> | undefined,
  locale: Locale = 'en',
): string {
  if (!ability?.length) return '';
  const froms = new Set<string>();
  for (const entry of ability) {
    const choose = entry.choose as { from?: string[]; weighted?: { from?: string[] } };
    const from = choose?.from ?? choose?.weighted?.from ?? [];
    for (const ab of from)
      froms.add(
        locale === 'pl'
          ? (PL_ABILITIES[ab] ?? ABILITIES[ab] ?? ab)
          : (ABILITIES[ab] ?? ab),
      );
  }
  return froms.size
    ? `${locale === 'pl' ? 'Wybierz spośród' : 'Choose from'} ${[...froms].join(', ')}`
    : '';
}

export function formatFeatCategory(
  category: string | undefined,
  locale: Locale = 'en',
): string {
  if (!category) return locale === 'pl' ? 'Atut' : 'Feat';
  return locale === 'pl'
    ? (PL_FEAT_CATEGORIES[category] ?? FEAT_CATEGORIES[category] ?? category)
    : (FEAT_CATEGORIES[category] ?? category);
}

export function formatRuleType(type: string | undefined, locale: Locale = 'en'): string {
  if (!type) return locale === 'pl' ? 'Zasada' : 'Rule';
  return locale === 'pl'
    ? (PL_RULE_TYPES[type] ?? RULE_TYPES[type] ?? type)
    : (RULE_TYPES[type] ?? type);
}

const ANY_FEAT: Readonly<Record<string, string>> = {
  DG: 'any Dark Gift',
  O: 'any Origin feat',
};

export function formatFeatRefs(
  feats: Array<Record<string, unknown>> | undefined,
): string {
  if (!feats?.length) return '';
  const names: string[] = [];
  for (const group of feats) {
    for (const [key, value] of Object.entries(group)) {
      if (key === 'anyFromCategory') {
        const [category] = (value as { category?: string[] }).category ?? [];
        names.push(ANY_FEAT[category ?? ''] ?? 'any feat');
        continue;
      }
      const base = key.split('|')[0]!;
      const [name, sub] = base.split(';').map((part) => part.trim());
      const titled = titleCase(name!);
      names.push(sub ? `${titled} (${titleCase(sub)})` : titled);
    }
  }
  return names.join(', ');
}

const PREREQUISITE_PROFICIENCIES: Record<string, { en: string; pl: string }> = {
  'armor|light': { en: 'Light Armor training', pl: 'Wyszkolenie w lekkich pancerzach' },
  'armor|medium': {
    en: 'Medium Armor training',
    pl: 'Wyszkolenie w średnich pancerzach',
  },
  'armor|heavy': { en: 'Heavy Armor training', pl: 'Wyszkolenie w ciężkich pancerzach' },
  'armor|shield': { en: 'Shield training', pl: 'Wyszkolenie w tarczach' },
  'weapon|martial': {
    en: 'Martial weapon proficiency',
    pl: 'Biegłość w broni wojskowej',
  },
};

const PREREQUISITE_FEATURES: Record<string, string> = {
  'Fighting Style': 'Cecha Styl Walki',
  Spellcasting: 'Cecha Rzucanie Zaklęć',
  'Pact Magic': 'Cecha Magia Paktu',
};

export type PrerequisiteName = (
  kind: 'feat' | 'race' | 'background' | 'optionalfeature' | 'class',
  ref: string,
) => string;

function referenceName(_kind: string, ref: string): string {
  const [name = '', , display] = ref.split('|');
  return titleCase(display ?? name)
    .replace(/\(([a-z])/g, (_, letter: string) => `(${letter.toUpperCase()}`)
    .replace(/\b(Of|The)\b/g, (word) => word.toLowerCase())
    .replace(/-[a-z]/g, (part) => part.toUpperCase());
}

function raceName(race: Record<string, unknown>, name: PrerequisiteName): string {
  if (typeof race.displayEntry === 'string') return stripMarkup(race.displayEntry);
  const base = name('race', String(race.name));
  return race.subrace ? `${base} (${titleCase(String(race.subrace))})` : base;
}

function prerequisiteExtras(
  req: Record<string, unknown>,
  locale: Locale,
  name: PrerequisiteName,
): string[] {
  const parts: string[] = [];
  const or = locale === 'pl' ? ' lub ' : ' or ';
  const records = (value: unknown) =>
    Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [];
  for (const entry of records(req.proficiency))
    for (const [kind, value] of Object.entries(entry)) {
      const label =
        PREREQUISITE_PROFICIENCIES[`${kind.replace('Group', '')}|${String(value)}`];
      if (label) parts.push(label[locale]);
    }
  const feats = Array.isArray(req.feat) ? (req.feat as string[]) : [];
  if (feats.length)
    parts.push(
      feats
        .map((ref) =>
          locale === 'pl' ? `atut ${name('feat', ref)}` : `${name('feat', ref)} feat`,
        )
        .join(or),
    );
  const races = records(req.race);
  if (races.length) parts.push(races.map((race) => raceName(race, name)).join(or));
  const backgrounds = records(req.background);
  if (backgrounds.length)
    parts.push(
      backgrounds
        .map((entry) => name('background', String(entry.name)))
        .map((label) =>
          locale === 'pl' ? `pochodzenie ${label}` : `${label} background`,
        )
        .join(or),
    );
  const options = Array.isArray(req.optionalfeature)
    ? (req.optionalfeature as string[])
    : [];
  if (options.length)
    parts.push(options.map((ref) => name('optionalfeature', ref)).join(or));
  const features = Array.isArray(req.feature) ? (req.feature as string[]) : [];
  if (features.length)
    parts.push(
      features
        .map((feature) =>
          locale === 'pl'
            ? (PREREQUISITE_FEATURES[feature] ?? feature)
            : `${feature} feature`,
        )
        .join(or),
    );
  if (Array.isArray(req.featCategory) && req.featCategory.includes('D'))
    parts.push(
      locale === 'pl' ? 'Dowolny atut smoczego znamienia' : 'Any Dragonmark feat',
    );
  if (Array.isArray(req.exclusiveFeatCategory) && req.exclusiveFeatCategory.includes('D'))
    parts.push(
      locale === 'pl'
        ? 'Brak innego atutu smoczego znamienia'
        : "Can't have another Dragonmark feat",
    );
  if (Array.isArray(req.item)) parts.push(...(req.item as string[]));
  if (Array.isArray(req.campaign) && req.campaign.length)
    parts.push(
      locale === 'pl'
        ? `Kampania: ${(req.campaign as string[]).join(or)}`
        : `${(req.campaign as string[]).join(or)} campaign`,
    );
  return parts;
}

const PL_SPELL_REQUIREMENTS: Record<string, string> = {
  'eldritch blast#c': 'Sztuczka Upiorny Wybuch',
  'hex/curse#x': 'Zaklęcie Urok lub cecha Czarownika, która przeklina',
};

function spellRequirement(value: string, locale: Locale): string {
  if (locale === 'pl' && PL_SPELL_REQUIREMENTS[value])
    return PL_SPELL_REQUIREMENTS[value];
  const [label = '', kind] = value.split('#');
  if (kind === 'c') return `${titleCase(label)} cantrip`;
  if (kind === 'x')
    return `${titleCase(label.split('/')[0]!)} spell or a warlock feature that curses`;
  return titleCase(label.split('|')[0]!);
}

const PL_PACTS: Record<string, string> = {
  Blade: 'Ostrza',
  Chain: 'Łańcucha',
  Talisman: 'Talizmanu',
  Tome: 'Księgi',
};

export function formatPrerequisite(
  prereq: Array<Record<string, unknown>> | undefined,
  locale: Locale = 'en',
  name: PrerequisiteName = referenceName,
): string {
  if (!prereq?.length) return '';

  const shared = JSON.stringify(prereq[0]!.campaign);
  if (
    prereq.length > 1 &&
    shared &&
    prereq.every((req) => JSON.stringify(req.campaign) === shared)
  ) {
    const own = prereq.map(({ campaign: _, ...req }) => req);
    return [
      formatPrerequisite(own, locale, name),
      formatPrerequisite([{ campaign: prereq[0]!.campaign }], locale, name),
    ].join(', ');
  }

  const groups = prereq.map((req) => {
    const parts: string[] = [];
    if (typeof req.level === 'number')
      parts.push(`${locale === 'pl' ? 'Poziom' : 'Level'} ${req.level}+`);
    if (Array.isArray(req.ability)) {
      const options = (req.ability as Array<Record<string, number>>).map((ab) =>
        Object.entries(ab)
          .map(([key, value]) => {
            const ability =
              locale === 'pl'
                ? (PL_ABILITIES[key] ?? ABILITIES[key] ?? key)
                : (ABILITIES[key] ?? key);
            return `${ability} ${value}+`;
          })
          .join(', '),
      );
      parts.push(options.join(locale === 'pl' ? ' lub ' : ' or '));
    }

    const leveled = Array.isArray(req.level)
      ? req.level
      : req.level && typeof req.level === 'object'
        ? [req.level]
        : [];
    if (leveled.length) {
      for (const lvl of leveled as Array<{
        level?: number;
        class?: { name?: string };
      }>) {
        const label = lvl.class?.name ? name('class', lvl.class.name) : '';
        const cls = label && (locale === 'pl' ? ` (${label})` : ` ${label}`);
        parts.push(`${locale === 'pl' ? 'Poziom' : 'Level'} ${lvl.level}+${cls}`);
      }
    }
    if (typeof req.pact === 'string')
      parts.push(
        locale === 'pl'
          ? `Pakt ${PL_PACTS[req.pact] ?? req.pact}`
          : `Pact of the ${req.pact}`,
      );
    if (typeof req.patron === 'string')
      parts.push(locale === 'pl' ? `patron: ${req.patron}` : `${req.patron} patron`);
    if (Array.isArray(req.spell)) {
      const summaries = (
        req.spell as Array<string | { entrySummary?: string; entry?: string }>
      )
        .map((s) =>
          typeof s === 'string'
            ? spellRequirement(s, locale)
            : (s.entrySummary ?? s.entry ?? ''),
        )
        .filter(Boolean);
      if (summaries.length) parts.push(summaries.join(', '));
    }
    parts.push(...prerequisiteExtras(req, locale, name));
    if (
      req.spellcasting === true ||
      req.spellcasting2020 === true ||
      req.spellcastingFeature === true
    ) {
      parts.push(locale === 'pl' ? 'Cecha rzucania zaklęć' : 'Spellcasting feature');
    }
    if (typeof req.other === 'string') parts.push(req.other);
    const summary = req.otherSummary as { entry?: string } | undefined;
    if (summary?.entry) parts.push(stripTags(summary.entry));
    return parts.filter(Boolean).join(', ');
  });
  return groups.filter(Boolean).join(locale === 'pl' ? ' lub ' : ' or ');
}

const OPTIONAL_FEATURE_TYPES: Record<string, string> = {
  EI: 'Eldritch Invocation',
  MM: 'Metamagic',
  MV: 'Maneuver',
  'MV:B': 'Maneuver',
  FS: 'Fighting Style',
  'FS:F': 'Fighting Style',
  PB: 'Pact Boon',
  AI: 'Artificer Infusion',
  RN: 'Rune',
};

export function formatOptionalFeatureType(
  types: string[] | undefined,
  locale: Locale = 'en',
): string {
  if (!types?.length) return locale === 'pl' ? 'Opcja' : 'Option';
  return [...new Set(types.map((t) => OPTIONAL_FEATURE_TYPES[t] ?? t))]
    .map((value) =>
      locale === 'pl'
        ? value
            .replace('Eldritch Invocation', 'Mroczna Inwokacja')
            .replace('Metamagic', 'Metamagia')
            .replace('Maneuver', 'Manewr')
            .replace('Fighting Style', 'Styl walki')
            .replace('Pact Boon', 'Dar paktu')
            .replace('Artificer Infusion', 'Infuzja rzemieślnika')
            .replace('Rune', 'Runa')
        : value,
    )
    .join(', ');
}

const HAZARD_TYPES: Record<string, string> = {
  ENV: 'Environmental Hazard',
  EST: 'Eldritch Storm',
  GEN: 'Generic Hazard',
  HAZ: 'Hazard',
  MAG: 'Magical Trap',
  MECH: 'Mechanical Trap',
  WTH: 'Weather',
  WLD: 'Wilderness Hazard',
  TRP: 'Trap',
};

export function formatHazardType(
  type: string | undefined,
  fallback: string,
  locale: Locale = 'en',
): string {
  if (!type) return fallback;
  const value = HAZARD_TYPES[type] ?? fallback;
  return locale === 'pl'
    ? value
        .replace('Environmental Hazard', 'Zagrożenie środowiskowe')
        .replace('Eldritch Storm', 'Burza nadnaturalna')
        .replace('Generic Hazard', 'Ogólne zagrożenie')
        .replace('Magical Trap', 'Pułapka magiczna')
        .replace('Mechanical Trap', 'Pułapka mechaniczna')
        .replace('Wilderness Hazard', 'Zagrożenie dziczy')
        .replace('Weather', 'Pogoda')
        .replace('Hazard', 'Zagrożenie')
        .replace('Trap', 'Pułapka')
    : value;
}

export function formatDomains(
  domains: string[] | undefined,
  locale: Locale = 'en',
): string {
  return domains?.length
    ? domains
        .map((domain) =>
          locale === 'pl' ? (PL_DOMAINS[domain] ?? titleCase(domain)) : domain,
        )
        .join(', ')
    : '';
}

export function formatAbilityList(
  abilities: string[] | undefined,
  locale: Locale = 'en',
): string {
  if (!abilities?.length) return '';
  return abilities
    .map((ab) =>
      locale === 'pl' ? (PL_ABILITIES[ab] ?? ABILITIES[ab] ?? ab) : (ABILITIES[ab] ?? ab),
    )
    .join(', ');
}

export function formatPrimaryAbility(
  primary: Array<Record<string, boolean>> | undefined,
  locale: Locale = 'en',
): string {
  if (!primary?.length) return '';
  return primary
    .map((group) =>
      Object.entries(group)
        .filter(([, on]) => on)
        .map(([key]) =>
          locale === 'pl'
            ? (PL_ABILITIES[key] ?? ABILITIES[key] ?? key)
            : (ABILITIES[key] ?? key),
        )
        .join(locale === 'pl' ? ' i ' : ' and '),
    )
    .filter(Boolean)
    .join(locale === 'pl' ? ' lub ' : ' or ');
}

export function formatProfList(
  list: unknown[] | undefined,
  locale: Locale = 'en',
): string {
  if (!list?.length) return '';
  return list
    .map((entry) => {
      let text = '';
      if (typeof entry === 'string') text = entry;
      else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        if (typeof obj.proficiency === 'string') text = obj.proficiency;
        else if (typeof obj.full === 'string') text = obj.full;
      }
      text = stripMarkup(text).trim();
      if (!text) return '';

      return text.includes(' ') ? capitalize(text) : titleizeProf(text, locale);
    })
    .filter(Boolean)
    .join(', ');
}

interface StartingProficiencies {
  armor?: unknown[];
  weapons?: unknown[];
  tools?: unknown[];
  skills?: Array<Record<string, unknown>>;
}

export function formatStartingProficiencies(
  sp: StartingProficiencies | undefined,
  locale: Locale = 'en',
): string {
  if (!sp) return '';
  const parts: string[] = [];
  if (sp.armor?.length)
    parts.push(
      `${locale === 'pl' ? 'Pancerz' : 'Armor'}: ${formatProfList(sp.armor, locale)}`,
    );
  if (sp.weapons?.length)
    parts.push(
      `${locale === 'pl' ? 'Broń' : 'Weapons'}: ${formatProfList(sp.weapons, locale)}`,
    );
  if (sp.tools?.length)
    parts.push(
      `${locale === 'pl' ? 'Narzędzia' : 'Tools'}: ${formatProfList(sp.tools, locale)}`,
    );
  if (sp.skills?.length)
    parts.push(
      `${locale === 'pl' ? 'Umiejętności' : 'Skills'}: ${formatProficiencies(sp.skills, locale)}`,
    );
  return parts.join(' - ');
}

const ITEM_TYPES: Record<string, string> = {
  $: 'Treasure',
  $A: 'Treasure (Art Object)',
  $C: 'Treasure (Coinage)',
  $G: 'Treasure (Gemstone)',
  A: 'Ammunition',
  AF: 'Ammunition (Firearm)',
  AIR: 'Vehicle (Air)',
  AT: "Artisan's Tools",
  EXP: 'Explosive',
  FD: 'Food and Drink',
  G: 'Adventuring Gear',
  GS: 'Gaming Set',
  GV: 'Generic Variant',
  HA: 'Heavy Armor',
  INS: 'Instrument',
  LA: 'Light Armor',
  M: 'Melee Weapon',
  MA: 'Medium Armor',
  MNT: 'Mount',
  OTH: 'Other',
  P: 'Potion',
  R: 'Ranged Weapon',
  RD: 'Rod',
  RG: 'Ring',
  S: 'Shield',
  SC: 'Scroll',
  SCF: 'Spellcasting Focus',
  SHP: 'Vehicle (Water)',
  SPC: 'Vehicle (Space)',
  T: 'Tool',
  TAH: 'Tack and Harness',
  TB: 'Trade Bar',
  TG: 'Trade Good',
  VEH: 'Vehicle (Land)',
  WD: 'Wand',
  W: 'Wondrous Item',
};

const PL_ITEM_TYPES: Record<string, string> = {
  $: 'Skarb',
  $A: 'Skarb (dzieło sztuki)',
  $C: 'Skarb (monety)',
  $G: 'Skarb (klejnot)',
  A: 'Amunicja',
  AF: 'Amunicja (broń palna)',
  AIR: 'Pojazd (powietrzny)',
  AT: 'Narzędzia rzemieślnicze',
  EXP: 'Materiał wybuchowy',
  FD: 'Jedzenie i picie',
  G: 'Ekwipunek podróżny',
  GS: 'Zestaw do gier',
  GV: 'Ogólny wariant',
  HA: 'Ciężki pancerz',
  INS: 'Instrument',
  LA: 'Lekki pancerz',
  M: 'Broń do walki wręcz',
  MA: 'Średni pancerz',
  MNT: 'Wierzchowiec',
  OTH: 'Inne',
  P: 'Mikstura',
  R: 'Broń dystansowa',
  RD: 'Berło',
  RG: 'Pierścień',
  S: 'Tarcza',
  SC: 'Zwój',
  SCF: 'Ognisko magiczne',
  SHP: 'Pojazd (wodny)',
  SPC: 'Pojazd (kosmiczny)',
  T: 'Narzędzie',
  TAH: 'Uprząż i osprzęt',
  TB: 'Sztabka handlowa',
  TG: 'Towar handlowy',
  VEH: 'Pojazd (lądowy)',
  WD: 'Różdżka',
  W: 'Cudowny przedmiot',
};

const ITEM_PROPERTIES: Record<string, string> = {
  '2H': 'Two-Handed',
  A: 'Ammunition',
  AF: 'Ammunition (Firearm)',
  BF: 'Burst Fire',
  F: 'Finesse',
  H: 'Heavy',
  L: 'Light',
  LD: 'Loading',
  R: 'Reach',
  RLD: 'Reload',
  S: 'Special',
  T: 'Thrown',
  V: 'Versatile',
  Vst: 'Vestige of Divergence',
};

const PL_ITEM_PROPERTIES: Record<string, string> = {
  '2H': 'Dwuręczna',
  A: 'Amunicja',
  AF: 'Amunicja (Broń palna)',
  BF: 'Ogień ciągły',
  F: 'Finezja',
  H: 'Ciężka',
  L: 'Lekka',
  LD: 'Ładowanie',
  R: 'Zasięg',
  RLD: 'Przeładowanie',
  S: 'Specjalna',
  T: 'Miotana',
  V: 'Wszechstronna',
  Vst: 'Relikt Rozbieżności',
};

const DAMAGE_TYPES: Record<string, string> = {
  B: 'bludgeoning',
  P: 'piercing',
  S: 'slashing',
  A: 'acid',
  C: 'cold',
  F: 'fire',
  O: 'force',
  L: 'lightning',
  N: 'necrotic',
  I: 'poison',
  Y: 'psychic',
  R: 'radiant',
  T: 'thunder',
};

const PL_DAMAGE_WORDS: Record<string, string> = {
  bludgeoning: 'obuchowe',
  piercing: 'kłute',
  slashing: 'sieczne',
  acid: 'kwas',
  cold: 'zimno',
  fire: 'ogień',
  force: 'moc',
  lightning: 'piorun',
  necrotic: 'nekrotyczne',
  poison: 'trucizna',
  psychic: 'psychiczne',
  radiant: 'promieniste',
  thunder: 'gromu',
  siła: 'moc',
  siłowe: 'moc',
  błyskawica: 'piorun',
  błyskawice: 'piorun',
  grom: 'gromu',
  grzmot: 'gromu',
  psychiczny: 'psychiczne',
  psychiczna: 'psychiczne',
  nekrotyczny: 'nekrotyczne',
  nekrotyczna: 'nekrotyczne',
  trujący: 'trucizna',
  trująca: 'trucizna',
};

const stripSource = (code: string) => code.split('|')[0]!;

export function formatItemType(
  type: string | undefined,
  rarity: string | undefined,
  locale: Locale = 'en',
): string {
  if (type) {
    const code = stripSource(type);
    return locale === 'pl'
      ? (PL_ITEM_TYPES[code] ?? ITEM_TYPES[code] ?? code)
      : (ITEM_TYPES[code] ?? code);
  }
  if (locale === 'pl')
    return rarity && rarity !== 'none' ? 'Cudowny przedmiot' : 'Ekwipunek podróżny';
  return rarity && rarity !== 'none' ? 'Wondrous Item' : 'Adventuring Gear';
}

const PL_RARITIES: Record<string, string> = {
  common: 'Pospolita',
  uncommon: 'Niepospolita',
  rare: 'Rzadka',
  'very rare': 'Bardzo rzadka',
  legendary: 'Legendarna',
  artifact: 'Artefakt',
  varies: 'Zmienna',
};

export function formatRarity(rarity: string | undefined, locale: Locale = 'en'): string {
  if (!rarity || rarity === 'none' || rarity === 'unknown') return '';
  return locale === 'pl' ? (PL_RARITIES[rarity] ?? titleCase(rarity)) : titleCase(rarity);
}

export function formatAttunement(
  reqAttune: boolean | string | undefined,
  locale: Locale = 'en',
): string {
  if (reqAttune === true)
    return locale === 'pl' ? 'Wymaga dostrojenia' : 'Requires attunement';
  if (typeof reqAttune === 'string')
    return locale === 'pl'
      ? `Wymaga dostrojenia ${reqAttune}`
      : `Requires attunement ${reqAttune}`;
  return '';
}

export function formatWeight(weight: number | undefined, locale: Locale = 'en'): string {
  if (weight == null) return '';
  return locale === 'pl'
    ? `${weight} ${weight === 1 ? 'funt' : 'funtów'}`
    : `${weight} lb.`;
}

export function formatValue(value: number | undefined, locale: Locale = 'en'): string {
  if (value == null) return '';
  const gp = value / 100;
  return locale === 'pl'
    ? Number.isInteger(gp)
      ? `${gp} sz`
      : `${value} miedz.`
    : Number.isInteger(gp)
      ? `${gp} gp`
      : `${value} cp`;
}

export function formatWeaponDamage(
  dmg1: string | undefined,
  dmgType: string | undefined,
  locale: Locale = 'en',
): string {
  if (!dmg1) return '';
  const type = dmgType
    ? locale === 'pl'
      ? (PL_DAMAGE_TYPES[dmgType] ?? DAMAGE_TYPES[dmgType] ?? dmgType)
      : (DAMAGE_TYPES[dmgType] ?? dmgType)
    : '';
  return type ? `${dmg1} ${type}` : dmg1;
}

export function formatItemProperties(
  property: Array<string | { uid?: string }> | undefined,
  locale: Locale = 'en',
): string {
  if (!property?.length) return '';
  return property
    .map((p) => (typeof p === 'string' ? p : (p.uid ?? '')))
    .filter(Boolean)
    .map((code) =>
      locale === 'pl'
        ? (PL_ITEM_PROPERTIES[stripSource(code)] ??
          ITEM_PROPERTIES[stripSource(code)] ??
          stripSource(code))
        : (ITEM_PROPERTIES[stripSource(code)] ?? stripSource(code)),
    )
    .join(', ');
}

export function formatItemReferences(
  references: Array<string | { uid?: string }> | undefined,
): string[] {
  return (references ?? [])
    .map((reference) =>
      typeof reference === 'string' ? reference : (reference.uid ?? ''),
    )
    .filter(Boolean);
}

export function formatItemReferenceNames(
  references: Array<string | { uid?: string }> | undefined,
): string {
  return formatItemReferences(references)
    .map((reference) => stripSource(reference))
    .join(', ');
}

const ABILITY_ABBR: Record<string, string> = {
  str: 'Str',
  dex: 'Dex',
  con: 'Con',
  int: 'Int',
  wis: 'Wis',
  cha: 'Cha',
};

const ALIGNMENTS: Record<string, string> = {
  L: 'Lawful',
  N: 'Neutral',
  C: 'Chaotic',
  G: 'Good',
  E: 'Evil',
  U: 'Unaligned',
  A: 'Any Alignment',
};

const PL_ALIGNMENTS: Record<string, string> = {
  L: 'Praworządny',
  N: 'Neutralny',
  C: 'Chaotyczny',
  G: 'Dobry',
  E: 'Zły',
  U: 'Bez charakteru',
  A: 'Dowolny charakter',
};

const ALIGNMENT_GROUPS: Record<string, [english: string, polish: string]> = {
  'L NX C E': ['Any Evil Alignment', 'Dowolny zły charakter'],
  'L NX C NY E': ['Any Non-Good Alignment', 'Dowolny charakter poza dobrym'],
  'NX C G NY E': ['Any Non-Lawful Alignment', 'Dowolny charakter poza praworządnym'],
  'C G NY E': ['Any Chaotic Alignment', 'Dowolny chaotyczny charakter'],
  'N NX NY N': ['Any Neutral Alignment', 'Dowolny neutralny charakter'],
  'NX NY N': ['Any Neutral Alignment', 'Dowolny neutralny charakter'],
};

interface MonsterTypeTag {
  tag?: string;
  prefix?: string;
  prefixHidden?: boolean;
}

export type RawMonsterType =
  | string
  | {
      type?: string | { choose?: string[] };
      tags?: Array<string | MonsterTypeTag>;
      swarmSize?: string;
    };

function typeTag(tag: string | MonsterTypeTag, locale: Locale): string {
  const name = typeof tag === 'string' ? tag : (tag.tag ?? '');
  const label =
    locale === 'pl'
      ? (PL_CREATURE_TAGS[name.toLowerCase()] ?? titleCase(name))
      : titleCase(name);
  return typeof tag === 'object' && tag.prefix && !tag.prefixHidden
    ? `${tag.prefix} ${label}`
    : label;
}

export function formatMonsterType(
  type: RawMonsterType | undefined,
  locale: Locale = 'en',
): string {
  if (!type) return '';
  if (typeof type === 'string') return localizeMonsterType(type, locale);

  const rawType = type.type;
  const base = (typeof rawType === 'string' ? [rawType] : (rawType?.choose ?? []))
    .map((name) => localizeMonsterType(name, locale))
    .join(locale === 'pl' ? ' lub ' : ' or ');

  const tags = (type.tags ?? []).map((tag) => typeTag(tag, locale)).filter(Boolean);

  return tags.length ? `${base} (${tags.join(', ')})` : base;
}

export function formatAlignment(
  alignment: unknown[] | undefined,
  locale: Locale = 'en',
): string {
  if (!alignment?.length) return '';
  const names = locale === 'pl' ? PL_ALIGNMENTS : ALIGNMENTS;
  const group = ALIGNMENT_GROUPS[alignment.join(' ')];
  if (group) return group[locale === 'pl' ? 1 : 0];
  const words: string[] = [];
  const options: string[] = [];
  for (const part of alignment) {
    if (typeof part === 'string') words.push(names[part] ?? part);
    else if (part && typeof part === 'object') {
      const obj = part as {
        special?: string;
        alignment?: string[];
        chance?: number;
        note?: string;
      };
      if (obj.special) words.push(obj.special);
      else if (obj.alignment) {
        const detail = obj.chance
          ? `${obj.chance}%`
          : obj.note?.replace(/^\((.*)\)$/, '$1');
        options.push(
          `${formatAlignment(obj.alignment, locale)}${detail ? ` (${detail})` : ''}`,
        );
      }
    }
  }
  return [...words, options.join(locale === 'pl' ? ' lub ' : ' or ')]
    .filter(Boolean)
    .join(' ');
}

interface MonsterAc {
  ac?: number;
  from?: string[];
  condition?: string;
  braces?: boolean;
  special?: string;
}

function armorNote(text: string, locale: Locale): string {
  const plain = stripMarkup(text);
  return locale === 'pl' ? polishArmorNote(plain) : plain;
}

function acPart(entry: number | MonsterAc, locale: Locale): string {
  if (typeof entry === 'number') return `${entry}`;
  if (entry.ac == null) return entry.special ? armorNote(entry.special, locale) : '';
  const from = (entry.from ?? []).map((part) => armorNote(part, locale)).join(', ');
  const condition = entry.condition ? armorNote(entry.condition, locale) : '';
  return [`${entry.ac}`, from && `(${from})`, condition].filter(Boolean).join(' ');
}

export function formatMonsterAc(
  ac: Array<number | MonsterAc> | undefined,
  locale: Locale = 'en',
): string {
  let text = '';
  for (const entry of ac ?? []) {
    const part = acPart(entry, locale);
    if (!part) continue;
    if (!text) text = part;
    else if (typeof entry === 'object' && entry.braces) text += ` (${part})`;
    else text += `, ${part}`;
  }
  return text || '-';
}

export function formatMonsterHp(
  hp: { average?: number; formula?: string; special?: string } | undefined,
): string {
  if (!hp) return '-';
  if (hp.special) return hp.special;
  if (hp.average != null)
    return hp.formula ? `${hp.average} (${hp.formula})` : `${hp.average}`;
  return '-';
}

export function formatKeyedBonuses(
  record: Record<string, unknown> | undefined,
  abbreviate = false,
  locale: Locale = 'en',
): string {
  if (!record) return '';
  const pl = locale === 'pl';
  const label = (key: string) =>
    (pl ? PL_ABILITIES[key] : abbreviate ? ABILITY_ABBR[key] : undefined) ??
    titleCase(key);
  const list = (values: Record<string, unknown>) =>
    Object.entries(values)
      .filter(([, value]) => typeof value === 'string')
      .map(([key, value]) => `${label(key)} ${value as string}`)
      .join(', ');
  const choices = (Array.isArray(record.other) ? record.other : []).flatMap(
    (entry: { oneOf?: Record<string, unknown> }) =>
      entry.oneOf ? [`${pl ? 'jedna z' : 'one of'}: ${list(entry.oneOf)}`] : [],
  );
  return [list(record), ...choices].filter(Boolean).join('; ');
}

export function formatSenses(
  senses: string[] | undefined,
  passive: number | undefined,
  locale: Locale = 'en',
): string {
  const parts = [...(senses ?? [])].map((sense) =>
    locale === 'pl'
      ? sense
          .replace(/\bdarkvision\b/gi, 'widzenie w ciemności')
          .replace(/\bblindsight\b/gi, 'ślepowidzenie')
          .replace(/\btremorsense\b/gi, 'wyczuwanie drgań')
          .replace(/\btruesight\b/gi, 'prawdziwe widzenie')
          .replace(/\bfeet?\b/gi, 'stóp')
          .replace(/\bft\.?\b/gi, 'stóp')
      : sense,
  );
  if (passive != null)
    parts.push(
      `${locale === 'pl' ? 'Pasywna Percepcja' : 'Passive Perception'} ${passive}`,
    );
  return parts.join(', ');
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function crToProficiency(cr: string): number {
  const c = cr.trim();
  if (c === '0' || c.includes('/')) return 2;
  const n = Number(c);
  if (!Number.isFinite(n)) return 2;
  return Math.max(2, Math.floor((n - 1) / 4) + 2);
}

type InitiativeRaw =
  | number
  | { proficiency?: number; initiative?: number; advantageMode?: string }
  | undefined;

export function formatInitiative(
  dex: number,
  initiative: InitiativeRaw,
  pb: number,
): string {
  let bonus: number;
  if (typeof initiative === 'number') bonus = initiative;
  else if (initiative && typeof initiative.initiative === 'number')
    bonus = initiative.initiative;
  else bonus = abilityModifier(dex) + (initiative?.proficiency ?? 0) * pb;
  const sign = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  const mode = typeof initiative === 'object' ? initiative.advantageMode : undefined;
  const shift = mode === 'adv' ? 5 : mode === 'dis' ? -5 : 0;
  const note = mode === 'adv' ? ', Advantage' : mode === 'dis' ? ', Disadvantage' : '';
  return `${sign} (${10 + bonus + shift})${note}`;
}

export function formatMonsterCrDisplay(
  cr:
    | string
    | { cr?: string; lair?: string; coven?: string; xp?: number; xpLair?: number }
    | undefined,
  locale: Locale = 'en',
  pbNote?: string,
): string {
  if (cr == null) return pbNote ? `- (${proficiencyNote(pbNote, locale)})` : '-';
  const crStr = typeof cr === 'string' ? cr : (cr.cr ?? '-');
  const pb = crToProficiency(crStr);
  const xp = typeof cr === 'object' && cr.xp != null ? cr.xp : XP_BY_CR[crStr.trim()];
  const xpLair = typeof cr === 'object' ? cr.xpLair : undefined;
  const parts: string[] = [];
  if (xp != null) {
    parts.push(
      `${locale === 'pl' ? 'PD' : 'XP'} ${xp.toLocaleString(locale === 'pl' ? 'pl-PL' : 'en-US')}` +
        (xpLair != null
          ? locale === 'pl'
            ? ` lub ${xpLair.toLocaleString('pl-PL')} w legowisku`
            : `, or ${xpLair.toLocaleString('en-US')} in lair`
          : ''),
    );
  }
  parts.push(
    pbNote
      ? proficiencyNote(pbNote, locale)
      : `${locale === 'pl' ? 'Premia biegłości' : 'PB'} +${pb}`,
  );
  const other =
    typeof cr === 'object'
      ? [
          crVariant(cr.lair, locale === 'pl' ? 'w legowisku' : 'in lair', locale),
          crVariant(cr.coven, locale === 'pl' ? 'w sabacie' : 'in a coven', locale),
        ].join('')
      : '';
  return `${crStr} (${parts.join('; ')})${other}`;
}

function crVariant(cr: string | undefined, where: string, locale: Locale): string {
  if (!cr) return '';
  const xp = XP_BY_CR[cr.trim()];
  const amount =
    xp == null
      ? ''
      : ` (${locale === 'pl' ? 'PD' : 'XP'} ${xp.toLocaleString(locale === 'pl' ? 'pl-PL' : 'en-US')})`;
  return `${locale === 'pl' ? ' lub' : ', or'} ${cr} ${where}${amount}`;
}

function proficiencyNote(note: string, locale: Locale): string {
  if (/^[+-]?\d+$/.test(note))
    return `${locale === 'pl' ? 'Premia biegłości' : 'PB'} ${note}`;
  return locale === 'pl'
    ? 'Premia biegłości równa twojej'
    : 'PB equals your Proficiency Bonus';
}

interface DamageGroup {
  resist?: string[];
  immune?: string[];
  vulnerable?: string[];
  note?: string;
  preNote?: string;
  cond?: boolean;
  special?: string;
}

const PL_DAMAGE_NOTES: Record<string, string> = {
  nonmagical: 'niemagiczne',
  'one of the following:': 'jedno z poniższych:',
};

function withNotes(
  joined: string,
  entry: { note?: string; preNote?: string },
  locale: Locale,
): string {
  const note = (value: string | undefined) =>
    value && locale === 'pl' ? (PL_DAMAGE_NOTES[value] ?? value) : value;
  return [note(entry.preNote), joined, note(entry.note)].filter(Boolean).join(' ');
}

function localizeDamageType(value: string, locale: Locale): string {
  if (locale !== 'pl') return value;
  return PL_DAMAGE_TYPES[value] ?? PL_DAMAGE_WORDS[value.toLowerCase()] ?? value;
}

export function formatDamageTypes(
  list: Array<string | DamageGroup> | undefined,
  locale: Locale = 'en',
): string {
  if (!list?.length) return '';
  return list
    .map((entry) => {
      if (typeof entry === 'string') return localizeDamageType(entry, locale);
      if (entry.special) return entry.special;
      const inner = (entry.resist ?? entry.immune ?? entry.vulnerable ?? []) as Array<
        string | DamageGroup
      >;
      const joined = inner
        .map((i) =>
          typeof i === 'string'
            ? localizeDamageType(i, locale)
            : formatDamageTypes([i], locale),
        )
        .filter(Boolean)
        .join(', ');
      return withNotes(joined, entry, locale);
    })
    .filter(Boolean)
    .join('; ');
}

export function formatConditionList(
  list:
    | Array<
        | string
        | {
            conditionImmune?: string[];
            note?: string;
            preNote?: string;
            special?: string;
          }
      >
    | undefined,
  locale: Locale = 'en',
): string {
  if (!list?.length) return '';
  return list
    .map((entry) => {
      if (typeof entry === 'string') return localizeCondition(entry, locale);
      if (entry.special) return entry.special;
      const joined = (entry.conditionImmune ?? [])
        .map((condition) => localizeCondition(condition, locale))
        .join(', ');
      return withNotes(joined, entry, locale);
    })
    .filter(Boolean)
    .join('; ');
}

const PL_CONDITIONS: Record<string, string> = {
  blinded: 'oślepiony',
  charmed: 'oczarowany',
  deafened: 'ogłuchły',
  exhaustion: 'wyczerpanie',
  frightened: 'przestraszony',
  grappled: 'chwycony',
  incapacitated: 'bezradny',
  invisible: 'niewidzialny',
  paralyzed: 'sparaliżowany',
  petrified: 'skamieniały',
  poisoned: 'zatruty',
  prone: 'powalony',
  restrained: 'unieruchomiony',
  stunned: 'oszołomiony',
  unconscious: 'nieprzytomny',
};

function localizeCondition(value: string, locale: Locale): string {
  return locale === 'pl' ? (PL_CONDITIONS[value.toLowerCase()] ?? value) : value;
}

const PL_LANGUAGES: Record<string, string> = {
  Abyssal: 'Otchłani',
  Celestial: 'Niebiański',
  Common: 'Wspólny',
  Deep: 'Głębia',
  Draconic: 'Smoczy',
  Dwarvish: 'Krasnoludzki',
  Elvish: 'Elficki',
  Giant: 'Olbrzymi',
  Gnomish: 'Gnomi',
  Goblin: 'Gobliński',
  Halfling: 'Niziołczy',
  Infernal: 'Piekielny',
  Orc: 'Orkowy',
  Primordial: 'Pierwotny',
  Sylvan: 'Sylvański',
  Undercommon: 'Wspólny Podmroku',
};

const PL_LANGUAGE_TYPES: Record<string, string> = {
  exotic: 'Egzotyczny',
  language: 'Język',
  rare: 'Rzadki',
  secret: 'Sekretny',
  standard: 'Standardowy',
};

const PL_LANGUAGE_SCRIPTS: Record<string, string> = {
  Celestial: 'Niebiański',
  Common: 'Wspólny',
  Draconic: 'Smoczy',
  Dwarvish: 'Krasnoludzki',
  Elvish: 'Elficki',
  Giant: 'Olbrzymi',
  Goblin: 'Gobliński',
  Infernal: 'Piekielny',
  Ogre: 'Ogrzy',
  Primordial: 'Pierwotny',
  none: 'Brak',
};

const PL_DOMAINS: Record<string, string> = {
  Arcana: 'Arkana',
  Death: 'Śmierć',
  Forge: 'Kuźnia',
  Grave: 'Grobowiec',
  Knowledge: 'Wiedza',
  Life: 'Życie',
  Light: 'Światło',
  Nature: 'Natura',
  Order: 'Porządek',
  Peace: 'Pokój',
  Tempest: 'Burza',
  Trickery: 'Oszustwo',
  Twilight: 'Zmierzch',
  War: 'Wojna',
  Unknown: 'Nieznana',
};

const PL_STRING_LISTS: Record<string, Record<string, string>> = {
  habitat: {
    abyss: 'Otchłań',
    air: 'Powietrze',
    arctic: 'Arktyka',
    coastal: 'Wybrzeże',
    desert: 'Pustynia',
    elemental: 'Plany Żywiołów',
    forest: 'Las',
    feywild: 'Kraina Feerii',
    grassland: 'Równiny',
    hill: 'Wzgórza',
    limbo: 'Limbo',
    lower: 'Niższe Plany',
    mountain: 'Góry',
    'nine hells': 'Dziewięć Piekieł',
    planar: 'Planarne',
    shadowfell: 'Kraina Cieni',
    swamp: 'Bagna',
    underdark: 'Podmrok',
    underwater: 'Podwodne',
    urban: 'Miejski',
    upper: 'Wyższe Plany',
  },
  space: { cramped: 'Ciasna', roomy: 'Przestronna', vast: 'Ogromna' },
  orders: {
    empower: 'Wzmacnianie',
    craft: 'Wytwarzanie',
    research: 'Badania',
    recruit: 'Rekrutacja',
    trade: 'Handel',
    harvest: 'Zbiory',
  },
  terrain: { air: 'Powietrze', land: 'Ląd', sea: 'Morze', space: 'Kosmos' },
  treasure: {
    any: 'Dowolny',
    arcana: 'Arkana',
    armaments: 'Uzbrojenie',
    implements: 'Narzędzia',
    individual: 'Indywidualny',
    relics: 'Relikty',
    goods: 'Dobra',
    tools: 'Narzędzia',
    none: 'Brak',
  },
};

export function formatLanguages(
  languages: string[] | undefined,
  locale: Locale = 'en',
): string {
  return languages?.length
    ? languages
        .map((language) =>
          locale === 'pl' ? (PL_LANGUAGES[language] ?? language) : language,
        )
        .join(', ')
    : '';
}

export function formatLanguageScript(
  script: string | undefined,
  locale: Locale = 'en',
): string {
  if (!script) return '';
  return locale === 'pl' ? (PL_LANGUAGE_SCRIPTS[script] ?? titleCase(script)) : script;
}

export function formatLanguageType(
  type: string | undefined,
  locale: Locale = 'en',
): string {
  return type
    ? locale === 'pl'
      ? (PL_LANGUAGE_TYPES[type.toLowerCase()] ?? titleCase(type))
      : titleCase(type)
    : locale === 'pl'
      ? 'Język'
      : 'Language';
}

export function formatStringList(
  list: string[] | undefined,
  locale: Locale = 'en',
  kind?: keyof typeof PL_STRING_LISTS,
): string {
  if (!list?.length) return '';
  const values = PL_STRING_LISTS[kind ?? ''] ?? {};
  return list
    .flatMap((value) => value.split(/,\s*/u))
    .map((value) =>
      locale === 'pl'
        ? (values[value.toLowerCase()] ?? titleCase(value))
        : titleCase(value),
    )
    .join(', ');
}

const RECIPE_DIETS: Record<string, string> = {
  C: 'Vegetarian',
  V: 'Vegan',
  X: 'Contains meat',
};

const PL_RECIPE_DIETS: Record<string, string> = {
  C: 'Wegetariańskie',
  V: 'Wegańskie',
  X: 'Zawiera mięso',
};

export function formatDiet(
  diet: string | string[] | undefined,
  locale: Locale = 'en',
): string {
  if (!diet) return '';
  const codes = Array.isArray(diet) ? diet : [diet];
  return codes
    .map((d) => (locale === 'pl' ? (PL_RECIPE_DIETS[d] ?? d) : (RECIPE_DIETS[d] ?? d)))
    .join(', ');
}

export function formatServes(
  serves: { exact?: number; min?: number; max?: number; note?: string } | undefined,
  locale: Locale = 'en',
): string {
  if (!serves) return '';
  let count = '';
  if (serves.exact != null) count = `${serves.exact}`;
  else if (serves.min != null && serves.max != null)
    count = `${serves.min}-${serves.max}`;
  const note =
    locale === 'pl'
      ? serves.note
          ?.replace(/\bas an appetizer\b/gi, 'jako przystawka')
          .replace(/\bas a snack\b/gi, 'jako przekąska')
          .replace(/\bpeople\b/gi, 'osób')
          .replace(/\bcreatures\b/gi, 'stworzeń')
      : serves.note;
  return [count, note].filter(Boolean).join(' ');
}

const FACILITY_TYPES: Record<string, string> = {
  basic: 'Basic',
  special: 'Special',
};

const PL_FACILITY_TYPES: Record<string, string> = {
  basic: 'Podstawowa',
  special: 'Specjalna',
};

export function formatFacilityType(
  type: string | undefined,
  locale: Locale = 'en',
): string {
  return type
    ? locale === 'pl'
      ? (PL_FACILITY_TYPES[type] ?? titleCase(type))
      : (FACILITY_TYPES[type] ?? titleCase(type))
    : locale === 'pl'
      ? 'Obiekt'
      : 'Facility';
}

const POLISH_FACILITY_SKILLS: Readonly<Record<string, string>> = {
  medicine: 'Medycyna',
};

const FACILITY_FOCI: Readonly<Record<string, readonly [string, string]>> = {
  arcane: ['an Arcane Focus', 'Ogniska Tajemnego'],
  tool: ['a tool', 'narzędzia'],
  holy: ['a Holy Symbol', 'Świętego Symbolu'],
  druid: ['a Druidic Focus', 'Ogniska Druidycznego'],
  artisansTool: ["Artisan's Tools", 'Narzędzi Rzemieślniczych'],
};

function facilityFocus(focus: unknown, locale: Locale): string {
  if (focus === true)
    return locale === 'pl'
      ? 'Możliwość używania Ogniska Magicznego'
      : 'Ability to use a Spellcasting Focus';
  if (!Array.isArray(focus) || !focus.length) return '';
  const names = (focus as string[]).map(
    (kind) => FACILITY_FOCI[kind]?.[locale === 'pl' ? 1 : 0] ?? titleCase(kind),
  );
  return locale === 'pl'
    ? `Możliwość używania ${names.join(' lub ')} jako Ogniska Magicznego`
    : `Ability to use ${names.join(' or ')} as a Spellcasting Focus`;
}

function facilitySkills(proficiency: unknown): string[] {
  return Array.isArray(proficiency)
    ? (proficiency as Array<{ skill?: unknown }>).flatMap(({ skill }) =>
        Array.isArray(skill) ? (skill as string[]) : [],
      )
    : [];
}

const stripTags = (text: string) =>
  text.replace(/\{@\w+ ([^|}]+)[^}]*\}/g, (_, label: string) => label);

export function formatFacilityPrereq(
  prereq: Array<Record<string, unknown>> | undefined,
  locale: Locale = 'en',
): string {
  if (!prereq?.length) return '';
  return prereq
    .map((req) => {
      const parts: string[] = [];
      if (typeof req.level === 'number')
        parts.push(`${locale === 'pl' ? 'Poziom' : 'Level'} ${req.level}+`);
      if (Array.isArray(req.membership))
        parts.push((req.membership as string[]).join(', '));
      const focus = facilityFocus(req.spellcastingFocus, locale);
      if (focus) parts.push(focus);
      if (req.expertise)
        parts.push(
          locale === 'pl' ? 'Ekspertyza w umiejętności' : 'Expertise in a skill',
        );
      for (const skill of facilitySkills(req.proficiency))
        parts.push(
          locale === 'pl'
            ? `Biegłość w umiejętności ${POLISH_FACILITY_SKILLS[skill] ?? titleCase(skill)}`
            : `Proficiency in the ${titleCase(skill)} skill`,
        );
      const summary = req.otherSummary as { entry?: unknown } | undefined;
      if (typeof summary?.entry === 'string') parts.push(stripTags(summary.entry));
      if (typeof req.other === 'string') parts.push(req.other);
      return parts.join(', ');
    })
    .filter(Boolean)
    .join(locale === 'pl' ? ' lub ' : ' or ');
}

const OBJECT_TYPES: Record<string, string> = {
  SW: 'Siege Weapon',
  GEN: 'Generic Object',
  U: 'Object',
};

export function formatObjectType(
  type: string | undefined,
  locale: Locale = 'en',
): string {
  const labels =
    locale === 'pl'
      ? { SW: 'Broń oblężnicza', GEN: 'Obiekt ogólny', U: 'Obiekt' }
      : OBJECT_TYPES;
  return type
    ? (labels[type as keyof typeof labels] ?? titleCase(type))
    : locale === 'pl'
      ? 'Obiekt'
      : 'Object';
}

export function formatImmunities(
  immune: unknown[] | undefined,
  locale: Locale = 'en',
): string {
  if (!immune?.length) return '';
  return immune
    .map((entry) => (typeof entry === 'string' ? localizeDamageType(entry, locale) : ''))
    .filter(Boolean)
    .join(', ');
}

const VEHICLE_TYPES: Record<string, string> = {
  SHIP: 'Ship',
  SPELLJAMMER: 'Spelljammer',
  OBJECT: 'Vehicle',
  INFWAR: 'Infernal War Machine',
  CREATURE: 'Creature Vehicle',
  ELEMENTAL_AIRSHIP: 'Elemental Airship',
};

const PL_VEHICLE_TYPES: Record<string, string> = {
  SHIP: 'Statek',
  SPELLJAMMER: 'Spelljammer',
  OBJECT: 'Pojazd',
  INFWAR: 'Piekielna machina wojenna',
  CREATURE: 'Pojazd-stworzenie',
  ELEMENTAL_AIRSHIP: 'Sterowiec żywiołów',
};

export function formatVehicleType(
  type: string | undefined,
  locale: Locale = 'en',
): string {
  if (!type) return locale === 'pl' ? 'Pojazd' : 'Vehicle';
  return locale === 'pl'
    ? (PL_VEHICLE_TYPES[type] ?? titleCase(type.replace(/_/g, ' ')))
    : (VEHICLE_TYPES[type] ?? titleCase(type.replace(/_/g, ' ')));
}

export function formatDimensions(dimensions: string[] | undefined): string {
  return dimensions?.length ? dimensions.join(' x ') : '';
}

export function formatPace(
  pace: number | Record<string, number> | undefined,
  locale: Locale = 'en',
): string {
  if (pace == null) return '';
  if (typeof pace === 'number') return locale === 'pl' ? `${pace} mil/h` : `${pace} mph`;
  return Object.entries(pace)
    .map(([mode, value]) =>
      mode === 'walk'
        ? locale === 'pl'
          ? `${value} mil/h`
          : `${value} mph`
        : locale === 'pl'
          ? `${PL_SPEED_MODES[mode] ?? mode} ${value} mil/h`
          : `${mode} ${value} mph`,
    )
    .join(', ');
}

function creatureCount(count: number, locale: Locale): string {
  if (locale !== 'pl') return `${count} Medium ${count === 1 ? 'creature' : 'creatures'}`;
  if (count === 1) return '1 średnie stworzenie';
  return /(?<!1)[2-4]$/.test(String(count))
    ? `${count} średnie stworzenia`
    : `${count} średnich stworzeń`;
}

export function formatCargo(amount: number, pounds: boolean, locale: Locale): string {
  const value = amount.toLocaleString(locale === 'pl' ? 'pl-PL' : 'en-US');
  if (pounds) return `${value} ${locale === 'pl' ? 'funtów' : 'lb.'}`;
  if (locale !== 'pl') return `${value} ${amount === 1 ? 'ton' : 'tons'}`;
  if (amount === 1) return `${value} tona`;
  if (!Number.isInteger(amount)) return `${value} tony`;
  return `${value} ${/(?<!1)[2-4]$/.test(String(amount)) ? 'tony' : 'ton'}`;
}

const PL_CREW_NOTES: Record<string, string> = {
  '(plus the treant)': '(oraz drzewiec)',
  '(beholders)': '(obserwatorzy)',
};

function polishCrewNote(note: string, locale: Locale): string {
  return locale === 'pl' ? (PL_CREW_NOTES[note] ?? note) : note;
}

const PL_SPECIES_SIZE: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bMedium\b/g, 'Średni'],
  [/\bSmall\b/g, 'Mały'],
  [/\(about ([\d-]+) feet tall\)/g, '(wzrost około $1 stóp)'],
  [/ or /g, ' lub '],
  [/, chosen when you select this species/g, ', do wyboru wraz z gatunkiem'],
];

export function formatSpeciesSize(
  text: string | undefined,
  locale: Locale = 'en',
): string {
  if (!text || locale !== 'pl') return text ?? '';
  return PL_SPECIES_SIZE.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    text.replace(/\u2013/g, '-'),
  );
}

export function formatVehicleCapacity(
  crew: number | undefined,
  passenger: number | undefined,
  cargo: number | string | undefined,
  locale: Locale = 'en',
  pounds = false,
  creatures?: number,
  crewNote?: string,
): string {
  const parts: string[] = [];
  if (creatures != null) parts.push(creatureCount(creatures, locale));
  if (crew != null) {
    const note = crewNote ? ` ${polishCrewNote(stripMarkup(crewNote), locale)}` : '';
    parts.push(`${locale === 'pl' ? 'Załoga' : 'Crew'} ${crew}${note}`);
  }
  if (passenger != null)
    parts.push(`${locale === 'pl' ? 'Pasażerowie' : 'Passengers'} ${passenger}`);
  if (cargo != null) {
    parts.push(
      `${locale === 'pl' ? 'Ładunek' : 'Cargo'} ${
        typeof cargo === 'number' ? formatCargo(cargo, pounds, locale) : cargo
      }`,
    );
  }
  return parts.join(', ');
}

export function formatCostGp(cost: number | undefined, locale: Locale = 'en'): string {
  return cost != null
    ? `${cost.toLocaleString(locale === 'pl' ? 'pl-PL' : 'en-US')} ${locale === 'pl' ? 'sz' : 'gp'}`
    : '';
}

function titleizeProf(value: string, locale: Locale = 'en'): string {
  if (value === 'anyArtisansTool')
    return locale === 'pl' ? 'dowolne narzędzia rzemieślnicze' : "any Artisan's Tools";
  return locale === 'pl'
    ? (PL_ABILITIES[value] ?? titleCase(value))
    : (ABILITIES[value] ?? titleCase(value));
}

function localizeMonsterType(value: string, locale: Locale): string {
  return locale === 'pl'
    ? capitalize(PL_MONSTER_TYPES[value.toLowerCase()] ?? value)
    : titleCase(value);
}

function titleCase(value: string): string {
  value = String(value);

  return value.replace(
    /(^|\s)(?!(?<=\s)(?:of|the)\s)([a-z])/g,
    (_, pre: string, ch: string) => pre + ch.toUpperCase(),
  );
}
