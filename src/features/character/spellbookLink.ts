import { useEffect } from 'react';
import type { SpellEntry } from '@/data/compendium/types';
import { sourceEdition } from '@/data/compendium/sources';
import type {
  Spellbook,
  SpellbookClass,
  SpellbookSettings,
} from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import {
  abilityScore,
  abilityModifier,
  classLevel,
  grantedCantrips,
  type Character,
  type KnownSpell,
} from './model';

export type SpellLookup = ReadonlyMap<string, SpellEntry>;

export function bookSpellRowId(spellId: string): string {
  return `book-spell-${spellId}`;
}

export function linkedSpellRows(
  spells: KnownSpell[],
  book: Spellbook,
  lookup: SpellLookup,
): KnownSpell[] {
  const manual = spells.filter((spell) => !spell.bookSpell && !spell.auto);
  const autoRows = spells.filter((spell) => spell.auto);
  const auto = new Set(autoRows.map((spell) => spell.spellId));
  const previous = new Map(
    spells.filter((spell) => spell.bookSpell).map((spell) => [spell.spellId, spell]),
  );
  const rows = book.spells
    .filter((spell) => !auto.has(spell.id))
    .map((spell): KnownSpell => {
      const entry = lookup.get(spell.id);
      const concentration = entry?.concentration ?? previous.get(spell.id)?.concentration;
      return {
        id: bookSpellRowId(spell.id),
        name: entry?.name ?? spell.name,
        level: spell.level,
        prepared: spell.prepared,
        spellId: spell.id,
        bookSpell: true,
        ...(spell.classId === '' ? { extra: true } : {}),
        ...(spell.source ? { source: spell.source } : {}),
        ...(concentration === undefined ? {} : { concentration }),
      };
    });
  return [...manual, ...rows, ...autoRows];
}

export function useLinkedBook(character: Character | undefined): Spellbook | undefined {
  const id = character?.spellbookId;
  return useSpellbookStore((state) =>
    id ? state.data.books.find((book) => book.id === id) : undefined,
  );
}

export function useLinkedSpellbook(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
  lookup: SpellLookup,
): void {
  const book = useLinkedBook(character);
  useEffect(() => {
    if (!character || !book) return;
    const spells = linkedSpellRows(character.spells, book, lookup);
    if (JSON.stringify(spells) !== JSON.stringify(character.spells)) update({ spells });
  }, [character, book, lookup, update]);
}

export function linkSpellbook(character: Character, bookId: string): Partial<Character> {
  const store = useSpellbookStore.getState();
  const book = store.data.books.find((item) => item.id === bookId);
  if (!book) return {};
  const bonusCantrips = grantedCantrips(character.features);
  if (bonusCantrips && !book.bonusCantrips)
    store.updateSettings(bookId, { ...book, bonusCantrips });
  for (const spell of character.spells) {
    if (spell.auto || spell.bookSpell || !spell.spellId) continue;
    store.addSpell(bookId, {
      id: spell.spellId,
      name: spell.name,
      level: spell.level,
      prepared: spell.prepared,
      classId: spell.extra ? '' : book.classId,
      ...(spell.extra && spell.source ? { source: spell.source.slice(0, 200) } : {}),
    });
  }
  return {
    spellbookId: bookId,
    spells: character.spells.filter((spell) => spell.auto || !spell.spellId),
  };
}

export function unlinkSpellbook(character: Character): Partial<Character> {
  return {
    spellbookId: undefined,
    spells: character.spells.map((spell) => {
      if (!spell.bookSpell) return spell;
      const copy = { ...spell };
      delete copy.bookSpell;
      return copy;
    }),
  };
}

export interface ClassRef {
  id: string;
  source: string;
}

export function spellbookSettings(
  character: Character,
  main: ClassRef,
  extras: Array<ClassRef & { subclass: string; level: number }>,
): SpellbookSettings {
  const modifier = Math.max(
    -5,
    Math.min(
      10,
      character.spellcastingAbility
        ? abilityModifier(abilityScore(character, character.spellcastingAbility))
        : 0,
    ),
  );
  const multiclass: SpellbookClass[] = extras.map((extra) => ({
    classId: extra.id,
    subclass: extra.subclass,
    level: extra.level,
    modifier,
  }));
  const bonusCantrips = grantedCantrips(character.features);
  return {
    name: character.name.trim().slice(0, 80) || character.className,
    edition: sourceEdition(main.source) === '2014' ? '2014' : '2024',
    classId: main.id,
    subclass: character.subclass,
    level: classLevel(character),
    modifier,
    ...(bonusCantrips ? { bonusCantrips } : {}),
    multiclass,
  };
}
