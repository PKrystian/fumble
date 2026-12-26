import { subclassKey } from '@/features/character/compendiumSync';
import { canonicalSpellSchool } from '@/features/compendium/filterValues';
import { ABILITY_KEYS, SKILLS, type AbilityKey } from '@/features/character/model';
import { castingProfile, onSpellList, savantSchool } from '@/features/spellbook/casting';
import { rollNames, type NameSet } from '@/features/generators/names';
import { CORE_SOURCE, coreSubclasses, isCoreSource } from './coreOptions';
import type { CreatorData, Pair } from './data';
import {
  classOrders,
  FEAT_SLOTS,
  featChoice,
  featSpellOptions,
  fixedList,
} from './grants';
import {
  abilitiesIn,
  bookSpellCount,
  classCantrips,
  equipmentChoiceSlots,
  featIds,
  finalScores,
  languageRules,
  normalSpellLevel,
  proficientSkills,
  speciesTools,
  emptyDraft,
  englishName,
  preparedLimit,
  SIZES,
  speciesSizes,
  STANDARD_LANGUAGES,
  suggestedArray,
  type CreatorDraft,
} from './model';
import { repeatableFeat, resolve } from './resolve';
import type { ClassEntry } from '@/data/compendium/types';
import type { BuilderEquipment, EquipmentChoice } from '@/data/transform/builder';
import {
  ASI_FEAT,
  choiceItems,
  classChoices,
  FEAT_PROFICIENCIES,
  featCastingChoice,
  featProficiencyOptions,
  grantAbilities,
  masteryWeapons,
  optionList,
  SPELL_ABILITIES,
  SPELL_SOURCES,
  speciesGrant,
  speciesSpellOptions,
  strikeOptions,
  type SpellSource,
} from './choices';

export type Rng = () => number;

export interface RandomOptions {
  rng: Rng;
  level: number;
  visible: (id: string) => boolean;
  classId?: string;
}

function pick<T>(list: readonly T[], rng: Rng): T | undefined {
  return list[Math.floor(rng() * list.length)];
}

function sample<T>(list: readonly T[], count: number, rng: Rng): T[] {
  const pool = [...list];
  const chosen: T[] = [];
  while (chosen.length < count && pool.length)
    chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return chosen;
}

function skillsFrom(from: string[] | null, taken: readonly string[]): string[] {
  return SKILLS.map((skill) => skill.id).filter(
    (id) => (!from || from.includes(id)) && !taken.includes(id),
  );
}

function kits(options: readonly BuilderEquipment[]): readonly BuilderEquipment[] {
  const packed = options.filter((option) => option.items.length > 0);
  return packed.length ? packed : options;
}

function coreOnly(
  data: CreatorData,
  classSource: string,
  visible: RandomOptions['visible'],
): RandomOptions['visible'] {
  const hidden = new Set(
    [...data.spells, ...data.options.map((pair) => pair.en)]
      .filter(({ source }) => !isCoreSource(source) && source !== classSource)
      .map((entry) => entry.id),
  );
  return (id) => visible(id) && !hidden.has(id);
}

function bestAbility(
  abilities: readonly AbilityKey[],
  scores: Record<AbilityKey, number | null>,
): AbilityKey {
  return [...abilities].sort((a, b) => Number(scores[b]) - Number(scores[a]))[0]!;
}

export function randomDraft(data: CreatorData, request: RandomOptions): CreatorDraft {
  const { rng, level } = request;
  const draft: CreatorDraft = { ...emptyDraft(), level, step: 'details' };
  const cls =
    data.classes.find((pair) => pair.id === request.classId) ??
    pick(
      data.classes.filter(
        (pair) => data.builder.classes[pair.id] && request.visible(pair.id),
      ),
      rng,
    );
  const core = <T extends { source: string }>(pairs: Pair<T>[]) => {
    const own = pairs.filter((pair) => pair.en.source === CORE_SOURCE);
    return own.length ? own : pairs;
  };
  const background = pick(
    core(data.backgrounds.filter((pair) => data.builder.backgrounds[pair.id])),
    rng,
  );
  const species = pick(core(data.species), rng);
  if (!cls || !background || !species) return draft;
  const options = {
    ...request,
    visible: coreOnly(data, cls.en.source, request.visible),
  };
  const builderClass = data.builder.classes[cls.id]!;
  const builderBackground = data.builder.backgrounds[background.id]!;
  const builderSpecies = data.builder.species[species.id];

  draft.classId = cls.id;
  const subclass =
    level >= 3 ? pick(coreSubclasses(cls.en.subclasses, cls.en.source), rng) : undefined;
  if (subclass) draft.subclass = subclassKey(subclass);

  draft.backgroundId = background.id;
  const castingAbility = castingProfile(cls.en, subclass, level, 0, '2024')?.ability;
  const priorities: AbilityKey[] = [
    ...abilitiesIn(cls.en.primaryAbility),
    ...(castingAbility ? [castingAbility] : []),
    'con',
    ...ABILITY_KEYS,
  ];
  const [plus2, plus1] = [...new Set(priorities)].filter((ability) =>
    builderBackground.abilities.includes(ability),
  );
  draft.plus2 = plus2!;
  draft.plus1 = plus1!;
  draft.backgroundEquipment = pick(kits(builderBackground.equipment), rng)?.key ?? '';

  draft.speciesId = species.id;
  const own = speciesSizes(species.en.size);
  const sizes = own.length
    ? own
    : SIZES.filter((size) => builderSpecies?.sizes?.includes(size));
  draft.size = sizes.length > 1 ? pick(sizes, rng)! : null;
  draft.lineage = pick(builderSpecies?.lineages ?? [], rng)?.name ?? '';
  const fromBackground = builderBackground.skills;
  if (builderSpecies?.skills)
    draft.speciesSkills = sample(
      skillsFrom(builderSpecies.skills.from, fromBackground),
      builderSpecies.skills.count,
      rng,
    );
  if (builderSpecies?.originFeat)
    draft.originFeat =
      pick(
        data.originFeats.filter(
          (pair) => pair.id !== builderBackground.feat || repeatableFeat(pair),
        ),
        rng,
      )?.id ?? '';

  draft.arrayAssign = suggestedArray(cls.en, castingAbility);
  if (builderClass.skills)
    draft.classSkills = sample(
      skillsFrom(builderClass.skills.from, [...fromBackground, ...draft.speciesSkills]),
      builderClass.skills.count,
      rng,
    );
  draft.classEquipment = pick(kits(builderClass.equipment), rng)?.key ?? '';
  const tools = builderClass.tools;
  if (tools)
    draft.classTools = sample(
      tools.kinds.flatMap((kind) => choiceItems(kind, [...data.items.values()])),
      tools.count,
      rng,
    ).map((item) => item.id);

  const orders = classOrders(cls.en);
  if (orders.length) draft.order = pick(orders, rng)!;

  fillChoices(data, draft, options, priorities, cls.en);

  const { profile, subclass: chosen, ...resolved } = resolve(data, draft);
  const taken = new Set([
    ...resolved.speciesSpells,
    ...resolved.classSpells,
    ...FEAT_SLOTS.flatMap((slot) => resolved.feats[slot]?.fixed ?? []),
  ]);
  const feats = featIds(draft, resolved);
  for (const slot of FEAT_SLOTS) {
    const choice = featChoice(feats[slot]);
    if (!choice) continue;
    const fixed =
      slot === 'background'
        ? fixedList(choice, resolved.builderBackground?.featLabel)
        : null;
    const used = draft.featSpells?.background?.list;
    const list =
      fixed ??
      pick(
        choice.lists.filter(
          (name) => !(feats.background === feats.origin && name === used),
        ),
        rng,
      )!;
    const spellIds = (level: 0 | 1) =>
      featSpellOptions(data.spells, list, level)
        .filter((spell) => options.visible(spell.id) && !taken.has(spell.id))
        .map((spell) => spell.id);
    const chosenPick = {
      list,
      cantrips: sample(spellIds(0), choice.cantrips, rng),
      spells: sample(spellIds(1), choice.spells, rng),
    };
    for (const id of [...chosenPick.cantrips, ...chosenPick.spells]) taken.add(id);
    draft.featSpells = { ...draft.featSpells, [slot]: chosenPick };
  }

  if (profile) {
    const list = data.spells.filter(
      (spell) =>
        options.visible(spell.id) &&
        !taken.has(spell.id) &&
        spell.level <= profile.maxSpellLevel &&
        onSpellList(
          spell,
          profile.listClass,
          englishName(cls.en),
          chosen && englishName(chosen),
          profile.spellList,
        ),
    );
    draft.cantrips = sample(
      list.filter((spell) => spell.level === 0).map((spell) => spell.id),
      classCantrips(profile, draft),
      rng,
    );
    draft.spells = sample(
      list
        .filter((spell) => spell.level > 0 && spell.level <= normalSpellLevel(profile))
        .map((spell) => spell.id),
      preparedLimit(profile),
      rng,
    );
    draft.arcana = classChoices(cls.en, level).arcana.map(
      (arcanum) =>
        pick(
          list.filter((spell) => spell.level === arcanum),
          rng,
        )?.id ?? '',
    );
    draft.bookSpells = sample(
      list
        .filter((spell) => spell.level > 0 && !draft.spells.includes(spell.id))
        .map((spell) => spell.id),
      bookSpellCount(profile),
      rng,
    );
    const school = savantSchool(chosen);
    const owned = new Set([...draft.spells, ...draft.bookSpells]);
    draft.schoolSpells = sample(
      list
        .filter(
          (spell) =>
            spell.level > 0 &&
            canonicalSpellSchool(spell.school) === school &&
            !owned.has(spell.id),
        )
        .map((spell) => spell.id),
      profile.schoolSpells,
      rng,
    );
  }
  fillGains(data, draft, options);
  return draft;
}

const MAX_GAIN_ROUNDS = 60;

function fillGains(data: CreatorData, draft: CreatorDraft, options: RandomOptions): void {
  for (let round = 0; round < MAX_GAIN_ROUNDS; round += 1) {
    const { gains } = resolve(data, draft, {
      skillName: (id) => id,
      abilityName: (key) => key,
      variantName: (name) => name,
      proficiencies: '',
      locale: 'en',
      visible: options.visible,
    });
    const open = gains.groups.find((group) => !draft.gainPicks?.[group.key]);
    if (!open) return;
    draft.gainPicks = {
      ...draft.gainPicks,
      [open.key]: sample(
        (open.spells ?? open.options).map((entry) => entry.id),
        open.max,
        options.rng,
      ),
    };
  }
}

function fillChoices(
  data: CreatorData,
  draft: CreatorDraft,
  options: RandomOptions,
  priorities: AbilityKey[],
  cls: ClassEntry,
): void {
  const { rng } = options;
  const items = [...data.items.values()];
  const itemPick = (choice: EquipmentChoice) => pick(choiceItems(choice, items), rng)?.id;
  let state = resolve(data, draft);
  const grant = speciesGrant(state.builderSpecies, draft.lineage);
  if (grant?.spellChoice)
    draft.speciesSpells = sample(
      speciesSpellOptions(data.spells, grant)
        .filter((spell) => options.visible(spell.id))
        .map((spell) => spell.id),
      grant.spellChoice.count,
      rng,
    );
  const abilities = grantAbilities(grant);
  const speciesAbilities = abilities.length > 1 ? abilities : [];
  const spellAbilities: CreatorDraft['spellAbilities'] = {};
  const toolPicks: CreatorDraft['toolPicks'] = {};
  const speciesTool = speciesTools(state);
  if (speciesTool) toolPicks.species = itemPick(speciesTool) ?? '';
  const backgroundTool = state.builderBackground?.tool;
  if (backgroundTool) toolPicks.background = itemPick(backgroundTool) ?? '';
  draft.toolPicks = toolPicks;
  const categories = state.builderBackground?.featCategories ?? [];
  if (categories.length)
    draft.extraFeat =
      pick(
        [...data.feats.values()].filter((pair) =>
          categories.some((category) => category === pair.en.category),
        ),
        rng,
      )?.id ?? '';

  const rules = classChoices(state.cls, draft.level);
  draft.masteries = sample(
    masteryWeapons(cls, items).map((item) => item.id),
    rules.masteries,
    rng,
  );
  if (rules.styles.length)
    draft.fightingStyle =
      pick(
        [...data.feats.values()].filter((pair) =>
          rules.styles.some((style) => style === pair.en.category),
        ),
        rng,
      )?.id ?? '';
  draft.improvements = [];
  for (const level of rules.improvements) {
    const scores = finalScores(draft, state.bonusAbilities);
    const full = (key: AbilityKey) => Number(Number(scores[key]) > 18);
    const first = [...priorities].sort((a, b) => full(a) - full(b))[0]!;
    draft.improvements.push({
      level,
      feat: ASI_FEAT,
      abilities: [first, first],
      max: 20,
    });
  }
  const invocations: string[] = [];
  const optionEntries = data.options.map((pair) => pair.en);
  while (invocations.length < rules.invocations) {
    const next = pick(
      optionList(
        optionEntries,
        'Eldritch Invocation',
        draft.level,
        data.builder,
        invocations,
      )
        .map((entry) => entry.id)
        .filter((id) => !invocations.includes(id) && options.visible(id)),
      rng,
    );
    if (!next) break;
    invocations.push(next);
  }
  draft.invocations = invocations;
  if (rules.skills)
    draft.bonusSkills = sample(
      skillsFrom(
        state.builderClass?.skills?.from ?? null,
        proficientSkills(draft, state),
      ),
      rules.skills,
      rng,
    );
  if (rules.strike)
    draft.strike = pick(strikeOptions(cls, undefined, rules.strike), rng)?.id ?? '';
  draft.metamagic = sample(
    optionList(optionEntries, 'Metamagic', draft.level, data.builder, []).map(
      (entry) => entry.id,
    ),
    rules.metamagic,
    rng,
  );

  state = resolve(data, draft);
  const scores = finalScores(draft, state.bonusAbilities);
  if (speciesAbilities.length)
    spellAbilities.species = bestAbility(speciesAbilities, scores);
  const ids = featIds(draft, state);
  const known = new Set(proficientSkills(draft, state));
  const featPicks: CreatorDraft['featPicks'] = {};
  for (const slot of FEAT_SLOTS) {
    const id = ids[slot];
    if (!id) continue;
    const rule = FEAT_PROFICIENCIES[id];
    if (rule) {
      const picked = sample(
        featProficiencyOptions(rule, items)
          .map((option) => option.id)
          .filter((option) => !known.has(option)),
        rule.count,
        rng,
      );
      for (const option of picked) known.add(option);
      featPicks[slot] = picked;
    }
    if (
      (SPELL_SOURCES as readonly string[]).includes(slot) &&
      featCastingChoice(state.featPairs[slot]?.en)
    )
      spellAbilities[slot as SpellSource] = bestAbility(SPELL_ABILITIES, scores);
  }
  draft.featPicks = featPicks;
  draft.spellAbilities = spellAbilities;
  const skillIds = new Set(SKILLS.map((skill) => skill.id));
  draft.expertise = sample(
    [...known].filter(
      (id) =>
        skillIds.has(id) && (!rules.expertiseFrom || rules.expertiseFrom.includes(id)),
    ),
    rules.expertise,
    rng,
  );
  draft.equipmentPicks = Object.fromEntries(
    equipmentChoiceSlots(draft, state).map((slot) => [
      slot.key,
      itemPick(slot.choice) ?? '',
    ]),
  );
  const languages = languageRules(draft, state);
  draft.languages = sample(
    STANDARD_LANGUAGES.filter((id) => !languages.granted.includes(id)),
    languages.picks,
    rng,
  );
}

export function randomName(sets: NameSet[], species: string, rng: Rng): string {
  const key = species.toLowerCase().split(/[^a-z-]/)[0];
  const set =
    sets.find((entry) => entry.id.startsWith(`name-${key}-`)) ?? pick(sets, rng);
  const table =
    set &&
    pick(
      set.tables.filter((_, index) => index !== set.surname),
      rng,
    );
  if (!set || !table) return '';
  return rollNames(table, set.tables[set.surname] ?? null, 1, rng)[0]!;
}
