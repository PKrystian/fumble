import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { useCharacterStore } from '@/features/character/store';
import { setExtras } from '@/features/campaign/testCampaign';
import { clearSpellbookCatalog } from './catalog';
import {
  createSpellbook,
  SPELLBOOKS_KEY,
  serializeSpellbooks,
  type Spellbook,
  type SpellbookSettings,
  type SpellbookSpell,
} from './model';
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

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

const spell = (
  id: string,
  name: string,
  level: number,
  prepared = false,
): SpellbookSpell => ({
  id,
  name,
  level,
  prepared,
  classId: '',
});

function seed(
  settings: Partial<SpellbookSettings>,
  spells: SpellbookSpell[] = [],
): Spellbook {
  const full: SpellbookSettings = {
    name: 'Mira',
    edition: '2024',
    classId: 'wizard',
    subclass: '',
    level: 5,
    modifier: 4,
    multiclass: [],
    ...settings,
  };
  const book = createSpellbook(
    full,
    spells.map((item) => ({ ...item, classId: item.classId || full.classId })),
  );
  localStorage.setItem(
    SPELLBOOKS_KEY,
    serializeSpellbooks({ books: [book], activeId: null }),
  );
  useSpellbookStore.getState().reload();
  return book;
}

function mount(id: string, search = '') {
  render(
    <MemoryRouter initialEntries={[`/spellbooks/${id}${search}`]}>
      <Routes>
        <Route path="/spellbooks/:id" element={<SpellbookPage />} />
        <Route path="/spellbooks" element={<p>list</p>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const current = () => useSpellbookStore.getState().data.books[0]!;
const tile = (label: string) =>
  screen.getByText(label, { selector: '.stat-tile-label' }).parentElement!;

beforeEach(() => {
  localStorage.clear();
  useSpellbookStore.getState().reload();
  mocks.fail = false;
  clearSpellbookCatalog();
});

describe('spellbook page', () => {
  it('shows derived statistics, limits and the spells of a prepared caster', async () => {
    const book = seed({}, [
      spell('fireball', 'Fireball', 3, true),
      spell('shield', 'Shield', 1),
      spell('light', 'Light', 0),
      spell('cure-wounds', 'Cure Wounds', 1),
      spell('gone', 'Lost Spell', 2),
    ]);
    mount(book.id);
    expect(await screen.findByText('Save DC')).toBeInTheDocument();
    expect(tile('Save DC')).toHaveTextContent('15');
    expect(tile('Spell attack')).toHaveTextContent('+7');
    expect(tile('Proficiency bonus')).toHaveTextContent('+3');
    expect(tile('Intelligence')).toHaveTextContent('+4');
    expect(tile('Cantrips')).toHaveTextContent('1 / 4');
    expect(tile('Spells in the spellbook')).toHaveTextContent('4 / 14');
    expect(tile('Prepared spells')).toHaveTextContent('1 / 9');
    expect(screen.getByRole('heading', { name: 'Mira' })).toBeInTheDocument();
    expect(screen.getByText('Wizard 5 - D&D 2024 (5.5e)')).toBeInTheDocument();
    const cure = screen.getByRole('link', { name: 'Cure Wounds' }).closest('li')!;
    expect(within(cure).getByText('Not on the class list')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lost Spell' })).toHaveAttribute(
      'href',
      '/compendium/spells/gone/',
    );
    expect(screen.getByRole('heading', { name: 'Cantrips (1)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Print spell cards' })).toHaveAttribute(
      'href',
      '/spell-cards/?spells=light,cure-wounds,shield,gone,fireball',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Prepared: Shield' }));
    expect(tile('Prepared spells')).toHaveTextContent('2 / 9');
    fireEvent.click(screen.getByRole('button', { name: /Ready to cast/ }));
    expect(screen.queryByRole('link', { name: 'Cure Wounds' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Light' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove Shield' }));
    expect(screen.getByText('Shield removed from the spellbook.')).toBeInTheDocument();
    expect(current().spells.map((item) => item.id)).not.toContain('shield');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Shield restored.')).toBeInTheDocument();
    expect(current().spells.map((item) => item.id)).toContain('shield');
  });

  it('shows a filtered empty state when nothing is ready to cast', async () => {
    const book = seed({}, [spell('shield', 'Shield', 1)]);
    mount(book.id);
    fireEvent.click(await screen.findByRole('button', { name: /Ready to cast/ }));
    expect(screen.getByText('No spells are ready to cast.')).toBeInTheDocument();
  });

  it('spends, recovers and restores spell slots', async () => {
    const book = seed({});
    mount(book.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    const levelOne = within(panel).getByText('Level 1').closest('li')!;
    expect(levelOne).toHaveTextContent('4 / 4');
    const recover = within(panel).getByRole('button', { name: 'Recover a level 1 slot' });
    expect(recover).toBeDisabled();
    fireEvent.click(within(panel).getByRole('button', { name: 'Spend a level 1 slot' }));
    expect(levelOne).toHaveTextContent('3 / 4');
    fireEvent.click(recover);
    expect(levelOne).toHaveTextContent('4 / 4');
    fireEvent.click(within(panel).getByRole('button', { name: 'Spend a level 3 slot' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Short rest' }));
    expect(
      within(panel).getByText('Slots that return on a short rest were restored.'),
    ).toBeInTheDocument();
    expect(current().slotsUsed[2]).toBe(1);
    fireEvent.click(within(panel).getByRole('button', { name: 'Long rest' }));
    expect(within(panel).getByText('All spell slots restored.')).toBeInTheDocument();
    expect(current().slotsUsed[2]).toBe(0);
  });

  it('tracks Pact Magic for warlocks', async () => {
    const book = seed({ classId: 'warlock', modifier: 3 });
    mount(book.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    const pact = within(panel).getByText('Pact Magic, level 3').closest('li')!;
    expect(pact).toHaveTextContent('2 / 2');
    fireEvent.click(
      within(panel).getByRole('button', {
        name: 'Spend a level 3 slot that returns on a short rest',
      }),
    );
    expect(pact).toHaveTextContent('1 / 2');
    fireEvent.click(
      within(panel).getByRole('button', {
        name: 'Recover a level 3 slot that returns on a short rest',
      }),
    );
    fireEvent.click(
      within(panel).getByRole('button', {
        name: 'Spend a level 3 slot that returns on a short rest',
      }),
    );
    fireEvent.click(within(panel).getByRole('button', { name: 'Short rest' }));
    expect(pact).toHaveTextContent('2 / 2');
  });

  it('lists granted spells as always prepared and lets them be hidden', async () => {
    const life = (
      generatedItems('classes') as Array<{
        id: string;
        subclasses: Array<{ name: string; source: string }>;
      }>
    )
      .find((item) => item.id === 'cleric')!
      .subclasses.find((sub) => sub.name === 'Life Domain' && sub.source === 'XPHB')!;
    const book = seed(
      {
        classId: 'cleric',
        subclass: `${life.name}|${life.source}`,
        level: 3,
        modifier: 3,
      },
      [spell('bless', 'Bless', 1, true)],
    );
    mount(book.id);
    const bless = (await screen.findByRole('link', { name: 'Bless' })).closest('li')!;
    expect(within(bless).getByText('Life Domain: always prepared')).toBeInTheDocument();
    expect(tile('Prepared spells')).toHaveTextContent('0 / 6');
    fireEvent.click(within(bless).getByRole('button', { name: 'Hide Bless' }));
    expect(screen.getByText(/Bless hidden/)).toBeInTheDocument();
    expect(current().hiddenGranted).toEqual(['bless']);
    expect(tile('Prepared spells')).toHaveTextContent('1 / 6');
    fireEvent.click(
      screen.getByRole('button', { name: 'Show hidden granted spells (1)' }),
    );
    expect(current().hiddenGranted).toEqual([]);

    fireEvent.click(screen.getByRole('tab', { name: 'Class spell list' }));
    const list = screen.getByRole('region', { name: 'Class spell list' });
    fireEvent.change(within(list).getByRole('searchbox'), {
      target: { value: 'cure wounds' },
    });
    const row = within(list).getByRole('link', { name: 'Cure Wounds' }).closest('li')!;
    expect(within(row).getByText('Always prepared')).toBeInTheDocument();
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('browses and edits the class spell list with keyboard tabs', async () => {
    const book = seed({ level: 1, modifier: 3 });
    mount(book.id);
    const bookTab = await screen.findByRole('tab', { name: 'Spellbook' });
    expect(bookTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/No spells yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Class spell list' }));
    expect(screen.getByTestId('location')).toHaveTextContent('tab=list');
    const listTab = screen.getByRole('tab', { name: 'Class spell list' });
    expect(listTab).toHaveFocus();
    fireEvent.keyDown(listTab, { key: 'ArrowLeft' });
    expect(bookTab).toHaveFocus();
    fireEvent.keyDown(bookTab, { key: 'End' });
    expect(listTab).toHaveFocus();
    fireEvent.keyDown(listTab, { key: 'Home' });
    fireEvent.keyDown(bookTab, { key: 'ArrowRight' });
    fireEvent.keyDown(listTab, { key: 'x' });
    expect(listTab).toHaveAttribute('aria-selected', 'true');

    const list = screen.getByRole('region', { name: 'Class spell list' });
    expect(within(list).getByText(/^Spells: \d+$/)).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: /^Show \d+ more$/ }));
    const search = within(list).getByRole('searchbox', {
      name: 'Search the class spell list',
    });
    fireEvent.change(search, { target: { value: 'magic missile' } });
    fireEvent.click(
      within(list).getByRole('button', { name: 'Add Magic Missile to the spellbook' }),
    );
    expect(
      within(list).getByText('Magic Missile added to the spellbook.'),
    ).toBeInTheDocument();
    expect(current().spells).toEqual([
      {
        id: 'magic-missile',
        name: 'Magic Missile',
        level: 1,
        prepared: false,
        classId: 'wizard',
      },
    ]);
    fireEvent.click(
      within(list).getByRole('button', {
        name: 'Remove Magic Missile from the spellbook',
      }),
    );
    expect(current().spells).toEqual([]);
    fireEvent.change(search, { target: { value: 'fireball' } });
    expect(within(list).getByText('No spells match these filters.')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: 'Up to level 1' }));
    expect(within(list).getByRole('link', { name: 'Fireball' })).toBeInTheDocument();
    fireEvent.change(within(list).getByRole('combobox', { name: 'Spell level' }), {
      target: { value: '0' },
    });
    expect(within(list).getByText('No spells match these filters.')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: 'Clear search' }));
    expect(within(list).getByRole('link', { name: 'Light' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Spellbook' }));
    expect(screen.getByTestId('location')).not.toHaveTextContent('tab=');
  });

  it('counts known spells and warns when a limit is exceeded', async () => {
    const book = seed({ classId: 'bard-phb', edition: '2014', level: 1, modifier: 3 }, [
      spell('vicious-mockery-phb', 'Vicious Mockery', 0),
      spell('light-phb', 'Light', 0),
      spell('mending-phb', 'Mending', 0),
      spell('cure-wounds-phb', 'Cure Wounds', 1),
    ]);
    mount(book.id);
    expect(await screen.findByText('Known spells')).toBeInTheDocument();
    expect(tile('Known spells')).toHaveTextContent('1 / 4');
    expect(tile('Cantrips')).toHaveTextContent('3 / 2');
    expect(tile('Cantrips')).toHaveTextContent('Over the limit by 1');
    expect(screen.queryByRole('group', { name: 'Show spells' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Prepared:/ })).not.toBeInTheDocument();
  });

  it('edits the spellbook settings', async () => {
    const book = seed({});
    mount(book.id);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit spellbook' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit spellbook' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Grimoire' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Class level' }), {
      target: { value: '9' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(current()).toMatchObject({ name: 'Grimoire', level: 9 });
    expect(screen.getByRole('heading', { name: 'Grimoire' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit spellbook' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains missing classes and classes without spellcasting', async () => {
    const missing = seed({ classId: 'unknown' });
    const { unmount } = render(
      <MemoryRouter initialEntries={[`/spellbooks/${missing.id}`]}>
        <Routes>
          <Route path="/spellbooks/:id" element={<SpellbookPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      await screen.findByText(/class of this spellbook is not available/),
    ).toBeInTheDocument();
    unmount();
    const fighter = seed({ classId: 'fighter' });
    mount(fighter.id, '?tab=list');
    expect(
      await screen.findAllByText('This class and level do not cast spells yet.'),
    ).toHaveLength(2);
  });

  it('handles missing books, blocked storage and catalog failures', async () => {
    mount('missing');
    expect(
      screen.getByText('This spellbook does not exist in this browser.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All spellbooks' })).toHaveAttribute(
      'href',
      '/spellbooks/',
    );
  });

  it('reports unreadable storage on a book page', () => {
    localStorage.setItem(SPELLBOOKS_KEY, '{broken');
    useSpellbookStore.getState().reload();
    mount('any');
    expect(screen.getByText(/Spellbooks cannot be read right now/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('could not be read');
  });

  it('retries loading the catalog', async () => {
    mocks.fail = true;
    const book = seed({});
    mount(book.id);
    expect(
      await screen.findByText('Class and spell data could not be loaded.'),
    ).toBeInTheDocument();
    mocks.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Save DC')).toBeInTheDocument());
  });

  it('names granted class spells, unnamed books and levels without slots', async () => {
    const ranger = seed({ name: ' ', classId: 'ranger', level: 1, modifier: 2 });
    const { unmount } = render(
      <MemoryRouter initialEntries={[`/spellbooks/${ranger.id}`]}>
        <Routes>
          <Route path="/spellbooks/:id" element={<SpellbookPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Ranger: always prepared')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spellbook' })).toBeInTheDocument();
    unmount();
    const paladin = seed({ classId: 'paladin-phb', edition: '2014', level: 1 });
    mount(paladin.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    expect(within(panel).getByText('No spell slots at this level.')).toBeInTheDocument();
    expect(
      within(panel).queryByRole('button', { name: 'Long rest' }),
    ).not.toBeInTheDocument();
  });

  it('supports Fumble homebrew classes with their own spell lists', async () => {
    const claw = seed({
      classId: 'witch',
      subclass: 'Coven of the Claw|Fumble',
      level: 3,
    });
    const { unmount } = render(
      <MemoryRouter initialEntries={[`/spellbooks/${claw.id}?tab=list`]}>
        <Routes>
          <Route path="/spellbooks/:id" element={<SpellbookPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const list = await screen.findByRole('region', { name: 'Class spell list' });
    const search = within(list).getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'cackle' } });
    expect(within(list).getByRole('link', { name: 'Cackle' })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'guidance' } });
    expect(within(list).getByRole('link', { name: 'Guidance' })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'animal friendship' } });
    expect(within(list).getByText('Always prepared')).toBeInTheDocument();
    expect(tile('Wisdom')).toHaveTextContent('+4');
    unmount();
    const apothecary = seed({ classId: 'apothecary', level: 1, modifier: 3 });
    mount(apothecary.id);
    const panel = await screen.findByRole('region', { name: 'Spell slots' });
    expect(
      within(panel).getByText('Short rest slots, level 1').closest('li'),
    ).toHaveTextContent('1 / 1');
    expect(tile('Prepared spells')).toHaveTextContent('0 / 4');
  });
  it('offers Fumble spells and classes only when they are enabled or in the book', async () => {
    const book = seed({ classId: 'wizard', level: 5 }, [spell('cackle', 'Cackle', 0)]);
    mount(book.id, '?tab=list');
    const list = await screen.findByRole('region', { name: 'Class spell list' });
    const search = within(list).getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'belladonna' } });
    expect(within(list).queryByRole('link', { name: 'Breath of Belladonna' })).toBeNull();
    act(() => setExtras(true));
    expect(
      within(list).getByRole('link', { name: 'Breath of Belladonna' }),
    ).toBeInTheDocument();
    act(() => setExtras(false));
    fireEvent.click(screen.getByRole('button', { name: 'Edit spellbook' }));
    const dialog = screen.getByRole('dialog');
    const className = within(dialog).getByRole('combobox', { name: 'Class' });
    expect(within(className).queryByRole('option', { name: 'Witch' })).toBeNull();
    expect(within(className).getByRole('option', { name: 'Wizard' })).toBeInTheDocument();
  });
  it('names the characters linked to the book', async () => {
    const book = seed({ classId: 'wizard', level: 5 });
    const id = useCharacterStore.getState().addCharacter('Ada');
    useCharacterStore.getState().addCharacter('Other');
    act(() => useCharacterStore.getState().updateCharacter(id, { spellbookId: book.id }));
    mount(book.id);
    const link = await screen.findByRole('link', { name: 'Ada' });
    expect(link).toHaveAttribute('href', `/character/${id}/`);
    expect(screen.getByText('Linked with:')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Other' })).toBeNull();
    act(() => useCharacterStore.getState().updateCharacter(id, { name: ' ' }));
    expect(screen.getByRole('link', { name: 'Unnamed' })).toBeInTheDocument();
  });

  it('names the source of an extra spell in the language of the page', async () => {
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
    }));
    const book = seed({}, [{ ...spell('mage-armor', 'Mage Armor', 1, true) }]);
    act(() => {
      useSpellbookStore.getState().addSpell(book.id, {
        ...spell('fly', 'Fly', 3, true),
        source: 'Adept Magii',
      });
      useSpellbookStore.getState().addSpell(book.id, {
        ...spell('light', 'Light', 0, true),
        source: 'Lucky Ring',
      });
    });
    mount(book.id);
    expect(await screen.findByText(/Magic Initiate/)).toBeInTheDocument();
    expect(screen.queryByText(/Adept Magii/)).toBeNull();
    expect(screen.getByText(/Lucky Ring/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
