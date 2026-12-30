import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CompendiumEntryBase,
  MonsterEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { emptyEncounter, type EncounterMonster } from '@/features/dm/encounterModel';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { useHomebrewStore } from '@/features/homebrew/store';
import { clearSpellbookCatalog } from '@/features/spellbook/catalog';
import { createSpellbook } from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { CompendiumPrintPage } from './CompendiumPrintPage';
import { MonsterCardSet } from './MonsterCard';
import { MonsterCardsPage } from './MonsterCardsPage';
import { monsterBlocks } from './monsterCards';
import { PrintStatblock } from './PrintStatblock';
import { SpellCardSet } from './SpellCard';
import { SpellCardsPage } from './SpellCardsPage';

const mocks = vi.hoisted(() => ({ fail: false, split: false }));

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

vi.mock('./spellCards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./spellCards')>();
  return {
    ...actual,
    measure: (body: HTMLElement) =>
      mocks.split && body.children.length > 2
        ? { overflow: true, fitting: 2 }
        : actual.measure(body),
  };
});

function Location() {
  const location = useLocation();
  return (
    <span data-testid="location">
      {location.pathname}
      {location.search}
    </span>
  );
}

function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/print/:category/:id" element={<CompendiumPrintPage />} />
        <Route path="/print/:category/:id/:subclass" element={<CompendiumPrintPage />} />
        <Route path="/pl/print/:category/:id" element={<CompendiumPrintPage />} />
        <Route path="/spell-cards" element={<SpellCardsPage />} />
        <Route path="/pl/spell-cards" element={<SpellCardsPage />} />
        <Route path="/dm/monster-cards" element={<MonsterCardsPage />} />
        <Route path="/pl/dm/monster-cards" element={<MonsterCardsPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const sheet = () => document.querySelector<HTMLElement>('.hb-sheet')!;

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  mocks.fail = false;
  mocks.split = false;
  clearSpellbookCatalog();
  useSpellbookStore.getState().reload();
  useHomebrewStore.setState({ entries: [] });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('compendium print page', () => {
  it('prints a spell in block style with paper and column options', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    mount('/print/spells/fireball');
    expect(
      await screen.findByRole('heading', { level: 1, name: /Fireball/ }),
    ).toBeInTheDocument();
    expect(sheet().dataset.mode).toBe('block');
    await waitFor(() => expect(document.title).toContain('Fireball'));
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute(
      'href',
      '/compendium/spells/fireball/',
    );
    expect(document.querySelector('style')!.textContent).toContain('size: letter');
    fireEvent.change(screen.getByLabelText('Paper size'), { target: { value: 'a4' } });
    expect(sheet().style.getPropertyValue('--hb-paper-width')).toBe('210mm');
    fireEvent.change(screen.getByLabelText('Paper size'), {
      target: { value: 'letter' },
    });
    expect(sheet().style.getPropertyValue('--hb-paper-width')).toBe('215.9mm');
    fireEvent.change(screen.getByLabelText('Columns'), { target: { value: '1' } });
    expect(sheet().dataset.columns).toBe('1');
    fireEvent.change(screen.getByLabelText('Columns'), { target: { value: '2' } });
    expect(sheet().dataset.columns).toBe('2');
    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    await waitFor(() => expect(print).toHaveBeenCalled());
  });

  it('prints classes as documents with a drop cap and subclass link', async () => {
    mount('/print/classes/wizard/abjurer-xphb');
    expect(
      (await screen.findAllByRole('heading', { level: 1, name: 'Wizard' }))[0],
    ).toHaveClass('hb-title');
    expect(sheet().dataset.mode).toBe('document');
    await waitFor(() => expect(document.querySelector('.hb-drop-cap')).not.toBeNull());
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute(
      'href',
      '/compendium/classes/wizard/abjurer-xphb/',
    );
  });

  it('prints creatures as stat blocks with lore', async () => {
    mount('/print/bestiary/graz-zt');
    expect(
      await screen.findByRole('heading', { level: 2, name: "Graz'zt" }),
    ).toBeInTheDocument();
    expect(sheet().dataset.mode).toBe('statblock');
    expect(screen.getByRole('heading', { name: 'Lore' })).toBeInTheDocument();
  });

  it('prints Fumble and local homebrew entries', async () => {
    mount('/pl/print/classes/apothecary');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aptekarz' }),
    ).toBeInTheDocument();
    cleanup();
    const id = useHomebrewStore.getState().addManual({
      category: 'bestiary',
      name: 'Bog Thing',
      subtitle: 'Swamp',
      body: 'It lurks.',
    });
    mount(`/print/bestiary/${id}`);
    expect(await screen.findByText('It lurks.')).toBeInTheDocument();
    expect(sheet().dataset.mode).toBe('block');
    cleanup();
    useHomebrewStore.getState().addImported(
      [
        {
          category: 'feats',
          data: {
            id: 'quick-hands',
            name: 'Quick Hands',
            source: 'HB',
            srd: false,
            entries: ['You are quick.'],
          } as CompendiumEntryBase & Record<string, unknown>,
        },
      ],
      'en',
    );
    const imported = useHomebrewStore
      .getState()
      .entries.find((entry) => entry.kind === 'imported')!.id;
    mount(`/print/feats/${imported}`);
    expect(await screen.findByText('You are quick.')).toBeInTheDocument();
    cleanup();
    const monster = (generatedItems('bestiary') as MonsterEntry[]).find(
      (item) => item.id === 'owlbear',
    )!;
    useHomebrewStore.getState().addImported(
      [
        {
          category: 'bestiary',
          data: {
            ...monster,
            id: 'my-owlbear',
            name: 'My Owlbear',
          } as unknown as CompendiumEntryBase & Record<string, unknown>,
        },
      ],
      'en',
    );
    const own = useHomebrewStore
      .getState()
      .entries.find(
        (entry) => entry.kind === 'imported' && entry.name === 'My Owlbear',
      )!.id;
    mount(`/print/bestiary/${own}`);
    expect(
      await screen.findByRole('heading', { level: 2, name: 'My Owlbear' }),
    ).toBeInTheDocument();
    expect(sheet().dataset.mode).toBe('statblock');
  });

  it('handles unknown categories, missing entries, and load errors', async () => {
    mount('/print/nothing/x');
    expect(screen.getByText('Natural 1.')).toBeInTheDocument();
    cleanup();
    mount('/print/spells/nope');
    expect(
      await screen.findByText(
        'This entry does not exist or is not available in this browser.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print or save as PDF' })).toBeDisabled();
    cleanup();
    mocks.fail = true;
    mount('/print/spells/fireball');
    const alert = await screen.findByRole('alert');
    mocks.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /Fireball/ }),
    ).toBeInTheDocument();
  });
});

describe('print stat block', () => {
  it('renders every section', () => {
    const monster = (generatedItems('bestiary') as MonsterEntry[]).find(
      (item) => item.id === 'graz-zt',
    )!;
    render(
      <MemoryRouter>
        <PrintStatblock
          monster={{
            ...monster,
            str: 3,
            size: '',
            alignment: '',
            crDisplay: '',
            vulnerabilities: 'cold',
            legendaryIntro: '',
            traits: [{ name: '', entries: [{ type: 'list', items: ['Odd'] }] }],
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('3 (-4)')).toBeInTheDocument();
    expect(screen.getByText('Fiend (Demon)')).toBeInTheDocument();
    expect(screen.getByText('Odd')).toBeInTheDocument();
    for (const name of [
      'Actions',
      'Bonus Actions',
      'Reactions',
      'Legendary Actions',
      'Lair Actions',
      'Regional Effects',
    ])
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    cleanup();
    render(
      <MemoryRouter>
        <PrintStatblock
          monster={{
            ...monster,
            bonusActions: [],
            legendaryActions: [],
            lairActions: [],
            regionalEffects: [],
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Legendary Resistance/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lair Actions' })).toBeNull();
    expect(screen.getByText('24 (XP 62,000; PB +7)')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    cleanup();
    render(
      <MemoryRouter>
        <PrintStatblock monster={{ ...monster, name: '' }} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });
});

describe('spell cards', () => {
  it('builds a card list from search, spellbooks, and the address', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    useSpellbookStore.getState().replaceData({
      books: [
        {
          ...createSpellbook(
            {
              name: '',
              edition: '2024',
              classId: 'wizard',
              subclass: '',
              level: 5,
              modifier: 3,
              multiclass: [],
            },
            [
              {
                id: 'shield',
                name: 'Shield',
                level: 1,
                prepared: true,
                classId: 'wizard',
              },
              {
                id: 'fire-bolt',
                name: 'Fire Bolt',
                level: 0,
                prepared: false,
                classId: 'wizard',
              },
              { id: 'gone', name: 'Gone', level: 1, prepared: false, classId: 'wizard' },
            ],
          ),
          id: 'b1',
        },
        {
          ...createSpellbook({
            name: 'Second',
            edition: '2024',
            classId: 'wizard',
            subclass: '',
            level: 1,
            modifier: 3,
            multiclass: [],
          }),
          id: 'b2',
        },
      ],
      activeId: null,
    });
    mount('/spell-cards?spells=fireball,missing');
    expect(
      await screen.findByRole('heading', { name: 'Selected spells (1)' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Fireball' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Spellbook'), { target: { value: 'b2' } });
    expect(
      screen.getByRole('button', { name: 'Add spells from the spellbook' }),
    ).toBeDisabled();
    expect(screen.getByText('This spellbook has no spells yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Spellbook'), { target: { value: 'b1' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'Add spells from the spellbook' }),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/spell-cards?spells=fireball%2Cmissing%2Cfire-bolt%2Cshield',
    );
    fireEvent.change(screen.getByLabelText('Search spells'), {
      target: { value: 'fire bolt' },
    });
    expect(screen.getAllByText(/Evocation cantrip/).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Search spells'), {
      target: { value: 'zzzz' },
    });
    expect(screen.getByText('No spells match this search.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search spells'), {
      target: { value: 'magic miss' },
    });
    expect(screen.getByRole('button', { name: 'Add Magic Missile (XPHB)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.change(screen.getByLabelText('Search spells'), {
      target: { value: 'fireb' },
    });
    expect(screen.getByRole('button', { name: 'Add Fireball (XPHB)' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Search spells'), {
      target: { value: 'magic missile' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Magic Missile (XPHB)' }));
    expect(
      screen.getByRole('heading', { name: 'Selected spells (4)' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Shield (XPHB)' }));
    expect(
      screen.getByRole('heading', { name: 'Selected spells (3)' }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Paper size'), { target: { value: 'a4' } });
    expect(document.querySelector('.hb-card-grid')).toHaveStyle({
      '--hb-paper-width': '210mm',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    await waitFor(() => expect(print).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Remove all' }));
    expect(screen.getByText('No spells selected yet.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/spell-cards$/);
  });

  it('splits long spells, refits after fonts load, and reports load errors', async () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    mocks.split = true;
    mount('/pl/spell-cards?spells=wish');
    expect(await screen.findAllByRole('article', { name: 'Życzenie' })).not.toHaveLength(
      1,
    );
    expect(screen.getAllByText('Życzenie (cd.)').length).toBeGreaterThan(0);
    act(() => void fonts.dispatchEvent(new Event('loadingdone')));
    cleanup();
    mocks.fail = true;
    clearSpellbookCatalog();
    mount('/spell-cards');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    cleanup();
    fonts.dispatchEvent(new Event('loadingdone'));
    Reflect.deleteProperty(document, 'fonts');
  });

  it('renders every kind of card block', () => {
    const spell = {
      ...(generatedItems('spells').find(
        (item) => (item as SpellEntry).id === 'fireball',
      ) as SpellEntry),
      level: 0,
      ritual: true,
      classes: undefined,
      entries: [
        { type: 'entries', name: 'Named', entries: ['Lead.', 'Follow.'] },
        { type: 'entries', name: 'Solo', entries: ['Only.'] },
        {
          type: 'entries',
          name: 'Nested',
          entries: [{ type: 'list', items: ['Item.'] }],
        },
        { type: 'entries', entries: ['Plain.'] },
        { type: 'table', colLabels: ['Roll'], rows: [['Sparks'], ['Smoke']] },
      ],
      entriesHigherLevel: undefined,
    } as unknown as SpellEntry;
    render(
      <MemoryRouter>
        <SpellCardSet spell={spell} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Evocation cantrip (ritual)')).toBeInTheDocument();
    for (const text of ['Lead.', 'Follow.', 'Only.', 'Item.', 'Plain.', 'Sparks'])
      expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByText('Smoke').closest('[data-card-table]')).not.toBeNull();
  });
});

describe('monster cards', () => {
  const encounter = (id: string, name: string, ids: string[]) => ({
    ...emptyEncounter(),
    id,
    name,
    monsters: ids.map((monster) => ({ id: monster }) as EncounterMonster),
  });

  it('builds a card list from search, encounters, and the address', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    useEncounterStore.getState().restore({
      draft: emptyEncounter(),
      selectedId: null,
      library: [
        encounter('e1', 'Empty', []),
        encounter('e2', 'Ambush', ['wolf', 'gone']),
      ],
    });
    mount('/dm/monster-cards?monsters=ogre,missing');
    expect(
      await screen.findByRole('heading', { name: 'Selected monsters (1)' }),
    ).toBeInTheDocument();
    const ogre = screen.getByRole('article', { name: 'Ogre' });
    expect(within(ogre).getByText('Initiative')).toBeInTheDocument();
    expect(within(ogre).getByText('STR')).toBeInTheDocument();
    expect(within(ogre).getByText('Actions')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Add monsters from the encounter' }),
    );
    fireEvent.change(screen.getByLabelText('Saved encounter'), {
      target: { value: 'e2' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Add monsters from the encounter' }),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/dm/monster-cards?monsters=ogre%2Cmissing%2Cwolf',
    );
    fireEvent.change(screen.getByLabelText('Search monsters'), {
      target: { value: 'goblin' },
    });
    const results = screen.getAllByRole('button', { name: /^Add Goblin/ });
    expect(results[0]).toHaveAccessibleName('Add Goblin (MM)');
    expect(screen.getByText('CR 1/4 - MM')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search monsters'), {
      target: { value: 'zzzz' },
    });
    expect(screen.getByText('No monsters match this search.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.change(screen.getByLabelText('Search monsters'), {
      target: { value: 'ogre' },
    });
    expect(screen.getByRole('button', { name: 'Add Ogre (XMM)' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Search monsters'), {
      target: { value: 'bandit' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Bandit (XMM)' }));
    expect(
      screen.getByRole('heading', { name: 'Selected monsters (3)' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sort by CR' }));
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/dm/monster-cards?monsters=bandit%2Cwolf%2Cogre',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wolf (XMM)' }));
    expect(
      screen.getByRole('heading', { name: 'Selected monsters (2)' }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Paper size'), { target: { value: 'a4' } });
    expect(document.querySelector('.hb-card-grid')).toHaveStyle({
      '--hb-paper-width': '210mm',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    await waitFor(() => expect(print).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Remove all' }));
    expect(screen.getByText('No monsters selected yet.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/dm\/monster-cards$/);
    useEncounterStore.getState().restore({
      draft: emptyEncounter(),
      selectedId: null,
      library: [],
    });
  });

  it('splits long stat blocks, searches English names, and retries loading', async () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    mocks.split = true;
    mount('/pl/dm/monster-cards?monsters=lich-mm');
    expect(await screen.findAllByRole('article', { name: 'Licz' })).not.toHaveLength(1);
    expect(screen.getAllByText('Licz (cd.)').length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Zapisane starcie')).toBeNull();
    fireEvent.change(screen.getByLabelText('Szukaj potworów'), {
      target: { value: 'adult red' },
    });
    expect(
      screen.getByRole('button', { name: /^Dodaj: .+ \(XMM\)$/ }),
    ).toBeInTheDocument();
    act(() => void fonts.dispatchEvent(new Event('loadingdone')));
    cleanup();
    mocks.fail = true;
    mount('/dm/monster-cards?monsters=ogre');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    mocks.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('article', { name: 'Ogre' })).not.toHaveLength(0);
    cleanup();
    fonts.dispatchEvent(new Event('loadingdone'));
    Reflect.deleteProperty(document, 'fonts');
  });

  it('renders every kind of monster card block', () => {
    const wolf = generatedItems('bestiary').find(
      (item) => (item as MonsterEntry).id === 'wolf',
    ) as MonsterEntry;
    render(
      <MemoryRouter>
        <MonsterCardSet
          monster={{
            ...wolf,
            size: '',
            alignment: '',
            initiative: '',
            crDisplay: '',
            saves: 'Dex +4',
            traits: [{ name: '', entries: ['Plain trait.'] }],
            spellcasting: [
              { name: 'Magic', entries: [{ type: 'list', items: ['Listed.'] }] },
            ],
            lairActions: ['Lair text.'],
          }}
        />
      </MemoryRouter>,
    );
    const card = screen.getByRole('article', { name: 'Wolf' });
    expect(within(card).queryByText('Initiative')).toBeNull();
    expect(within(card).getByText('1/4')).toBeInTheDocument();
    for (const text of [
      'Saving Throws',
      'Plain trait.',
      'Magic.',
      'Listed.',
      'Lair text.',
    ])
      expect(within(card).getByText(text)).toBeInTheDocument();
    expect(
      within(card).getByText('Beast', { selector: '.hb-card-subtitle' }),
    ).toBeInTheDocument();
  });

  it('prints spellcasting among the actions', () => {
    const lich = generatedItems('bestiary').find(
      (item) => (item as MonsterEntry).id === 'lich',
    ) as MonsterEntry;
    const blocks = monsterBlocks(lich).flatMap((block) =>
      block.kind === 'heading'
        ? [block.title]
        : block.kind === 'section'
          ? [block.name]
          : [],
    );
    const legendary = blocks.indexOf('legendaryActions');
    expect(blocks.indexOf('Frightening Gaze')).toBeGreaterThan(legendary);
    expect(blocks.indexOf('Protective Magic')).toBeGreaterThan(
      blocks.indexOf('reactions'),
    );
    expect(blocks.indexOf('Protective Magic')).toBeLessThan(legendary);
  });
});
