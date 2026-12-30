import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { useSpellbookStore } from '@/features/spellbook/store';
import { generatedItems, polishItems } from '@/features/spellbook/testCatalog';
import type { EntryLists } from './compendiumSync';
import { createCharacter, type Character } from './model';
import { subclassKeyPatch, useSubclassKeys } from './subclassKeys';
import { syncSignature } from './sync';

const state = vi.hoisted(() => ({ fail: false }));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({
    load: async () => {
      if (state.fail) throw new Error('offline');
      return generatedItems(id);
    },
  }),
}));

const english = generatedItems('classes') as ClassEntry[];
const polish = polishItems('classes') as ClassEntry[];
const inPolish: EntryLists<ClassEntry> = { localized: polish, english, ready: true };
const inEnglish: EntryLists<ClassEntry> = {
  localized: english,
  english,
  ready: true,
};

function hero(patch: Partial<Character> = {}): Character {
  const character = {
    ...createCharacter('Vex'),
    className: 'wizard',
    level: 3,
    ...patch,
  };
  return { ...character, syncSignature: syncSignature(character) };
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>{children}</MemoryRouter>
);

function run(
  character: Character | undefined,
  lists: EntryLists<ClassEntry>,
  update: (patch: Partial<Character>) => void,
) {
  return renderHook(({ value, using }) => useSubclassKeys(value, update, using), {
    initialProps: { value: character, using: lists },
    wrapper,
  });
}

const polishEvoker = polish
  .find((entry) => entry.id === 'wizard')!
  .subclasses.find((entry) => entry.englishName === 'Evoker')!;
const translated = `${polishEvoker.name}|${polishEvoker.source}`;

beforeEach(() => {
  state.fail = false;
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
});

afterEach(() => vi.unstubAllGlobals());

describe('subclass keys', () => {
  it('stores the same key for every subclass picked in Polish and in English', () => {
    const wrong = polish.flatMap((entry, at) =>
      entry.subclasses.flatMap((subclass, index) => {
        const original = english[at]!.subclasses[index]!;
        const key = `${original.name}|${original.source}`;
        const picked = hero({
          className: entry.id,
          subclass: `${subclass.name}|${subclass.source}`,
        });
        const stored = subclassKeyPatch(picked, inPolish)?.subclass ?? picked.subclass;
        return stored === key ? [] : [`${picked.subclass} -> ${stored}`];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it('leaves a saved key alone and keeps the synchronization state', () => {
    const saved = hero({ subclass: 'Evoker|XPHB' });
    expect(subclassKeyPatch(saved, inPolish)).toBeNull();
    const patch = subclassKeyPatch(hero({ subclass: translated }), inPolish)!;
    expect(patch.subclass).toBe('Evoker|XPHB');
    expect(patch.syncSignature).toBe(saved.syncSignature);
  });

  it('restores spell slots lost with an unreadable subclass', () => {
    const knight = polish
      .find((entry) => entry.id === 'fighter')!
      .subclasses.find(
        (entry) => entry.englishName === 'Eldritch Knight' && entry.source === 'XPHB',
      )!;
    const fighter = hero({
      className: 'fighter',
      subclass: `${knight.name}|XPHB`,
      level: 4,
      multiclass: [{ id: 'm', className: 'rogue', subclass: '', level: 1 }],
    });
    expect(subclassKeyPatch(fighter, inPolish)).toMatchObject({
      subclass: 'Eldritch Knight|XPHB',
      spellcastingAbility: 'int',
      spellSlots: [{ level: 1, longRestMax: 2 }],
    });
    const slots = subclassKeyPatch(fighter, inPolish)!.spellSlots!;
    expect(
      subclassKeyPatch({ ...fighter, spellSlots: slots }, inPolish),
    ).not.toHaveProperty('spellSlots');
  });

  it('renames the subclass of a sheet and its spellbook', () => {
    const bookId = useSpellbookStore.getState().create({
      name: 'Book',
      edition: '2024',
      classId: 'wizard',
      subclass: translated,
      level: 3,
      modifier: 3,
      multiclass: [
        { classId: 'cleric', subclass: 'Life Domain|XPHB', level: 1, modifier: 0 },
      ],
    })!;
    const update = vi.fn();
    run(
      hero({
        subclass: translated,
        spellbookId: bookId,
        multiclass: [
          { id: 'm', className: 'cleric', subclass: 'Life Domain|XPHB', level: 1 },
        ],
      }),
      inPolish,
      update,
    );
    expect(update).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ subclass: 'Evoker|XPHB' }),
    );
    expect(
      useSpellbookStore.getState().data.books.find((item) => item.id === bookId),
    ).toMatchObject({
      subclass: 'Evoker|XPHB',
      multiclass: [{ subclass: 'Life Domain|XPHB' }],
    });
  });

  it('reads a Polish subclass on an English page', async () => {
    const update = vi.fn();
    run(hero({ subclass: translated }), inEnglish, update);
    await waitFor(() =>
      expect(update).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ subclass: 'Evoker|XPHB' }),
      ),
    );
  });

  it('waits for the class list and ignores unknown names, other sheets, and errors', async () => {
    const update = vi.fn();
    run(hero({ subclass: translated }), { ...inPolish, ready: false }, update);
    run(undefined, inPolish, update);
    run(hero({ subclass: 'My Own Path' }), inEnglish, update);
    run(hero({ subclass: 'My Own Path|HB' }), inEnglish, update);
    const other = run(hero({ subclass: translated }), inEnglish, update);
    other.unmount();
    state.fail = true;
    run(hero({ subclass: translated }), inEnglish, update);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(update).not.toHaveBeenCalled();
  });
});
