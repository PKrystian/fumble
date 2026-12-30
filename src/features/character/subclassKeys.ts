import { useEffect, useRef } from 'react';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import type { ClassEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useSpellbookStore } from '@/features/spellbook/store';
import { SUPPORTED_LOCALES } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';
import {
  findSubclassPair,
  resolvePair,
  subclassKey,
  type EntryLists,
} from './compendiumSync';
import type { Character } from './model';
import { classChangePatch, rebasedSignature } from './sync';

type Chosen = Pick<Character, 'className' | 'subclass'>;

function keyFor({ className, subclass }: Chosen, lists: EntryLists<ClassEntry>) {
  const { localized, english } = findSubclassPair(
    resolvePair(lists, className),
    subclass,
  );
  const found = english ?? localized;
  return found && subclassKey(found);
}

export function subclassKeyPatch(
  character: Character,
  lists: EntryLists<ClassEntry>,
): Partial<Character> | null {
  const renamed = <T extends Chosen>(row: T): T => {
    const key = keyFor(row, lists);
    return key && key !== row.subclass ? { ...row, subclass: key } : row;
  };
  const { subclass } = renamed(character);
  const multiclass = character.multiclass.map(renamed);
  if (
    subclass === character.subclass &&
    multiclass.every((row, index) => row === character.multiclass[index])
  )
    return null;
  const next = { ...character, subclass, multiclass };
  const casting = character.spellSlots.length
    ? {}
    : classChangePatch(
        next,
        [
          {
            ...next,
            level: next.level - multiclass.reduce((sum, row) => sum + row.level, 0),
          },
          ...multiclass,
        ].map((row) => {
          const { english } = resolvePair(lists, row.className);
          return {
            cls: english,
            subclass: findSubclassPair({ localized: english, english }, row.subclass)
              .english,
            level: row.level,
          };
        }),
        [],
      );
  return {
    subclass,
    multiclass,
    syncSignature: rebasedSignature(character, next),
    ...(casting.spellSlots?.length
      ? {
          spellSlots: casting.spellSlots,
          spellcastingAbility: casting.spellcastingAbility ?? null,
        }
      : {}),
  };
}

function renameBookSubclasses(before: Character, patch: Partial<Character>): void {
  const store = useSpellbookStore.getState();
  const book = store.data.books.find((item) => item.id === before.spellbookId);
  if (!book) return;
  const names = new Map([
    [before.subclass, patch.subclass!],
    ...before.multiclass.map(
      (row, index) => [row.subclass, patch.multiclass![index]!.subclass] as const,
    ),
  ]);
  const renamed = <T extends { subclass: string }>(row: T): T => ({
    ...row,
    subclass: names.get(row.subclass) ?? row.subclass,
  });
  store.updateSettings(book.id, {
    ...renamed(book),
    multiclass: book.multiclass.map(renamed),
  });
}

export function useSubclassKeys(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
  lists: EntryLists<ClassEntry>,
): void {
  const locale = useLocale();
  const latest = useRef(character);
  useEffect(() => {
    latest.current = character;
  });
  useEffect(() => {
    if (!character || !lists.ready) return;
    const patch = subclassKeyPatch(character, lists);
    if (!patch) return;
    renameBookSubclasses(character, patch);
    update(patch);
  }, [character, lists, update]);

  const id = character?.id;
  const unknown =
    character !== undefined &&
    lists.ready &&
    [character, ...character.multiclass].some(
      (row) =>
        row.subclass.includes('|') &&
        resolvePair(lists, row.className).english !== undefined &&
        !keyFor(row, lists),
    );
  useEffect(() => {
    if (!unknown) return;
    let active = true;
    const load = getCategory('classes')!.load as () => Promise<ClassEntry[]>;
    const others = SUPPORTED_LOCALES.filter(({ code }) => code !== locale);
    void Promise.all(
      others.map(({ code }) => loadLocalizedItems<ClassEntry>('classes', load, code)),
    )
      .then((translations) => {
        if (!active || latest.current?.id !== id) return;
        const current = latest.current!;
        for (const localized of translations) {
          const patch = subclassKeyPatch(current, { ...lists, localized });
          if (!patch) continue;
          renameBookSubclasses(current, patch);
          update(patch);
          return;
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [unknown, id, lists, locale, update]);
}
