import { useEffect, useState } from 'react';
import type { Entry } from '@/data/compendium/entry';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { OriginalName } from '@/features/ui/OriginalName';
import type { Locale } from '@/i18n/locales';
import { Link } from '@/i18n/path';
import { translate } from '@/i18n/useT';
import { ClassReferenceText } from './classReferences';
import { loadLinkedOptions, type OptionQuery } from './classOptions';
import { useEntryLocale } from './entryLanguage';
import { EntryRenderer } from './EntryRenderer';
import { ReferenceLink } from './ReferenceLink';
import { loadReferenceEntry, type OptionReference } from './referenceHint';

type OptionEntry = CompendiumEntryBase & { entries?: Entry[]; prerequisite?: string };

interface LoadedOption {
  reference: OptionReference;
  item: OptionEntry | null;
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function inReadingOrder(options: LoadedOption[], locale: Locale): LoadedOption[] {
  const alphabetical = options.every(
    ({ reference }, index) =>
      index === 0 ||
      options[index - 1]!.reference.name.localeCompare(reference.name, 'en') <= 0,
  );
  const shown = ({ item, reference }: LoadedOption) => item?.name ?? reference.name;
  return alphabetical
    ? [...options].sort((a, b) => shown(a).localeCompare(shown(b), locale))
    : options;
}

function useOptions(references: OptionReference[], locale: Locale) {
  const key = JSON.stringify([locale, references]);
  const [loaded, setLoaded] = useState<{ key: string; options: LoadedOption[] }>();
  useEffect(() => {
    let cancelled = false;
    const [entryLocale, wanted] = JSON.parse(key) as [Locale, OptionReference[]];
    void Promise.all(
      wanted.map(async (reference) => ({
        reference,
        item: await loadReferenceEntry(reference, entryLocale),
      })),
    ).then((options) => {
      if (!cancelled) setLoaded({ key, options: inReadingOrder(options, entryLocale) });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return loaded?.key === key ? loaded.options : null;
}

function OptionLink({ reference }: { reference: OptionReference }) {
  return (
    <ReferenceLink
      category={reference.category}
      slug={slug(reference.name)}
      label={reference.name}
      source={reference.source}
    />
  );
}

export function OptionRecords({
  references,
  headingLevel,
}: {
  references: OptionReference[];
  headingLevel: number;
}) {
  const locale = useEntryLocale();
  const options = useOptions(references, locale);
  const level = Math.min(6, Math.max(4, headingLevel));
  const Heading = `h${level}` as 'h4' | 'h5' | 'h6';
  if (!options?.some(({ item }) => item))
    return (
      <ul className="ml-5 list-disc space-y-1 text-ink-200 sm:columns-2">
        {references.map((reference) => (
          <li key={`${reference.name}|${reference.source}`}>
            <OptionLink reference={reference} />
          </li>
        ))}
      </ul>
    );
  return (
    <div className="flex flex-col gap-5 border-l-2 border-ink-700 pl-4">
      {options.map(({ reference, item }) => (
        <section
          key={`${reference.name}|${reference.source}`}
          className="flex flex-col gap-2"
          data-option={item?.id}
        >
          <Heading className="entry-heading font-display font-bold text-ink-50">
            {item ? (
              <>
                <Link
                  to={`/compendium/${reference.category}/${item.id}`}
                  className="text-arcane-300 underline decoration-dotted underline-offset-2 hover:text-arcane-500"
                >
                  {item.name}
                </Link>
                <OriginalName name={item.englishName} className="ml-2 text-sm" />
              </>
            ) : (
              <OptionLink reference={reference} />
            )}
          </Heading>
          {item?.prerequisite && (
            <p className="text-sm text-ink-300">
              <span className="font-semibold">
                {translate(locale, 'compendium.detail.prerequisite')}:
              </span>{' '}
              <ClassReferenceText text={item.prerequisite} />
            </p>
          )}
          {item?.entries && (
            <EntryRenderer entries={item.entries} headingLevel={level + 1} />
          )}
        </section>
      ))}
    </div>
  );
}

export function LinkedOptions({
  query,
  classSource,
  listed,
}: {
  query: OptionQuery;
  classSource: string;
  listed: ReadonlySet<string>;
}) {
  const locale = useEntryLocale();
  const [references, setReferences] = useState<OptionReference[]>([]);
  const { category, type, source } = query;
  const names = [...listed].join('|');
  useEffect(() => {
    let cancelled = false;
    void loadLinkedOptions(
      { category, type, ...(source ? { source } : {}) },
      classSource,
      new Set(names.split('|')),
      locale,
    )
      .catch(() => [])
      .then((options) => {
        if (!cancelled) setReferences(options);
      });
    return () => {
      cancelled = true;
    };
  }, [category, type, source, classSource, names, locale]);
  return references.length > 0 ? (
    <OptionRecords references={references} headingLevel={4} />
  ) : null;
}
