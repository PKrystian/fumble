import type { Entry, EntryNode } from '../compendium/entry';
import type { Locale } from '../../i18n/locales';

export type RawAbility = Record<string, unknown>;

interface Choice {
  from: string[];
  count: number;
  amount: number;
  entry?: string;
}

const KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

const NAMES: Record<Locale, Record<string, string>> = {
  en: {
    str: 'Strength',
    dex: 'Dexterity',
    con: 'Constitution',
    int: 'Intelligence',
    wis: 'Wisdom',
    cha: 'Charisma',
  },
  pl: {
    str: 'Siła',
    dex: 'Zręczność',
    con: 'Kondycja',
    int: 'Inteligencja',
    wis: 'Mądrość',
    cha: 'Charyzma',
  },
};

const ACCUSATIVE: Record<string, string> = {
  str: 'Siłę',
  dex: 'Zręczność',
  con: 'Kondycję',
  int: 'Inteligencję',
  wis: 'Mądrość',
  cha: 'Charyzmę',
};

const COUNTS: Record<Locale, string[]> = {
  en: ['', 'one', 'two', 'three', 'four', 'five', 'six'],
  pl: ['', 'jedna', 'dwie', 'trzy', 'cztery', 'pięć', 'sześć'],
};

const POLISH_ENTRIES: Record<string, string> = {
  'Increase the chosen ability score by 1, to a maximum of 20.':
    'Zwiększ wybraną cechę o 1, maksymalnie do 20.',
  'Increase the spellcasting ability score used by your Dragonmark feat by 1, to a maximum of 20.':
    'Zwiększ o 1, maksymalnie do 20, cechę bazową zaklęć ze swojego atutu smoczego znamienia.',
  'Choose one ability in which you lack saving throw proficiency. Increase the chosen ability score by 1, to a maximum of 20.':
    'Wybierz cechę, w której rzutach obronnych nie masz biegłości. Zwiększ ją o 1, maksymalnie do 20.',
};

function choiceOf(raw: RawAbility): Choice | undefined {
  const choose = raw.choose as Partial<Choice> | undefined;
  if (!choose || !Array.isArray(choose.from)) return undefined;
  return {
    from: choose.from,
    count: choose.count ?? 1,
    amount: choose.amount ?? 1,
    ...(choose.entry ? { entry: choose.entry } : {}),
  };
}

function either(names: string[], locale: Locale): string {
  if (names.length < 2) return names.join('');
  const or = locale === 'pl' ? 'lub' : 'or';
  if (names.length === 2) return names.join(` ${or} `);
  const comma = locale === 'pl' ? '' : ',';
  return `${names.slice(0, -1).join(', ')}${comma} ${or} ${names.at(-1)}`;
}

function featSentence(raw: RawAbility, locale: Locale): string {
  const max = typeof raw.max === 'number' ? raw.max : 20;
  const choice = choiceOf(raw);
  if (choice?.entry)
    return locale === 'pl'
      ? (POLISH_ENTRIES[choice.entry] ?? choice.entry)
      : choice.entry;
  const fixed = KEYS.filter((key) => typeof raw[key] === 'number');
  const amount = choice?.amount ?? (raw[fixed[0] ?? ''] as number | undefined);
  if (!amount) return '';
  const from = choice?.from ?? fixed;
  const any = from.length === KEYS.length;
  if (locale === 'pl') {
    const target = any
      ? 'jedną wybraną cechę'
      : either(
          from.map((key) => ACCUSATIVE[key] ?? key),
          locale,
        );
    return `Zwiększ ${target} o ${amount}, maksymalnie do ${max}.`;
  }
  const target = any
    ? 'one ability score of your choice'
    : `your ${either(
        from.map((key) => NAMES.en[key] ?? key),
        locale,
      )} score`;
  return `Increase ${target} by ${amount}, to a maximum of ${max}.`;
}

export function featAbilityText(
  ability: RawAbility[] | undefined,
  locale: Locale = 'en',
): string {
  return (ability ?? [])
    .filter((entry) => !entry.hidden)
    .map((entry) => featSentence(entry, locale))
    .filter(Boolean)
    .join(' ');
}

function change(value: number, locale: Locale, plural = false): string {
  const amount = Math.abs(value);
  if (locale === 'pl') {
    const verb = value < 0 ? 'zmniejsza' : 'zwiększa';
    return `${verb}${plural ? 'ją' : ''} się o ${amount}`;
  }
  if (value < 0) return `${plural ? 'are' : 'is'} reduced by ${amount}`;
  return `${plural ? 'increase' : 'increases'} by ${amount}`;
}

function speciesParts(raw: RawAbility, locale: Locale): string[] {
  const fixed = KEYS.filter((key) => typeof raw[key] === 'number');
  const values = new Set(fixed.map((key) => raw[key]));
  if (fixed.length === KEYS.length && values.size === 1) {
    const value = raw.str as number;
    return [
      locale === 'pl'
        ? `wszystkie twoje cechy ${change(value, locale, true)}`
        : `your ability scores each ${change(value, locale, true)}`,
    ];
  }
  const parts = fixed.map((key) =>
    locale === 'pl'
      ? `twoja ${NAMES.pl[key]} ${change(raw[key] as number, locale)}`
      : `your ${NAMES.en[key]} score ${change(raw[key] as number, locale)}`,
  );
  const choice = choiceOf(raw);
  if (!choice) return parts;
  const { from, count, amount } = choice;
  if (from.length < KEYS.length - 1) {
    const names = either(
      from.map((key) => NAMES[locale][key] ?? key),
      locale,
    );
    return [
      ...parts,
      locale === 'pl'
        ? `twoja ${names} (do wyboru) ${change(amount, locale)}`
        : `your ${names} score (your choice) ${change(amount, locale)}`,
    ];
  }
  const number = COUNTS[locale][count] ?? String(count);
  const other = parts.length > 0;
  if (locale === 'pl')
    return [
      ...parts,
      count === 1
        ? `jedna ${other ? 'inna ' : ''}wybrana cecha ${change(amount, locale)}`
        : `${number} ${other ? 'inne' : 'różne'} wybrane cechy ${change(amount, locale, true)}`,
    ];
  return [
    ...parts,
    count === 1
      ? `one ${other ? 'other ' : ''}ability score of your choice ${change(amount, locale)}`
      : `${number} ${other ? 'other' : 'different'} ability scores of your choice ${change(amount, locale, true)}`,
  ];
}

export function speciesAbilityText(
  ability: RawAbility[] | undefined,
  locale: Locale = 'en',
): string {
  const parts = (ability ?? []).flatMap((entry) => speciesParts(entry, locale));
  if (!parts.length) return '';
  const and = locale === 'pl' ? ' i ' : ' and ';
  const last = parts.at(-1)!;
  const text =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')}${parts.length > 2 && locale === 'en' ? ',' : ''}${and}${last}`
      : last;
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
}

export function abilityHeading(locale: Locale, feat = false): string {
  if (locale !== 'pl') return 'Ability Score Increase';
  return feat ? 'Zwiększenie Wartości Cechy' : 'Zwiększenie Wartości Cech';
}

const isNode = (entry: Entry): entry is EntryNode => typeof entry !== 'string';

export function withFeatAbility(
  entries: Entry[],
  text: string,
  locale: Locale = 'en',
): Entry[] {
  if (!text) return entries;
  const index = entries.findIndex(isNode);
  const node = entries[index] as EntryNode | undefined;
  if (node?.type === 'list' && Array.isArray(node.items))
    return entries.map((entry, at) =>
      at === index ? { ...node, items: [text, ...node.items!] } : entry,
    );
  const section: EntryNode = {
    type: 'entries',
    name: abilityHeading(locale, true),
    entries: [text],
  };
  const at = index < 0 ? entries.length : index;
  return [...entries.slice(0, at), section, ...entries.slice(at)];
}
