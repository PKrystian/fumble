import { loadLocalizedItems } from '@/data/compendium/overlay';
import { sourceEdition } from '@/data/compendium/sources';
import type {
  BackgroundEntry,
  ClassEntry,
  CompendiumEntryBase,
  FeatEntry,
  ItemEntry,
  LanguageEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type { BuilderData } from '@/data/transform/builder';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import { loadSpellbookCatalog } from '@/features/spellbook/catalog';
import { editionSpells } from '@/features/spellbook/casting';
import { allowsEntry, type CampaignProfile } from '@/features/campaign/model';
import type { Locale } from '@/i18n/locales';
import type { CreatorDraft } from './model';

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

function pairs<T extends CompendiumEntryBase>(
  en: T[],
  local: T[],
  keep: (entry: T) => boolean,
  collator: Intl.Collator,
): Pair<T>[] {
  const byId = new Map(local.map((entry) => [entry.id, entry]));
  return en
    .filter((entry) => (!entry.hidden || entry.source === 'XPHB') && keep(entry))
    .map((entry) => ({ id: entry.id, en: entry, local: byId.get(entry.id)! }))
    .sort((a, b) => collator.compare(a.local.name, b.local.name));
}

export const loadCreatorData = cachedLoader(async (locale): Promise<CreatorData> => {
  const [builder, catalog, backgrounds, species, feats, items, languages] =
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
    ]);
  const collator = new Intl.Collator(locale);
  return {
    builder,
    classes: pairs(
      catalog.classes,
      catalog.localizedClasses,
      (entry) => Boolean(builder.classes[entry.id]),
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
