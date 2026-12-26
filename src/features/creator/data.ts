import { loadLocalizedItems } from '@/data/compendium/overlay';
import { sourceEdition } from '@/data/compendium/sources';
import type {
  BackgroundEntry,
  ClassEntry,
  CompendiumEntryBase,
  FeatEntry,
  ItemEntry,
  LanguageEntry,
  OptionalFeatureEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type {
  BuilderBackground,
  BuilderClass,
  BuilderData,
  BuilderSpecies,
} from '@/data/transform/builder';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import { homebrewSpells, loadSpellbookCatalog } from '@/features/spellbook/catalog';
import {
  homebrewSubclassesFor,
  homebrewToItem,
  type HomebrewEntry,
  type HomebrewImportedEntry,
} from '@/features/homebrew/store';
import { editionSpells } from '@/features/spellbook/casting';
import { allowsEntry, type CampaignProfile } from '@/features/campaign/model';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { SKILLS } from '@/features/character/model';
import type { Locale } from '@/i18n/locales';
import { parseCustomItems, type CreatorDraft } from './model';
import {
  BACKGROUND_OPTION_B_GOLD,
  type BackgroundForm,
  type ClassForm,
  type SpeciesForm,
} from '@/features/homebrew/forms';

export interface Pair<T> {
  id: string;
  en: T;
  local: T;
}

export interface CreatorData {
  builder: BuilderData;
  classes: Pair<ClassEntry>[];
  backgrounds: Pair<BackgroundEntry>[];
  species: Pair<SpeciesEntry>[];
  originFeats: Pair<FeatEntry>[];
  feats: Map<string, Pair<FeatEntry>>;
  options: Pair<OptionalFeatureEntry>[];
  items: Map<string, ItemEntry>;
  spells: SpellEntry[];
  languages: Map<string, string>;
}

async function category<T extends CompendiumEntryBase>(id: string, locale: Locale) {
  const load = getCategory(id)!.load as () => Promise<T[]>;
  const [en, local] = await Promise.all([
    load(),
    locale === 'en' ? load() : loadLocalizedItems(id, load, locale),
  ]);
  return { en, local };
}

const CLASS_OPTIONS = ['Eldritch Invocation', 'Metamagic'];
const SUBCLASS_OPTIONS = ['Maneuver', 'Rune', 'AS', 'ED'];
const SKILL_CHOICE = /Skills: choose (\d+) from ([^-]+)/i;

export function campaignClassBuilder(cls: ClassEntry): BuilderClass {
  const match = SKILL_CHOICE.exec(cls.proficiencies);
  return {
    skills: match
      ? {
          count: Number(match[1]),
          from: match[2]!
            .split(',')
            .map((name) => name.trim().toLowerCase())
            .flatMap(
              (name) =>
                SKILLS.find((skill) => skill.name.toLowerCase() === name)?.id ?? [],
            ),
        }
      : null,
    spellcastingAbility: null,
    cantrips: null,
    prepared: null,
    equipment: [],
  };
}

const OWN_VERSIONS = new Set(['XPHB', 'LFL']);

function pairs<T extends CompendiumEntryBase>(
  en: T[],
  local: T[],
  keep: (entry: T) => boolean,
  collator: Intl.Collator,
): Pair<T>[] {
  const byId = new Map(local.map((entry) => [entry.id, entry]));
  return en
    .filter((entry) => (!entry.hidden || OWN_VERSIONS.has(entry.source)) && keep(entry))
    .map((entry) => ({ id: entry.id, en: entry, local: byId.get(entry.id)! }))
    .sort((a, b) => collator.compare(a.local.name, b.local.name));
}

export const loadCreatorData = cachedLoader(async (locale): Promise<CreatorData> => {
  const [builder, catalog, backgrounds, species, feats, items, languages, options] =
    await Promise.all([
      import('@/data/generated/builder.json').then(
        (module) => module.default as unknown as BuilderData,
      ),
      loadSpellbookCatalog(locale),
      category<BackgroundEntry>('backgrounds', locale),
      category<SpeciesEntry>('species', locale),
      category<FeatEntry>('feats', locale),
      category<ItemEntry>('items', locale),
      category<LanguageEntry>('languages', locale),
      category<OptionalFeatureEntry>('optionalfeatures', locale),
    ]);
  const collator = new Intl.Collator(locale);
  const campaign = Object.fromEntries(
    catalog.classes
      .filter(isFumbleHomebrew)
      .map((entry) => [entry.id, campaignClassBuilder(entry as unknown as ClassEntry)]),
  );
  const classes = { ...builder.classes, ...campaign };
  return {
    builder: { ...builder, classes },
    classes: pairs(
      catalog.classes,
      catalog.localizedClasses,
      (entry) => Boolean(classes[entry.id]),
      collator,
    ),
    backgrounds: pairs(
      backgrounds.en,
      backgrounds.local,
      (entry) => Boolean(builder.backgrounds[entry.id]),
      collator,
    ),
    species: pairs(species.en, species.local, () => true, collator),
    originFeats: pairs(
      feats.en,
      feats.local,
      (entry) => entry.category === 'Origin' && sourceEdition(entry.source) === '2024',
      collator,
    ),
    feats: (() => {
      const local = new Map(feats.local.map((entry) => [entry.id, entry]));
      return new Map(
        feats.en.map((entry) => [
          entry.id,
          { id: entry.id, en: entry, local: local.get(entry.id)! },
        ]),
      );
    })(),
    options: pairs(
      options.en,
      options.local,
      (entry) =>
        CLASS_OPTIONS.includes(entry.featureType)
          ? sourceEdition(entry.source) === '2024'
          : SUBCLASS_OPTIONS.includes(entry.featureType),
      collator,
    ),
    items: new Map(items.local.map((entry) => [entry.id, entry])),
    spells: editionSpells(catalog.spells, '2024'),
    languages: new Map(languages.local.map((entry) => [entry.id, entry.name])),
  };
});

export function campaignCreatorData(
  data: CreatorData,
  profile: CampaignProfile | null,
  draft: CreatorDraft,
): CreatorData {
  if (!profile) return data;
  const kept = new Set([
    draft.classId,
    draft.backgroundId,
    draft.speciesId,
    draft.originFeat,
    draft.custom?.feat ?? '',
    ...draft.spells,
    ...draft.cantrips,
  ]);
  const allowed = (entry: CompendiumEntryBase) =>
    kept.has(entry.id) || allowsEntry(entry, profile);
  const pairs = <T extends CompendiumEntryBase>(list: Pair<T>[]) =>
    list.filter((pair) => allowed(pair.en));
  return {
    ...data,
    classes: pairs(data.classes),
    backgrounds: pairs(data.backgrounds),
    species: pairs(data.species),
    originFeats: pairs(data.originFeats),
    spells: data.spells.filter(allowed),
  };
}

function homebrewPairs<T extends CompendiumEntryBase>(
  entries: HomebrewEntry[],
  category: string,
  locale: Locale,
): Array<Pair<T> & { form: HomebrewImportedEntry['form'] }> {
  return entries
    .filter(
      (entry): entry is HomebrewImportedEntry =>
        entry.kind === 'imported' && entry.category === category,
    )
    .map((entry) => ({
      id: entry.id,
      en: homebrewToItem(entry, 'en', entries),
      local: homebrewToItem(entry, locale, entries),
      form: entry.form,
    }))
    .filter((pair) => !pair.en._manual)
    .map((pair) => pair as unknown as Pair<T> & { form: HomebrewImportedEntry['form'] });
}

function speciesBuilder(form: SpeciesForm): BuilderSpecies {
  return {
    skills: form.skillChoices ? { count: form.skillChoices, from: null } : null,
    originFeat: form.originFeat,
    lineages: [],
    spells: [],
  };
}

function classBuilder(
  form: ClassForm,
  items: ReadonlyMap<string, ItemEntry>,
): BuilderClass {
  return {
    skills: form.skillCount
      ? {
          count: form.skillCount,
          from: form.skillOptions.length ? form.skillOptions : null,
        }
      : null,
    spellcastingAbility: form.casting === 'none' ? null : form.castingAbility,
    cantrips: null,
    prepared: null,
    equipment: [
      { key: 'A', items: parseCustomItems(form.equipment, items), gp: form.gold },
      { key: 'B', items: [], gp: form.goldB },
    ],
  };
}

function backgroundBuilder(
  form: BackgroundForm,
  items: ReadonlyMap<string, ItemEntry>,
): BuilderBackground {
  return {
    abilities: form.abilities,
    feat: form.feat,
    featLabel: '',
    skills: form.skills,
    equipment: [
      { key: 'A', items: parseCustomItems(form.equipment, items), gp: form.gold },
      { key: 'B', items: [], gp: BACKGROUND_OPTION_B_GOLD },
    ],
  };
}

export function withHomebrewCreatorData(
  data: CreatorData,
  entries: HomebrewEntry[],
  locale: Locale,
): CreatorData {
  const feats = homebrewPairs<FeatEntry>(entries, 'feats', locale).filter(
    (pair) => pair.en.category === 'Origin',
  );
  const species = homebrewPairs<SpeciesEntry>(entries, 'species', locale);
  const backgrounds = homebrewPairs<BackgroundEntry>(
    entries,
    'backgrounds',
    locale,
  ).flatMap((pair) =>
    pair.form?.kind === 'background' ? [{ ...pair, form: pair.form }] : [],
  );
  const withSubclasses = (cls: ClassEntry) => ({
    ...cls,
    subclasses: [...cls.subclasses, ...homebrewSubclassesFor(entries, cls)],
  });
  const classes = homebrewPairs<ClassEntry>(entries, 'classes', locale).flatMap((pair) =>
    pair.form?.kind === 'class'
      ? [
          {
            id: pair.id,
            en: withSubclasses(pair.en),
            local: withSubclasses(pair.local),
            form: pair.form,
          },
        ]
      : [],
  );
  const spells = homebrewSpells(entries, locale);
  if (
    !feats.length &&
    !species.length &&
    !backgrounds.length &&
    !classes.length &&
    !spells.length
  )
    return data;
  const collator = new Intl.Collator(locale);
  const sorted = <T extends CompendiumEntryBase>(list: Pair<T>[]) =>
    list.sort((a, b) => collator.compare(a.local.name, b.local.name));
  const strip = <T extends CompendiumEntryBase>({ id, en, local }: Pair<T>): Pair<T> => ({
    id,
    en,
    local,
  });
  return {
    ...data,
    builder: {
      ...data.builder,
      classes: {
        ...data.builder.classes,
        ...Object.fromEntries(
          classes.map((pair) => [pair.id, classBuilder(pair.form, data.items)]),
        ),
      },
      species: {
        ...data.builder.species,
        ...Object.fromEntries(
          species.flatMap((pair) =>
            pair.form?.kind === 'species' ? [[pair.id, speciesBuilder(pair.form)]] : [],
          ),
        ),
      },
      backgrounds: {
        ...data.builder.backgrounds,
        ...Object.fromEntries(
          backgrounds.map((pair) => [pair.id, backgroundBuilder(pair.form, data.items)]),
        ),
      },
    },
    classes: sorted([...data.classes, ...classes.map(strip)]),
    originFeats: sorted([...data.originFeats, ...feats.map(strip)]),
    feats: new Map([
      ...data.feats,
      ...feats.map((pair) => [pair.id, strip(pair)] as const),
    ]),
    species: sorted([...data.species, ...species.map(strip)]),
    backgrounds: sorted([...data.backgrounds, ...backgrounds.map(strip)]),
    spells: [...data.spells, ...spells],
  };
}
