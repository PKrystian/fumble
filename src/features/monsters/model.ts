import { placeSpellcasting } from '@/data/compendium/spellPlaces';
import { swarmType } from '@/features/compendium/creatureMeta';
import type { Locale } from '@/i18n/locales';
import type { Entry } from '@/data/compendium/entry';
import type { MonsterEntry, StatBlockSection } from '@/data/compendium/types';
import { CR_VALUES, crRow, type Defense } from './cr';

export const MONSTER_DRAFT_KEY = 'fumble-monster-builder';
export const MONSTER_DRAFT_VERSION = 1;

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type Ability = (typeof ABILITIES)[number];

export const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'] as const;
export type Size = (typeof SIZES)[number];

const HIT_DIE: Record<Size, number> = {
  Tiny: 4,
  Small: 6,
  Medium: 8,
  Large: 10,
  Huge: 12,
  Gargantuan: 20,
};

export const SECTION_KINDS = [
  'traits',
  'actions',
  'bonusActions',
  'reactions',
  'legendaryActions',
  'mythicActions',
] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export const DEFENSES: Defense[] = ['none', 'resistant', 'immune'];
export const TEXT_LIMIT = 4000;
export const SECTION_LIMIT = 30;
export const SHORT_LIMIT = 300;

export const TEXT_FIELDS = [
  'name',
  'creatureType',
  'alignment',
  'acNote',
  'speed',
  'skills',
  'vulnerabilities',
  'resistances',
  'immunities',
  'conditionImmunities',
  'senses',
  'languages',
] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export interface SectionDraft {
  id: string;
  name: string;
  text: string;
}

export interface CrSettings {
  dpr: number;
  attack: number;
  saveDc: number;
  useSave: boolean;
  defense: Defense;
  flying: boolean;
  magicResistance: boolean;
  legendaryResistance: number;
}

export type MonsterDraft = Record<TextField, string> & {
  size: Size;
  ac: number;
  hitDice: number;
  hpExtra: number;
  abilities: Record<Ability, number>;
  saves: Ability[];
  cr: string;
  legendaryUses: number;
  initiative?: number | undefined;
  proficiency?: number | undefined;
  gear?: string | undefined;
  sections: Record<Exclude<SectionKind, 'mythicActions'>, SectionDraft[]> & {
    mythicActions?: SectionDraft[];
  };
  calc: CrSettings;
  homebrewId: string;
};

export const DEFAULT_SPEED = '30 ft.';

export function defaultDraft(): MonsterDraft {
  return {
    name: '',
    size: 'Medium',
    creatureType: '',
    alignment: '',
    acNote: '',
    speed: DEFAULT_SPEED,
    skills: '',
    vulnerabilities: '',
    resistances: '',
    immunities: '',
    conditionImmunities: '',
    senses: '',
    languages: '',
    ac: 12,
    hitDice: 2,
    hpExtra: 0,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: [],
    cr: '1/4',
    legendaryUses: 3,
    sections: {
      traits: [],
      actions: [],
      bonusActions: [],
      reactions: [],
      legendaryActions: [],
    },
    calc: {
      dpr: 5,
      attack: 3,
      saveDc: 13,
      useSave: false,
      defense: 'none',
      flying: false,
      magicResistance: false,
      legendaryResistance: 0,
    },
    homebrewId: '',
  };
}

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function hitDie(size: Size): number {
  return HIT_DIE[size];
}

export function draftInitiative(draft: MonsterDraft): number {
  return draft.initiative ?? abilityMod(draft.abilities.dex);
}

export function draftProficiency(draft: MonsterDraft): number {
  return draft.proficiency ?? crRow(draft.cr).pb;
}

export function hitPoints(draft: MonsterDraft): { average: number; formula: string } {
  const die = HIT_DIE[draft.size];
  const bonus = draft.hitDice * abilityMod(draft.abilities.con) + draft.hpExtra;
  const average = Math.max(1, Math.floor((draft.hitDice * (die + 1)) / 2) + bonus);
  const dice = `${draft.hitDice}d${die}`;
  const formula =
    bonus === 0 ? dice : `${dice} ${bonus > 0 ? '+' : '-'} ${Math.abs(bonus)}`;
  return { average, formula: `${average} (${formula})` };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function isSection(value: unknown): value is SectionDraft {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.name, SHORT_LIMIT) &&
    text(value.text, TEXT_LIMIT)
  );
}

function isCalc(value: unknown): value is CrSettings {
  return (
    record(value) &&
    integer(value.dpr, 0, 1000) &&
    integer(value.attack, -5, 30) &&
    integer(value.saveDc, 0, 40) &&
    typeof value.useSave === 'boolean' &&
    DEFENSES.includes(value.defense as Defense) &&
    typeof value.flying === 'boolean' &&
    typeof value.magicResistance === 'boolean' &&
    integer(value.legendaryResistance, 0, 10)
  );
}

export function isMonsterDraft(value: unknown): value is MonsterDraft {
  if (!record(value)) return false;
  const abilities = value.abilities;
  const sections = value.sections;
  return (
    TEXT_FIELDS.every((field) => text(value[field], SHORT_LIMIT)) &&
    SIZES.includes(value.size as Size) &&
    integer(value.ac, 0, 40) &&
    integer(value.hitDice, 1, 100) &&
    integer(value.hpExtra, -1000, 1000) &&
    record(abilities) &&
    ABILITIES.every((ability) => integer(abilities[ability], 1, 30)) &&
    Array.isArray(value.saves) &&
    value.saves.every((save) => ABILITIES.includes(save as Ability)) &&
    new Set(value.saves).size === value.saves.length &&
    CR_VALUES.includes(value.cr as string) &&
    integer(value.legendaryUses, 1, 10) &&
    (value.initiative === undefined || integer(value.initiative, -20, 60)) &&
    (value.proficiency === undefined || integer(value.proficiency, 0, 20)) &&
    record(sections) &&
    (value.gear === undefined || text(value.gear, SHORT_LIMIT)) &&
    SECTION_KINDS.every((kind) => {
      const list = sections[kind] ?? (kind === 'mythicActions' ? [] : undefined);
      return Array.isArray(list) && list.length <= SECTION_LIMIT && list.every(isSection);
    }) &&
    isCalc(value.calc) &&
    text(value.homebrewId, 200)
  );
}

export function isMonsterDraftBackup(
  value: unknown,
): value is { state: { draft: MonsterDraft }; version: number } {
  return (
    record(value) &&
    value.version === MONSTER_DRAFT_VERSION &&
    record(value.state) &&
    isMonsterDraft(value.state.draft)
  );
}

export function textEntries(value: string): string[] {
  return value
    .split(/\n\s*\n/)
    .map((part) => part.trim().replace(/\s*\n\s*/g, ' '))
    .filter(Boolean);
}

export interface EntryLabels {
  abilities: Record<Ability, string>;
  crDisplay: (cr: string, xp: string, pb: string) => string;
  legendaryIntro: (uses: number) => string;
  speed: (value: string) => string;
  locale: string;
}

function sections(list: SectionDraft[]): StatBlockSection[] {
  return list
    .filter((section) => section.name.trim() || section.text.trim())
    .map((section) => ({
      name: section.name.trim(),
      entries: textEntries(section.text),
    }));
}

export function toMonsterEntry(
  draft: MonsterDraft,
  id: string,
  labels: EntryLabels,
): MonsterEntry {
  const row = crRow(draft.cr);
  const pb = draftProficiency(draft);
  const initiative = draftInitiative(draft);
  const saves = ABILITIES.filter((ability) => draft.saves.includes(ability))
    .map(
      (ability) =>
        `${labels.abilities[ability]} ${signed(abilityMod(draft.abilities[ability]) + pb)}`,
    )
    .join(', ');
  const legendary = sections(draft.sections.legendaryActions);
  const mythic = sections(draft.sections.mythicActions ?? []);
  const gear = draft.gear?.trim();
  const number = new Intl.NumberFormat(labels.locale);
  return {
    id,
    name: draft.name.trim(),
    source: 'Homebrew',
    srd: false,
    size: draft.size,
    creatureType: draft.creatureType.trim(),
    alignment: draft.alignment.trim(),
    ac: draft.acNote.trim() ? `${draft.ac} (${draft.acNote.trim()})` : `${draft.ac}`,
    initiative: `${signed(initiative)} (${10 + initiative})`,
    hp: hitPoints(draft).formula,
    speed: labels.speed(draft.speed.trim()),
    ...draft.abilities,
    saves,
    skills: draft.skills.trim(),
    vulnerabilities: draft.vulnerabilities.trim(),
    resistances: draft.resistances.trim(),
    immunities: draft.immunities.trim(),
    conditionImmunities: draft.conditionImmunities.trim(),
    senses: draft.senses.trim(),
    languages: draft.languages.trim(),
    cr: row.cr,
    crDisplay: labels.crDisplay(row.cr, number.format(row.xp), signed(pb)),
    habitat: '',
    treasure: '',
    traits: sections(draft.sections.traits),
    spellcasting: [],
    actions: sections(draft.sections.actions),
    bonusActions: sections(draft.sections.bonusActions),
    reactions: sections(draft.sections.reactions),
    legendaryActions: legendary,
    legendaryIntro: legendary.length ? labels.legendaryIntro(draft.legendaryUses) : '',
    ...(mythic.length ? { mythicActions: mythic } : {}),
    ...(gear ? { gear } : {}),
    lairActions: [],
    regionalEffects: [],
    entries: [],
  } as MonsterEntry;
}

function flatten(entry: Entry): string[] {
  if (typeof entry === 'string') return [entry];
  return [
    ...(entry.name ? [entry.name] : []),
    ...(entry.entries ?? []).flatMap(flatten),
    ...(entry.items ?? []).flatMap(flatten),
  ];
}

function draftSections(list: StatBlockSection[] | undefined): SectionDraft[] {
  return (list ?? []).slice(0, SECTION_LIMIT).map((section) => ({
    id: crypto.randomUUID(),
    name: section.name.slice(0, SHORT_LIMIT),
    text: section.entries.flatMap(flatten).join('\n\n').slice(0, TEXT_LIMIT),
  }));
}

function score(value: unknown): number {
  return integer(value, 1, 30) ? value : 10;
}

const SAVE_PREFIX: Record<string, Ability> = {
  str: 'str',
  sił: 'str',
  dex: 'dex',
  zrę: 'dex',
  zrc: 'dex',
  con: 'con',
  kon: 'con',
  int: 'int',
  wis: 'wis',
  mąd: 'wis',
  cha: 'cha',
};

const POLISH_SIZES: Record<string, Size> = {
  Malutki: 'Tiny',
  Mały: 'Small',
  Średni: 'Medium',
  Duży: 'Large',
  Wielki: 'Huge',
  Gigantyczny: 'Gargantuan',
};

export function sizeOf(value: string | undefined): Size {
  const first = (value ?? '').split(' ')[0]!;
  return SIZES.find((item) => item === first) ?? POLISH_SIZES[first] ?? 'Medium';
}

const MULTIPLIERS: Record<string, number> = {
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  dwa: 2,
  dwie: 2,
  dwóch: 2,
  trzy: 3,
  trzech: 3,
  cztery: 4,
  czterech: 4,
  pięć: 5,
};

function count(value: string): number {
  return value.split(/[,;]/).filter((part) => part.trim()).length;
}

function numbers(text: string, pattern: RegExp): number[] {
  return [...text.matchAll(pattern)].map((match) => Number(match[1]));
}

export function estimateCalc(monster: MonsterEntry, base: CrSettings): CrSettings {
  const all = [
    ...(monster.traits ?? []),
    ...(monster.actions ?? []),
    ...(monster.bonusActions ?? []),
  ];
  const actions = (monster.actions ?? []).map((section) => ({
    name: section.name.toLowerCase(),
    text: section.entries.flatMap(flatten).join(' '),
  }));
  const text = actions.map((action) => action.text).join(' ');
  const hits = numbers(text, /\{@hit (-?\d+)\}/g);
  const dcs = numbers(text, /\{@dc (\d+)\}/g);
  const hit = Math.max(0, ...numbers(text, /\{@h\}(\d+)/g));
  const damage = Math.max(0, ...numbers(text, /(\d+) \(\{@damage/g));
  const multi = actions
    .filter((action) => /multiattack|wieloatak|wielokrotny atak/.test(action.name))
    .flatMap((action) => action.text.toLowerCase().split(/[^\p{L}]+/u))
    .map((word) => MULTIPLIERS[word] ?? 0);
  const legendary = all.find(
    (section) =>
      /\(\d+\/(day|dzień)/i.test(section.name) &&
      /legendary|legendarn/i.test(section.name),
  );
  return {
    ...base,
    dpr: Math.min(1000, Math.max(hit * Math.max(1, ...multi), damage)),
    attack: hits.length ? Math.min(30, Math.max(-5, ...hits)) : base.attack,
    saveDc: dcs.length ? Math.min(40, Math.max(...dcs)) : base.saveDc,
    useSave: hits.length === 0 && dcs.length > 0,
    defense:
      count(monster.immunities ?? '') >= 3
        ? 'immune'
        : count(monster.resistances ?? '') >= 3
          ? 'resistant'
          : 'none',
    flying:
      /\b(?:fly|lot|latanie)\b/i.test(monster.speed ?? '') && /\{@atkr? r/.test(text),
    magicResistance: all.some((section) =>
      /magic resistance|odporność na magię/i.test(section.name),
    ),
    legendaryResistance: legendary ? Number(/\((\d+)/.exec(legendary.name)![1]) : 0,
  };
}

export function fromMonster(
  source: MonsterEntry,
  homebrewId = '',
  locale: Locale = 'en',
): MonsterDraft {
  const monster = placeSpellcasting(source);
  const base = defaultDraft();
  const size = sizeOf(monster.size);
  const acMatch = /^(\d+)[\s,]*(.*)$/.exec(monster.ac ?? '');
  const dice = /^(\d+)\s*\((\d+)d\d+/.exec(monster.hp ?? '');
  const saves = (monster.saves ?? '')
    .split(',')
    .map((part) => SAVE_PREFIX[part.trim().slice(0, 3).toLowerCase()])
    .filter((save): save is Ability => Boolean(save));
  const short = (value: string | undefined) => (value ?? '').slice(0, SHORT_LIMIT);
  const abilities = {
    str: score(monster.str),
    dex: score(monster.dex),
    con: score(monster.con),
    int: score(monster.int),
    wis: score(monster.wis),
    cha: score(monster.cha),
  };
  const initiative = Number(/^\s*([+-]?\d+)/.exec(monster.initiative ?? '')?.[1]);
  const pb = Number(
    /(?:PB|proficiency[^+]*|bieg\u0142o[^+]*)\s*\+(\d+)/i.exec(
      monster.crDisplay ?? '',
    )?.[1],
  );
  const cr = CR_VALUES.includes(monster.cr) ? monster.cr : base.cr;
  const hitDice = dice ? Math.min(100, Math.max(1, Number(dice[2]))) : base.hitDice;
  const plain = hitPoints({ ...base, size, hitDice, abilities }).average;
  return {
    ...base,
    name: short(monster.name),
    size,
    creatureType: short(swarmType(monster.creatureType ?? '', monster.swarmSize, locale)),
    alignment: short(monster.alignment),
    acNote: short(acMatch?.[2]?.replace(/^\(([^()]*)\)$/, '$1')),
    speed: short(monster.speed),
    skills: short(monster.skills),
    vulnerabilities: short(monster.vulnerabilities),
    resistances: short(monster.resistances),
    immunities: short(monster.immunities),
    conditionImmunities: short(monster.conditionImmunities),
    senses: short(monster.senses),
    languages: short(monster.languages),
    ...(monster.gear ? { gear: short(monster.gear) } : {}),
    ac: acMatch ? Math.min(40, Number(acMatch[1])) : base.ac,
    hitDice,
    hpExtra: dice ? Math.min(1000, Math.max(-1000, Number(dice[1]) - plain)) : 0,
    abilities,
    saves: [...new Set(saves)],
    cr,
    ...(integer(initiative, -20, 60) && initiative !== abilityMod(abilities.dex)
      ? { initiative }
      : {}),
    ...(integer(pb, 0, 20) && pb !== crRow(cr).pb ? { proficiency: pb } : {}),
    sections: {
      traits: draftSections([...(monster.traits ?? []), ...(monster.spellcasting ?? [])]),
      actions: draftSections(monster.actions),
      bonusActions: draftSections(monster.bonusActions),
      reactions: draftSections(monster.reactions),
      legendaryActions: draftSections(monster.legendaryActions),
      ...(monster.mythicActions?.length
        ? {
            mythicActions: draftSections([
              ...(monster.mythicIntro
                ? [{ name: '', entries: [monster.mythicIntro] }]
                : []),
              ...monster.mythicActions,
            ]),
          }
        : {}),
    },
    calc: estimateCalc(monster, base.calc),
    homebrewId,
  };
}
