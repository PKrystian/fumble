import { slugify } from './util';

export const BUILDER_ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type BuilderAbility = (typeof BUILDER_ABILITIES)[number];

export const EQUIPMENT_CHOICES = [
  'toolArtisan',
  'instrumentMusical',
  'setGaming',
  'weaponSimple',
  'weaponMartial',
  'weaponSimpleMelee',
  'weaponMartialMelee',
  'focusSpellcastingArcane',
  'focusSpellcastingHoly',
  'focusSpellcastingDruidic',
] as const;
export type EquipmentChoice = (typeof EQUIPMENT_CHOICES)[number];

export const TOOL_CHOICES = ['toolArtisan', 'instrumentMusical', 'setGaming'] as const;
export type ToolChoice = (typeof TOOL_CHOICES)[number];

export interface BuilderItem {
  id: string | null;
  name: string;
  quantity: number;
  choice?: EquipmentChoice;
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
  tool?: ToolChoice;
  featCategories?: string[];
}

export interface BuilderSpellChoice {
  lists: string[];
  count: number;
}

export interface BuilderSpellGrant {
  spells: string[];
  levelSpells?: Record<string, string[]>;
  ability?: BuilderAbility[];
  spellChoice?: BuilderSpellChoice;
}

export interface BuilderLineage extends BuilderSpellGrant {
  name: string;
}

export interface BuilderLanguages {
  fixed: string[];
}

export interface BuilderSpecies extends BuilderSpellGrant {
  skills: BuilderChoice | null;
  originFeat: boolean;
  lineages: BuilderLineage[];
  sizes?: string[];
  languages?: string[];
  tools?: string[];
  tool?: ToolChoice;
  weapons?: string[];
}

export interface BuilderFeat {
  ability: BuilderAbility[];
  max: number;
}

export interface BuilderOption {
  level: number;
  requires?: string[];
}

export interface BuilderData {
  classes: Record<string, BuilderClass>;
  backgrounds: Record<string, BuilderBackground>;
  species: Record<string, BuilderSpecies>;
  feats?: Record<string, BuilderFeat>;
  options?: Record<string, BuilderOption>;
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
  subraces?: Raw[];
  featData?: Raw[];
  optionData?: Raw[];
  options?: Lookup[];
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

const ITEM_CHOICES: Readonly<Record<string, EquipmentChoice>> = {
  'holy symbol': 'focusSpellcastingHoly',
  'druidic focus': 'focusSpellcastingDruidic',
  'arcane focus': 'focusSpellcastingArcane',
};

function equipmentChoice(value: unknown): EquipmentChoice | undefined {
  return (EQUIPMENT_CHOICES as readonly unknown[]).includes(value)
    ? (value as EquipmentChoice)
    : undefined;
}

function equipment(
  value: unknown,
  item: (ref: string) => Lookup | undefined,
): BuilderEquipment[] {
  const data = record(value) ? value.defaultData : value;
  if (!Array.isArray(data) || !record(data[0])) return [];
  return Object.entries(data[0])
    .filter(([key]) => /^[a-z]$/i.test(key))
    .map(([key, list]) => {
      const items: BuilderItem[] = [];
      let gp = 0;
      for (const entry of list as unknown[]) {
        const part: Raw =
          typeof entry === 'string' ? { item: entry } : record(entry) ? entry : {};
        if (typeof part.value === 'number') {
          gp += part.value / 100;
          continue;
        }
        const display =
          typeof part.displayName === 'string' ? part.displayName : undefined;
        const quantity = typeof part.quantity === 'number' ? part.quantity : 1;
        const typed = equipmentChoice(part.equipmentType);
        if (typed) {
          items.push({ id: null, name: display ?? typed, quantity, choice: typed });
          continue;
        }
        if (typeof part.item !== 'string') continue;
        const base = part.item.split('|')[0]!.toLowerCase();
        const found = item(part.item);
        const choice = found ? undefined : ITEM_CHOICES[base];
        items.push({
          id: found?.id ?? null,
          name: display ?? found?.name ?? titleCase(part.item.split('|')[0]!),
          quantity,
          ...(choice ? { choice } : {}),
        });
      }
      return { key: key.toUpperCase(), items, gp };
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

const LINEAGE_DEFAULT_SPELLS: Readonly<Record<string, string[]>> = {
  'elf|xphb|high elf': ['prestidigitation|xphb'],
};

const LANGUAGE_SKIP = new Set(['other', 'anystandard', 'anyexotic', 'choose', 'any']);

function lineageName(version: string): string {
  return (version.split(';')[1] ?? version)
    .trim()
    .replace(/\s+(Lineage|Legacy|Ancestry)$/i, '');
}

function collect(value: unknown, refs: string[], chooses: string[]): void {
  if (typeof value === 'string') refs.push(value);
  else if (Array.isArray(value)) for (const item of value) collect(item, refs, chooses);
  else if (record(value)) {
    if (typeof value.choose === 'string') chooses.push(value.choose);
    else for (const item of Object.values(value)) collect(item, refs, chooses);
  }
}

function parseChoose(text: string): BuilderSpellChoice | undefined {
  const parts = Object.fromEntries(
    text.split('|').map((part) => part.split('=') as [string, string]),
  );
  if (parts.level !== '0' || !parts.class) return undefined;
  return { lists: parts.class.split(';'), count: 1 };
}

function spellAbility(value: unknown): BuilderAbility[] | undefined {
  const keys =
    typeof value === 'string' ? [value] : record(value) ? value.choose : undefined;
  if (!Array.isArray(keys)) return undefined;
  const list = keys.filter((key): key is BuilderAbility =>
    (BUILDER_ABILITIES as readonly unknown[]).includes(key),
  );
  return list.length ? list : undefined;
}

export function spellGrant(
  value: unknown,
  spell: (ref: string) => Lookup | undefined,
): BuilderSpellGrant {
  const grant: BuilderSpellGrant = { spells: [] };
  if (!record(value)) return grant;
  const levelSpells: Record<string, string[]> = {};
  for (const key of ['known', 'innate', 'prepared'] as const) {
    const byLevel = value[key];
    if (!record(byLevel)) continue;
    for (const [level, list] of Object.entries(byLevel)) {
      const refs: string[] = [];
      const chooses: string[] = [];
      collect(list, refs, chooses);
      const ids = refs.flatMap((ref) => spell(ref)?.id ?? []);
      const at = Number.parseInt(level, 10);
      if (!Number.isFinite(at) || at <= 1) grant.spells.push(...ids);
      else if (ids.length) levelSpells[at] = [...(levelSpells[at] ?? []), ...ids];
      for (const choose of chooses) {
        const choice = parseChoose(choose);
        if (choice) grant.spellChoice = choice;
      }
    }
  }
  grant.spells = [...new Set(grant.spells)];
  if (Object.keys(levelSpells).length) grant.levelSpells = levelSpells;
  const ability = spellAbility(value.ability);
  if (ability && (grant.spells.length || grant.spellChoice || grant.levelSpells))
    grant.ability = ability;
  return grant;
}

function lineage(
  name: string,
  value: unknown,
  spell: (ref: string) => Lookup | undefined,
): BuilderLineage {
  return { name, ...spellGrant(value, spell) };
}

function versionLineages(
  raw: Raw,
  spell: (ref: string) => Lookup | undefined,
): BuilderLineage[] {
  const versions = Array.isArray(raw._versions) ? raw._versions.filter(record) : [];
  const lineages: BuilderLineage[] = [];
  for (const version of versions) {
    const template = record(version._abstract) ? version._abstract : undefined;
    if (template && Array.isArray(version._implementations)) {
      for (const implementation of version._implementations.filter(record)) {
        const vars = record(implementation._variables) ? implementation._variables : {};
        const label = [vars.color ?? vars.name, vars.damageType]
          .filter((part): part is string => typeof part === 'string')
          .map((part) => part.replace(/^\w/, (letter) => letter.toUpperCase()))
          .join(' / ');
        const fallback = String(template.name ?? '').replace(
          /\{\{(\w+)\}\}/g,
          (_, key: string) => String(vars[key] ?? ''),
        );
        lineages.push(
          lineage(
            label || fallback,
            Array.isArray(implementation.additionalSpells)
              ? implementation.additionalSpells[0]
              : undefined,
            spell,
          ),
        );
      }
      continue;
    }
    if (typeof version.name !== 'string') continue;
    const base =
      Array.isArray(raw.additionalSpells) && JSON.stringify(version).includes('cantrip')
        ? raw.additionalSpells[0]
        : undefined;
    lineages.push(
      lineage(
        lineageName(version.name),
        Array.isArray(version.additionalSpells) ? version.additionalSpells[0] : base,
        spell,
      ),
    );
  }
  if (lineages.length === 1)
    lineages.unshift(
      lineage(
        raw.name as string,
        Array.isArray(raw.additionalSpells) ? raw.additionalSpells[0] : undefined,
        spell,
      ),
    );
  return lineages;
}

function proficiencyKeys(value: unknown): string[] {
  return Array.isArray(value) && record(value[0]) ? Object.keys(value[0]) : [];
}

function nameOf(ref: string, item: (ref: string) => Lookup | undefined): string {
  return (
    item(ref.includes('|') ? ref : `${ref}|phb`)?.name ??
    item(`${ref.split('|')[0]!}|xphb`)?.name ??
    ref.split('|')[0]!.replace(/(^|\s)\w/g, (letter) => letter.toUpperCase())
  );
}

const TOOL_ANY: Readonly<Record<string, ToolChoice>> = {
  anyArtisansTool: 'toolArtisan',
  anyMusicalInstrument: 'instrumentMusical',
  anyGamingSet: 'setGaming',
};

function speciesEntry(
  raw: Raw,
  spell: (ref: string) => Lookup | undefined,
  item: (ref: string) => Lookup | undefined,
): BuilderSpecies {
  const feats = Array.isArray(raw.feats) && record(raw.feats[0]) ? raw.feats[0] : {};
  const extra = Array.isArray(raw.additionalSpells) ? raw.additionalSpells : [];
  const named = extra
    .filter((option): option is Raw => record(option) && typeof option.name === 'string')
    .map((option) => {
      const name = option.name as string;
      const grant = lineage(name, option, spell);
      const fallback =
        LINEAGE_DEFAULT_SPELLS[
          `${(raw.name as string).toLowerCase()}|${(raw.source as string).toLowerCase()}|${name.toLowerCase()}`
        ];
      if (!grant.spells.length && fallback) {
        grant.spells = fallback.flatMap((ref) => spell(ref)?.id ?? []);
        delete grant.spellChoice;
      }
      return grant;
    });
  const lineages = named.length ? named : versionLineages(raw, spell);
  const own = lineages.length ? { spells: [] } : spellGrant(extra[0], spell);
  const languages = proficiencyKeys(raw.languageProficiencies)
    .filter((key) => !LANGUAGE_SKIP.has(key.toLowerCase()) && key !== 'common')
    .map((key) => slugify(key));
  const toolKeys = proficiencyKeys(raw.toolProficiencies);
  const tools = toolKeys.filter(
    (key) => !TOOL_ANY[key] && key !== 'any' && key !== 'choose',
  );
  const tool = toolKeys.map((key) => TOOL_ANY[key]).find(Boolean);
  const weapons = proficiencyKeys(raw.weaponProficiencies).filter(
    (key) => key !== 'choose' && key !== 'any',
  );
  return {
    skills: skillChoice(raw.skillProficiencies),
    originFeat:
      record(feats.anyFromCategory) &&
      Array.isArray(feats.anyFromCategory.category) &&
      feats.anyFromCategory.category.includes('O'),
    lineages,
    ...own,
    ...(languages.length ? { languages } : {}),
    ...(tools.length ? { tools: tools.map((ref) => nameOf(ref, item)) } : {}),
    ...(tool ? { tool } : {}),
    ...(weapons.length ? { weapons: weapons.map((ref) => nameOf(ref, item)) } : {}),
  };
}

function hasData(entry: BuilderSpecies): boolean {
  return Boolean(
    entry.skills ||
    entry.originFeat ||
    entry.lineages.length ||
    entry.spells.length ||
    entry.spellChoice ||
    entry.levelSpells ||
    entry.sizes ||
    entry.languages ||
    entry.tools ||
    entry.tool ||
    entry.weapons,
  );
}

const SIZE_LETTERS = ['T', 'S', 'M', 'L', 'H', 'G'];

function sizes(value: unknown): string[] | undefined {
  const raw = Array.isArray(value) ? value : [];
  const list = raw.includes('V')
    ? ['S', 'M']
    : raw.filter((size): size is string => SIZE_LETTERS.includes(size as string));
  return list.length ? list : undefined;
}

function featFromText(
  entries: unknown,
  feat: (ref: string) => Lookup | undefined,
): { found?: Lookup; detail?: string } {
  const match = /"Feat:","entry":"\{@feat ([^}|]+)\|?([^}]*)\}(?: \(([^)]+)\))?/.exec(
    JSON.stringify(entries ?? []),
  );
  if (!match) return {};
  const found = feat(`${match[1]}|${match[2] || 'xphb'}`);
  return found ? { found, ...(match[3] ? { detail: match[3] } : {}) } : {};
}

function backgroundFeats(
  value: unknown,
  feat: (ref: string) => Lookup | undefined,
): { found?: Lookup; detail?: string; categories?: string[] } {
  const result: { found?: Lookup; detail?: string; categories?: string[] } = {};
  for (const option of Array.isArray(value) ? value.filter(record) : []) {
    for (const [ref, flag] of Object.entries(option)) {
      if (ref === 'anyFromCategory' && record(flag) && Array.isArray(flag.category)) {
        result.categories = flag.category.filter(
          (item): item is string => typeof item === 'string',
        );
        continue;
      }
      if (result.found || flag !== true) continue;
      const [featName = '', featSource] = ref.split('|');
      const [base = '', detail] = featName.split(';').map((part) => part.trim());
      const found = feat(`${base}|${featSource ?? 'xphb'}`);
      if (found) {
        result.found = found;
        if (detail) result.detail = detail;
      }
    }
  }
  return result;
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
    const listed = backgroundFeats(raw.feats, feat);
    const { found, detail, categories } = listed.found
      ? listed
      : { ...listed, ...featFromText(raw.entries, feat) };
    const tool = proficiencyKeys(raw.toolProficiencies)
      .map((key) => TOOL_ANY[key])
      .find(Boolean);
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
      ...(tool ? { tool } : {}),
      ...(categories?.length ? { featCategories: categories } : {}),
    };
  }

  const parents = new Map(
    sources.races.map((raw) => [
      `${String(raw.name).toLowerCase()}|${String(raw.source).toLowerCase()}`,
      raw,
    ]),
  );
  for (const raw of sources.races) {
    const target = generatedSpecies(`${raw.name as string}|${raw.source as string}`);
    if (!target) continue;
    const entry = speciesEntry(raw, spell, item);
    if (Array.isArray(raw.size) && raw.size.includes('V')) entry.sizes = sizes(raw.size)!;
    if (hasData(entry)) data.species[target.id] = entry;
  }
  const subraces = sources.subraces ?? [];
  const subraceKey = (raw: Raw) =>
    `${String(raw.name).toLowerCase()}|${String(raw.source).toLowerCase()}|${String(raw.raceName).toLowerCase()}|${String(raw.raceSource).toLowerCase()}`;
  const byKey = new Map(subraces.map((raw) => [subraceKey(raw), raw]));
  for (const sub of subraces) {
    if (typeof sub.name !== 'string' || typeof sub.raceName !== 'string') continue;
    const copied = record(sub._copy) ? byKey.get(subraceKey(sub._copy)) : undefined;
    const parent = parents.get(
      `${sub.raceName.toLowerCase()}|${String(sub.raceSource).toLowerCase()}`,
    );
    if (!parent) continue;
    const target = generatedSpecies(
      `${sub.raceName} (${sub.name})|${sub.source as string}`,
    );
    if (!target) continue;
    const merged: Raw = { ...parent, ...(copied ?? {}), ...sub, name: parent.name };
    delete merged._versions;
    const entry = speciesEntry(merged, spell, item);
    const parentSizes = sizes(parent.size);
    if (parentSizes) entry.sizes = parentSizes;
    if (hasData(entry)) data.species[target.id] = entry;
  }

  const featAbilities: Record<string, BuilderFeat> = {};
  for (const raw of sources.featData ?? []) {
    const target = feat(`${raw.name as string}|${raw.source as string}`);
    const first =
      Array.isArray(raw.ability) && record(raw.ability[0]) ? raw.ability[0] : undefined;
    if (!target || !first || first.hidden) continue;
    const choose =
      record(first.choose) && Array.isArray(first.choose.from)
        ? first.choose.from
        : undefined;
    const ability = (choose ?? Object.keys(first)).filter((key): key is BuilderAbility =>
      (BUILDER_ABILITIES as readonly unknown[]).includes(key),
    );
    if (ability.length)
      featAbilities[target.id] = {
        ability,
        max: typeof first.max === 'number' ? first.max : 20,
      };
  }
  if (Object.keys(featAbilities).length) data.feats = featAbilities;
  const option = index(sources.options ?? []);
  const options: Record<string, BuilderOption> = {};
  for (const raw of sources.optionData ?? []) {
    const types = Array.isArray(raw.featureType) ? raw.featureType : [];
    if (!types.includes('EI') && !types.includes('MM')) continue;
    const target = option(`${raw.name as string}|${raw.source as string}`);
    if (!target) continue;
    const prerequisite =
      Array.isArray(raw.prerequisite) && record(raw.prerequisite[0])
        ? raw.prerequisite[0]
        : {};
    const level =
      record(prerequisite.level) && typeof prerequisite.level.level === 'number'
        ? prerequisite.level.level
        : 1;
    const requires = Array.isArray(prerequisite.optionalfeature)
      ? prerequisite.optionalfeature.flatMap((ref) =>
          typeof ref === 'string' ? (option(ref)?.id ?? []) : [],
        )
      : [];
    options[target.id] = { level, ...(requires.length ? { requires } : {}) };
  }
  if (Object.keys(options).length) data.options = options;
  return data;
}
