import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InitiativePlayerScreen } from './InitiativePlayerScreen';
import { INITIATIVE_KEY, serializeInitiative, type Combatant } from './model';
import {
  DEFAULT_SCREEN_OPTIONS,
  PLAYER_SCREEN_KEY,
  healthStatus,
  readScreenOptions,
  saveScreenOptions,
} from './playerScreen';

const row = (changes: Partial<Combatant>): Combatant => ({
  id: 'x',
  name: 'X',
  initiative: 10,
  ac: 12,
  hpCurrent: 10,
  hpMax: 10,
  conditions: '',
  isPlayer: false,
  ...changes,
});

const combatants = [
  row({
    id: 'a',
    name: 'Mira',
    initiative: 18,
    hpCurrent: 22,
    hpMax: 30,
    isPlayer: true,
    conditions: 'Blessed',
    conditionIds: ['prone'],
    effects: [
      { id: 'e1', name: 'Bless', rounds: 3, save: '' },
      { id: 'e2', name: 'Mage Armor', rounds: null, save: '' },
    ],
  }),
  row({ id: 'h', name: 'Assassin', initiative: 20, hidden: true }),
  row({
    id: 'b',
    name: 'Goblin Boss',
    initiative: 15,
    hpCurrent: 10,
    hpMax: 21,
    conditions: 'Prone',
  }),
  row({ id: 'c', name: ' ', initiative: null, hpCurrent: null, hpMax: 7 }),
  row({ id: 'd', name: 'Tor', initiative: 9, hpCurrent: 5, hpMax: null, isPlayer: true }),
];

function store(turnId: string | null, round = turnId ? 1 : 0, list = combatants) {
  localStorage.setItem(
    INITIATIVE_KEY,
    serializeInitiative({ combatants: list, round, turnId }),
  );
  window.dispatchEvent(new StorageEvent('storage', { key: INITIATIVE_KEY }));
}

function mount() {
  render(
    <MemoryRouter>
      <InitiativePlayerScreen />
    </MemoryRouter>,
  );
}

describe('player screen helpers', () => {
  it('describes health without numbers', () => {
    expect(healthStatus(row({ hpCurrent: null }))).toBeNull();
    expect(healthStatus(row({ hpCurrent: 0 }))).toBe('down');
    expect(healthStatus(row({ hpMax: null }))).toBeNull();
    expect(healthStatus(row({ hpMax: 0, hpCurrent: 3 }))).toBeNull();
    expect(healthStatus(row({ hpCurrent: 10 }))).toBe('unhurt');
    expect(healthStatus(row({ hpCurrent: 6 }))).toBe('wounded');
    expect(healthStatus(row({ hpCurrent: 5 }))).toBe('bloodied');
  });

  it('reads options with defaults', () => {
    expect(readScreenOptions(null)).toEqual(DEFAULT_SCREEN_OPTIONS);
    expect(readScreenOptions('{')).toEqual(DEFAULT_SCREEN_OPTIONS);
    expect(
      readScreenOptions('{"playerHealth":"x","monsterHealth":"numbers","conditions":1}'),
    ).toEqual(DEFAULT_SCREEN_OPTIONS);
    expect(
      readScreenOptions(
        '{"playerHealth":"status","monsterHealth":"hidden","conditions":false}',
      ),
    ).toEqual({ playerHealth: 'status', monsterHealth: 'hidden', conditions: false });
  });

  it('reports a failed save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(saveScreenOptions(DEFAULT_SCREEN_OPTIONS)).toBe(false);
    vi.restoreAllMocks();
  });
});

describe('InitiativePlayerScreen', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      value: undefined,
    });
  });

  it('waits for combat and follows the tracker', () => {
    mount();
    expect(screen.getByText('Waiting for the DM to start combat.')).toBeInTheDocument();
    act(() => store(null));
    expect(screen.getByText('Combat has not started')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Turn order' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      '18Mira22/30 HPProne, Bless (3 rounds), Mage Armor, Blessed',
      '15Goblin BossBloodiedProne',
      '9Tor5 HP',
      '-Unnamed',
    ]);
    expect(screen.queryByText('Assassin')).toBeNull();

    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    act(() => store('a'));
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    expect(screen.getByText('Now: Mira')).toBeInTheDocument();
    expect(screen.getByText('Up next: Goblin Boss')).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')[0]).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(scroll).toHaveBeenCalled();

    act(() => store('h'));
    expect(screen.queryByText(/^Now:/)).toBeNull();
    expect(screen.getByText('Up next: Mira')).toBeInTheDocument();

    act(() =>
      store(
        'a',
        1,
        combatants.map((row) =>
          row.name === 'Goblin Boss' ? { ...row, hpCurrent: 0 } : row,
        ),
      ),
    );
    expect(screen.getByText('Up next: Tor')).toBeInTheDocument();

    act(() => store('a', 2, [combatants[0]!]));
    expect(screen.getByText('Now: Mira')).toBeInTheDocument();
    expect(screen.queryByText(/^Up next:/)).toBeNull();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('applies the display options from the tracker', () => {
    store('a');
    mount();
    act(() => {
      saveScreenOptions({
        playerHealth: 'status',
        monsterHealth: 'hidden',
        conditions: false,
      });
    });
    const items = within(screen.getByRole('list', { name: 'Turn order' })).getAllByRole(
      'listitem',
    );
    expect(items.map((item) => item.textContent)).toEqual([
      '18MiraWounded',
      '15Goblin Boss',
      '9Tor',
      '-Unnamed',
    ]);
    act(() => {
      saveScreenOptions({
        playerHealth: 'hidden',
        monsterHealth: 'status',
        conditions: true,
      });
    });
    expect(items[0]).toHaveTextContent(
      '18MiraProne, Bless (3 rounds), Mage Armor, Blessed',
    );
    expect(localStorage.getItem(PLAYER_SCREEN_KEY)).toContain('"playerHealth":"hidden"');
  });

  it('treats blocked storage as unreadable and renders on the server', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    mount();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      renderToString(
        <MemoryRouter>
          <InitiativePlayerScreen />
        </MemoryRouter>,
      ),
    ).toContain('Waiting for the DM to start combat.');
  });

  it('explains unreadable data', () => {
    localStorage.setItem(INITIATIVE_KEY, '{');
    mount();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Initiative data in this browser cannot be read.',
    );
  });

  it('hides the full screen button when the browser does not allow it', () => {
    mount();
    expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to Initiative' })).toBeInTheDocument();
  });

  it('enters and leaves full screen', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      value: true,
    });
    let element: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => element,
    });
    const request = vi.fn(() => {
      element = document.querySelector('.page-shell');
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    const exit = vi.fn(() => {
      element = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.reject(new Error('denied'));
    });
    HTMLElement.prototype.requestFullscreen = request;
    document.exitFullscreen = exit;
    store('a');
    mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    });
    expect(request).toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Back to Initiative' })).toBeNull();
    expect(screen.getByText('Now: Mira')).toHaveClass('text-7xl');
    expect(screen.getByText('Bloodied')).toHaveClass('text-2xl');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }));
    });
    expect(exit).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument();
  });
});
