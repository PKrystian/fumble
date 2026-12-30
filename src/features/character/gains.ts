import { sourceEdition } from '@/data/compendium/sources';
import type { Entry } from '@/data/compendium/entry';
import type { BuilderFeatGains } from '@/data/transform/builder';
import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import { canonicalSpellSchool } from '@/features/compendium/filterValues';
import { noteText } from '@/features/compendium/plainText';
import {
  choiceItems,
  hasProperty,
  isMelee,
  mundane,
  optionList,
  weaponCategory,
  WEAPON_SOURCE,
} from '@/features/creator/choices';
import type { CreatorData } from '@/features/creator/data';
import { FEAT_PROFICIENCIES } from '@/features/creator/choices';
import { onClassList } from '@/features/creator/grants';
import type { Locale } from '@/i18n/locales';
import { featRow, isRepeatable, spellRow } from './compendiumRows';
import { SKILLS, uid, type AbilityKey, type FeatureItem, type KnownSpell } from './model';
import { optionGains } from './optionGains';
import { TOOL_ITEMS } from './trainingRules';
import type {
  GainStep,
  OptionType,
  ProficiencyLabel,
  SpellChoice,
  TrainingChoice,
} from './trainingRules';

export const GAIN_KINDS = [
  'variant',
  'casting',
  'training',
  'skill',
  'tool',
  'language',
  'weapon',
  'expertise',
  'maneuver',
  'rune',
  'shot',
  'discipline',
  'metamagic',
  'invocation',
  'style',
  'feat',
  'cantrip',
  'spell',
  'save',
] as const;
export type GainKind = (typeof GAIN_KINDS)[number];
const TRAINING_KINDS: ReadonlySet<GainKind> = new Set([
  'skill',
  'tool',
  'language',
  'weapon',
]);
export type GainPicks = Partial<Record<string, string[]>>;

const OPTION_KINDS: Readonly<Record<OptionType, GainKind>> = {
  Maneuver: 'maneuver',
  Rune: 'rune',
  AS: 'shot',
  ED: 'discipline',
  Metamagic: 'metamagic',
  'Eldritch Invocation': 'invocation',
};

const CHOICE_LANGUAGES = [
  'common-sign-language',
  'draconic',
  'dwarvish',
  'elvish',
  'giant',
  'gnomish',
  'goblin',
  'halfling',
  'orc',
  'abyssal',
  'celestial',
  'deep-speech',
  'infernal',
  'primordial',
  'sylvan',
  'undercommon',
] as const;

export interface GainOption {
  id: string;
  name: string;
  entries?: Entry[];
}

export interface GainGroup {
  key: string;
  at?: number;
  kind: GainKind;
  title: string;
  max: number;
  options: GainOption[];
  spells?: SpellEntry[];
}

export interface GainSource {
  id: string;
  title: string;
  steps: readonly GainStep[];
  variants?: ReadonlyArray<{
    name: string;
    steps: readonly GainStep[];
    casting?: readonly AbilityKey[];
  }>;
  casting?: readonly AbilityKey[];
  level: number;
  synced?: boolean;
}

export interface GainContext {
  data: CreatorData;
  locale: Locale;
  skills: readonly string[];
  expertise: readonly string[];
  classSkills: readonly string[] | null;
  saves: readonly AbilityKey[];
  languages: string;
  tools: string;
  options: readonly string[];
  feats: readonly string[];
  spells: readonly string[];
  maxSpellLevel: number;
  visible: (id: string) => boolean;
  skillName: (id: string) => string;
  abilityName: (key: AbilityKey) => string;
  variantName: (name: string) => string;
  proficiencies: string;
}

export interface GainResult {
  groups: GainGroup[];
  features: FeatureItem[];
  skills: string[];
  expertise: string[];
  languages: string[];
  spells: KnownSpell[];
  complete: boolean;
}

export function featSource(
  gains: BuilderFeatGains | undefined,
  id: string,
  title: string,
  level: number,
  ability: AbilityKey | undefined,
  from = 0,
): GainSource | null {
  if (!gains) return null;
  const reached = (steps: readonly GainStep[] | undefined) =>
    (steps ?? []).filter((step) => {
      const at = step.at ?? 1;
      return at <= level && (from === 0 || at > from);
    });
  const steps = [...reached(gains.steps as GainStep[] | undefined)];
  if (gains.saveInherit && ability && from === 0) steps.push({ saves: [ability] });
  const variants =
    from === 0
      ? gains.variants?.map((variant) => ({
          ...variant,
          steps: reached(variant.steps as GainStep[]),
        }))
      : undefined;
  if (!steps.length && !variants) return null;
  const casting =
    gains.casting === 'inherit' ? (ability ? [ability] : []) : gains.casting;
  return {
    id,
    title,
    steps,
    level,
    ...(variants ? { variants } : {}),
    ...(casting?.length ? { casting } : {}),
  };
}

export function optionSource(
  option: { id: string; name: string },
  id: string,
  level: number,
): GainSource[] {
  const steps = optionGains(option.id);
  return steps.length ? [{ id, title: option.name, steps, level }] : [];
}

function originFeatSource(
  data: CreatorData,
  feat: FeatEntry,
  id: string,
  level: number,
): GainSource[] {
  const gains = data.builder.gains?.[feat.id];
  const source = featSource(gains, id, feat.name, level, undefined);
  if (source) return [source];
  const rule = FEAT_PROFICIENCIES[feat.id];
  return rule
    ? [
        {
          id,
          title: feat.name,
          steps: [
            {
              training: [
                {
                  count: rule.count,
                  tools: rule.kinds.filter((kind) => kind !== 'skill'),
                },
              ],
            },
          ],
          level,
        },
      ]
    : [];
}

function weaponChoice(
  item: ItemEntry,
  kind: NonNullable<TrainingChoice['weapons']>,
): boolean {
  if (item.source !== WEAPON_SOURCE || !mundane(item) || !weaponCategory(item))
    return false;
  const melee = isMelee(item);
  if (kind === 'any') return true;
  if (kind === 'oneHanded') return melee && !hasProperty(item, '2H');
  if (hasProperty(item, 'H') && item.id !== 'longbow') return false;
  return kind === 'kensei' || (kind === 'kenseiMelee') === melee;
}

const SPELL_ATTACK = /spell attack|atak\w* zakl\u0119ci/i;

function spellMatches(
  spell: SpellEntry,
  choice: SpellChoice,
  maxSpellLevel: number,
): boolean {
  if (choice.ids) return choice.ids.includes(spell.id);
  return (
    (choice.castable
      ? spell.level <= maxSpellLevel
      : !choice.levels || choice.levels.includes(spell.level)) &&
    (!choice.lists || choice.lists.some((list) => onClassList(spell, list))) &&
    (!choice.schools || choice.schools.includes(canonicalSpellSchool(spell.school))) &&
    (!choice.ritual || Boolean(spell.ritual)) &&
    (!choice.attack || SPELL_ATTACK.test(JSON.stringify(spell.entries)))
  );
}

function trainingKind(choice: TrainingChoice): GainKind {
  const kinds = [
    ...(choice.skills ? (['skill'] as const) : []),
    ...(choice.tools || choice.items ? (['tool'] as const) : []),
    ...(choice.weapons ? (['weapon'] as const) : []),
    ...(choice.languages ? (['language'] as const) : []),
  ];
  return kinds.length === 1 ? kinds[0]! : 'training';
}

function splitNames(text: string): Set<string> {
  return new Set(
    text
      .split(/[,;\n]/)
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function resolveGains(
  sources: readonly GainSource[],
  picks: GainPicks,
  context: GainContext,
): GainResult {
  const { data, locale } = context;
  const collator = new Intl.Collator(locale);
  const byName = (a: { name: string }, b: { name: string }) =>
    collator.compare(a.name, b.name);
  const items = [...data.items.values()];
  const toolName = (key: ProficiencyLabel) =>
    (data.items.get(TOOL_ITEMS[key] ?? '')?.name ?? key).toLowerCase();
  const groups: GainGroup[] = [];
  const features: FeatureItem[] = [];
  const spells: KnownSpell[] = [];
  const languages: string[] = [];
  const known = {
    skills: new Set(context.skills),
    expertise: new Set(context.expertise),
    saves: new Set(context.saves),
    languages: splitNames(context.languages),
    tools: splitNames(context.tools),
    options: new Set(context.options),
    feats: new Set(context.feats),
    spells: new Set(context.spells),
  };
  const skills: string[] = [];
  const expertise: string[] = [];
  let complete = true;

  const addSkill = (id: string, expert = false) => {
    if (!known.skills.has(id)) skills.push(id);
    known.skills.add(id);
    if (expert && !known.expertise.has(id)) {
      known.expertise.add(id);
      expertise.push(id);
    }
  };
  const addLanguage = (id: string) => {
    const name = data.languages.get(id) ?? id;
    if (known.languages.has(name.toLowerCase())) return false;
    known.languages.add(name.toLowerCase());
    languages.push(name);
    return true;
  };
  const ask = (group: GainGroup): string[] => {
    const list = group.spells ?? group.options;
    const max = Math.min(group.max, list.length);
    if (!max) return [];
    const ids = new Set(list.map((entry) => entry.id));
    const chosen = (picks[group.key] ?? []).filter((id) => ids.has(id)).slice(0, max);
    groups.push({ ...group, max });
    if (chosen.length < max) complete = false;
    return chosen;
  };

  const queue = [...sources];
  for (const source of queue) {
    let index = 0;
    let at: number | undefined;
    const group = (
      kind: GainKind,
      max: number,
      options: GainOption[],
      list?: SpellEntry[],
    ) =>
      ask({
        key: `${source.id}:${index++}:${TRAINING_KINDS.has(kind) ? 'training' : kind}`,
        kind,
        title: source.title,
        max,
        options,
        ...(at === undefined ? {} : { at }),
        ...(list ? { spells: list } : {}),
      });
    const row = (grants: NonNullable<FeatureItem['grants']>, names: string[]) =>
      features.push({
        id: uid(),
        name: context.proficiencies,
        source: source.title,
        notes: names.join(', '),
        grants,
      });
    const spellNames = (ids: readonly string[]) =>
      ids
        .flatMap((id) => data.spells.find((spell) => spell.id === id)?.name ?? [])
        .join(', ');
    const listName = (name: string) =>
      data.classes.find(({ en }) => (en.englishName ?? en.name) === name)?.local.name ??
      name;
    const variantOption = (
      variant: NonNullable<GainSource['variants']>[number],
      at: number,
    ): GainOption => {
      const fixed = variant.steps.flatMap((step) => step.spells ?? []);
      const lists = variant.steps.flatMap((step) =>
        (step.spellChoices ?? []).flatMap((choice) => choice.lists ?? []),
      );
      const numbered = /^(.+) \d+$/.exec(variant.name)?.[1];
      const name =
        fixed.length && !variant.steps.some((step) => step.spellChoices)
          ? spellNames(fixed)
          : numbered
            ? `${numbered}: ${spellNames(fixed)}`
            : lists.length && (!variant.name || variant.name.startsWith(lists[0]!))
              ? [...new Set(lists)].map(listName).join(', ')
              : context.variantName(variant.name);
      return { id: String(at), name };
    };

    const training = (choice: TrainingChoice) => {
      const pool =
        choice.skills === 'any' || (choice.skills === 'class' && !context.classSkills)
          ? SKILLS.map((skill) => skill.id)
          : choice.skills === 'class'
            ? context.classSkills!
            : (choice.skills ?? []);
      const free = (name: string) => !known.tools.has(name.toLowerCase());
      const tools = [
        ...(choice.tools ?? []).flatMap((kind) => choiceItems(kind, items)),
        ...items.filter((item) => choice.items?.includes(item.id)),
      ].filter((item) => free(item.name));
      const weapons = choice.weapons
        ? items.filter((item) => weaponChoice(item, choice.weapons!) && free(item.name))
        : [];
      const chosen = group(trainingKind(choice), choice.count, [
        ...pool
          .filter((id) => !known.skills.has(id))
          .map((id) => ({ id: `skill:${id}`, name: context.skillName(id) }))
          .sort(byName),
        ...tools.map(({ id, name }) => ({ id: `tool:${id}`, name })).sort(byName),
        ...weapons.map(({ id, name }) => ({ id: `weapon:${id}`, name })).sort(byName),
        ...(choice.languages
          ? CHOICE_LANGUAGES.map((id) => ({
              id: `language:${id}`,
              name: data.languages.get(id) ?? id,
            }))
              .filter(({ name }) => !known.languages.has(name.toLowerCase()))
              .sort(byName)
          : []),
      ]);
      const of = (kind: string) =>
        chosen.flatMap((id) =>
          id.startsWith(`${kind}:`) ? [id.slice(kind.length + 1)] : [],
        );
      for (const id of of('skill')) addSkill(id, choice.expertise);
      for (const id of of('language')) addLanguage(id);
      const names = (kind: string) => of(kind).map((id) => data.items.get(id)!.name);
      const toolNames = names('tool');
      const weaponNames = names('weapon');
      for (const name of [...toolNames, ...weaponNames])
        known.tools.add(name.toLowerCase());
      if (toolNames.length || weaponNames.length)
        row(
          {
            ...(toolNames.length ? { tools: toolNames } : {}),
            ...(weaponNames.length ? { weaponNames } : {}),
          },
          [...toolNames, ...weaponNames],
        );
    };

    const option = (type: OptionType, count: number) => {
      const kind = OPTION_KINDS[type];
      const classic = type === 'Metamagic' || type === 'Eldritch Invocation';
      const allowed = classic
        ? new Set(
            optionList(
              data.options.map((pair) => pair.en),
              type,
              1,
              data.builder,
              [...known.options],
            ).map((entry) => entry.id),
          )
        : null;
      const chosen = group(
        kind,
        count,
        data.options
          .filter(
            ({ id, en }) =>
              en.featureType === type &&
              !known.options.has(id) &&
              (allowed
                ? allowed.has(id)
                : (data.builder.options?.[id]?.level ?? 1) <= source.level),
          )
          .map(({ id, local }) => ({
            id,
            name: local.name,
            entries: local.entries,
          })),
      );
      for (const id of chosen) {
        known.options.add(id);
        const { local } = data.options.find((pair) => pair.id === id)!;
        features.push({
          id: uid(),
          name: local.name,
          source: source.title,
          notes: noteText(local.entries, locale),
          optionalFeatureId: id,
        });
        queue.push(
          ...optionSource({ id, name: local.name }, `${source.id}-${id}`, source.level),
        );
      }
    };

    const originFeat = () => {
      const chosen = group(
        'feat',
        1,
        [...data.feats.values()]
          .filter(
            ({ id, en }) =>
              en.category === 'Origin' &&
              sourceEdition(en.source) === '2024' &&
              context.visible(id) &&
              (!known.feats.has(id) || isRepeatable(en)),
          )
          .map(({ id, local }) => ({ id, name: local.name }))
          .sort(byName),
      );
      for (const id of chosen) {
        known.feats.add(id);
        const feat = data.feats.get(id)!.local;
        features.push(featRow(feat, source.title));
        queue.push(...originFeatSource(data, feat, `${source.id}-${id}`, source.level));
      }
    };

    const learn = (ids: readonly string[], casting: readonly AbilityKey[]) => {
      const ability = casting.length === 1 ? casting[0] : undefined;
      for (const id of ids) {
        const entry = data.spells.find((spell) => spell.id === id);
        if (!entry || known.spells.has(id)) continue;
        known.spells.add(id);
        spells.push({
          ...spellRow(entry),
          prepared: true,
          extra: true,
          source: source.title,
          ...(ability ? { ability } : {}),
        });
      }
    };

    const apply = (step: GainStep, casting: readonly AbilityKey[]) => {
      at = step.at;
      const owned = (step.tools ?? []).filter((key) => known.tools.has(toolName(key)));
      for (const key of step.tools ?? []) known.tools.add(toolName(key));
      if (step.toolFallback && owned.length)
        training({ count: owned.length, tools: ['toolArtisan'] });
      for (const id of step.skills ?? []) {
        if (known.skills.has(id) && step.skillFallback)
          training({ count: 1, skills: step.skillFallback });
        addSkill(id, step.expertise?.includes(id));
      }
      for (const id of step.languages ?? [])
        if (!addLanguage(id) && step.languageFallback)
          training({ count: 1, languages: true });
      for (const key of step.saves ?? []) {
        const spare = (step.saveFallback ?? []).filter((item) => !known.saves.has(item));
        const taken = known.saves.has(key);
        const saves = taken
          ? (group(
              'save',
              1,
              spare.map((item) => ({ id: item, name: context.abilityName(item) })),
            ) as AbilityKey[])
          : [key];
        const added = saves.filter((item) => !known.saves.has(item));
        for (const item of added) known.saves.add(item);
        if (added.length && (taken || !source.synced))
          row({ saves: added }, added.map(context.abilityName));
      }
      for (const choice of step.training ?? []) training(choice);
      for (const { type, count } of step.options ?? []) option(type as OptionType, count);
      if (step.styles) {
        const styles = [...data.feats.values()].filter(
          (pair) =>
            pair.en.category === 'Fighting Style' &&
            !known.feats.has(pair.id) &&
            (step.styles === 'any' || step.styles!.includes(pair.id)),
        );
        const chosen = group(
          'style',
          1,
          styles.map(({ id, local }) => ({ id, name: local.name })).sort(byName),
        );
        for (const id of chosen) {
          known.feats.add(id);
          features.push(featRow(data.feats.get(id)!.local as FeatEntry, source.title));
        }
      }
      if (step.originFeat) originFeat();
      learn(step.spells ?? [], casting);
      for (const choice of step.spellChoices ?? []) {
        const list = data.spells
          .filter(
            (spell) =>
              spellMatches(spell, choice, context.maxSpellLevel) &&
              !known.spells.has(spell.id) &&
              context.visible(spell.id),
          )
          .sort((a, b) => a.level - b.level || byName(a, b));
        const cantrips = list.every((spell) => spell.level === 0);
        learn(group(cantrips ? 'cantrip' : 'spell', choice.count, [], list), casting);
      }
      if (step.expertiseChoice) {
        const chosen = group(
          'expertise',
          step.expertiseChoice,
          SKILLS.filter(({ id }) => known.skills.has(id) && !known.expertise.has(id))
            .map(({ id }) => ({ id, name: context.skillName(id) }))
            .sort(byName),
        );
        for (const id of chosen) addSkill(id, true);
      }
    };

    let casting: readonly AbilityKey[] = source.casting ?? [];
    const teaches = (steps: readonly GainStep[]) =>
      steps.some((step) => step.spells?.length || step.spellChoices?.length);
    if (
      casting.length > 1 &&
      (teaches(source.steps) || source.variants?.some(({ steps }) => teaches(steps)))
    ) {
      const chosen = group(
        'casting',
        1,
        casting.map((key) => ({ id: key, name: context.abilityName(key) })),
      );
      casting = chosen as AbilityKey[];
    }
    for (const step of source.steps) apply(step, casting);
    if (source.variants) {
      const [chosen] = group('variant', 1, source.variants.map(variantOption));
      const variant = chosen === undefined ? undefined : source.variants[Number(chosen)];
      for (const step of variant?.steps ?? []) apply(step, variant!.casting ?? casting);
    }
  }
  return { groups, features, skills, expertise, languages, spells, complete };
}
