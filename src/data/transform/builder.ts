import { slugify } from './util';

export const BUILDER_ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type BuilderAbility = (typeof BUILDER_ABILITIES)[number];

export interface BuilderItem {
  id: string | null;
  name: string;
  quantity: number;
}

export interface BuilderEquipment {
  key: string;
  items: BuilderItem[];
  gp: number;
}

export interface BuilderChoice {
  count: number;
  from: string[] | null;
}

export interface BuilderClass {
  skills: BuilderChoice | null;
  spellcastingAbility: BuilderAbility | null;
  cantrips: number[] | null;
  prepared: number[] | null;
  equipment: BuilderEquipment[];
}

export interface BuilderBackground {
  abilities: BuilderAbility[];
  feat: string | null;
  featLabel: string;
  skills: string[];
  equipment: BuilderEquipment[];
}

export interface BuilderLineage {
  name: string;
  spells: string[];
}

export interface BuilderSpecies {
  skills: BuilderChoice | null;
  originFeat: boolean;
  lineages: BuilderLineage[];
  spells: string[];
}

export interface BuilderData {
  classes: Record<string, BuilderClass>;
  backgrounds: Record<string, BuilderBackground>;
  species: Record<string, BuilderSpecies>;
}

type Raw = Record<string, unknown>;

export interface Lookup {
  id: string;
  name: string;
  source: string;
}

export interface BuilderSources {
  classes: Raw[];
  backgrounds: Raw[];
  races: Raw[];
  items: Lookup[];
  feats: Lookup[];
  spells: Lookup[];
  generated: { classes: Lookup[]; backgrounds: Lookup[]; species: Lookup[] };
}

const SKILL_IDS: Record<string, string> = {
  'animal handling': 'animal-handling',
  'sleight of hand': 'sleight-of-hand',
};

const record = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function index(
  entries: Lookup[],
): (ref: string, fallback?: string) => Lookup | undefined {
  const map = new Map(
    entries.map((entry) => [
      `${entry.name.toLowerCase()}|${entry.source.toLowerCase()}`,
      entry,
    ]),
  );
  return (ref, fallback = 'xphb') => {
    const [name = '', source = fallback] = ref.split('#')[0]!.split('|');
    return map.get(`${name.toLowerCase()}|${source.toLowerCase()}`);
  };
}

function titleCase(text: string): string {
  return text.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function skillId(name: string): string {
  return SKILL_IDS[name] ?? slugify(name);
}

function skillChoice(value: unknown): BuilderChoice | null {
  if (!Array.isArray(value) || !record(value[0])) return null;
  const first = value[0];
  if (typeof first.any === 'number') return { count: first.any, from: null };
  if (record(first.choose) && Array.isArray(first.choose.from))
    return {
      count: typeof first.choose.count === 'number' ? first.choose.count : 1,
      from: (first.choose.from as string[]).map(skillId),
    };
  return null;
}

function equipment(
  value: unknown,
  item: (ref: string) => Lookup | undefined,
): BuilderEquipment[] {
  const data = record(value) ? value.defaultData : value;
  if (!Array.isArray(data) || !record(data[0])) return [];
  return Object.entries(data[0])
    .filter(([key]) => /^[A-Z]$/.test(key))
    .map(([key, list]) => {
      const items: BuilderItem[] = [];
      let gp = 0;
      for (const part of list as Raw[]) {
        if (typeof part.value === 'number') {
          gp += part.value / 100;
          continue;
        }
        if (typeof part.item !== 'string') continue;
        const found = item(part.item);
        items.push({
          id: found?.id ?? null,
          name:
            typeof part.displayName === 'string'
              ? part.displayName
              : (found?.name ?? titleCase(part.item.split('|')[0]!)),
          quantity: typeof part.quantity === 'number' ? part.quantity : 1,
        });
      }
      return { key, items, gp };
    });
}

function abilities(value: unknown): BuilderAbility[] {
  if (!Array.isArray(value)) return [];
  for (const option of value) {
    const from = record(option) && record(option.choose) && option.choose.weighted;
    if (record(from) && Array.isArray(from.from))
      return (from.from as string[]).filter((key): key is BuilderAbility =>
        (BUILDER_ABILITIES as readonly string[]).includes(key),
      );
  }
  return [];
}

function knownSpells(value: unknown, spell: (ref: string) => Lookup | undefined) {
  const known = record(value) && record(value.known) ? value.known['1'] : undefined;
  return Array.isArray(known)
    ? known.flatMap((ref) => (typeof ref === 'string' ? (spell(ref)?.id ?? []) : []))
    : [];
}

export function buildBuilderData(sources: BuilderSources): BuilderData {
  const item = index(sources.items);
  const feat = index(sources.feats);
  const spell = index(sources.spells);
  const generatedClass = index(sources.generated.classes);
  const generatedBackground = index(sources.generated.backgrounds);
  const generatedSpecies = index(sources.generated.species);
  const data: BuilderData = { classes: {}, backgrounds: {}, species: {} };

  for (const raw of sources.classes) {
    if (raw.edition !== 'one') continue;
    const target = generatedClass(`${raw.name as string}|${raw.source as string}`);
    if (!target) continue;
    const proficiencies = record(raw.startingProficiencies)
      ? raw.startingProficiencies
      : {};
    data.classes[target.id] = {
      skills: skillChoice(proficiencies.skills),
      spellcastingAbility:
        typeof raw.spellcastingAbility === 'string'
          ? (raw.spellcastingAbility as BuilderAbility)
          : null,
      cantrips: Array.isArray(raw.cantripProgression)
        ? (raw.cantripProgression as number[])
        : null,
      prepared: Array.isArray(raw.preparedSpellsProgression)
        ? (raw.preparedSpellsProgression as number[])
        : null,
      equipment: equipment(raw.startingEquipment, item),
    };
  }

  for (const raw of sources.backgrounds) {
    const keys = abilities(raw.ability);
    if (!keys.length) continue;
    const target = generatedBackground(`${raw.name as string}|${raw.source as string}`);
    if (!target) continue;
    const featRef =
      Array.isArray(raw.feats) && record(raw.feats[0])
        ? Object.keys(raw.feats[0])[0]
        : undefined;
    const [featName = '', featSource] = featRef?.split('|') ?? [];
    const [base = '', detail] = featName.split(';').map((part) => part.trim());
    const found = featRef ? feat(`${base}|${featSource ?? 'xphb'}`) : undefined;
    const skills =
      Array.isArray(raw.skillProficiencies) && record(raw.skillProficiencies[0])
        ? Object.keys(raw.skillProficiencies[0]).map(skillId)
        : [];
    data.backgrounds[target.id] = {
      abilities: keys,
      feat: found?.id ?? null,
      featLabel: found
        ? `${found.name}${detail ? ` (${detail.replace(/^\w/, (c) => c.toUpperCase())})` : ''}`
        : '',
      skills,
      equipment: equipment(raw.startingEquipment, item),
    };
  }

  for (const raw of sources.races) {
    const target = generatedSpecies(`${raw.name as string}|${raw.source as string}`);
    if (!target) continue;
    const feats = Array.isArray(raw.feats) && record(raw.feats[0]) ? raw.feats[0] : {};
    const extra = Array.isArray(raw.additionalSpells) ? raw.additionalSpells : [];
    const lineages = extra
      .filter(
        (option): option is Raw => record(option) && typeof option.name === 'string',
      )
      .map((option) => ({
        name: option.name as string,
        spells: knownSpells(option, spell),
      }));
    const entry: BuilderSpecies = {
      skills: skillChoice(raw.skillProficiencies),
      originFeat:
        record(feats.anyFromCategory) &&
        Array.isArray(feats.anyFromCategory.category) &&
        feats.anyFromCategory.category.includes('O'),
      lineages,
      spells: lineages.length ? [] : knownSpells(extra[0], spell),
    };
    if (entry.skills || entry.originFeat || entry.lineages.length || entry.spells.length)
      data.species[target.id] = entry;
  }

  return data;
}
