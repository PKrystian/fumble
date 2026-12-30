import type {
  ClassEntry,
  ClassSubclass,
  CompendiumEntryBase,
  SpellEntry,
} from '@/data/compendium/types';
import { isUaSource, sourceEdition, sourceRank } from '@/data/compendium/sources';
import {
  collectGrantedSpellSlugs,
  subclassSpellSlugs,
} from '@/features/character/compendiumSync';
import { ABILITY_KEYS, type AbilityKey } from '@/features/character/model';
import { CASTER_ABILITIES, THIRD_CASTERS } from '@/features/character/trainingRules';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { HOMEBREW_SOURCE } from '@/features/homebrew/store';
import { SPELL_LEVELS, type Spellbook, type SpellbookEdition } from './model';

export { CASTER_ABILITIES, THIRD_CASTERS };

const SAVANT_SCHOOLS: Readonly<Record<string, string>> = {
  Abjurer: 'Abjuration',
  Diviner: 'Divination',
  Evoker: 'Evocation',
  Illusionist: 'Illusion',
};
const MAGICAL_SECRETS_LEVEL = 10;
const MAGICAL_SECRETS: Readonly<Record<SpellbookEdition, readonly string[]>> = {
  '2014': [
    'Artificer',
    'Cleric',
    'Druid',
    'Paladin',
    'Ranger',
    'Sorcerer',
    'Warlock',
    'Wizard',
  ],
  '2024': ['Cleric', 'Druid', 'Wizard'],
};
const EXPANDED_LISTS = /^(Warlock: The |Sorcerer: Divine Soul$)/;
const HALF_LEVEL_PREPARERS = new Set(['Paladin', 'Artificer']);
const SLOT_HEADERS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const THIRD_SLOTS: number[][] = [
  [],
  [],
  [2],
  [3],
  [3],
  [3],
  [4, 2],
  [4, 2],
  [4, 2],
  [4, 3],
  [4, 3],
  [4, 3],
  [4, 3, 2],
  [4, 3, 2],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 1],
];
const THIRD_SPELLS = [0, 0, 3, 4, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 11, 12, 13];

export type CastingKind = 'prepared' | 'known';

export interface CastingProfile {
  ability: AbilityKey;
  proficiencyBonus: number;
  saveDc: number;
  attackBonus: number;
  cantrips: number;
  kind: CastingKind;
  limit: number;
  spellbookSize: number | null;
  schoolSpells: number;
  slots: number[];
  pact: { count: number; level: number; magic: boolean } | null;
  maxSpellLevel: number;
  listClass: string;
  spellList: string[] | null;
  secretLists: readonly string[];
}

export function englishName(entry: { name: string; englishName?: string }): string {
  return entry.englishName ?? entry.name;
}

export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((level - 1) / 4);
}

function anyEdition(cls: ClassEntry): boolean {
  return isFumbleHomebrew(cls) || cls.source === HOMEBREW_SOURCE;
}

export function casterAbility(cls: ClassEntry): AbilityKey | undefined {
  return (
    CASTER_ABILITIES[englishName(cls)] ??
    (cls.spellcastingAbility && ABILITY_KEYS.includes(cls.spellcastingAbility)
      ? cls.spellcastingAbility
      : undefined)
  );
}

export function isSpellcastingClass(cls: ClassEntry, edition: SpellbookEdition): boolean {
  return (
    Boolean(casterAbility(cls)) &&
    (anyEdition(cls) || sourceEdition(cls.source) === edition)
  );
}

export function spellcastingSubclasses(cls: ClassEntry): ClassSubclass[] {
  const third = THIRD_CASTERS[englishName(cls)];
  return third
    ? cls.subclasses.filter((sub) => englishName(sub) === third)
    : cls.subclasses;
}

export function subclassValue(subclass: { name: string; source: string }): string {
  return `${subclass.name}|${subclass.source}`;
}

export function findBookSubclass(
  cls: ClassEntry | undefined,
  value: string,
  localized?: ClassEntry,
): ClassSubclass | undefined {
  const at = (entry: ClassEntry | undefined) =>
    entry?.subclasses.findIndex((sub) => subclassValue(sub) === value) ?? -1;
  return cls?.subclasses[at(cls)] ?? cls?.subclasses[at(localized)];
}

function columnValue(
  headers: string[],
  row: string[] | undefined,
  names: string[],
): number | null {
  const index = headers.findIndex((header) => names.includes(header));
  if (index < 0) return null;
  const value = Number.parseInt(row?.[index] ?? '', 10);
  return Number.isFinite(value) ? value : 0;
}

function classSpellList(cls: ClassEntry): string[] | null {
  const list = (cls as ClassEntry & { spellList?: unknown }).spellList;
  return Array.isArray(list) && list.every((id) => typeof id === 'string') ? list : null;
}

function highestSlot(slots: number[]): number {
  let highest = 0;
  slots.forEach((count, index) => {
    if (count > 0) highest = index + 1;
  });
  return highest;
}

function padSlots(slots: number[]): number[] {
  return Array.from({ length: SPELL_LEVELS }, (_, index) => slots[index] ?? 0);
}

export function savantSchool(
  subclass: Pick<ClassSubclass, 'name' | 'englishName'> | undefined,
): string | undefined {
  return subclass && SAVANT_SCHOOLS[englishName(subclass)];
}

export function castingProfile(
  cls: ClassEntry,
  subclass: ClassSubclass | undefined,
  level: number,
  modifier: number,
  edition: SpellbookEdition,
  totalLevel = level,
): CastingProfile | null {
  const className = englishName(cls);
  const ability = casterAbility(cls);
  if (!ability) return null;
  const bonus = proficiencyBonus(totalLevel);
  const base = {
    ability,
    proficiencyBonus: bonus,
    saveDc: 8 + bonus + modifier,
    attackBonus: bonus + modifier,
  };
  const third = THIRD_CASTERS[className];
  if (third) {
    if (!subclass || englishName(subclass) !== third) return null;
    const slots = padSlots(THIRD_SLOTS[level - 1]!);
    return {
      ...base,
      cantrips: level < 3 ? 0 : level < 10 ? 2 : 3,
      kind: edition === '2014' ? 'known' : 'prepared',
      limit: THIRD_SPELLS[level - 1]!,
      spellbookSize: null,
      schoolSpells: 0,
      slots,
      pact: null,
      maxSpellLevel: highestSlot(slots),
      listClass: 'Wizard',
      spellList: null,
      secretLists: [],
    };
  }

  const { headers, rows } = cls.table;
  const row = rows[level - 1];
  const slots = SLOT_HEADERS.map((name) => columnValue(headers, row, [name]) ?? 0);
  const pactCount = columnValue(headers, row, ['Spell Slots']) ?? 0;
  const pactLevel = columnValue(headers, row, ['Slot Level']) ?? 0;
  const pact =
    pactCount > 0
      ? { count: pactCount, level: pactLevel, magic: className === 'Warlock' }
      : null;
  const casting = slots.some((count) => count > 0) || pact !== null;
  const prepared = columnValue(headers, row, ['Prepared Spells']);
  const known = columnValue(headers, row, ['Spells Known']);
  const kind: CastingKind = prepared === null && known !== null ? 'known' : 'prepared';
  const formula = casting
    ? Math.max(
        1,
        modifier + (HALF_LEVEL_PREPARERS.has(className) ? Math.floor(level / 2) : level),
      )
    : 0;
  let maxSpellLevel = Math.max(highestSlot(slots), pact?.level ?? 0);
  if (className === 'Warlock' && level >= 11)
    maxSpellLevel = Math.max(
      maxSpellLevel,
      Math.min(9, 6 + Math.floor((level - 11) / 2)),
    );
  return {
    ...base,
    cantrips: columnValue(headers, row, ['Cantrips', 'Cantrips Known']) ?? 0,
    kind,
    limit: prepared ?? known ?? formula,
    spellbookSize: className === 'Wizard' ? 6 + 2 * (level - 1) : null,
    schoolSpells:
      className === 'Wizard' &&
      subclass &&
      savantSchool(subclass) !== undefined &&
      level >= 3
        ? 2 + Math.min(7, Math.floor((level - 3) / 2))
        : 0,
    slots,
    pact,
    maxSpellLevel,
    listClass: cls.spellListClass ?? className,
    spellList: classSpellList(cls),
    secretLists:
      className === 'Bard' && level >= MAGICAL_SECRETS_LEVEL
        ? MAGICAL_SECRETS[edition]
        : [],
  };
}

export function editionSpells<T extends CompendiumEntryBase>(
  items: T[],
  edition: SpellbookEdition,
): T[] {
  return applyContentMode(items, edition === '2014' ? '2014' : 'all', true);
}

export function spellForEdition<T extends CompendiumEntryBase>(
  entry: T,
  items: T[],
  edition: SpellbookEdition,
): T {
  if (sourceEdition(entry.source) === edition) return entry;
  const alternative = (entry.otherVersions ?? [])
    .filter((version) => sourceEdition(version.source) === edition)
    .sort((a, b) => sourceRank(b.source) - sourceRank(a.source))[0];
  return (alternative && items.find((item) => item.id === alternative.id)) ?? entry;
}

export function onSpellList(
  spell: SpellEntry,
  {
    listClass,
    spellList,
    secretLists,
  }: Pick<CastingProfile, 'listClass' | 'spellList' | 'secretLists'>,
  className: string,
  subclassName: string | undefined,
): boolean {
  const classes = spell._englishClasses ?? spell.classes ?? [];
  if (classes.includes(listClass)) return true;
  if (spell.level > 0 && secretLists.some((name) => classes.includes(name))) return true;
  if (
    spellList &&
    [spell.id, ...(spell.otherVersions ?? []).map((version) => version.id)].some((id) =>
      spellList.includes(id),
    )
  )
    return true;
  const key = `${className}: ${subclassName}`;
  if (!EXPANDED_LISTS.test(key)) return false;
  return (spell._englishSubclasses ?? spell.subclasses ?? []).some(
    (value) => value === key || value.startsWith(`${key} (`),
  );
}

export interface GrantedSpell {
  spell: SpellEntry;
  origin: 'class' | 'subclass';
}

export function grantedSpells(
  cls: ClassEntry,
  subclass: ClassSubclass | undefined,
  book: Pick<Spellbook, 'level' | 'edition'>,
  spells: SpellEntry[],
): GrantedSpell[] {
  const byId = new Map(spells.map((spell) => [spell.id, spell]));
  const groups: Array<[string[], GrantedSpell['origin']]> = [
    [collectGrantedSpellSlugs(cls.features, book.level, true), 'class'],
  ];
  if (subclass) groups.push([subclassSpellSlugs(subclass, book.level, true), 'subclass']);
  const seen = new Set<string>();
  const result: GrantedSpell[] = [];
  for (const [slugs, origin] of groups) {
    for (const slug of slugs) {
      const found = byId.get(slug);
      if (!found) continue;
      const spell = spellForEdition(found, spells, book.edition);
      if (seen.has(spell.id)) continue;
      seen.add(spell.id);
      result.push({ spell, origin });
    }
  }
  return result;
}

const FULL_CASTERS = new Set(['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Wizard', 'Witch']);
const HALF_CASTERS = new Set(['Paladin', 'Ranger']);

export const MULTICLASS_SLOTS: number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

export type CasterProgression = 'full' | 'half' | 'artificer' | 'third' | 'none';

export function casterProgression(
  cls: ClassEntry,
  profile: CastingProfile | null,
): CasterProgression {
  if (!profile || profile.pact) return 'none';
  const className = englishName(cls);
  if (FULL_CASTERS.has(className)) return 'full';
  if (HALF_CASTERS.has(className)) return 'half';
  if (className === 'Artificer') return 'artificer';
  if (THIRD_CASTERS[className]) return 'third';
  const top = cls.table.rows[cls.table.rows.length - 1];
  const highest = highestSlot(
    SLOT_HEADERS.map((name) => columnValue(cls.table.headers, top, [name]) ?? 0),
  );
  return highest >= 9 ? 'full' : highest >= 5 ? 'half' : 'third';
}

export function casterLevelShare(
  progression: CasterProgression,
  level: number,
  edition: SpellbookEdition,
): number {
  if (progression === 'full') return level;
  if (progression === 'artificer') return Math.ceil(level / 2);
  if (progression === 'half')
    return edition === '2024' ? Math.ceil(level / 2) : Math.floor(level / 2);
  if (progression === 'third') return Math.floor(level / 3);
  return 0;
}

export function multiclassSlots(casterLevel: number): number[] {
  if (casterLevel < 1) return padSlots([]);
  return padSlots(MULTICLASS_SLOTS[Math.min(casterLevel, MULTICLASS_SLOTS.length) - 1]!);
}

export function adjustedSlots(base: number[], bonus: readonly number[]): number[] {
  return base.map((count, index) => Math.max(0, count + bonus[index]!));
}

export function isMulticlassOption(cls: ClassEntry, edition: SpellbookEdition): boolean {
  return (
    !/sidekick/i.test(englishName(cls)) &&
    (anyEdition(cls) ||
      (!isUaSource(cls.source) && sourceEdition(cls.source) === edition))
  );
}
