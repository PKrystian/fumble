import { sourceEdition } from '@/data/compendium/sources';
import type { ClassEntry, ClassSubclass, SpellEntry } from '@/data/compendium/types';
import {
  choiceItems,
  classChoices,
  masteryWeapons,
  optionList,
  strikeOptions,
} from '@/features/creator/choices';
import type { CreatorData } from '@/features/creator/data';
import { classOrders, ORDER_GRANTS, type OrderId } from '@/features/creator/grants';
import { englishName, normalSpellLevel } from '@/features/creator/model';
import { entriesToPlainText } from '@/features/compendium/plainText';
import { canonicalSpellSchool } from '@/features/compendium/filterValues';
import {
  onSpellList,
  savantSchool,
  type CastingProfile,
} from '@/features/spellbook/casting';
import { classSpellSlugs } from './compendiumSync';
import type { Locale } from '@/i18n/locales';
import { spellRow } from './compendiumRows';
import {
  knownMasteries,
  SKILLS,
  uid,
  type AbilityKey,
  type Character,
  type FeatureItem,
  type KnownSpell,
} from './model';

export const LEVEL_UP_CHOICES = [
  'order',
  'skill',
  'tool',
  'strike',
  'mastery',
  'expertise',
  'invocation',
  'metamagic',
  'cantrip',
  'spell',
  'school',
  'arcanum',
] as const;
export type LevelUpChoice = (typeof LEVEL_UP_CHOICES)[number];
export type LevelUpPicks = Partial<Record<LevelUpChoice, string[]>>;

export interface LevelUpOption {
  id: string;
  name: string;
  meta?: string;
}

export interface LevelUpGroup {
  kind: LevelUpChoice;
  max: number;
  options: LevelUpOption[];
  spells?: SpellEntry[];
  arcanum?: number;
}

export interface LevelUpInput {
  character: Character;
  data: CreatorData;
  cls: ClassEntry;
  localClass: ClassEntry;
  subclass: ClassSubclass | undefined;
  from: number;
  to: number;
  joining: boolean;
  before: CastingProfile | null;
  after: CastingProfile | null;
  picks: LevelUpPicks;
  locale: Locale;
  visible: (id: string) => boolean;
  skillName: (id: string) => string;
  orderName: (id: OrderId) => string;
}

function chosenOptions(character: Character): string[] {
  return character.features.flatMap((feature) => feature.optionalFeatureId ?? []);
}

function spellGroups(input: LevelUpInput): LevelUpGroup[] {
  const { character, data, cls, subclass, before, after, visible, locale } = input;
  if (!after || character.spellbookId) return [];
  const known = new Set([
    ...character.spells.map((spell) => spell.spellId),
    ...classSpellSlugs(cls, subclass, input.to),
  ]);
  const picked = (kind: LevelUpChoice, id: string) => input.picks[kind]?.includes(id);
  const collator = new Intl.Collator(locale);
  const list = data.spells
    .filter(
      (spell) =>
        !known.has(spell.id) &&
        visible(spell.id) &&
        spell.level <= after.maxSpellLevel &&
        onSpellList(
          spell,
          after.listClass,
          englishName(cls),
          subclass && englishName(subclass),
          after.spellList,
        ),
    )
    .sort((a, b) => a.level - b.level || collator.compare(a.name, b.name));
  const group = (
    kind: LevelUpChoice,
    max: number,
    spells: SpellEntry[],
    arcanum?: number,
  ): LevelUpGroup[] =>
    max > 0 && spells.length
      ? [{ kind, max, spells, options: [], ...(arcanum ? { arcanum } : {}) }]
      : [];
  const orderCantrips =
    input.from === 0
      ? (ORDER_GRANTS[input.picks.order?.[0] as OrderId]?.cantrips ?? 0)
      : 0;
  const learned = after.spellbookSize
    ? after.spellbookSize - (before?.spellbookSize ?? 0)
    : after.limit - (before?.limit ?? 0);
  const earlier = classChoices(cls, input.from).arcana;
  const arcanum = classChoices(cls, input.to).arcana.find(
    (level) => !earlier.includes(level),
  );
  return [
    ...group(
      'cantrip',
      after.cantrips - (before?.cantrips ?? 0) + orderCantrips,
      list.filter((spell) => spell.level === 0),
    ),
    ...group(
      'spell',
      learned,
      list.filter(
        (spell) =>
          spell.level > 0 &&
          spell.level <= normalSpellLevel(after) &&
          !picked('school', spell.id),
      ),
    ),
    ...group(
      'school',
      after.schoolSpells - (before?.schoolSpells ?? 0),
      list.filter(
        (spell) =>
          spell.level > 0 &&
          canonicalSpellSchool(spell.school) === savantSchool(subclass) &&
          !picked('spell', spell.id),
      ),
    ),
    ...group(
      'arcanum',
      arcanum ? 1 : 0,
      list.filter((spell) => spell.level === arcanum),
      arcanum,
    ),
  ];
}

export function levelUpGroups(input: LevelUpInput): LevelUpGroup[] {
  const { character, data, cls, localClass, from, to, joining, picks, locale } = input;
  if (sourceEdition(cls.source) !== '2024') return [];
  const collator = new Intl.Collator(locale);
  const byName = (a: LevelUpOption, b: LevelUpOption) => collator.compare(a.name, b.name);
  const earlier = classChoices(cls, from);
  const rules = classChoices(cls, to);
  const items = [...data.items.values()];
  const builder = data.builder.classes[cls.id];
  const joinSkills = joining ? builder?.multiclass?.skills : undefined;
  const joinTools = joining ? builder?.multiclass?.tools : undefined;
  const extraSkills = rules.skills - earlier.skills;
  const skillPool = joinSkills ? joinSkills.from : (builder?.skills?.from ?? null);
  const skills = SKILLS.filter(
    ({ id }) =>
      (!skillPool || skillPool.includes(id)) &&
      !character.skillProficiencies.includes(id) &&
      !character.skillExpertise.includes(id),
  ).map(({ id }) => ({ id, name: input.skillName(id) }));
  const expertise = [
    ...new Set([...character.skillProficiencies, ...(picks.skill ?? [])]),
  ]
    .filter(
      (id) =>
        SKILLS.some((skill) => skill.id === id) &&
        !character.skillExpertise.includes(id) &&
        (!rules.expertiseFrom || rules.expertiseFrom.includes(id)),
    )
    .map((id) => ({ id, name: input.skillName(id) }));
  const mastered = knownMasteries(character);
  const owned = chosenOptions(character);
  const options = (type: string, chosen: string[]) => {
    const allowed = new Set(
      optionList(
        data.options.map((pair) => pair.en),
        type,
        to,
        data.builder,
        [...owned, ...chosen],
      ).map((entry) => entry.id),
    );
    return data.options
      .filter((pair) => allowed.has(pair.id) && !owned.includes(pair.id))
      .map(({ id, local }) => ({
        id,
        name: local.name,
        meta: entriesToPlainText(local.entries, locale).slice(0, 140),
      }));
  };
  const groups: LevelUpGroup[] = [
    {
      kind: 'order',
      max: from === 0 ? Math.min(1, classOrders(cls).length) : 0,
      options: classOrders(cls).map((id) => ({ id, name: input.orderName(id) })),
    },
    {
      kind: 'skill',
      max: (joinSkills?.count ?? 0) + extraSkills,
      options: skills.sort(byName),
    },
    {
      kind: 'tool',
      max: joinTools?.count ?? 0,
      options: (joinTools?.kinds ?? [])
        .flatMap((kind) => choiceItems(kind, items))
        .map(({ id, name }) => ({ id, name }))
        .sort(byName),
    },
    {
      kind: 'strike',
      max: rules.strike && !earlier.strike ? 1 : 0,
      options: strikeOptions(cls, localClass, rules.strike).map((option) => ({
        id: option.id,
        name: option.name,
        meta: entriesToPlainText(option.entries, locale),
      })),
    },
    {
      kind: 'mastery',
      max: rules.masteries - earlier.masteries,
      options: masteryWeapons(cls, items)
        .filter((item) => !mastered?.has(item.id))
        .map(({ id, name, mastery }) => ({ id, name, meta: mastery }))
        .sort(byName),
    },
    {
      kind: 'expertise',
      max: rules.expertise - earlier.expertise,
      options: expertise.sort(byName),
    },
    {
      kind: 'invocation',
      max: rules.invocations - earlier.invocations,
      options:
        rules.invocations > earlier.invocations
          ? options('Eldritch Invocation', picks.invocation ?? [])
          : [],
    },
    {
      kind: 'metamagic',
      max: rules.metamagic - earlier.metamagic,
      options: rules.metamagic > earlier.metamagic ? options('Metamagic', []) : [],
    },
  ];
  return [
    ...groups.filter((group) => group.max > 0 && group.options.length > 0),
    ...spellGroups(input),
  ];
}

export interface LevelUpLabels {
  mastery: string;
  order: string;
  proficiencies: string;
  arcanum: string;
}

export interface LevelUpGains {
  features: FeatureItem[];
  skills: string[];
  expertise: string[];
  spells: KnownSpell[];
}

export function levelUpGains(
  input: LevelUpInput,
  groups: readonly LevelUpGroup[],
  source: string,
  labels: LevelUpLabels,
): LevelUpGains {
  const { data, localClass, after, before, picks, locale } = input;
  const chosen = (kind: LevelUpChoice) => {
    const group = groups.find((item) => item.kind === kind);
    const ids = [
      ...(group?.options.map((option) => option.id) ?? []),
      ...(group?.spells?.map((spell) => spell.id) ?? []),
    ];
    return (picks[kind] ?? []).filter((id) => ids.includes(id));
  };
  const itemNames = (ids: string[]) => ids.map((id) => data.items.get(id)!.name);
  const features: FeatureItem[] = [];
  const add = (feature: Omit<FeatureItem, 'id' | 'source'>) =>
    features.push({ id: uid(), source, ...feature });
  for (const id of chosen('order') as OrderId[])
    add({
      name: `${labels.order}: ${input.orderName(id)}`,
      notes: '',
      grants: structuredClone(ORDER_GRANTS[id]),
    });
  const tools = itemNames(chosen('tool'));
  if (tools.length)
    add({ name: labels.proficiencies, notes: tools.join(', '), grants: { tools } });
  const strikes = strikeOptions(
    input.cls,
    localClass,
    classChoices(input.cls, input.to).strike,
  );
  for (const id of chosen('strike')) {
    const option = strikes.find((item) => item.id === id)!;
    add({ name: option.name, notes: entriesToPlainText(option.entries, locale) });
  }
  const masteries = chosen('mastery');
  if (masteries.length)
    add({
      name: `${labels.mastery}: ${itemNames(masteries).join(', ')}`,
      notes: '',
      grants: { masteries },
    });
  for (const id of [...chosen('invocation'), ...chosen('metamagic')]) {
    const { local } = data.options.find((pair) => pair.id === id)!;
    add({
      name: local.name,
      notes: entriesToPlainText(local.entries, locale),
      optionalFeatureId: id,
    });
  }
  const spell = (id: string) => data.spells.find((entry) => entry.id === id)!;
  const preparedCount = (after?.limit ?? 0) - (before?.limit ?? 0);
  const own = input.character.spellcastingAbility;
  const ability: AbilityKey | undefined =
    own && after && after.ability !== own ? after.ability : undefined;
  const spells: KnownSpell[] = [
    ...chosen('cantrip').map((id) => ({ ...spellRow(spell(id)), prepared: true })),
    ...chosen('spell').map((id, index) => ({
      ...spellRow(spell(id)),
      prepared: index < preparedCount,
    })),
    ...chosen('school').map((id) => ({ ...spellRow(spell(id)), prepared: false })),
  ].map((row) => ({ ...row, source: localClass.name, ...(ability ? { ability } : {}) }));
  for (const id of chosen('arcanum'))
    spells.push({
      ...spellRow(spell(id)),
      prepared: true,
      source: labels.arcanum,
      extra: true,
      ...(ability ? { ability } : {}),
    });
  return {
    features,
    skills: chosen('skill'),
    expertise: chosen('expertise'),
    spells,
  };
}
