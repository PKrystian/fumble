import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ClassEntry, ClassSubclass, SpellEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import {
  fumbleHomebrewItems,
  loadFumbleContent,
} from '@/features/homebrew/fumbleContent';
import {
  fumbleParentClassId,
  fumbleSubclass,
  type FumbleHomebrewItem,
} from '@/features/homebrew/fumbleIndex';
import { allowsEntry, type CampaignProfile } from '@/features/campaign/model';
import { useActiveProfile } from '@/features/campaign/store';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import {
  homebrewSubclassesFor,
  homebrewToItem,
  useHomebrewStore,
  type HomebrewEntry,
  type HomebrewImportedEntry,
} from '@/features/homebrew/store';
import type { Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';
import {
  casterLevelShare,
  casterProgression,
  castingProfile,
  englishName,
  findBookSubclass,
  multiclassSlots,
  onSpellList,
  proficiencyBonus,
  spellForEdition,
  subclassValue,
  type CastingProfile,
} from './casting';
import {
  bookClasses,
  emptySlots,
  LEVEL_RANGE,
  type Spellbook,
  type SpellbookClass,
  type SpellbookSettings,
  type SpellbookSpell,
} from './model';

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
    loadFumbleContent(),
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

export function homebrewSpells(entries: HomebrewEntry[], locale: Locale): SpellEntry[] {
  return entries
    .filter(
      (entry): entry is HomebrewImportedEntry =>
        entry.kind === 'imported' && entry.category === 'spells',
    )
    .map((entry) => homebrewToItem(entry, locale, entries))
    .filter(
      (item) => !item._manual && Number.isInteger(item.level),
    ) as unknown as SpellEntry[];
}

export function homebrewClasses(entries: HomebrewEntry[], locale: Locale): ClassEntry[] {
  return entries
    .filter(
      (entry): entry is HomebrewImportedEntry =>
        entry.kind === 'imported' && entry.category === 'classes',
    )
    .map((entry) => homebrewToItem(entry, locale, entries) as unknown as ClassEntry)
    .filter(
      (cls) =>
        !(cls as unknown as { _manual: boolean })._manual &&
        Array.isArray(cls.table?.headers) &&
        Array.isArray(cls.features),
    )
    .map((cls) => ({
      ...cls,
      subclasses: [
        ...(Array.isArray(cls.subclasses) ? cls.subclasses : []),
        ...homebrewSubclassesFor(entries, cls),
      ],
    }));
}

export function withHomebrew(
  catalog: SpellbookCatalog,
  entries: HomebrewEntry[],
  locale: Locale,
): SpellbookCatalog {
  const spells = homebrewSpells(entries, locale);
  const classes = homebrewClasses(entries, 'en');
  if (!spells.length && !classes.length) return catalog;
  return {
    classes: [...catalog.classes, ...classes],
    localizedClasses: [...catalog.localizedClasses, ...homebrewClasses(entries, locale)],
    spells: [...catalog.spells, ...spells],
  };
}

export function clearSpellbookCatalog(): void {
  cache.clear();
}

export function visibleSpellbookCatalog(
  catalog: SpellbookCatalog,
  visible: (id: string) => boolean,
  keep: ReadonlySet<string>,
  profile: CampaignProfile | null = null,
): SpellbookCatalog {
  const shown = (entry: { id: string; source: string }) =>
    keep.has(entry.id) || (visible(entry.id) && allowsEntry(entry, profile));
  const masks = new Map<string, boolean[]>();
  const classes = catalog.classes.flatMap((cls) => {
    if (!shown(cls)) return [];
    const mask = cls.subclasses.map(
      (sub) =>
        !sub.id ||
        shown({ id: sub.id, source: sub.source }) ||
        keep.has(subclassValue(sub)),
    );
    masks.set(cls.id, mask);
    return mask.every(Boolean)
      ? [cls]
      : [{ ...cls, subclasses: cls.subclasses.filter((_, index) => mask[index]) }];
  });
  const localizedClasses = catalog.localizedClasses.flatMap((cls) => {
    const mask = masks.get(cls.id);
    if (!mask) return [];
    return mask.every(Boolean)
      ? [cls]
      : [{ ...cls, subclasses: cls.subclasses.filter((_, index) => mask[index]) }];
  });
  const spells = catalog.spells.filter(shown);
  return { classes, localizedClasses, spells };
}

export function useVisibleSpellbookCatalog(
  catalog: SpellbookCatalog | null,
  keep: readonly string[] = [],
): SpellbookCatalog | null {
  const visible = useFumbleVisible();
  const profile = useActiveProfile();
  const key = keep.join('\n');
  return useMemo(
    () =>
      catalog
        ? visibleSpellbookCatalog(
            catalog,
            visible,
            new Set(key ? key.split('\n') : []),
            profile,
          )
        : null,
    [catalog, visible, key, profile],
  );
}

export function bookKeep(
  book: SpellbookSettings & { spells?: SpellbookSpell[] },
): string[] {
  return [
    ...bookClasses(book).flatMap((entry) => [entry.classId, entry.subclass]),
    ...(book.spells ?? []).map((spell) => spell.id),
  ].filter(Boolean);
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

  const homebrew = useHomebrewStore((store) => store.entries);
  const loaded = state.locale === locale ? state.catalog : null;
  const catalog = useMemo(
    () => (loaded ? withHomebrew(loaded, homebrew, locale) : null),
    [loaded, homebrew, locale],
  );

  return {
    status: state.locale === locale ? state.status : 'loading',
    catalog,
    retry,
  } as const;
}

export interface ClassContext {
  entry: SpellbookClass;
  cls: ClassEntry | undefined;
  localizedClass: ClassEntry | undefined;
  subclass: ClassSubclass | undefined;
  subclassName: string | undefined;
  localizedSubclass: string | undefined;
  label: string;
  profile: CastingProfile | null;
}

export interface BookContext {
  cls: ClassEntry | undefined;
  localizedClass: ClassEntry | undefined;
  subclassName: string | undefined;
  localizedSubclass: string | undefined;
  profile: CastingProfile | null;
  classes: ClassContext[];
  casters: ClassContext[];
  characterLevel: number;
  proficiencyBonus: number;
  sharedSlots: boolean;
  slots: number[];
  pact: CastingProfile['pact'];
}

type BookShape = Pick<
  Spellbook,
  | 'classId'
  | 'subclass'
  | 'level'
  | 'modifier'
  | 'bonusCantrips'
  | 'edition'
  | 'multiclass'
>;

function classContext(
  catalog: SpellbookCatalog | null,
  entry: SpellbookClass,
  edition: Spellbook['edition'],
  total: number,
): ClassContext {
  const cls = catalog?.classes.find((item) => item.id === entry.classId);
  const localizedClass = catalog?.localizedClasses.find(
    (item) => item.id === entry.classId,
  );
  const subclass = findBookSubclass(cls, entry.subclass);
  const index = subclass ? cls!.subclasses.indexOf(subclass) : -1;
  return {
    entry,
    cls,
    localizedClass,
    subclass,
    subclassName: subclass ? englishName(subclass) : undefined,
    localizedSubclass:
      index >= 0
        ? (localizedClass?.subclasses[index]?.name ?? subclass!.name)
        : undefined,
    label: localizedClass?.name ?? cls?.name ?? entry.classId,
    profile: cls
      ? withBonusCantrips(
          castingProfile(cls, subclass, entry.level, entry.modifier, edition, total),
          entry.bonusCantrips ?? 0,
        )
      : null,
  };
}

function withBonusCantrips(
  profile: CastingProfile | null,
  bonus: number,
): CastingProfile | null {
  return profile && bonus > 0
    ? { ...profile, cantrips: profile.cantrips + bonus }
    : profile;
}

export function bookContext(
  catalog: SpellbookCatalog | null,
  book: BookShape,
): BookContext {
  const entries = bookClasses({ ...book, name: '' });
  const total = Math.min(
    LEVEL_RANGE.max,
    entries.reduce((sum, entry) => sum + entry.level, 0),
  );
  const classes = entries.map((entry) =>
    classContext(catalog, entry, book.edition, total),
  );
  const primary = classes[0]!;
  const casters = classes.filter((item) => item.profile);
  const spellcasters = casters.filter(
    (item) => !item.profile!.pact && item.profile!.slots.some((count) => count > 0),
  );
  const sharedSlots = spellcasters.length > 1;
  const slots = sharedSlots
    ? multiclassSlots(
        spellcasters.reduce(
          (sum, item) =>
            sum +
            casterLevelShare(
              casterProgression(item.cls!, item.profile),
              item.entry.level,
              book.edition,
            ),
          0,
        ),
      )
    : (spellcasters[0]?.profile!.slots ?? emptySlots());
  return {
    cls: primary.cls,
    localizedClass: primary.localizedClass,
    subclassName: primary.subclassName,
    localizedSubclass: primary.localizedSubclass,
    profile: primary.profile,
    classes,
    casters,
    characterLevel: total,
    proficiencyBonus: proficiencyBonus(total),
    sharedSlots,
    slots,
    pact: casters.find((item) => item.profile!.pact)?.profile!.pact ?? null,
  };
}

export function useBookContext(
  catalog: SpellbookCatalog | null,
  book: BookShape,
): BookContext {
  const { classId, subclass, level, modifier, bonusCantrips, edition, multiclass } = book;
  return useMemo(
    () =>
      bookContext(catalog, {
        classId,
        subclass,
        level,
        modifier,
        ...(bonusCantrips ? { bonusCantrips } : {}),
        edition,
        multiclass,
      }),
    [catalog, classId, subclass, level, modifier, bonusCantrips, edition, multiclass],
  );
}

export function bookSummary(
  book: Spellbook,
  catalog: SpellbookCatalog | null,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const context = bookContext(catalog, book);
  if (book.multiclass.length === 0)
    return [
      context.localizedClass &&
        t('spellbook.classLevel', {
          name: context.localizedClass.name,
          level: book.level,
        }),
      context.localizedSubclass,
      t(`spellbook.editions.${book.edition}`),
    ]
      .filter(Boolean)
      .join(' - ');
  return [
    context.classes
      .map((item) => {
        const label = t('spellbook.classLevel', {
          name: item.label,
          level: item.entry.level,
        });
        return item.localizedSubclass ? `${label} (${item.localizedSubclass})` : label;
      })
      .join(' / '),
    t(`spellbook.editions.${book.edition}`),
  ].join(' - ');
}

export function bookVersion(
  spell: SpellEntry,
  book: Pick<Spellbook, 'edition'>,
  catalog: SpellbookCatalog | null,
): SpellEntry {
  return catalog ? spellForEdition(spell, catalog.spells, book.edition) : spell;
}

export function defaultClassFor(
  spell: SpellEntry,
  book: Spellbook,
  catalog: SpellbookCatalog | null,
): string {
  const caster = bookContext(catalog, book).casters.find((item) =>
    onSpellList(
      spell,
      item.profile!.listClass,
      englishName(item.cls!),
      item.subclassName,
      item.profile!.spellList,
    ),
  );
  return caster?.entry.classId ?? '';
}
