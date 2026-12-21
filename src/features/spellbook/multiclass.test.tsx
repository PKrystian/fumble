import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassEntry, SpellEntry } from '@/data/compendium/types';
import { AddToSpellbook } from './AddToSpellbook';
import {
  adjustedSlots,
  casterLevelShare,
  casterProgression,
  castingProfile,
  multiclassSlots,
} from './casting';
import {
  bookContext,
  bookSummary,
  bookVersion,
  defaultClassFor,
  clearSpellbookCatalog,
  withFumbleClasses,
  type SpellbookCatalog,
} from './catalog';
import {
  characterLevel,
  createSpellbook,
  emptySlots,
  isSpellbook,
  isSpellbookBackup,
  readSpellbookBackup,
  reassignSpells,
  SPELLBOOK_SPELL_LIMIT,
  SPELLBOOKS_KEY,
  serializeSpellbooks,
  type Spellbook,
  type SpellbookClass,
  type SpellbookSettings,
} from './model';
import { SpellbookDialog } from './SpellbookDialog';
import { SpellbookPage } from './SpellbookPage';
import { useSpellbookStore } from './store';
import { generatedItems } from './testCatalog';

const mocks = vi.hoisted(() => ({ fail: false }));

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return (
        category && {
          ...category,
          load: () =>
            mocks.fail
              ? Promise.reject(new Error('offline'))
              : Promise.resolve(generatedItems(id)),
        }
      );
    },
  };
});

const classes = withFumbleClasses(generatedItems('classes') as ClassEntry[], 'en');
const spells = generatedItems('spells') as SpellEntry[];
const catalog: SpellbookCatalog = { classes, localizedClasses: classes, spells };
const byId = (id: string) => classes.find((item) => item.id === id)!;
const subclassOf = (id: string, name: string, source = 'XPHB') => {
  const sub = byId(id).subclasses.find(
    (item) => item.name === name && item.source === source,
  )!;
  return `${sub.name}|${sub.source}`;
};
const entry = (classId: string, level: number, subclass = ''): SpellbookClass => ({
  classId,
  subclass,
  level,
  modifier: 3,
});

function settings(
  primary: SpellbookClass,
  multiclass: SpellbookClass[] = [],
  edition: '2024' | '2014' = '2024',
): SpellbookSettings {
  return { name: 'Mira', edition, ...primary, multiclass };
}

function seed(book: Spellbook) {
  localStorage.setItem(
    SPELLBOOKS_KEY,
    serializeSpellbooks({ books: [book], activeId: book.id }),
  );
  useSpellbookStore.getState().reload();
  return book;
}

const current = () => useSpellbookStore.getState().data.books[0]!;
const t = (key: string, vars?: Record<string, string | number>) =>
  `${key}${vars ? JSON.stringify(vars) : ''}`;

beforeEach(() => {
  localStorage.clear();
  useSpellbookStore.getState().reload();
  mocks.fail = false;
  clearSpellbookCatalog();
});

describe('multiclass spellcasting', () => {
  it('rounds half casters up in 2024 and down in 2014', () => {
    expect(casterLevelShare('full', 5, '2014')).toBe(5);
    expect(casterLevelShare('half', 5, '2024')).toBe(3);
    expect(casterLevelShare('half', 5, '2014')).toBe(2);
    expect(casterLevelShare('artificer', 5, '2014')).toBe(3);
    expect(casterLevelShare('third', 5, '2024')).toBe(1);
    expect(casterLevelShare('none', 5, '2024')).toBe(0);
    expect(multiclassSlots(0)).toEqual(emptySlots());
    expect(multiclassSlots(5)).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
    expect(multiclassSlots(25)).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
    expect(adjustedSlots([4, 2, 0], [1, -3, 2])).toEqual([5, 0, 2]);
  });

  it('reads the caster progression of official and homebrew classes', () => {
    const progression = (id: string, subclass?: string) => {
      const cls = byId(id);
      const sub = subclass && cls.subclasses.find((item) => item.name === subclass);
      return casterProgression(cls, castingProfile(cls, sub || undefined, 20, 3, '2024'));
    };
    expect(progression('wizard')).toBe('full');
    expect(progression('witch')).toBe('full');
    expect(progression('paladin')).toBe('half');
    expect(progression('artificer')).toBe('artificer');
    expect(progression('fighter', 'Eldritch Knight')).toBe('third');
    expect(progression('fighter')).toBe('none');
    expect(progression('warlock')).toBe('none');
    const custom = {
      ...byId('paladin'),
      name: 'Spellblade',
      englishName: 'Spellblade',
    } as ClassEntry;
    expect(
      casterProgression(
        custom,
        castingProfile(byId('paladin'), undefined, 20, 3, '2024'),
      ),
    ).toBe('half');
    expect(
      casterProgression(
        { ...byId('wizard'), name: 'Mage', englishName: 'Mage' } as ClassEntry,
        castingProfile(byId('wizard'), undefined, 20, 3, '2024'),
      ),
    ).toBe('full');
    expect(
      casterProgression(
        {
          ...byId('wizard'),
          name: 'Dabbler',
          englishName: 'Dabbler',
          table: { headers: ['1st'], rows: [['2']] },
        } as ClassEntry,
        castingProfile(byId('wizard'), undefined, 1, 3, '2024'),
      ),
    ).toBe('third');
  });

  it('combines spellcasting classes with the Multiclass Spellcaster table', () => {
    const modern = bookContext(
      catalog,
      settings(entry('paladin', 5), [entry('wizard', 1)]),
    );
    expect(modern.characterLevel).toBe(6);
    expect(modern.proficiencyBonus).toBe(3);
    expect(modern.sharedSlots).toBe(true);
    expect(modern.slots.slice(0, 3)).toEqual([4, 3, 0]);
    expect(modern.casters.map((item) => item.profile!.proficiencyBonus)).toEqual([3, 3]);

    const legacy = bookContext(
      catalog,
      settings(entry('paladin-phb', 5), [entry('wizard-phb', 1)], '2014'),
    );
    expect(legacy.slots.slice(0, 3)).toEqual([4, 2, 0]);
  });

  it('keeps the own table of a single spellcasting class and adds Pact Magic', () => {
    const mixed = bookContext(
      catalog,
      settings(entry('wizard', 3), [entry('fighter', 2), entry('warlock', 3)]),
    );
    expect(mixed.sharedSlots).toBe(false);
    expect(mixed.slots.slice(0, 2)).toEqual([4, 2]);
    expect(mixed.pact).toEqual({ count: 2, level: 2, magic: true });
    expect(mixed.casters.map((item) => item.entry.classId)).toEqual([
      'wizard',
      'warlock',
    ]);
    expect(mixed.characterLevel).toBe(8);

    const none = bookContext(
      catalog,
      settings(entry('fighter', 3), [entry('warlock', 1)]),
    );
    expect(none.slots).toEqual(emptySlots());
    expect(none.pact).toEqual({ count: 1, level: 1, magic: true });

    const knight = bookContext(
      catalog,
      settings(entry('fighter', 6, subclassOf('fighter', 'Eldritch Knight')), [
        entry('wizard', 2),
      ]),
    );
    expect(knight.sharedSlots).toBe(true);
    expect(knight.slots.slice(0, 3)).toEqual([4, 3, 0]);
  });

  it('summarizes every class of a multiclass spellbook', () => {
    const book = createSpellbook(
      settings(entry('cleric', 3, subclassOf('cleric', 'Life Domain')), [
        entry('wizard', 2),
      ]),
    );
    expect(bookSummary(book, catalog, t)).toBe(
      'spellbook.classLevel{"name":"Cleric","level":3} (Life Domain) / spellbook.classLevel{"name":"Wizard","level":2} - spellbook.editions.2024',
    );
    expect(
      bookSummary(
        { ...book, multiclass: [entry('missing', 2)] },
        { ...catalog, localizedClasses: [] },
        t,
      ),
    ).toContain('"name":"missing"');
  });
});

describe('spellbook data version 2', () => {
  it('validates classes, levels and slot changes', () => {
    const book = createSpellbook(settings(entry('wizard', 5), [entry('cleric', 3)]));
    expect(isSpellbook(book)).toBe(true);
    expect(characterLevel(book)).toBe(8);
    for (const broken of [
      { ...book, multiclass: 'x' },
      { ...book, multiclass: [entry('wizard', 2)] },
      { ...book, multiclass: [entry('cleric', 16)] },
      { ...book, multiclass: [{ ...entry('cleric', 1), classId: '' }] },
      { ...book, slotBonus: [10, 0, 0, 0, 0, 0, 0, 0, 0] },
      { ...book, pactBonus: -10 },
      { ...book, spells: [{ id: 'a', name: 'a', level: 1, prepared: false }] },
    ])
      expect(isSpellbook(broken)).toBe(false);
  });

  it('migrates version 1 spellbooks and rejects unknown versions', () => {
    const book = createSpellbook(settings(entry('wizard', 5)), [
      { id: 'shield', name: 'Shield', level: 1, prepared: true, classId: 'wizard' },
    ]);
    const legacy = {
      ...book,
      multiclass: undefined,
      slotBonus: undefined,
      pactBonus: undefined,
      spells: [{ id: 'shield', name: 'Shield', level: 1, prepared: true }],
    };
    const state = { books: [legacy], activeId: null };
    expect(readSpellbookBackup({ state, version: 1 })).toEqual({
      books: [book],
      activeId: null,
    });
    expect(isSpellbookBackup({ state, version: 1 })).toBe(true);
    expect(readSpellbookBackup({ state, version: 2 })).toBeNull();
    expect(readSpellbookBackup({ state, version: 3 })).toBeNull();
    expect(readSpellbookBackup('x')).toBeNull();

    localStorage.setItem(SPELLBOOKS_KEY, JSON.stringify({ state, version: 1 }));
    useSpellbookStore.getState().reload();
    expect(current().spells[0]!.classId).toBe('wizard');
  });

  it('moves spells of removed classes to the first class', () => {
    const book = createSpellbook(settings(entry('wizard', 5), [entry('cleric', 3)]), [
      { id: 'bless', name: 'Bless', level: 1, prepared: false, classId: 'cleric' },
      { id: 'gift', name: 'Gift', level: 1, prepared: false, classId: '' },
    ]);
    expect(reassignSpells(book)).toBe(book);
    seed(book);
    useSpellbookStore
      .getState()
      .updateSettings(book.id, settings(entry('sorcerer', 5), [entry('cleric', 3)]));
    expect(current().spells.map((item) => item.classId)).toEqual(['cleric', '']);
    useSpellbookStore.getState().updateSettings(book.id, settings(entry('sorcerer', 5)));
    expect(current().spells.map((item) => item.classId)).toEqual(['sorcerer', '']);
  });

  it('stores clamped slot changes', () => {
    const book = seed(createSpellbook(settings(entry('wizard', 5))));
    useSpellbookStore.getState().setSlotBonus(book.id, [2, -20, 30.7], 15);
    expect(current().slotBonus).toEqual([2, -9, 9, 0, 0, 0, 0, 0, 0]);
    expect(current().pactBonus).toBe(9);
  });
});

function mountPage(id: string, search = '') {
  render(
    <MemoryRouter initialEntries={[`/spellbooks/${id}${search}`]}>
      <Routes>
        <Route path="/spellbooks/:id" element={<SpellbookPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('multiclass spellbook page', () => {
  it('shows statistics and spells for each spellcasting class', async () => {
    const book = seed(
      createSpellbook(settings(entry('wizard', 3), [entry('cleric', 2)]), [
        { id: 'shield', name: 'Shield', level: 1, prepared: true, classId: 'wizard' },
        { id: 'bless', name: 'Bless', level: 1, prepared: false, classId: 'cleric' },
        { id: 'light', name: 'Light', level: 0, prepared: false, classId: 'cleric' },
        { id: 'fireball', name: 'Fireball', level: 3, prepared: false, classId: '' },
        { id: 'gone', name: 'Gone', level: 1, prepared: false, classId: 'cleric' },
      ]),
    );
    mountPage(book.id);
    const wizard = await screen.findByRole('region', { name: 'Wizard' });
    const cleric = screen.getByRole('region', { name: 'Cleric' });
    expect(screen.getByText('Character level').parentElement).toHaveTextContent('5');
    expect(screen.getByText('Proficiency bonus').parentElement).toHaveTextContent('+3');
    expect(within(wizard).getByText('Prepared spells').parentElement).toHaveTextContent(
      '1 /',
    );
    expect(within(cleric).getByText('Cantrips').parentElement).toHaveTextContent('1 /');
    expect(within(cleric).getByText('Prepared spells').parentElement).toHaveTextContent(
      '0 /',
    );
    const fireball = screen.getByRole('link', { name: 'Fireball' }).closest('li')!;
    expect(within(fireball).getByText('Extra spell')).toBeInTheDocument();
    expect(
      within(fireball).queryByRole('button', { name: 'Prepared: Fireball' }),
    ).not.toBeInTheDocument();
    const bless = screen.getByRole('link', { name: 'Bless' }).closest('li')!;
    expect(within(bless).getByText('Cleric')).toBeInTheDocument();
    const gone = screen.getByRole('link', { name: 'Gone' }).closest('li')!;
    expect(within(gone).getByText('Not on the class list')).toBeInTheDocument();
    const panel = screen.getByRole('region', { name: 'Spell slots' });
    expect(
      within(panel).getByText(
        'Slots of all spellcasting classes come from the Multiclass Spellcaster table.',
      ),
    ).toBeInTheDocument();
    expect(within(panel).getByText('Level 3').closest('li')).toHaveTextContent('2 / 2');
  });

  it('browses the spell list of each class', async () => {
    const book = seed(
      createSpellbook(settings(entry('wizard', 3), [entry('cleric', 2)])),
    );
    mountPage(book.id, '?tab=list');
    const select = await screen.findByRole('combobox', { name: 'Class spell list' });
    fireEvent.change(select, { target: { value: 'cleric' } });
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search the class spell list' }),
      {
        target: { value: 'Bless' },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add Bless to the spellbook' }));
    expect(current().spells).toEqual([
      expect.objectContaining({ id: 'bless', classId: 'cleric' }),
    ]);
  });

  it('lists spells granted by several classes once', async () => {
    const book = seed(
      createSpellbook(
        settings(entry('cleric', 3, subclassOf('cleric', 'Life Domain')), [
          entry('warlock', 3, subclassOf('warlock', 'Celestial Patron')),
        ]),
      ),
    );
    mountPage(book.id);
    expect(await screen.findAllByRole('link', { name: 'Cure Wounds' })).toHaveLength(1);
    expect(screen.getAllByText('Life Domain: always prepared').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Celestial Patron: always prepared').length,
    ).toBeGreaterThan(0);
  });

  it('falls back to the first class list when a class is removed', async () => {
    const book = seed(
      createSpellbook(settings(entry('wizard', 3), [entry('cleric', 2)])),
    );
    mountPage(book.id, '?tab=list');
    fireEvent.change(await screen.findByRole('combobox', { name: 'Class spell list' }), {
      target: { value: 'cleric' },
    });
    act(() =>
      useSpellbookStore.getState().updateSettings(book.id, settings(entry('wizard', 3))),
    );
    expect(
      screen.queryByRole('combobox', { name: 'Class spell list' }),
    ).not.toBeInTheDocument();
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search the class spell list' }),
      { target: { value: 'Magic Missile' } },
    );
    expect(
      screen.getByRole('button', { name: 'Add Magic Missile to the spellbook' }),
    ).toBeInTheDocument();
  });

  it('adjusts short rest slots of other classes', async () => {
    const book = seed(createSpellbook(settings(entry('apothecary', 1))));
    mountPage(book.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Adjust slots' }));
    const dialog = screen.getByRole('dialog', { name: 'Adjust spell slots' });
    fireEvent.change(within(dialog).getByLabelText('Short rest slots, level 1'), {
      target: { value: '1' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      within(panel).getByText('Short rest slots, level 1 (+1)').closest('li'),
    ).toHaveTextContent('2 / 2');
  });

  it('warns about classes missing from the compendium', async () => {
    const book = seed(createSpellbook(settings(entry('wizard', 3), [entry('gone', 2)])));
    mountPage(book.id);
    expect(
      await screen.findByText(
        'One of the classes of this spellbook is not available in the compendium. Edit the spellbook to choose it again.',
      ),
    ).toBeInTheDocument();
  });

  it('adjusts spell slots and Pact Magic', async () => {
    const book = seed(
      createSpellbook(settings(entry('warlock', 5), [entry('wizard', 1)])),
    );
    mountPage(book.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Adjust slots' }));
    const dialog = screen.getByRole('dialog', { name: 'Adjust spell slots' });
    fireEvent.change(within(dialog).getByLabelText('Level 1'), {
      target: { value: '3' },
    });
    fireEvent.change(within(dialog).getByLabelText('Level 2'), {
      target: { value: '1' },
    });
    fireEvent.change(within(dialog).getByLabelText('Pact Magic, level 3'), {
      target: { value: '-1' },
    });
    expect(within(dialog).getByText('From the table 2, total 5')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(current().slotBonus.slice(0, 2)).toEqual([3, 1]);
    expect(current().pactBonus).toBe(-1);
    expect(within(panel).getByText('Level 1 (+3)').closest('li')).toHaveTextContent(
      '5 / 5',
    );
    expect(within(panel).getByText('Level 2 (+1)').closest('li')).toHaveTextContent(
      '1 / 1',
    );
    expect(
      within(panel).getByText('Pact Magic, level 3 (-1)').closest('li'),
    ).toHaveTextContent('1 / 1');

    fireEvent.click(within(panel).getByRole('button', { name: 'Adjust slots' }));
    const again = screen.getByRole('dialog', { name: 'Adjust spell slots' });
    fireEvent.click(within(again).getByRole('button', { name: 'Reset changes' }));
    fireEvent.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(current().pactBonus).toBe(-1);
    fireEvent.click(within(panel).getByRole('button', { name: 'Adjust slots' }));
    const last = screen.getByRole('dialog', { name: 'Adjust spell slots' });
    fireEvent.click(within(last).getByRole('button', { name: 'Reset changes' }));
    fireEvent.click(within(last).getByRole('button', { name: 'Save' }));
    expect(current().slotBonus).toEqual(emptySlots());
  });

  it('adds slots to a book without slots at its level', async () => {
    const book = seed(createSpellbook(settings(entry('paladin-phb', 1), [], '2014')));
    mountPage(book.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    expect(within(panel).getByText('No spell slots at this level.')).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Adjust slots' }));
    const dialog = screen.getByRole('dialog', { name: 'Adjust spell slots' });
    fireEvent.change(within(dialog).getByLabelText('Level 1'), {
      target: { value: '1' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(panel).getByText('Level 1 (+1)')).toBeInTheDocument();
  });
});

describe('multiclass dialog', () => {
  function mountDialog(initial: SpellbookSettings, data = catalog) {
    const submit = vi.fn();
    render(
      <MemoryRouter>
        <SpellbookDialog
          title="Book"
          submitLabel="Go"
          initial={initial}
          catalog={data}
          status="ready"
          retry={vi.fn()}
          onSubmit={submit}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    return submit;
  }

  it('adds, validates, and removes extra classes', () => {
    const submit = mountDialog(settings(entry('wizard', 18)), {
      ...catalog,
      localizedClasses: [],
    });
    expect(screen.getByRole('link', { name: 'Multiclassing rules' })).toHaveAttribute(
      'href',
      '/compendium/rules/multiclassing/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));
    const row = screen.getByRole('group', { name: 'Class 2' });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit).not.toHaveBeenCalled();
    expect(
      within(row).getByText('Choose a class or remove this row.'),
    ).toBeInTheDocument();
    const classSelect = within(row).getByRole('combobox', { name: 'Class' });
    expect(
      within(classSelect).queryByRole('option', { name: 'Wizard' }),
    ).not.toBeInTheDocument();
    expect(
      within(classSelect).queryByRole('option', { name: /Sidekick/ }),
    ).not.toBeInTheDocument();
    fireEvent.change(classSelect, { target: { value: 'barbarian' } });
    expect(within(row).queryByLabelText('Spellcasting ability modifier')).toBeNull();
    fireEvent.change(classSelect, { target: { value: 'cleric' } });
    fireEvent.change(within(row).getByRole('combobox', { name: 'Subclass' }), {
      target: { value: subclassOf('cleric', 'Life Domain') },
    });
    fireEvent.change(within(row).getByLabelText('Spellcasting ability modifier'), {
      target: { value: '2' },
    });
    fireEvent.change(within(row).getByLabelText('Class level'), {
      target: { value: '2' },
    });
    expect(screen.getByText('Character level: 20 of 20.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a class' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        multiclass: [
          {
            classId: 'cleric',
            subclass: subclassOf('cleric', 'Life Domain'),
            level: 2,
            modifier: 2,
          },
        ],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove class 2' }));
    expect(screen.queryByRole('group', { name: 'Class 2' })).not.toBeInTheDocument();
  });

  it('blocks character levels above 20 and maps classes to the other edition', () => {
    const submit = mountDialog(
      settings(entry('wizard', 14), [
        entry('cleric', 3),
        entry('witch', 4),
        entry('gone', 1),
      ]),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Character level 22 is above 20. Lower the class levels.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Edition' }), {
      target: { value: '2014' },
    });
    expect(screen.getByRole('link', { name: 'Multiclassing rules' })).toHaveAttribute(
      'href',
      '/compendium/rules/multiclassing-phb/',
    );
    const rows = screen.getAllByRole('group');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole('combobox', { name: 'Class' })).toHaveValue(
      'cleric-phb',
    );
    expect(within(rows[1]!).getByRole('combobox', { name: 'Class' })).toHaveValue(
      'witch',
    );
    fireEvent.change(within(rows[1]!).getByLabelText('Class level'), {
      target: { value: '3' },
    });
    expect(screen.getByText('Character level: 20 of 20.')).toBeInTheDocument();
    fireEvent.change(within(rows[0]!).getByRole('combobox', { name: 'Subclass' }), {
      target: { value: subclassOf('cleric', 'Life Domain', 'PHB') },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        edition: '2014',
        classId: 'wizard-phb',
        multiclass: [
          {
            classId: 'cleric-phb',
            subclass: subclassOf('cleric', 'Life Domain', 'PHB'),
            level: 3,
            modifier: 3,
          },
          { classId: 'witch', subclass: '', level: 3, modifier: 3 },
        ],
      }),
    );
  });

  it('sets extra cantrips from class features for each class', () => {
    const submit = mountDialog(settings(entry('druid', 1), [entry('cleric', 1)]));
    const row = screen.getByRole('group', { name: 'Class 2' });
    const fields = screen.getAllByLabelText('Extra cantrips');
    expect(fields).toHaveLength(2);
    fireEvent.change(fields[0]!, { target: { value: '1' } });
    fireEvent.change(within(row).getByLabelText('Extra cantrips'), {
      target: { value: '2' },
    });
    expect(
      screen.getAllByText('From class features, such as Magician or Thaumaturge.'),
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bonusCantrips: 1,
        multiclass: [{ ...entry('cleric', 1), bonusCantrips: 2 }],
      }),
    );
    fireEvent.change(screen.getAllByLabelText('Extra cantrips')[0]!, {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(submit.mock.lastCall![0]).not.toHaveProperty('bonusCantrips');
  });
});

describe('extra cantrips and extra spells', () => {
  it('validates extra cantrips and spell sources', () => {
    const book = createSpellbook(settings(entry('druid', 1)));
    expect(isSpellbook({ ...book, bonusCantrips: 2 })).toBe(true);
    expect(
      isSpellbook({
        ...book,
        spells: [
          {
            id: 'light',
            name: 'Light',
            level: 0,
            prepared: true,
            classId: '',
            source: 'Aasimar',
          },
        ],
      }),
    ).toBe(true);
    for (const broken of [
      { ...book, bonusCantrips: 6 },
      { ...book, bonusCantrips: -1 },
      { ...book, multiclass: [{ ...entry('cleric', 1), bonusCantrips: 1.5 }] },
      {
        ...book,
        spells: [
          {
            id: 'light',
            name: 'Light',
            level: 0,
            prepared: true,
            classId: '',
            source: 3,
          },
        ],
      },
    ])
      expect(isSpellbook(broken)).toBe(false);
  });

  it('raises the cantrip limit of the class that has the bonus', () => {
    const context = bookContext(catalog, {
      ...settings({ ...entry('druid', 1), bonusCantrips: 1 }, [entry('cleric', 1)]),
    });
    expect(context.classes.map((item) => item.profile?.cantrips)).toEqual([3, 3]);
    expect(bookContext(catalog, settings(entry('druid', 1))).profile?.cantrips).toBe(2);
    expect(
      bookContext(catalog, settings({ ...entry('missing', 1), bonusCantrips: 1 }))
        .profile,
    ).toBeNull();
  });

  it('counts extra spells apart from the class and names their source', async () => {
    const book = seed(
      createSpellbook(settings({ ...entry('druid', 1), bonusCantrips: 1 }), [
        {
          id: 'druidcraft',
          name: 'Druidcraft',
          level: 0,
          prepared: true,
          classId: 'druid',
        },
        { id: 'guidance', name: 'Guidance', level: 0, prepared: true, classId: 'druid' },
        {
          id: 'shillelagh',
          name: 'Shillelagh',
          level: 0,
          prepared: true,
          classId: 'druid',
        },
        {
          id: 'thaumaturgy',
          name: 'Thaumaturgy',
          level: 0,
          prepared: true,
          classId: '',
          source: 'Tiefling',
        },
      ]),
    );
    mountPage(book.id);
    const cantrips = (
      await screen.findByText('Cantrips', { selector: '.stat-tile-label' })
    ).parentElement!;
    expect(cantrips).toHaveTextContent('3 / 3');
    expect(cantrips).not.toHaveTextContent(/over/i);
    const row = screen.getByRole('link', { name: 'Thaumaturgy' }).closest('li')!;
    expect(within(row).getByText('Extra spell: Tiefling')).toBeInTheDocument();
  });
});

describe('add to spellbook from the Compendium', () => {
  const fireball = spells.find((item) => item.id === 'fireball')!;
  const legacyFireball = spells.find((item) => item.id === 'fireball-phb')!;

  function mountButton(spell: SpellEntry) {
    render(
      <MemoryRouter>
        <AddToSpellbook spell={spell} />
      </MemoryRouter>,
    );
  }

  it('stays hidden without spellbooks', () => {
    mountButton(fireball);
    expect(
      screen.queryByRole('button', { name: 'Add to a spellbook' }),
    ).not.toBeInTheDocument();
  });

  it('chooses the class that lists the spell and the version of the edition', () => {
    const book = createSpellbook(settings(entry('cleric', 5), [entry('wizard', 5)]));
    expect(defaultClassFor(fireball, book, catalog)).toBe('wizard');
    expect(defaultClassFor(fireball, { ...book, multiclass: [] }, catalog)).toBe('');
    expect(bookVersion(legacyFireball, book, catalog).id).toBe('fireball');
    expect(bookVersion(legacyFireball, book, null)).toBe(legacyFireball);
  });

  it('adds a spell to the chosen book as a class or extra spell', async () => {
    const first = createSpellbook(settings(entry('wizard', 5)));
    const second = { ...createSpellbook(settings(entry('cleric', 5))), name: 'Tor' };
    localStorage.setItem(
      SPELLBOOKS_KEY,
      serializeSpellbooks({ books: [first, second], activeId: second.id }),
    );
    useSpellbookStore.getState().reload();
    mountButton(legacyFireball);
    fireEvent.click(screen.getByRole('button', { name: 'Add to a spellbook' }));
    const dialog = screen.getByRole('dialog', { name: 'Add Fireball to a spellbook' });
    expect(within(dialog).getByRole('combobox', { name: 'Spellbook' })).toHaveValue(
      second.id,
    );
    const spellOf = await within(dialog).findByRole('combobox', { name: 'Spell of' });
    expect(spellOf).toHaveValue('');
    expect(
      within(dialog).getByText(
        'The D&D 2024 (5.5e) version of this spell will be added.',
      ),
    ).toBeInTheDocument();
    fireEvent.change(spellOf, { target: { value: 'cleric' } });
    expect(
      within(dialog).getByText(
        'The spell counts toward the limits of this class and uses its spellcasting ability.',
      ),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Spellbook' }), {
      target: { value: first.id },
    });
    expect(within(dialog).getByRole('combobox', { name: 'Spell of' })).toHaveValue(
      'wizard',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add spell' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Fireball added to Mira.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the spellbook' })).toHaveAttribute(
      'href',
      `/spellbooks/${first.id}/`,
    );
    expect(useSpellbookStore.getState().data.books[0]!.spells).toEqual([
      { id: 'fireball', name: 'Fireball', level: 3, prepared: false, classId: 'wizard' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Add to a spellbook' }));
    const again = screen.getByRole('dialog', { name: 'Add Fireball to a spellbook' });
    fireEvent.change(within(again).getByRole('combobox', { name: 'Spellbook' }), {
      target: { value: first.id },
    });
    expect(
      await within(again).findByText('This spell is already in the spellbook.'),
    ).toBeInTheDocument();
    expect(within(again).getByRole('button', { name: 'Add spell' })).toBeDisabled();
    fireEvent.submit(
      (within(again).getByRole('combobox', { name: 'Spellbook' }) as HTMLSelectElement)
        .form!,
    );
    fireEvent.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the dialog open when the spellbook is full and follows deleted books', async () => {
    const full = {
      ...createSpellbook(
        settings(entry('wizard', 5)),
        Array.from({ length: SPELLBOOK_SPELL_LIMIT }, (_, index) => ({
          id: `s${index}`,
          name: `S${index}`,
          level: 1,
          prepared: false,
          classId: 'wizard',
        })),
      ),
      name: ' ',
    };
    const other = { ...createSpellbook(settings(entry('cleric', 5))), name: 'Tor' };
    localStorage.setItem(
      SPELLBOOKS_KEY,
      serializeSpellbooks({ books: [full, other], activeId: null }),
    );
    useSpellbookStore.getState().reload();
    mountButton(fireball);
    fireEvent.click(screen.getByRole('button', { name: 'Add to a spellbook' }));
    const dialog = screen.getByRole('dialog');
    const bookSelect = within(dialog).getByRole('combobox', { name: 'Spellbook' });
    expect(bookSelect).toHaveValue(full.id);
    expect(
      within(bookSelect).getByRole('option', { name: 'Spellbook' }),
    ).toBeInTheDocument();
    await within(dialog).findByRole('combobox', { name: 'Spell of' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add spell' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(bookSelect, { target: { value: other.id } });
    act(() => useSpellbookStore.getState().remove(other.id));
    expect(within(dialog).getByRole('combobox', { name: 'Spellbook' })).toHaveValue(
      full.id,
    );
  });

  it('names untitled books after adding', async () => {
    seed({ ...createSpellbook(settings(entry('wizard', 5))), name: '' });
    mountButton(fireball);
    fireEvent.click(screen.getByRole('button', { name: 'Add to a spellbook' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('combobox', { name: 'Spell of' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add spell' }));
    expect(screen.getByText('Fireball added to Spellbook.')).toBeInTheDocument();
  });

  it('offers a retry when spell data cannot be loaded', async () => {
    mocks.fail = true;
    seed(createSpellbook(settings(entry('wizard', 5))));
    mountButton(fireball);
    fireEvent.click(screen.getByRole('button', { name: 'Add to a spellbook' }));
    const dialog = screen.getByRole('dialog');
    const retry = await within(dialog).findByRole('button', { name: 'Try again' });
    mocks.fail = false;
    fireEvent.click(retry);
    await waitFor(() =>
      expect(
        within(dialog).getByRole('combobox', { name: 'Spell of' }),
      ).toBeInTheDocument(),
    );
  });
});
