import type { Entry } from '@/data/compendium/entry';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { sourceEdition } from '@/data/compendium/sources';
import type { Locale } from '@/i18n/locales';
import { loadReferenceItems, type OptionReference } from './referenceHint';

export interface OptionQuery {
  category: 'optionalfeatures' | 'feats';
  type: string;
  source?: string;
}

const OPTION_TYPES: Readonly<Record<string, string>> = {
  'optionalfeatures/ei': 'Eldritch Invocation',
  'optionalfeatures/ai': 'Artificer Infusion',
  'feats/fs': 'Fighting Style',
};

const FILTER_TAG = /\{@filter [^{}|]*\|(optionalfeatures|feats)\|([^{}"]*)\}/g;
const REFERENCE = /"(?:optionalfeature|feat)":"([^"|]+)/g;

function queriesIn(entries: Entry[]): OptionQuery[] {
  return [...JSON.stringify(entries).matchAll(FILTER_TAG)].flatMap((match) => {
    const category = match[1] as OptionQuery['category'];
    const params = new Map(
      match[2]!.split('|').map((part) => {
        const [key, value = ''] = part.split('=');
        return [key!.trim().toLowerCase(), value.trim()] as const;
      }),
    );
    const code = params.get(category === 'feats' ? 'category' : 'feature type');
    const type = OPTION_TYPES[`${category}/${code?.toLowerCase()}`];
    const source = params.get('source');
    return type ? [{ category, type, ...(source ? { source } : {}) }] : [];
  });
}

export function linkedOptions(
  features: readonly { entries: Entry[] }[],
): (OptionQuery | undefined)[] {
  const seen = new Set<string>();
  return features.map((feature) => {
    const query = queriesIn(feature.entries).find(({ type }) => !seen.has(type));
    if (query) seen.add(query.type);
    return query;
  });
}

export function listedOptions(features: readonly { entries: Entry[] }[]): Set<string> {
  return new Set(
    [...JSON.stringify(features).matchAll(REFERENCE)].map((match) => match[1]!),
  );
}

function englishField(item: CompendiumEntryBase, field: string): unknown {
  return (item._filterData ?? (item as unknown as Record<string, unknown>))[field];
}

export async function loadLinkedOptions(
  query: OptionQuery,
  classSource: string,
  listed: ReadonlySet<string>,
  locale: Locale,
): Promise<OptionReference[]> {
  const field = query.category === 'feats' ? 'category' : 'featureType';
  const options = (await loadReferenceItems(query.category, locale))
    .filter(
      (item) =>
        englishField(item, field) === query.type &&
        (query.source
          ? item.source === query.source
          : sourceEdition(item.source) === sourceEdition(classSource)),
    )
    .map((item) => ({
      category: query.category,
      name: item.englishName ?? item.name,
      source: item.source,
    }));
  return options.some(({ name }) => listed.has(name))
    ? []
    : options.sort((a, b) => a.name.localeCompare(b.name));
}
