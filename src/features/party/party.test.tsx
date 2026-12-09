import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARACTERS_KEY, serializeCharacters } from '@/features/character/characterData';
import { createCharacter, type Character } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { emptyEncounterData } from '@/features/dm/encounterModel';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { characterCombatant } from '@/features/initiative/characterCombatant';
import { emptyInitiative } from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { useLiveHost } from '@/features/live/hostStore';
import { partyGroups } from './party';
import { PartyPage } from './PartyPage';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id }),
}));
vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: (category: { id: string }) => ({
    status: 'ready',
    items:
      category.id === 'classes' ? [{ id: 'wizard', name: 'Wizard', source: 'XPHB' }] : [],
  }),
}));

function Location() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

function hero(name: string, changes: Partial<Character> = {}): Character {
  return {
    ...createCharacter(name),
    hp: { current: 10, max: 12, temp: 0 },
    ...changes,
  };
}

function seed(characters: Character[]) {
  localStorage.setItem(
    CHARACTERS_KEY,
    serializeCharacters({
      characters: Object.fromEntries(characters.map((c) => [c.id, c])),
      order: characters.map((c) => c.id),
    }),
  );
  useCharacterStore.getState().reloadStored();
}

function mount() {
  render(
    <MemoryRouter initialEntries={['/dm/party']}>
      <Routes>
        <Route path="/dm/party" element={<PartyPage />} />
        <Route path="/dm/encounter" element={<p>encounter</p>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const stat = (card: HTMLElement, label: string) =>
  within(card).getByText(label).nextElementSibling!.textContent;

const cards = () =>
  screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

describe('party overview', () => {
  beforeEach(() => {
    localStorage.clear();
    seed([]);
    useLiveHost.setState({ players: {} });
    useInitiativeStore.getState().reloadStored();
    useInitiativeStore.getState().restore(emptyInitiative());
    useEncounterStore.getState().restore(emptyEncounterData());
  });

  it('groups player characters by level', () => {
    expect(partyGroups([{ level: 3 }, { level: 1 }, { level: 3 }])).toEqual([
      { id: 'level-1', count: '1', level: '1' },
      { id: 'level-3', count: '2', level: '3' },
    ]);
  });

  it('names unnamed characters in initiative', () => {
    expect(characterCombatant(createCharacter(' '), (key) => key).name).toBe(
      'initiative.unnamed',
    );
  });

  it('explains when there is nobody to show', () => {
    seed([hero('Dungeon Master', { role: 'dm' })]);
    mount();
    expect(screen.getByText(/no player characters yet/)).toBeInTheDocument();
  });

  it('shows each player character with combat numbers and status', () => {
    seed([
      hero('Ada', {
        className: 'wizard',
        level: 3,
        spellcastingAbility: 'int',
        abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
        hp: { current: 0, max: 18, temp: 0 },
        deathSaves: { successes: 1, failures: 2 },
        concentration: 'Bless',
        conditionIds: ['prone'],
        exhaustion: 1,
        inspiration: true,
        languages: 'Common, Elvish',
        portrait: 'data:image/png;base64,AA==',
      }),
      hero('', { level: 1, hp: { current: 5, max: 8, temp: 3 } }),
      hero('DM', { role: 'dm' }),
    ]);
    mount();
    expect(cards()).toEqual(['Ada', 'Unnamed']);
    const ada = screen.getByRole('heading', { name: 'Ada' }).closest('li')!;
    expect(within(ada).getByRole('link', { name: 'Ada' })).toHaveAttribute(
      'href',
      expect.stringContaining('/character/'),
    );
    expect(within(ada).getByText('Level 3 - Wizard')).toBeInTheDocument();
    expect(within(ada).getByText('Down: 1 successes, 2 failures')).toBeInTheDocument();
    expect(
      within(within(ada).getByRole('list', { name: 'Status of Ada' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(4);
    expect(within(ada).getByText('Languages: Common, Elvish')).toBeInTheDocument();
    expect(stat(ada, 'Spell DC')).toBe('13');
    expect(stat(ada, 'AC')).toBe('12');
    const other = screen.getByRole('heading', { name: 'Unnamed' }).closest('li')!;
    expect(stat(other, 'Spell DC')).toBe('-');
    expect(within(other).getByText('+3 temp')).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Party summary' });
    expect(stat(summary, 'Characters')).toBe('2');
  });

  it('filters by folder and includes live session players', () => {
    const live = hero('Remote', { level: 4 });
    seed([hero('Ada', { folder: 'Tuesday' }), hero('Bo', { folder: 'Friday' })]);
    useLiveHost.setState({
      players: {
        p: { id: 'p', character: live, joinedAt: 1 },
        q: { id: 'q', character: null, joinedAt: 2 },
      },
    });
    mount();
    expect(cards()).toEqual(['Ada', 'Bo', 'Remotelive']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Folder' }), {
      target: { value: 'Tuesday' },
    });
    expect(cards()).toEqual(['Ada', 'Remotelive']);
    expect(screen.queryByRole('link', { name: 'Remote' })).toBeNull();
    useLiveHost.setState({ players: {} });
  });

  it('adds the party to initiative once and sends it to the encounter calculator', () => {
    seed([hero('Ada', { level: 2 }), hero('Bo', { level: 2 }), hero('Cy', { level: 5 })]);
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Add party to initiative' }));
    expect(
      screen.getByText('Added 3 characters to initiative. Already there: 0.'),
    ).toBeInTheDocument();
    expect(useInitiativeStore.getState().combatants.map((row) => row.name)).toEqual([
      'Ada',
      'Bo',
      'Cy',
    ]);
    expect(screen.getByRole('link', { name: 'Open initiative' })).toHaveAttribute(
      'href',
      '/dm/initiative/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add party to initiative' }));
    expect(screen.getByText(/already in initiative/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Use in encounter calculator' }));
    expect(useEncounterStore.getState().data.draft.party).toEqual([
      { id: 'level-2', count: '2', level: '2' },
      { id: 'level-5', count: '1', level: '5' },
    ]);
    expect(screen.getByTestId('location')).toHaveTextContent('/dm/encounter');
  });

  it('reports when initiative cannot take the party', () => {
    seed([hero('Ada')]);
    const original = useInitiativeStore.getState().addCombatants;
    useInitiativeStore.setState({ addCombatants: () => false });
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Add party to initiative' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Initiative could not be saved.');
    useInitiativeStore.setState({ addCombatants: original });
  });
});
