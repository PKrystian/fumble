import type { ClassEntry, ClassSubclass } from '@/data/compendium/types';
import type { CreatorData } from '@/features/creator/data';
import {
  castingProfile,
  englishName,
  onSpellList,
  savantSchool,
  THIRD_CASTERS,
  type CastingProfile,
} from '@/features/spellbook/casting';
import { sourceEdition } from '@/data/compendium/sources';
import {
  findSubclassPair,
  resolvePair,
  type EntryLists,
  type EntryPair,
} from './compendiumSync';
import { classLevel, type Character, type KnownSpell } from './model';
import { subclassGains, type GainStep, type SpellChoice } from './trainingRules';

export interface ChoiceRow {
  key: string;
  level: number;
  cls: EntryPair<ClassEntry>;
  subclass: EntryPair<ClassSubclass>;
}

const isChoice = (step: GainStep) =>
  Boolean(
    step.training ??
    step.options ??
    step.styles ??
    step.spellChoices ??
    step.expertiseChoice,
  );

function givesSpells(cls: ClassEntry, subclass: ClassSubclass, level: number): boolean {
  if (sourceEdition(cls.source) !== '2024' || level < 3) return false;
  const third = THIRD_CASTERS[englishName(cls)];
  return third
    ? englishName(subclass) === third
    : englishName(cls) === 'Wizard' && savantSchool(subclass) !== undefined;
}

export function choiceRows(
  character: Character,
  lists: EntryLists<ClassEntry>,
): ChoiceRow[] {
  const { className, subclass } = character;
  return [
    { key: 'primary', className, subclass, level: classLevel(character) },
    ...character.multiclass.map((row) => ({ ...row, key: row.id })),
  ].flatMap((row) => {
    const cls = resolvePair(lists, row.className);
    const pair = findSubclassPair(cls, row.subclass);
    if (!cls.english || !pair.english) return [];
    const reached = subclassGains(pair.english).some(
      (step) => (step.at ?? 1) <= row.level && isChoice(step),
    );
    return reached || givesSpells(cls.english, pair.english, row.level)
      ? [{ key: row.key, level: row.level, cls, subclass: pair }]
      : [];
  });
}

const fits = (choice: SpellChoice, { spellId, level }: KnownSpell) =>
  choice.ids
    ? choice.ids.includes(spellId ?? '')
    : !choice.levels || choice.levels.includes(level);

export function missingSteps(
  row: ChoiceRow,
  character: Character,
  data: CreatorData,
): GainStep[] {
  const names = [row.subclass.localized, row.subclass.english].flatMap((entry) =>
    entry ? [entry.name] : [],
  );
  const given = <T extends { source?: string }>(list: readonly T[]) =>
    list.filter((item) => item.source !== undefined && names.includes(item.source));
  const features = given(character.features);
  const steps = subclassGains(row.subclass.english).filter(
    (step) => (step.at ?? 1) <= row.level,
  );
  const fixed = new Set(steps.flatMap((step) => step.spells ?? []));
  const spells = given(character.spells).filter(
    (spell) => spell.extra && !fixed.has(spell.spellId ?? ''),
  );
  const options = new Map<string, number>();
  for (const { optionalFeatureId } of character.features) {
    const type = data.options.find(({ id }) => id === optionalFeatureId)?.en.featureType;
    if (type) options.set(type, (options.get(type) ?? 0) + 1);
  }
  let trained = features.reduce(
    (sum, { grants }) =>
      sum + (grants?.tools?.length ?? 0) + (grants?.weaponNames?.length ?? 0),
    0,
  );
  let styles = features.filter(
    ({ featId }) => data.feats.get(featId ?? '')?.en.category === 'Fighting Style',
  ).length;
  const left = (count: number, owned: number) => Math.max(0, count - owned);

  return steps.map((step) => {
    const next: GainStep = { ...step };
    delete next.saves;
    delete next.toolFallback;
    delete next.skillFallback;
    delete next.languageFallback;
    if (step.options)
      next.options = step.options.map(({ type, count }) => {
        const owned = options.get(type) ?? 0;
        options.set(type, left(owned, count));
        return { type, count: left(count, owned) };
      });
    if (step.training)
      next.training = step.training.map((choice) => {
        if (!choice.tools && !choice.items && !choice.weapons) return choice;
        const count = left(choice.count, trained);
        trained = left(trained, choice.count);
        return { ...choice, count };
      });
    if (step.spellChoices)
      next.spellChoices = step.spellChoices.map((choice) => {
        let count = choice.count;
        for (const spell of spells.filter((item) => fits(choice, item)))
          if (count > 0) {
            spells.splice(spells.indexOf(spell), 1);
            count -= 1;
          }
        return { ...choice, count };
      });
    if (step.styles && styles > 0) {
      styles -= 1;
      delete next.styles;
    }
    return next;
  });
}

export function missingSpells(
  row: ChoiceRow,
  character: Character,
  data: CreatorData,
  modifier: number,
): { before: CastingProfile; after: CastingProfile } | null {
  const cls = row.cls.english!;
  const subclass = row.subclass.english!;
  if (character.spellbookId || !givesSpells(cls, subclass, row.level)) return null;
  const after = castingProfile(cls, subclass, row.level, modifier, '2024')!;
  const names = [row.cls.localized?.name, cls.name];
  const entries = new Map(data.spells.map((spell) => [spell.id, spell]));
  const own = character.spells.filter(({ spellId, auto, extra, source }) => {
    const entry = entries.get(spellId ?? '');
    return (
      entry &&
      !auto &&
      !extra &&
      (!character.multiclass.length || names.includes(source)) &&
      onSpellList(entry, after, englishName(cls), englishName(subclass))
    );
  });
  const cantrips = own.filter((spell) => spell.level === 0).length;
  const levelled = own.length - cantrips;
  if (after.spellbookSize !== null) {
    const missing = after.spellbookSize + after.schoolSpells - levelled;
    return {
      before: {
        ...after,
        schoolSpells: Math.min(
          after.schoolSpells,
          Math.max(0, after.schoolSpells - missing),
        ),
      },
      after,
    };
  }
  return {
    before: {
      ...after,
      cantrips: Math.min(after.cantrips, cantrips),
      limit: Math.min(after.limit, levelled),
    },
    after,
  };
}
