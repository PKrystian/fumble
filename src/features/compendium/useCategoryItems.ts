import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ClassEntry,
  CompendiumEntryBase,
  SpellEntry,
} from '@/data/compendium/types';
import { isChunked, isPartial } from '@/data/compendium/chunks';
import {
  completeLocalizedEntries,
  loadLocalizedCategory,
  loadLocalizedIndex,
  type LocalizedCategory,
} from '@/data/compendium/overlay';
import type { CategoryOverlay } from '@/data/compendium/localize';
import type {
  HomebrewImportedEntry,
  HomebrewManualEntry,
} from '@/features/homebrew/store';
import { homebrewToItem, useHomebrewStore } from '@/features/homebrew/store';
import {
  fumbleHomebrewItems,
  loadFumbleContent,
} from '@/features/homebrew/fumbleContent';
import { fumbleParentClassId, fumbleSubclass } from '@/features/homebrew/fumbleIndex';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { useLocale } from '@/i18n/pathUtils';
import type { CompendiumCategory } from './categories';
import { canonicalClassFilterValue } from './classNames';
import { fumbleSubclassSpells, type SubclassSpellTag } from './fumbleSubclassSpells';
import { rememberSpellSubclassLabels } from './subclassLabels';

function withSubclassTags(
  item: CompendiumEntryBase,
  tags: SubclassSpellTag[],
): CompendiumEntryBase {
  const spell = item as SpellEntry;
  const filterData = item._filterData as { subclasses?: unknown } | undefined;
  const english = Array.isArray(filterData?.subclasses)
    ? (filterData.subclasses as string[])
    : (spell._englishSubclasses ?? spell.subclasses ?? []);
  const added = tags.filter((tag) => !english.includes(tag.english));
  if (added.length === 0) return item;
  return {
    ...spell,
    subclasses: [...(spell.subclasses ?? []), ...added.map((tag) => tag.label)],
    ...(spell._englishSubclasses
      ? {
          _englishSubclasses: [
            ...spell._englishSubclasses,
            ...added.map((tag) => tag.english),
          ],
        }
      : {}),
    ...(item._filterData
      ? {
          _filterData: {
            ...item._filterData,
            subclasses: [...english, ...added.map((tag) => tag.english)],
          },
        }
      : {}),
  } as SpellEntry;
}

interface CategoryItemsState {
  status: 'loading' | 'ready' | 'error';
  items: CompendiumEntryBase[];
  baseItems?: CompendiumEntryBase[];
  overlay?: CategoryOverlay | undefined;
  detailStatus?: 'loading' | 'ready' | 'error';
}

export type CategoryLoadMode = 'full' | 'index';

function detailIds(baseItems: CompendiumEntryBase[], selectedId: string | undefined) {
  const item = selectedId
    ? baseItems.find((entry) => entry.id === selectedId)
    : undefined;
  if (!item) return [];
  return [item.id, ...(item.otherVersions ?? []).map((version) => version.id)];
}

function needsDetails(baseItems: CompendiumEntryBase[], ids: string[]): boolean {
  return baseItems.some((item) => ids.includes(item.id) && isPartial(item));
}

export function useCategoryItems(
  category: CompendiumCategory | undefined,
  includeFumble = false,
  selectedId?: string,
  selectedFumbleSubclassId?: string | string[],
  retryKey = 0,
  mode: CategoryLoadMode = 'full',
): CategoryItemsState {
  const locale = useLocale();
  const [state, setState] = useState<CategoryItemsState>({
    status: 'loading',
    items: [],
  });
  const [detailError, setDetailError] = useState(false);
  const indexMode = mode === 'index' && Boolean(category && isChunked(category.id));
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const stateRef = useRef(state);
  stateRef.current = state;
  const homebrew = useHomebrewStore((s) => s.entries);
  const visible = useFumbleVisible();
  const selectedFumbleSubclassKey = Array.isArray(selectedFumbleSubclassId)
    ? selectedFumbleSubclassId.join('\u0000')
    : (selectedFumbleSubclassId ?? '');
  const selectedFumbleSubclassIds = useMemo(
    () => (selectedFumbleSubclassKey ? selectedFumbleSubclassKey.split('\u0000') : []),
    [selectedFumbleSubclassKey],
  );

  useEffect(() => {
    if (!category) return;
    let cancelled = false;
    setState({ status: 'loading', items: [] });
    setDetailError(false);

    const request: Promise<LocalizedCategory<CompendiumEntryBase>> = indexMode
      ? loadLocalizedIndex(category.id, locale).then((index) =>
          completeLocalizedEntries(
            category.id,
            detailIds(index.baseItems, selectedRef.current),
            index,
            locale,
          ),
        )
      : loadLocalizedCategory(category.id, category.load, locale);
    Promise.all([request, loadFumbleContent()])
      .then(([data]) => {
        if (!cancelled) setState({ status: 'ready', ...data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [category, locale, retryKey, indexMode]);

  const pendingIds =
    indexMode && state.status === 'ready' && state.baseItems
      ? detailIds(state.baseItems, selectedId)
      : [];
  const detailsPending =
    pendingIds.length > 0 && needsDetails(state.baseItems!, pendingIds);
  const pendingKey = detailsPending ? pendingIds.join('\u0000') : '';

  useEffect(() => {
    if (!pendingKey) return;
    let cancelled = false;
    setDetailError(false);
    const snapshot = stateRef.current;
    completeLocalizedEntries(
      category!.id,
      pendingKey.split('\u0000'),
      {
        baseItems: snapshot.baseItems!,
        overlay: snapshot.overlay,
        items: snapshot.items,
      },
      locale,
    )
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', ...data });
      })
      .catch(() => {
        if (!cancelled) setDetailError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [category, locale, pendingKey]);

  const items = useMemo(() => {
    if (!category) return state.items;
    const hb = homebrew
      .filter(
        (e): e is HomebrewManualEntry | HomebrewImportedEntry =>
          e.kind !== 'subclass' && e.category === category.id,
      )
      .map((e) => homebrewToItem(e, locale, homebrew));
    const allFumbleCatalog = fumbleHomebrewItems(locale);
    const fumbleCatalog = allFumbleCatalog.filter(
      (item) => item.category === category.id,
    );
    const fumbleSpellClasses = new Map<string, string[]>();
    const localizedFumbleClasses = new Map<string, string>();
    for (const classItem of allFumbleCatalog) {
      if (
        classItem.category !== 'classes' ||
        classItem.isSubclass ||
        !visible(classItem.id)
      )
        continue;
      const englishName = classItem.englishName ?? classItem.name;
      const canonical = canonicalClassFilterValue(englishName);
      localizedFumbleClasses.set(
        canonical,
        locale === 'pl' ? classItem.name : englishName,
      );
      for (const spellId of classItem.spellList ?? []) {
        const names = fumbleSpellClasses.get(spellId) ?? [];
        names.push(locale === 'pl' ? classItem.name : englishName);
        fumbleSpellClasses.set(spellId, names);
      }
    }
    const subclassTags =
      category.id === 'spells' ? fumbleSubclassSpells(locale) : new Map();
    const augmentFumbleSpell = (item: CompendiumEntryBase): CompendiumEntryBase =>
      withSubclassTags(
        augmentFumbleClasses(item),
        (subclassTags.get(item.id) ?? []).filter((tag: SubclassSpellTag) =>
          visible(tag.id),
        ),
      );
    const augmentFumbleClasses = (item: CompendiumEntryBase): CompendiumEntryBase => {
      const spell = item as SpellEntry;
      const classNames = [
        ...(spell.classes ?? []),
        ...(fumbleSpellClasses.get(item.id) ?? []),
      ];
      const seenClasses = new Set<string>();
      const classes = classNames.flatMap((value) => {
        const localized =
          localizedFumbleClasses.get(canonicalClassFilterValue(value)) ?? value;
        const canonical = canonicalClassFilterValue(localized);
        if (seenClasses.has(canonical)) return [];
        seenClasses.add(canonical);
        return [localized];
      });
      return classes.length === (spell.classes ?? []).length &&
        classes.every((value, index) => value === spell.classes?.[index])
        ? item
        : ({
            ...item,
            classes,
            ...(item._filterData
              ? {
                  _filterData: {
                    ...item._filterData,
                    classes: classes.map(canonicalClassFilterValue),
                  },
                }
              : {}),
          } as SpellEntry);
    };
    const selectedFumbleSubclass = fumbleCatalog.find(
      (item) => item.id === selectedId && item.isSubclass,
    );
    const fumble = includeFumble
      ? fumbleCatalog
          .filter((item) => !item.isSubclass)
          .filter((item) => visible(item.id) || item.id === selectedId)
          .map((item) => {
            return category.id === 'spells' ? augmentFumbleSpell(item) : item;
          })
      : [];
    if (selectedFumbleSubclass && includeFumble) fumble.push(selectedFumbleSubclass);
    const subclassByClass = new Map<string, ReturnType<typeof fumbleSubclass>>();
    if (includeFumble) {
      for (const item of fumbleCatalog) {
        const parentClassId = fumbleParentClassId(item);
        const subclass = fumbleSubclass(item);
        if (!parentClassId || !subclass) continue;
        if (!visible(item.id) && !selectedFumbleSubclassIds.includes(item.id)) continue;
        subclassByClass.set(`${parentClassId}|${item.id}`, subclass);
      }
    }
    if (category.id === 'spells')
      rememberSpellSubclassLabels(state.items as SpellEntry[], locale);
    const mergedState = state.items.map((item) => {
      if (category.id === 'spells') return augmentFumbleSpell(item);
      if (category.id !== 'classes' || subclassByClass.size === 0) return item;
      const cls = item as ClassEntry;
      const customSubclasses = [...subclassByClass.entries()]
        .filter(([key]) => key.startsWith(`${cls.id}|`))
        .map(([, subclass]) => subclass)
        .filter((subclass): subclass is NonNullable<typeof subclass> => subclass != null);
      if (customSubclasses.length === 0) return item;
      const existing = new Set(
        cls.subclasses.map((subclass) => `${subclass.name}|${subclass.source}`),
      );
      const additions = customSubclasses.filter(
        (subclass) => !existing.has(`${subclass.name}|${subclass.source}`),
      );
      return {
        ...cls,
        subclasses: [...cls.subclasses, ...additions],
        ...(selectedFumbleSubclassIds.length > 0 &&
        additions.some((subclass) =>
          selectedFumbleSubclassIds.includes(subclass.id ?? ''),
        )
          ? { _fumbleSelectedSubclassId: selectedFumbleSubclassIds[0] }
          : {}),
      };
    });
    const seenIds = new Set<string>();
    return [...hb, ...fumble, ...mergedState]
      .filter((item) => {
        if (seenIds.has(item.id)) return false;
        seenIds.add(item.id);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [
    state.items,
    homebrew,
    category,
    locale,
    includeFumble,
    selectedId,
    selectedFumbleSubclassIds,
    visible,
  ]);

  return {
    ...state,
    items,
    detailStatus: detailError ? 'error' : detailsPending ? 'loading' : 'ready',
  };
}
