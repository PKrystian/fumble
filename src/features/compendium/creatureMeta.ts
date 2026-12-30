import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import type { MonsterEntry } from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';

type Gender = 'f' | 'n';

const TYPE_GENDER: Record<string, Gender> = {
  Aberracja: 'f',
  Bestia: 'f',
  Maź: 'f',
  Roślina: 'f',
  Monstrum: 'n',
  'Broń oblężnicza': 'f',
  'Piekielna machina wojenna': 'f',
};

const RARITY_FORMS: Record<string, Record<'m' | 'n', string>> = {
  Pospolita: { m: 'Pospolity', n: 'Pospolite' },
  Niepospolita: { m: 'Niepospolity', n: 'Niepospolite' },
  Rzadka: { m: 'Rzadki', n: 'Rzadkie' },
  'Bardzo rzadka': { m: 'Bardzo rzadki', n: 'Bardzo rzadkie' },
  Legendarna: { m: 'Legendarny', n: 'Legendarne' },
  'Nieznana (magiczna)': { m: 'Nieznany (magiczny)', n: 'Nieznane (magiczne)' },
};

const FEMININE_TYPES =
  /^(?:Amunicja|Broń|Mikstura|Tarcza|Różdżka|Sztabka|Uprząż|\p{L}+ Zbroja)/u;
const NEUTER_TYPES = /^(?:Narzędzi|Ognisko|Berło|Jedzenie)/u;

export function agreeRarity(rarity: string, type: string): string {
  const forms = RARITY_FORMS[rarity];
  if (!forms || !type || FEMININE_TYPES.test(type)) return rarity;
  return NEUTER_TYPES.test(type) ? forms.n : forms.m;
}

const SIZE_FORMS: Record<string, Record<Gender, string>> = {
  Malutki: { f: 'Malutka', n: 'Malutkie' },
  Mały: { f: 'Mała', n: 'Małe' },
  Średni: { f: 'Średnia', n: 'Średnie' },
  Duży: { f: 'Duża', n: 'Duże' },
  Wielki: { f: 'Wielka', n: 'Wielkie' },
  Gigantyczny: { f: 'Gigantyczna', n: 'Gigantyczne' },
  Zmienny: { f: 'Zmienna', n: 'Zmienne' },
};

export function agreeSize(size: string, creatureType: string | undefined): string {
  if (!creatureType) return size;
  const base = creatureType.replace(/\s*\(.*\)$/, '').trim();
  const gender = TYPE_GENDER[base];
  if (!gender) return size;
  return size
    .split(' ')
    .map((word) => SIZE_FORMS[word]?.[gender] ?? word)
    .join(' ');
}

export function sizedType(size: string | undefined, type: string | undefined): string {
  return [size && agreeSize(size, type), type].filter(Boolean).join(' ');
}

const SWARM_TYPES: Record<string, [english: string, polish: string]> = {
  aberration: ['Aberrations', 'Aberracji'],
  beast: ['Beasts', 'Bestii'],
  celestial: ['Celestials', 'Niebian'],
  construct: ['Constructs', 'Konstruktów'],
  dragon: ['Dragons', 'Smoków'],
  elemental: ['Elementals', 'Żywiołaków'],
  fey: ['Fey', 'Fejów'],
  fiend: ['Fiends', 'Czartów'],
  giant: ['Giants', 'Olbrzymów'],
  humanoid: ['Humanoids', 'Humanoidów'],
  monstrosity: ['Monstrosities', 'Monstrów'],
  ooze: ['Oozes', 'Mazi'],
  plant: ['Plants', 'Roślin'],
  undead: ['Undead', 'Nieumarłych'],
};

const SWARM_SIZES: Record<string, string> = {
  Malutki: 'Malutkich',
  Mały: 'Małych',
  Średni: 'Średnich',
  Duży: 'Dużych',
  Wielki: 'Wielkich',
  Gigantyczny: 'Gigantycznych',
};

const typeKey = (type: string) => {
  const name = type.trim().toLowerCase();
  return Object.keys(SWARM_TYPES).find(
    (key) =>
      key === name ||
      localizeCompendiumValue(key, 'pl', 'creatureType')?.toLowerCase() === name,
  );
};

export function swarmType(
  type: string,
  swarmSize: string | undefined,
  locale: Locale,
): string {
  const match = /^(.+?)(\s*\(.*\))?$/.exec(type.trim());
  const key = match && typeKey(match[1]!);
  if (!swarmSize || !key) return type;
  const size = localizeCompendiumValue(swarmSize, locale, 'objectSize') ?? swarmSize;
  const [english, polish] = SWARM_TYPES[key]!;
  const note = match[2] ?? '';
  return locale === 'pl'
    ? `Rój ${SWARM_SIZES[size] ?? size} ${polish}${note}`
    : `Swarm of ${size} ${english}${note}`;
}

const SIZE_NAMES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];

export function readSwarm(type: string): { type: string; size: string } | null {
  const text = type.trim().toLowerCase();
  const match = /^(?:swarm of|rój)\s+(\S+)\s+(\S+)/.exec(text);
  if (!match) return null;
  const found = Object.entries(SWARM_TYPES).find(([, names]) =>
    names.some((name) => name.toLowerCase() === match[2]),
  );
  const size = SIZE_NAMES.find(
    (name, index) =>
      name.toLowerCase() === match[1] ||
      Object.values(SWARM_SIZES)[index]!.toLowerCase() === match[1],
  );
  return found && size ? { type: found[0], size } : null;
}

export function monsterKind(
  monster: Pick<MonsterEntry, 'size' | 'creatureType' | 'swarmSize'>,
  locale: Locale,
): { size: string; type: string } {
  const type = swarmType(
    localizeCompendiumValue(monster.creatureType, locale, 'creatureType') ??
      monster.creatureType ??
      '',
    monster.swarmSize,
    locale,
  );
  const size = localizeCompendiumValue(monster.size, locale, 'objectSize');
  return { size: size ? agreeSize(size, type) : '', type };
}

const INITIATIVE_NOTES: Record<string, Record<Locale, string>> = {
  advantage: { en: 'Advantage', pl: 'przewaga' },
  disadvantage: { en: 'Disadvantage', pl: 'utrudnienie' },
};

export function initiativeText(value: string, locale: Locale): string {
  return (value ?? '').replace(
    /, (advantage|disadvantage)$/i,
    (_, note: string) => `, ${INITIATIVE_NOTES[note.toLowerCase()]![locale]}`,
  );
}

export function monsterAlignment(
  monster: { alignment: string; typicalAlignment?: boolean | undefined },
  t: (key: string, vars?: Record<string, string | number>) => string,
  locale: Locale,
): string {
  const alignment =
    localizeCompendiumValue(monster.alignment, locale, 'alignment') ?? monster.alignment;
  return alignment && monster.typicalAlignment
    ? t('compendium.detail.typically', { alignment })
    : alignment;
}
