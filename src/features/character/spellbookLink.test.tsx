import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpellEntry } from '@/data/compendium/types';
import { createSpellbook, type Spellbook } from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import { createCharacter, type Character } from './model';
import type { SectionProps } from './sections';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';
import {
  bookSpellRowId,
  linkSpellbook,
  linkedSpellRows,
  spellbookSettings,
  unlinkSpellbook,
  useLinkedSpellbook,
} from './spellbookLink';
import { SpellsTab } from './SpellsTab';

const picked = vi.hoisted(() => ({
  spell: { id: 'shield', name: 'Shield', level: 1, concentration: false },
}));

vi.mock('./CompendiumPicker', () => ({
  CompendiumPicker: ({
    label,
    onPick,
  }: {
    label: string;
    onPick: (item: unknown) => void;
  }) => (
    <button type="button" onClick={() => onPick(picked.spell)}>
      {label}
    </button>
  ),
}));

const classes = vi.hoisted(() => ({
  list: [
    { id: 'wizard', name: 'Wizard', source: 'XPHB' },
    { id: 'cleric-phb', name: 'Cleric', source: 'PHB' },
  ],
}));

vi.mock('./compendiumSync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./compendiumSync')>();
  return {
    ...actual,
    useClassLists: () => ({
      localized: classes.list,
      english: classes.list,
      ready: true,
    }),
  };
});

const lookup = new Map<string, SpellEntry>([
  ['bless', { id: 'bless', name: 'Błogosławieństwo', concentration: true } as SpellEntry],
  ['shield', { id: 'shield', name: 'Tarcza', concentration: false } as SpellEntry],
]);

function book(changes: Partial<Spellbook> = {}): Spellbook {
  return {
    ...createSpellbook({
      name: 'Grimoire',
      edition: '2024',
      classId: 'wizard',
      subclass: '',
      level: 3,
      modifier: 3,
      multiclass: [],
    }),
    id: 'book',
    ...changes,
  };
}

function wizard(changes: Partial<Character> = {}): Character {
  return { ...createCharacter('Mira'), className: 'wizard', level: 3, ...changes };
}

function Linked({ character, update }: SectionProps) {
  useLinkedSpellbook(character, update, lookup);
  return <SpellsTab character={character} update={update} />;
}

function mount(character: Character) {
  render(<SheetHarness initial={character} component={Linked} />);
}

function store() {
  return useSpellbookStore.getState();
}

beforeEach(() => {
  localStorage.clear();
  store().reload();
});

describe('spellbook link helpers', () => {
  it('mirrors book spells between manual and granted rows', () => {
    const spells = linkedSpellRows(
      [
        {
          id: 'auto',
          name: 'Shield',
          level: 1,
          prepared: true,
          auto: true,
          spellId: 'shield',
        },
        { id: 'own', name: 'Homebrew', level: 2, prepared: false },
        {
          id: bookSpellRowId('gone'),
          name: 'Gone',
          level: 1,
          prepared: false,
          spellId: 'gone',
          bookSpell: true,
        },
        {
          id: bookSpellRowId('mist'),
          name: 'Mist',
          level: 1,
          prepared: false,
          spellId: 'mist',
          bookSpell: true,
          concentration: true,
        },
      ],
      book({
        spells: [
          { id: 'bless', name: 'Bless', level: 1, prepared: true, classId: 'wizard' },
          { id: 'shield', name: 'Shield', level: 1, prepared: false, classId: 'wizard' },
          { id: 'mist', name: 'Mist', level: 1, prepared: false, classId: 'wizard' },
          { id: 'odd', name: 'Odd', level: 2, prepared: false, classId: 'wizard' },
        ],
      }),
      lookup,
    );
    expect(spells.map((spell) => [spell.id, spell.name, spell.concentration])).toEqual([
      ['own', 'Homebrew', undefined],
      ['book-spell-bless', 'Błogosławieństwo', true],
      ['book-spell-mist', 'Mist', true],
      ['book-spell-odd', 'Odd', undefined],
      ['auto', 'Shield', undefined],
    ]);
  });

  it('moves compendium spells into a book and back out', () => {
    act(() => store().replaceData({ books: [book()], activeId: null }));
    const character = wizard({
      spells: [
        { id: 'a', name: 'Shield', level: 1, prepared: true, spellId: 'shield' },
        { id: 'b', name: 'Own', level: 1, prepared: false },
        {
          id: 'c',
          name: 'Light',
          level: 0,
          prepared: true,
          auto: true,
          spellId: 'light',
        },
      ],
    });
    expect(linkSpellbook(character, 'missing')).toEqual({});
    const patch = linkSpellbook(character, 'book');
    expect(patch.spellbookId).toBe('book');
    expect(patch.spells!.map((spell) => spell.id)).toEqual(['b', 'c']);
    expect(store().data.books[0]!.spells).toEqual([
      { id: 'shield', name: 'Shield', level: 1, prepared: true, classId: 'wizard' },
    ]);
    const unlinked = unlinkSpellbook({
      ...character,
      spellbookId: 'book',
      spells: [
        {
          id: 'x',
          name: 'Shield',
          level: 1,
          prepared: true,
          spellId: 'shield',
          bookSpell: true,
        },
        { id: 'b', name: 'Own', level: 1, prepared: false },
      ],
    });
    expect(unlinked).toEqual({
      spellbookId: undefined,
      spells: [
        { id: 'x', name: 'Shield', level: 1, prepared: true, spellId: 'shield' },
        { id: 'b', name: 'Own', level: 1, prepared: false },
      ],
    });
  });

  it('keeps spells from species and feats outside the class limits', () => {
    act(() => store().replaceData({ books: [book()], activeId: null }));
    const order = {
      id: 'o',
      name: 'Primal Order: Magician',
      source: 'Druid',
      notes: '',
      grants: { cantrips: 1 },
    };
    const character = wizard({
      features: [order],
      spells: [
        {
          id: 'a',
          name: 'Thaumaturgy',
          level: 0,
          prepared: true,
          spellId: 'thaumaturgy',
          source: 'Tiefling',
          extra: true,
        },
        {
          id: 'b',
          name: 'Light',
          level: 0,
          prepared: true,
          spellId: 'light',
          source: 'Wizard',
        },
        {
          id: 'c',
          name: 'Bless',
          level: 1,
          prepared: true,
          spellId: 'bless',
          extra: true,
        },
      ],
    });
    linkSpellbook(character, 'book');
    const linked = store().data.books[0]!;
    expect(linked.bonusCantrips).toBe(1);
    expect(linked.spells).toEqual([
      {
        id: 'thaumaturgy',
        name: 'Thaumaturgy',
        level: 0,
        prepared: true,
        classId: '',
        source: 'Tiefling',
      },
      { id: 'light', name: 'Light', level: 0, prepared: true, classId: 'wizard' },
      { id: 'bless', name: 'Bless', level: 1, prepared: true, classId: '' },
    ]);
    expect(
      linkedSpellRows([], linked, lookup).map((spell) => [
        spell.spellId,
        spell.extra,
        spell.source,
      ]),
    ).toEqual([
      ['thaumaturgy', true, 'Tiefling'],
      ['light', undefined, undefined],
      ['bless', true, undefined],
    ]);
    act(() =>
      store().replaceData({ books: [book({ bonusCantrips: 2 })], activeId: null }),
    );
    linkSpellbook(wizard({ features: [order] }), 'book');
    expect(store().data.books[0]!.bonusCantrips).toBe(2);
    expect(
      spellbookSettings(
        wizard({ features: [order, { ...order, id: 'p' }] }),
        {
          id: 'wizard',
          source: 'XPHB',
        },
        [],
      ),
    ).toMatchObject({ bonusCantrips: 2 });
  });

  it('builds spellbook settings from a character', () => {
    const character = wizard({
      name: '',
      level: 5,
      subclass: 'Evoker|XPHB',
      spellcastingAbility: 'int',
      multiclass: [{ id: 'm', className: 'cleric', subclass: '', level: 2 }],
    });
    character.abilities.int = 30;
    expect(
      spellbookSettings(character, { id: 'wizard', source: 'XPHB' }, [
        { id: 'cleric-phb', source: 'PHB', subclass: '', level: 2 },
      ]),
    ).toEqual({
      name: 'wizard',
      edition: '2024',
      classId: 'wizard',
      subclass: 'Evoker|XPHB',
      level: 3,
      modifier: 10,
      multiclass: [{ classId: 'cleric-phb', subclass: '', level: 2, modifier: 10 }],
    });
    expect(
      spellbookSettings(
        wizard({ name: ' Ada ' }),
        { id: 'cleric-phb', source: 'PHB' },
        [],
      ),
    ).toMatchObject({ name: 'Ada', edition: '2014', modifier: 0 });
  });

  it('keeps the character in step with the book', () => {
    act(() =>
      store().replaceData({
        books: [
          book({
            spells: [
              {
                id: 'bless',
                name: 'Bless',
                level: 1,
                prepared: false,
                classId: 'wizard',
              },
            ],
          }),
        ],
        activeId: null,
      }),
    );
    const update = vi.fn();
    const { rerender } = renderHook(
      ({ character }: { character: Character | undefined }) =>
        useLinkedSpellbook(character, update, lookup),
      {
        initialProps: {
          character: wizard({ spellbookId: 'book' }) as Character | undefined,
        },
      },
    );
    expect(update).toHaveBeenCalledWith({
      spells: [
        {
          id: 'book-spell-bless',
          name: 'Błogosławieństwo',
          level: 1,
          prepared: false,
          spellId: 'bless',
          bookSpell: true,
          concentration: true,
        },
      ],
    });
    const { spells } = update.mock.calls[0]![0] as Pick<Character, 'spells'>;
    update.mockClear();
    rerender({ character: wizard({ spellbookId: 'book', spells }) });
    rerender({ character: undefined });
    rerender({ character: wizard() });
    expect(update).not.toHaveBeenCalled();
  });
});

describe('linked spells on the sheet', () => {
  it('links an existing spellbook and edits it from the sheet', () => {
    act(() =>
      store().replaceData({
        books: [
          book({
            spells: [
              {
                id: 'bless',
                name: 'Bless',
                level: 1,
                prepared: false,
                classId: 'wizard',
              },
            ],
          }),
          book({ id: 'other', name: 'Another' }),
        ],
        activeId: null,
      }),
    );
    mount(wizard());
    const select = screen.getByRole('combobox', { name: 'Link a spellbook' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose a spellbook', 'Another', 'Grimoire']);
    fireEvent.change(select, { target: { value: '' } });
    expect(currentCharacter().spellbookId).toBeUndefined();
    fireEvent.change(select, { target: { value: 'book' } });
    expect(screen.getByText('Linked with Grimoire.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Spells and used spell slots are shared with the spellbook Grimoire. Changes made here or in the spellbook show up in both places.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open spellbook' })).toHaveAttribute(
      'href',
      '/spellbooks/book/',
    );
    expect(screen.getByText('Błogosławieństwo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Prepared: Błogosławieństwo' }));
    expect(store().data.books[0]!.spells[0]!.prepared).toBe(true);
    expect(currentCharacter().spells[0]!.prepared).toBe(true);

    fireEvent.click(
      screen.getByRole('button', { name: 'Add a spell from the compendium...' }),
    );
    expect(store().data.books[0]!.spells.map((spell) => spell.id)).toEqual([
      'bless',
      'shield',
    ]);
    expect(screen.getByText('Tarcza')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Details: Tarcza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Tarcza' }));
    expect(store().data.books[0]!.spells.map((spell) => spell.id)).toEqual(['bless']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(store().data.books[0]!.spells.map((spell) => spell.id)).toEqual([
      'bless',
      'shield',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    expect(currentCharacter().spellbookId).toBeUndefined();
    expect(
      screen.getByText('Spellbook unlinked. The spells stay on this character.'),
    ).toBeInTheDocument();
    expect(currentCharacter().spells.some((spell) => spell.bookSpell)).toBe(false);
  });

  it('creates a spellbook from the character', () => {
    mount(
      wizard({
        multiclass: [
          { id: 'm', className: 'cleric-phb', subclass: '', level: 1 },
          { id: 'n', className: 'unknown', subclass: '', level: 1 },
        ],
        level: 5,
      }),
    );
    expect(screen.queryByRole('combobox', { name: 'Link a spellbook' })).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Create a spellbook from this character' }),
    );
    const created = store().data.books[0]!;
    expect(created).toMatchObject({
      name: 'Mira',
      classId: 'wizard',
      level: 3,
      multiclass: [{ classId: 'cleric-phb', level: 1 }],
    });
    expect(currentCharacter().spellbookId).toBe(created.id);
  });

  it('stays unlinked when a spellbook cannot be saved', () => {
    useSpellbookStore.setState({ blocked: true });
    mount(wizard());
    fireEvent.click(
      screen.getByRole('button', { name: 'Create a spellbook from this character' }),
    );
    expect(currentCharacter().spellbookId).toBeUndefined();
    useSpellbookStore.setState({ blocked: false });
  });

  it('cannot create a spellbook without a known class', () => {
    mount(wizard({ className: 'nobody' }));
    expect(
      screen.getByRole('button', { name: 'Create a spellbook from this character' }),
    ).toBeDisabled();
  });

  it('keeps spells when the linked spellbook is gone', () => {
    mount(
      wizard({
        spellbookId: 'gone',
        spells: [
          {
            id: 'book-spell-bless',
            name: 'Bless',
            level: 1,
            prepared: false,
            spellId: 'bless',
            bookSpell: true,
          },
        ],
      }),
    );
    expect(
      screen.getByText(
        'The linked spellbook no longer exists. Its spells stay on this character.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open spellbook' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Details: Bless' }));
    expect(screen.getByRole('textbox', { name: 'Spell name' })).toHaveValue('Bless');
  });
});
