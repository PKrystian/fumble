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
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeDeck } from '@/data/transform/normalize';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { DeckDetail } from '@/features/compendium/details';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { useLightbox } from '@/features/ui/lightboxStore';
import { BackstoryPage } from './BackstoryPage';
import { useBackstoryStore } from './backstoryStore';
import { DeckDrawPage } from './DeckDrawPage';
import { loadPlayableDecks } from './decks';
import { useDeckStore } from './deckStore';
import { DEFAULT_LIFE_OPTIONS, loadLifeTables } from './lifegen';
import { NameGeneratorPage } from './NameGeneratorPage';
import { createNpc, emptyNpcs, NPC_LIMIT } from '@/features/npcs/model';
import { useNpcsStore } from '@/features/npcs/store';
import { loadNameSets } from './names';
import { useLocalizedData } from './useLocalizedData';

const mocks = vi.hoisted(() => ({
  fail: false,
  items: null as null | ((id: string, items: unknown[]) => unknown[]),
}));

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
              : Promise.resolve(
                  mocks.items ? mocks.items(id, generatedItems(id)) : generatedItems(id),
                ),
        }
      );
    },
  };
});

const clipboard = { writeText: vi.fn<(text: string) => Promise<void>>() };

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function mount(element: React.ReactNode, path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="*" element={element} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
  clipboard.writeText.mockReset();
  clipboard.writeText.mockResolvedValue(undefined);
  localStorage.clear();
  mocks.fail = false;
  mocks.items = null;
  loadNameSets.clear();
  loadPlayableDecks.clear();
  loadLifeTables.clear();
  useDeckStore.setState({ deckId: '', decks: {} });
  useBackstoryStore.setState({ options: DEFAULT_LIFE_OPTIONS, result: null });
  useCharacterStore.setState({ characters: {}, order: [] });
  useContentModeStore.setState({ mode: 'all' });
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('localized data hook', () => {
  function Probe({ load }: { load: (locale: string) => Promise<string> }) {
    const { status, data, retry } = useLocalizedData(load);
    const navigate = useNavigate();
    return (
      <>
        <output data-testid="probe">{`${status}:${data}`}</output>
        <button type="button" onClick={retry}>
          again
        </button>
        <button type="button" onClick={() => navigate('/pl/x')}>
          polish
        </button>
      </>
    );
  }

  function deferred() {
    const calls: Array<{
      locale: string;
      resolve: (v: string) => void;
      reject: () => void;
    }> = [];
    const load = (locale: string) =>
      new Promise<string>((resolve, reject) =>
        calls.push({ locale, resolve, reject: () => reject(new Error('x')) }),
      );
    return { calls, load };
  }

  it('follows the locale, reports errors, and retries', async () => {
    const { calls, load } = deferred();
    mount(<Probe load={load} />, '/x');
    const probe = screen.getByTestId('probe');
    expect(probe).toHaveTextContent('loading:null');
    await act(async () => calls[0]!.resolve('en'));
    expect(probe).toHaveTextContent('ready:en');
    fireEvent.click(screen.getByRole('button', { name: 'polish' }));
    expect(probe).toHaveTextContent('loading:null');
    await act(async () => calls[1]!.reject());
    expect(probe).toHaveTextContent('error:null');
    fireEvent.click(screen.getByRole('button', { name: 'again' }));
    expect(probe).toHaveTextContent('loading:null');
    await act(async () => calls[2]!.resolve('pl'));
    expect(probe).toHaveTextContent('ready:pl');
  });

  it('ignores results after unmounting', async () => {
    const { calls, load } = deferred();
    mount(<Probe load={load} />, '/x');
    cleanup();
    mount(<Probe load={load} />, '/x');
    cleanup();
    await act(async () => {
      calls[0]!.resolve('en');
      calls[1]!.reject();
    });
    expect(screen.queryByTestId('probe')).toBeNull();
  });
});

describe('name generator', () => {
  it('shows a load error and retries', async () => {
    mocks.fail = true;
    mount(<NameGeneratorPage />, '/dm/names');
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the tables.',
    );
    mocks.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Name list')).toBeInTheDocument();
  });

  it('generates names with surnames and copies them', async () => {
    mount(<NameGeneratorPage />, '/dm/names');
    const list = await screen.findByLabelText('Name list');
    expect(screen.getByText('Choose a list and generate names.')).toBeInTheDocument();
    expect(screen.getByLabelText('Surname')).toHaveDisplayValue('Clan');
    fireEvent.click(screen.getByRole('button', { name: 'Generate names' }));
    const names = screen.getAllByRole('listitem');
    expect(names).toHaveLength(10);
    expect(names[0]).toHaveTextContent('Akra Akambherylliax');

    fireEvent.click(
      within(names[0]!).getByRole('button', { name: 'Copy Akra Akambherylliax' }),
    );
    await waitFor(() =>
      expect(
        within(names[0]!).getByRole('button', { name: 'Copied' }),
      ).toBeInTheDocument(),
    );
    expect(clipboard.writeText).toHaveBeenCalledWith('Akra Akambherylliax');
    fireEvent.click(screen.getByRole('button', { name: 'Copy all' }));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Copied' })).toHaveLength(1),
    );
    expect(clipboard.writeText).toHaveBeenLastCalledWith(
      Array(10).fill('Akra Akambherylliax').join('\n'),
    );
    clipboard.writeText.mockRejectedValue(new Error('denied'));
    fireEvent.click(within(names[1]!).getByRole('button', { name: /^Copy / }));
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(3));
    expect(screen.getAllByRole('button', { name: 'Copied' })).toHaveLength(1);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not copy');

    fireEvent.change(screen.getByLabelText('Table'), { target: { value: '2' } });
    expect(screen.getByLabelText('Surname')).toHaveDisplayValue('No surname');
    fireEvent.change(screen.getByLabelText('Surname'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate names' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Copy all' })).toBeNull();
    expect(screen.getByRole('listitem')).toHaveTextContent('Akambherylliax Akra');
    fireEvent.change(screen.getByLabelText('Surname'), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate names' }));
    expect(screen.getByRole('listitem')).toHaveTextContent(/^Akambherylliax$/);

    fireEvent.change(list, { target: { value: 'name-human-xge' } });
    expect(screen.getByLabelText('Surname')).toHaveDisplayValue('No surname');
    expect(screen.getByRole('link', { name: 'View the tables' })).toHaveAttribute(
      'href',
      '/compendium/names/name-human-xge/',
    );
  });

  it('saves generated names as NPCs', async () => {
    useNpcsStore.setState(emptyNpcs());
    mount(<NameGeneratorPage />, '/dm/names');
    await screen.findByLabelText('Name list');
    fireEvent.click(screen.getByRole('button', { name: 'Generate names' }));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Save Akra Akambherylliax as an NPC' })[0]!,
    );
    const npc = useNpcsStore.getState().npcs[0]!;
    expect(npc).toMatchObject({ name: 'Akra Akambherylliax' });
    expect(npc.species).not.toBe('');
    expect(
      screen.getByText('Akra Akambherylliax was saved as an NPC.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in NPCs' })).toHaveAttribute(
      'href',
      `/npcs/?npc=${npc.id}`,
    );
    act(() =>
      useNpcsStore.setState({
        npcs: Array.from({ length: NPC_LIMIT }, (_, index) => ({
          ...createNpc(),
          id: `n${index}`,
        })),
      }),
    );
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Save Akra Akambherylliax as an NPC' })[1]!,
    );
    expect(screen.queryByText(/was saved as an NPC/)).not.toBeInTheDocument();
  });

  it('uses Polish table names', async () => {
    mount(<NameGeneratorPage />, '/pl/dm/names');
    expect(await screen.findByLabelText('Lista imion')).toBeInTheDocument();
    expect(screen.getByLabelText('Nazwisko')).not.toHaveDisplayValue('Clan');
  });
});

describe('card decks', () => {
  it('draws, browses history, and shuffles the deck back', async () => {
    mount(<DeckDrawPage />, '/dm/decks');
    const select = await screen.findByLabelText('Choose a deck');
    expect(select).toHaveDisplayValue("Deck of Many Things (DMG'24)");
    expect(screen.getByText('22 of 22 cards in the deck')).toBeInTheDocument();
    expect(screen.getByText('No card drawn yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shuffle all cards back' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Draw a card' }));
    expect(screen.getByText('22 of 22 cards in the deck')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Balance' })).toBeInTheDocument();
    expect(screen.getByText('Returns to the deck')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Balance' }));
    expect(useLightbox.getState().src).toContain('balance.webp');
    const image = screen.getByRole('img', { name: 'Balance' });
    fireEvent.error(image);
    expect(image).toHaveStyle({ display: 'none' });

    vi.mocked(Math.random).mockReturnValue(6 / 20 + 0.01);
    fireEvent.click(screen.getByRole('button', { name: 'Draw a card' }));
    expect(screen.getByText('21 of 22 cards in the deck')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fool' })).toBeInTheDocument();
    expect(screen.queryByText('Returns to the deck')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Fool', pressed: true }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Balance', pressed: false }));
    expect(screen.getByRole('heading', { name: 'Balance' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Fool' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Shuffle all cards back' }));
    expect(screen.getByText('22 of 22 cards in the deck')).toBeInTheDocument();
    expect(screen.queryByText('History')).toBeNull();

    fireEvent.change(select, { target: { value: 'condition-cards' } });
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/dm/decks?deck=condition-cards',
    );
    expect(useDeckStore.getState().deckId).toBe('condition-cards');
    expect(screen.getByRole('link', { name: 'Deck rules' })).toHaveAttribute(
      'href',
      '/compendium/decks/condition-cards/',
    );
  });

  it('reports an empty deck and keeps cards without text', async () => {
    useDeckStore.setState({
      deckId: 'magic-charm-cards',
      decks: { 'magic-charm-cards': { removed: [3], history: [5] } },
    });
    mocks.items = (id, items) =>
      id === 'decks'
        ? items.map((item) =>
            (item as { id: string }).id === 'magic-charm-cards'
              ? {
                  ...(item as object),
                  cards: [{ name: 'Blank', entries: [] }],
                }
              : item,
          )
        : items;
    mount(<DeckDrawPage />, '/dm/decks');
    expect(await screen.findByText('1 of 1 cards in the deck')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shuffle all cards back' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Draw a card' }));
    expect(screen.getByRole('heading', { name: 'Blank' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(
      screen.getByText('The deck is empty. Shuffle the cards back to keep drawing.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Draw a card' })).toBeDisabled();
  });

  it('picks decks from the URL, the edition, or the first one', async () => {
    useContentModeStore.setState({ mode: '2014' });
    mount(<DeckDrawPage />, '/pl/dm/decks?deck=missing');
    expect(await screen.findByLabelText('Wybierz talię')).toHaveDisplayValue(/\(BMT\)$/);
    cleanup();
    useContentModeStore.setState({ mode: 'all' });
    mocks.items = (id, items) =>
      id === 'decks'
        ? items.filter(
            (item) => !(item as { id: string }).id.startsWith('deck-of-many-things'),
          )
        : items;
    loadPlayableDecks.clear();
    mount(<DeckDrawPage />, '/dm/decks?deck=tarot-deck');
    expect(await screen.findByLabelText('Choose a deck')).toHaveDisplayValue(
      'Tarot Deck (TD)',
    );
    cleanup();
    mount(<DeckDrawPage />, '/dm/decks');
    expect(await screen.findByLabelText('Choose a deck')).toHaveDisplayValue(
      'Combat Step by Step Cards (ESK)',
    );
  });

  it('says when no deck has cards', async () => {
    mocks.items = (id, items) => (id === 'decks' ? [] : items);
    mount(<DeckDrawPage />, '/dm/decks');
    expect(
      await screen.findByText(
        'No decks with cards are available in the current edition.',
      ),
    ).toBeInTheDocument();
  });

  it('lists cards in the compendium', () => {
    render(
      <MemoryRouter>
        <DeckDetail
          deck={{
            ...normalizeDeck({ name: 'Deck', source: 'XDMG', entries: [] }),
            cards: [
              { name: 'Sun', entries: ['Bright.'] },
              { name: 'Void', entries: [] },
            ],
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Cards' })).toBeInTheDocument();
    expect(screen.getByText('Bright.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Void' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Draw cards' })).toHaveAttribute(
      'href',
      '/dm/decks/?deck=deck',
    );
  });
});

describe('backstory generator', () => {
  it('generates a backstory, copies it, and adds it to a character', async () => {
    const hero = createCharacter('Mira');
    const other = createCharacter('Tor');
    useCharacterStore.setState({
      characters: { [other.id]: other, [hero.id]: { ...hero, notes: 'Old notes' } },
      order: ['missing', other.id, hero.id],
    });
    mount(<BackstoryPage />, '/backstory');
    const race = await screen.findByLabelText('Race');
    expect(
      screen.getByText('Choose options or leave them random, then generate a backstory.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as text' })).toBeDisabled();
    fireEvent.change(race, { target: { value: 'elf' } });
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'sage' } });
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'wizard' } });
    fireEvent.change(screen.getByLabelText('Age'), { target: { value: '3' } });
    expect(useBackstoryStore.getState().options.age).toBe(3);
    fireEvent.change(screen.getByLabelText('Age'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Charisma modifier'), {
      target: { value: '2' },
    });
    expect(useBackstoryStore.getState().options).toMatchObject({
      race: 'elf',
      background: 'sage',
      className: 'wizard',
      age: null,
      charisma: 2,
    });

    vi.mocked(Math.random).mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Generate backstory' }));
    expect(screen.getByText('Elf, Sage, Wizard')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Origins' })).toBeInTheDocument();
    expect(screen.getAllByText('Sibling 1')[0]).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: "Xanathar's Guide to Everything" }),
    ).toHaveAttribute('href', '/books/xge/');

    fireEvent.click(screen.getByRole('button', { name: 'Copy as text' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument(),
    );
    const text = clipboard.writeText.mock.calls[0]![0];
    expect(
      text.startsWith('Race: Elf\nBackground: Sage\nClass: Wizard\n\nOrigins\n'),
    ).toBe(true);
    clipboard.writeText.mockRejectedValue(new Error('denied'));
    fireEvent.click(screen.getByRole('button', { name: 'Copied' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copy as text' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('could not copy');

    fireEvent.click(screen.getByRole('button', { name: 'Add to character notes' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: hero.id },
    });
    expect(
      within(dialog).getByText('The backstory is added at the end of the notes of Mira.'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(useCharacterStore.getState().characters[hero.id]!.notes).toBe(
      `Old notes\n\n${text}`,
    );
    expect(screen.getByText('Backstory added to the notes of Mira.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the character' })).toHaveAttribute(
      'href',
      `/character/${hero.id}/?tab=notes`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add to character notes' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the dialog safe without characters and shows Polish text', async () => {
    mount(<BackstoryPage />, '/pl/backstory');
    fireEvent.click(await screen.findByRole('button', { name: 'Generuj historię' }));
    expect(
      screen.getByRole('heading', { name: 'Rodzina i dzieciństwo' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj do notatek postaci' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Dodaj' })).toBeDisabled();
    fireEvent.submit(dialog.querySelector('form')!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
