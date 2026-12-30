export const SPELL_SCHOOLS: Record<string, string> = {
  A: 'Abjuration',
  C: 'Conjuration',
  D: 'Divination',
  E: 'Enchantment',
  V: 'Evocation',
  I: 'Illusion',
  N: 'Necromancy',
  T: 'Transmutation',
};

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const FIRST_PART_TAGS = new Set([
  'area',
  'chance',
  'color',
  'd20',
  'dc',
  'filter',
  'footnote',
  'hit',
  'hitYourSpellAttack',
  'link',
  'recharge',
  'skillCheck',
  'style',
  'subclass',
  '5etools',
]);
const DICE_TAGS = new Set(['dice', 'damage', 'autodice']);
const FEATURE_TAGS: Readonly<Record<string, readonly number[]>> = {
  classFeature: [2, 4],
  subclassFeature: [2, 4, 6],
};

function featureLabel(parts: string[], sources: readonly number[]): string {
  const last = parts.at(-1)!;
  return /^\d*$/.test(last) || sources.some((index) => parts[index] === last)
    ? parts[0]!
    : last;
}

const signed = (value: number) => (value < 0 ? `${value}` : `+${value}`);

export function bonusLabel(tag: string, first: string): string | undefined {
  if (tag === 'd20') {
    const bonus = /^\+?(-?\d+)$/.exec(first);
    return bonus ? signed(Number(bonus[1])) : undefined;
  }
  const check = /^\S+\s+\+?(-?\d+)$/.exec(first);
  if (!check) return undefined;
  const value = Number(check[1]);
  if (tag === 'skillCheck' || tag === 'savingThrow') return signed(value);
  return tag === 'ability'
    ? `${value} (${signed(Math.floor((value - 10) / 2))})`
    : undefined;
}

export function markupLabel(tag: string, content: string): string {
  const parts = content.split('|').map((part) => part.trim());
  const first = parts[0]!;
  const bonus = bonusLabel(tag, first);
  if (bonus) return parts[1] || bonus;
  if (FIRST_PART_TAGS.has(tag)) return first;
  if (DICE_TAGS.has(tag)) return parts[1] || first.replaceAll(';', '/');
  const sources = FEATURE_TAGS[tag];
  if (sources) return featureLabel(parts, sources);
  if (tag === 'quickref') return parts[4] || first;
  if (tag === 'book' || tag === 'adventure' || tag === 'card') return first;
  if (tag === 'deity') return parts[3] || first;
  if (tag === 'unit') return [first, parts[first === '1' ? 1 : 2]].join(' ').trim();
  return parts[2] || first;
}

export function replaceMarkup(
  value: string,
  label: (tag: string, content: string) => string,
): string {
  let text = value;
  let previous: string;
  do {
    previous = text;
    text = text.replace(
      /\{[@#]([^\s{}]+)\s*([^{}]*)\}/g,
      (_, tag: string, content: string) => label(tag, content),
    );
  } while (text !== previous);
  return text;
}

export function stripMarkup(value: string): string {
  return replaceMarkup(value, markupLabel);
}

export function proficiencyBonus(level: number): string {
  return `+${Math.ceil(level / 4) + 1}`;
}
