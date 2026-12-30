import type { Entry, EntryNode } from '../compendium/entry';
import type { StatBlockSection, VehicleGroup } from '../compendium/types';
import type { Locale } from '../../i18n/locales';
import { abilityModifier } from './format';

type Label = readonly [en: string, pl: string];

const pick = (label: Label, locale: Locale) => label[locale === 'pl' ? 1 : 0];

const LABELS = {
  goal: ['Goals:', 'Cele:'],
  cultists: ['Typical Cultists:', 'Typowi kultyści:'],
  ability: ['Ability Score Adjustment:', 'Zmiana wartości cech:'],
  signatureSpells: ['Signature Spells:', 'Zaklęcia sygnaturowe:'],
  trigger: ['Trigger', 'Wyzwalacz'],
  effect: ['Effect', 'Efekt'],
  duration: ['Duration', 'Czas trwania'],
  initiative: ['Initiative', 'Inicjatywa'],
  eActive: ['Active Elements', 'Elementy aktywne'],
  eDynamic: ['Dynamic Elements', 'Elementy dynamiczne'],
  eConstant: ['Constant Elements', 'Elementy stałe'],
  countermeasures: ['Countermeasures', 'Przeciwdziałanie'],
  haunt: ['Haunt Bonus', 'Premia nawiedzenia'],
  equipment: ['Equipment', 'Naczynia'],
  notes: ["Cook's Notes", 'Uwagi kucharza'],
} satisfies Record<string, Label>;

const section = (label: Label, entries: Entry[], locale: Locale): EntryNode => ({
  type: 'entries',
  name: pick(label, locale),
  entries,
});

const SMALL_WORDS = /\b(?:Of|The|And)\b/g;

function itemTitle(name: string): string {
  return name
    .replace(/(^|[\s(-])([a-z])/g, (_, before: string, letter: string) => {
      return before + letter.toUpperCase();
    })
    .replace(SMALL_WORDS, (word, at: number) => (at === 0 ? word : word.toLowerCase()));
}

export function formatGear(
  gear: Array<string | { item: string; quantity?: number }> | undefined,
): string {
  return (gear ?? [])
    .map((entry) => {
      const { item, quantity } =
        typeof entry === 'string' ? { item: entry, quantity: 1 } : entry;
      const [name = '', source = 'XPHB'] = item.split('|');
      const link = `{@item ${itemTitle(name)}|${source.toUpperCase()}}`;
      return quantity && quantity > 1 ? `${quantity} x ${link}` : link;
    })
    .join(', ');
}

export function formatDeityNames(names: string[] | undefined): string {
  return (names ?? []).join(', ');
}

const THREATS: Record<string, Label> = {
  dangerous: ['Dangerous', 'Niebezpieczne'],
  deadly: ['Deadly', 'Zabójcze'],
  moderate: ['Moderate', 'Umiarkowane'],
  nuisance: ['Nuisance', 'Uciążliwe'],
  setback: ['Setback', 'Utrudniające'],
};

const TIER_LEVELS: Record<number, string> = {
  1: '1-4',
  2: '5-10',
  3: '11-16',
  4: '17-20',
};

interface RawRating {
  tier?: number;
  threat?: string;
}

export function formatHazardRating(
  ratings: RawRating[] | undefined,
  locale: Locale = 'en',
): string {
  return (ratings ?? [])
    .map(({ tier, threat = '' }) => {
      const label = THREATS[threat];
      const levels = tier ? TIER_LEVELS[tier] : undefined;
      return [
        label ? pick(label, locale) : threat,
        levels && `(${locale === 'pl' ? 'poziomy' : 'levels'} ${levels})`,
      ]
        .filter(Boolean)
        .join(' ');
    })
    .filter(Boolean)
    .join(', ');
}

export interface RawTrapDetails {
  rating?: RawRating[];
  trigger?: Entry[];
  effect?: Entry[];
  duration?: Entry[];
  countermeasures?: Entry[];
  initiative?: number;
  initiativeNote?: string;
  eActive?: Entry[];
  eDynamic?: Entry[];
  eConstant?: Entry[];
  hauntBonus?: string;
}

const INITIATIVE_COUNTS: Record<number, Label> = {
  1: ['The trap acts on initiative count 10', 'Pułapka działa przy inicjatywie 10'],
  2: ['The trap acts on initiative count 20', 'Pułapka działa przy inicjatywie 20'],
  3: [
    'The trap acts on initiative count 20 and initiative count 10',
    'Pułapka działa przy inicjatywie 20 i przy inicjatywie 10',
  ],
};

function trapInitiative(raw: RawTrapDetails, locale: Locale): Entry[] {
  const text = INITIATIVE_COUNTS[raw.initiative ?? 0];
  if (!text) return [];
  const note = raw.initiativeNote ? ` (${raw.initiativeNote})` : '';
  return [section(LABELS.initiative, [`${pick(text, locale)}${note}.`], locale)];
}

export function trapEntries(raw: RawTrapDetails, locale: Locale = 'en'): Entry[] {
  const part = (key: 'trigger' | 'effect' | 'duration' | 'eActive' | 'eDynamic') =>
    raw[key]?.length ? [section(LABELS[key], raw[key], locale)] : [];
  return [
    ...(raw.hauntBonus ? [section(LABELS.haunt, [raw.hauntBonus], locale)] : []),
    ...part('trigger'),
    ...part('effect'),
    ...part('duration'),
    ...trapInitiative(raw, locale),
    ...part('eActive'),
    ...part('eDynamic'),
    ...(raw.eConstant?.length ? [section(LABELS.eConstant, raw.eConstant, locale)] : []),
    ...(raw.countermeasures?.length
      ? [section(LABELS.countermeasures, raw.countermeasures, locale)]
      : []),
  ];
}

type CultField = 'goal' | 'cultists' | 'ability' | 'signatureSpells';

export function cultEntries(
  raw: Partial<Record<CultField, { entry?: string }>>,
  locale: Locale = 'en',
): Entry[] {
  const items = (['goal', 'cultists', 'ability', 'signatureSpells'] as const).flatMap(
    (key): Entry[] => {
      const entry = raw[key]?.entry;
      return entry ? [{ type: 'item', name: pick(LABELS[key], locale), entry }] : [];
    },
  );
  return items.length ? [{ type: 'list', style: 'list-hang-notitle', items }] : [];
}

const ALLERGENS: Record<string, Label> = {
  celery: ['Celery', 'Seler'],
  crustaceans: ['Crustaceans', 'Skorupiaki'],
  eggs: ['Eggs', 'Jaja'],
  fish: ['Fish', 'Ryby'],
  gluten: ['Gluten', 'Gluten'],
  lupin: ['Lupin', 'Łubin'],
  milk: ['Milk', 'Mleko'],
  molluscs: ['Molluscs', 'Mięczaki'],
  mustard: ['Mustard', 'Gorczyca'],
  nuts: ['Nuts', 'Orzechy'],
  peanuts: ['Peanuts', 'Orzeszki ziemne'],
  sesame: ['Sesame', 'Sezam'],
  soya: ['Soya', 'Soja'],
  sulphites: ['Sulphites', 'Siarczyny'],
};

const DISHES: Record<string, Label> = {
  appetizer: ['Appetizer', 'Przystawka'],
  bread: ['Bread', 'Pieczywo'],
  cocktail: ['Cocktail', 'Koktajl'],
  dessert: ['Dessert', 'Deser'],
  drink: ['Drink', 'Napój'],
  entree: ['Entree', 'Danie główne'],
  libation: ['Libation', 'Trunek'],
  pastry: ['Pastry', 'Wypiek'],
  salad: ['Salad', 'Sałatka'],
  side: ['Side dish', 'Dodatek'],
  snack: ['Snack', 'Przekąska'],
  soup: ['Soup', 'Zupa'],
  sweet: ['Sweet', 'Słodkość'],
};

const labelList = (
  labels: Record<string, Label>,
  values: string[] | undefined,
  locale: Locale,
) =>
  (values ?? [])
    .map((value) => (labels[value] ? pick(labels[value], locale) : value))
    .join(', ');

export const formatAllergens = (values: string[] | undefined, locale: Locale = 'en') =>
  labelList(ALLERGENS, values, locale);

export const formatDishTypes = (values: string[] | undefined, locale: Locale = 'en') =>
  labelList(DISHES, values, locale);

export function recipeExtras(
  { equipment, notes }: { equipment: Entry[]; notes: Entry[] },
  locale: Locale = 'en',
): { equipment: Entry[]; notes: Entry[] } {
  const listed = (label: Label, items: Entry[]): Entry[] =>
    items.length ? [section(label, [{ type: 'list', items }], locale)] : [];
  return {
    equipment: listed(LABELS.equipment, equipment),
    notes: listed(LABELS.notes, notes),
  };
}

interface RawPart {
  name?: string;
  entries?: Entry[];
}

interface RawMovement extends RawPart {
  ac?: number;
  hp?: number;
  hpNote?: string;
  crew?: number;
  speed?: Array<{ mode: string; entries?: Entry[] }>;
  action?: RawPart[];
}

export interface RawVehicleParts {
  trait?: RawPart[];
  control?: RawMovement[];
  movement?: RawMovement[];
  station?: RawMovement[];
  actionStation?: RawPart[];
  action?: Entry[];
  reaction?: RawPart[];
}

const SPEED_LABELS: Record<string, Label> = {
  air: ['Speed (air)', 'Szybkość (powietrze)'],
  land: ['Speed (land)', 'Szybkość (ląd)'],
  magical: ['Speed (magical)', 'Szybkość (magiczna)'],
  water: ['Speed (water)', 'Szybkość (woda)'],
};

function hpNote(note: string, locale: Locale): string {
  if (locale !== 'pl') return note;
  return note.replace(
    /^-(\d+) ft\. speed per (\d+) damage taken$/,
    '-$1 stóp szybkości za każde $2 otrzymanych obrażeń',
  );
}

function partStats(part: RawMovement, locale: Locale): string {
  const pl = locale === 'pl';
  return [
    part.ac == null ? '' : `${pl ? 'KP' : 'AC'} ${part.ac}`,
    part.hp == null
      ? ''
      : `${pl ? 'PW' : 'HP'} ${part.hp}${part.hpNote ? ` (${hpNote(part.hpNote, locale)})` : ''}`,
    part.crew == null ? '' : `${pl ? 'Załoga' : 'Crew'} ${part.crew}`,
  ]
    .filter(Boolean)
    .join(', ');
}

function partSection(part: RawMovement, locale: Locale): StatBlockSection {
  const stats = partStats(part, locale);
  return {
    name: part.name ?? '',
    entries: [
      ...(stats ? [stats] : []),
      ...(part.speed ?? []).map(({ mode, entries }) =>
        section(SPEED_LABELS[mode] ?? [mode, mode], entries ?? [], locale),
      ),
      ...(part.entries ?? []),
      ...(part.action ?? []).map((action): EntryNode => ({
        type: 'entries',
        name: action.name ?? '',
        entries: action.entries ?? [],
      })),
    ],
  };
}

export function vehicleGroups(
  raw: RawVehicleParts,
  locale: Locale = 'en',
): VehicleGroup[] {
  const parts = (list: RawMovement[] | undefined) =>
    (list ?? []).map((part) => partSection(part, locale));
  const groups: VehicleGroup[] = [
    { kind: 'traits', sections: parts(raw.trait) },
    {
      kind: 'actions',
      sections: raw.action?.length ? [{ name: '', entries: raw.action }] : [],
    },
    { kind: 'control', sections: parts(raw.control) },
    { kind: 'movement', sections: parts(raw.movement) },
    { kind: 'stations', sections: [...parts(raw.station), ...parts(raw.actionStation)] },
    { kind: 'reactions', sections: parts(raw.reaction) },
  ];
  return groups.filter((group) => group.sections.length > 0);
}

const WAR_MACHINE_ARMOR = 19;

interface RawVehicleStats {
  vehicleType?: string;
  dex?: number;
  ac?: number | { ac?: number };
  hp?: number | { hp?: number; average?: number; dt?: number; mt?: number };
  hull?: { ac?: number; hp?: number; dt?: number };
}

export function vehicleArmor(raw: RawVehicleStats, locale: Locale = 'en'): string {
  const listed = raw.hull?.ac ?? (typeof raw.ac === 'number' ? raw.ac : raw.ac?.ac);
  if (listed != null) return `${listed}`;
  if (raw.vehicleType !== 'INFWAR') return '';
  const bonus = abilityModifier(raw.dex ?? 10);
  if (!bonus) return `${WAR_MACHINE_ARMOR}`;
  return `${WAR_MACHINE_ARMOR + bonus} (${WAR_MACHINE_ARMOR} ${
    locale === 'pl' ? 'w bezruchu' : 'while motionless'
  })`;
}

export function vehicleHitPoints(raw: RawVehicleStats, locale: Locale = 'en'): string {
  const points = typeof raw.hp === 'number' ? { hp: raw.hp } : raw.hp;
  const value = raw.hull?.hp ?? points?.hp ?? points?.average;
  if (value == null) return '';
  const damage = raw.hull?.dt ?? points?.dt;
  const mishap = points?.mt;
  const pl = locale === 'pl';
  const notes = [
    damage == null ? '' : `${pl ? 'próg obrażeń' : 'damage threshold'} ${damage}`,
    mishap == null ? '' : `${pl ? 'próg awarii' : 'mishap threshold'} ${mishap}`,
  ].filter(Boolean);
  return notes.length ? `${value} (${notes.join(', ')})` : `${value}`;
}
