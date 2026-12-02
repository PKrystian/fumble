import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ClassEntry, ClassSubclass, SpellEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import {
  fumbleHomebrewItems,
  fumbleParentClassId,
  fumbleSubclass,
  type FumbleHomebrewItem,
} from '@/features/homebrew/fumbleHomebrew';
import type { Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';
import {
  castingProfile,
  englishName,
  findBookSubclass,
  type CastingProfile,
} from './casting';
import type { Spellbook } from './model';

export interface SpellbookCatalog {
  classes: ClassEntry[];
  localizedClasses: ClassEntry[];
  spells: SpellEntry[];
}

const cache = new Map<Locale, Promise<SpellbookCatalog>>();

function isFumbleClass(item: FumbleHomebrewItem): boolean {
  return (
    item.category === 'classes' &&
    !item.isSubclass &&
    Array.isArray((item as { table?: { headers?: unknown } }).table?.headers) &&
    Array.isArray(item.subclasses) &&
    Array.isArray(item.features)
  );
}

export function withFumbleClasses(official: ClassEntry[], locale: Locale): ClassEntry[] {
  const fumble = fumbleHomebrewItems(locale);
  const additions = new Map<string, ClassSubclass[]>();
  for (const item of fumble) {
    const parent = fumbleParentClassId(item);
    const subclass = fumbleSubclass(item);
    if (!parent || !subclass) continue;
    for (const id of [parent, `${parent}-phb`])
      additions.set(id, [...(additions.get(id) ?? []), subclass]);
  }
  return [
    ...official.map((cls) => {
      const extra = (additions.get(cls.id) ?? []).filter(
        (sub) =>
          !cls.subclasses.some(
            (own) => own.name === sub.name && own.source === sub.source,
          ),
      );
      return extra.length ? { ...cls, subclasses: [...cls.subclasses, ...extra] } : cls;
    }),
    ...(fumble.filter(isFumbleClass) as unknown as ClassEntry[]),
  ];
}

export function loadSpellbookCatalog(locale: Locale): Promise<SpellbookCatalog> {
  const cached = cache.get(locale);
  if (cached) return cached;
  const classes = getCategory('classes')!.load as () => Promise<ClassEntry[]>;
  const spells = getCategory('spells')!.load as () => Promise<SpellEntry[]>;
  const promise = Promise.all([
    classes(),
    loadLocalizedItems('classes', classes, locale),
    loadLocalizedItems('spells', spells, locale),
  ]).then(([english, localized, spellItems]) => ({
    classes: withFumbleClasses(english, 'en'),
    localizedClasses: withFumbleClasses(localized, locale),
    spells: [
      ...spellItems,
      ...(fumbleHomebrewItems(locale).filter(
        (item) => item.category === 'spells',
      ) as unknown as SpellEntry[]),
    ],
  }));
  cache.set(locale, promise);
  promise.catch(() => {
    if (cache.get(locale) === promise) cache.delete(locale);
  });
  return promise;
}

export function clearSpellbookCatalog(): void {
  cache.clear();
}

export type CatalogStatus = 'loading' | 'ready' | 'error';

export function useSpellbookCatalog() {
  const locale = useLocale();
  const [state, setState] = useState<{
    locale: Locale | null;
    status: CatalogStatus;
    catalog: SpellbookCatalog | null;
  }>({ locale: null, status: 'loading', catalog: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadSpellbookCatalog(locale).then(
      (catalog) => {
        if (!cancelled) setState({ locale, status: 'ready', catalog });
      },
      () => {
        if (!cancelled) setState({ locale, status: 'error', catalog: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [locale, attempt]);

  const retry = useCallback(() => {
    setState({ locale: null, status: 'loading', catalog: null });
    setAttempt((value) => value + 1);
  }, []);

  return {
    status: state.locale === locale ? state.status : 'loading',
    catalog: state.locale === locale ? state.catalog : null,
    retry,
  } as const;
}

export interface BookContext {
  cls: ClassEntry | undefined;
  localizedClass: ClassEntry | undefined;
  subclassName: string | undefined;
  localizedSubclass: string | undefined;
  profile: CastingProfile | null;
}

export function bookContext(
  catalog: SpellbookCatalog | null,
  book: Pick<Spellbook, 'classId' | 'subclass' | 'level' | 'modifier' | 'edition'>,
): BookContext {
  const cls = catalog?.classes.find((item) => item.id === book.classId);
  const localizedClass = catalog?.localizedClasses.find(
    (item) => item.id === book.classId,
  );
  const subclass = findBookSubclass(cls, book.subclass);
  const index = subclass ? cls!.subclasses.indexOf(subclass) : -1;
  return {
    cls,
    localizedClass,
    subclassName: subclass ? englishName(subclass) : undefined,
    localizedSubclass:
      index >= 0
        ? (localizedClass?.subclasses[index]?.name ?? subclass!.name)
        : undefined,
    profile: cls
      ? castingProfile(cls, subclass, book.level, book.modifier, book.edition)
      : null,
  };
}

export function useBookContext(
  catalog: SpellbookCatalog | null,
  book: Pick<Spellbook, 'classId' | 'subclass' | 'level' | 'modifier' | 'edition'>,
): BookContext {
  const { classId, subclass, level, modifier, edition } = book;
  return useMemo(
    () => bookContext(catalog, { classId, subclass, level, modifier, edition }),
    [catalog, classId, subclass, level, modifier, edition],
  );
}

export function bookSummary(
  book: Spellbook,
  catalog: SpellbookCatalog | null,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const context = bookContext(catalog, book);
  return [
    context.localizedClass &&
      t('spellbook.classLevel', { name: context.localizedClass.name, level: book.level }),
    context.localizedSubclass,
    t(`spellbook.editions.${book.edition}`),
  ]
    .filter(Boolean)
    .join(' - ');
}
