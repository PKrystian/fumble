import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { INITIATIVE_KEY, type Combatant } from '@/features/initiative/model';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { BattleMapPage } from './BattleMapPage';
import { BattleMapPlayerScreen } from './BattleMapPlayerScreen';
import { useBattleMapStore } from './store';

const image = vi.hoisted(() => ({ error: '', aspect: 2 }));
vi.mock('./image', () => ({
  useImageAspect: () => null,
  imageAspect: () =>
    image.aspect ? Promise.resolve(image.aspect) : Promise.reject(new Error('read')),
  loadMapImage: () =>
    image.error
      ? Promise.reject(new Error(image.error))
      : Promise.resolve('data:image/png;base64,AA'),
}));

const row = (id: string, changes: Partial<Combatant> = {}): Combatant => ({
  id,
  name: id,
  initiative: 10,
  ac: null,
  hpCurrent: 10,
  hpMax: 10,
  conditions: '',
  isPlayer: false,
  ...changes,
});

function seedInitiative(
  combatants: Combatant[],
  turnId: string | null = null,
  round = 0,
) {
  localStorage.setItem(
    INITIATIVE_KEY,
    JSON.stringify({ state: { combatants, round, turnId }, version: 2 }),
  );
  window.dispatchEvent(new StorageEvent('storage', { key: INITIATIVE_KEY }));
}

function mount(players = false) {
  render(
    <MemoryRouter>
      {players ? <BattleMapPlayerScreen /> : <BattleMapPage />}
      <ConfirmDialog />
    </MemoryRouter>,
  );
}

const map = () => screen.getByRole('group', { name: 'Battle map' });
const state = () => useBattleMapStore.getState();
const at = (x: number, y: number) => ({
  clientX: x * 40 + 20,
  clientY: y * 40 + 20,
  pointerId: 1,
});

beforeEach(() => {
  state().reset();
  localStorage.removeItem(INITIATIVE_KEY);
  vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 800,
    height: 600,
  } as DOMRect);
});

afterEach(() => vi.restoreAllMocks());

describe('battle map', () => {
  it('adds tokens from Initiative and by name, moves and edits them', async () => {
    const user = userEvent.setup();
    seedInitiative(
      [
        row('mira', { isPlayer: true, name: 'Mira' }),
        row('ogre', { name: 'Ogre', hpCurrent: 0 }),
        row('lair', { lair: true }),
      ],
      'ogre',
      1,
    );
    mount();
    expect(
      screen.getByText('No tokens yet. Add them from Initiative or by name.'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Add tokens from Initiative' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Tokens added from Initiative: 2.',
    );
    await user.click(screen.getByRole('button', { name: 'Add tokens from Initiative' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Every Initiative participant already has a token.',
    );
    await user.click(screen.getByRole('button', { name: 'Add token' }));
    const name = screen.getByLabelText('Token name');
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription('Enter a token name.');
    await user.type(name, 'Barrel{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Added Barrel.');
    expect(name).toHaveValue('');

    const mira = within(map()).getByRole('button', { name: 'Mira, column 1, row 1, M' });
    expect(within(map()).getByRole('button', { name: /^Ogre/ })).toHaveAttribute(
      'opacity',
      '0.45',
    );
    fireEvent.focus(within(map()).getByRole('button', { name: /^Ogre/ }));
    expect(screen.getByRole('button', { name: 'Ogre', pressed: true })).toBeVisible();
    fireEvent.keyDown(mira, { key: 'ArrowRight' });
    fireEvent.keyDown(within(map()).getByRole('button', { name: /^Mira/ }), {
      key: 'ArrowDown',
    });
    fireEvent.keyDown(within(map()).getByRole('button', { name: /^Mira/ }), { key: 'x' });
    fireEvent.keyDown(within(map()).getByRole('button', { name: /^Mira/ }), {
      key: 'Enter',
    });
    expect(state().tokens[0]).toMatchObject({ x: 1, y: 1 });
    expect(screen.getByRole('button', { name: 'Mira', pressed: true })).toBeVisible();
    expect(screen.getByText('60 ft')).toBeVisible();

    fireEvent.change(screen.getByRole('combobox', { name: 'Size of Mira' }), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Color of Mira' }), {
      target: { value: 'green' },
    });
    await user.click(screen.getByRole('checkbox', { name: 'Hide from players' }));
    expect(state().tokens[0]).toMatchObject({ size: 2, color: 'green', hidden: true });

    await user.click(screen.getByRole('button', { name: 'Ogre' }));
    expect(
      screen.getByRole('checkbox', { name: 'Hide from players' }),
    ).not.toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Remove Barrel' }));
    await user.click(screen.getByRole('button', { name: 'Remove Ogre' }));
    expect(state().tokens.map((token) => token.name)).toEqual(['Mira']);
    expect(screen.queryByRole('combobox', { name: /Size of/ })).toBeNull();
  });

  it('drags tokens, measures distances and paints the fog', async () => {
    const user = userEvent.setup();
    mount();
    state().addToken({
      name: 'Wolf',
      size: 2,
      color: 'gray',
      combatantId: null,
      hidden: false,
      x: 2,
      y: 2,
    });
    await act(async () => undefined);
    const board = map();
    fireEvent.pointerDown(board, at(9, 9));
    fireEvent.pointerMove(board, at(9, 9));
    fireEvent.pointerUp(board);
    expect(state().tokens[0]).toMatchObject({ x: 2, y: 2 });
    fireEvent.pointerDown(board, at(3, 3));
    fireEvent.pointerMove(board, { clientX: 5000, clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(board, at(19, 0));
    fireEvent.pointerUp(board);
    expect(state().tokens[0]).toMatchObject({ x: 18, y: 0 });
    fireEvent.pointerMove(board, at(1, 1));

    await user.click(screen.getByRole('button', { name: 'Measure' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Drag from one space/);
    fireEvent.pointerDown(board, at(0, 0));
    fireEvent.pointerMove(board, at(6, 2));
    expect(within(board).getByText('Distance: 30 ft (6 spaces)')).toBeInTheDocument();
    fireEvent.pointerUp(board);
    expect(screen.getByRole('status')).toHaveTextContent('Distance: 30 ft (6 spaces)');

    const revealAll = screen.getByRole('button', { name: 'Reveal all' });
    expect(revealAll).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Fog of war for players' }));
    await user.click(screen.getByRole('button', { name: 'Reveal' }));
    fireEvent.pointerDown(board, at(0, 0));
    fireEvent.pointerMove(board, at(1, 1));
    fireEvent.pointerUp(board);
    expect(state().revealed).toEqual(['0-1', '20-21']);
    await user.click(screen.getByRole('button', { name: 'Cover' }));
    fireEvent.pointerDown(board, at(0, 0));
    fireEvent.pointerUp(board);
    expect(state().revealed).toEqual(['1', '20-21']);
    await user.click(revealAll);
    expect(state().revealed).toEqual(['0-299']);
    await user.click(screen.getByRole('button', { name: 'Cover all' }));
    expect(state().revealed).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Wolf' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Reveal radius' }), {
      target: { value: '1' },
    });
    await user.click(screen.getByRole('button', { name: 'Reveal around' }));
    expect(state().revealed).toEqual(['17-19', '37-39', '57-59']);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Revealed the area around Wolf.',
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Space size' }), {
      target: { value: '24' },
    });
    expect(board).toHaveAttribute('width', '480');
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    } as DOMRect);
    fireEvent.pointerDown(board, at(0, 0));
    expect(state().revealed).toEqual(['17-19', '37-39', '57-59']);
  });

  it('changes the grid, the background, and clears the map', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText('Map settings'));
    const columns = screen.getByRole('textbox', { name: 'Columns' });
    await user.clear(columns);
    await user.type(columns, '61');
    await user.click(screen.getByRole('button', { name: 'Apply size' }));
    expect(columns).toHaveAccessibleDescription(
      'Use 5 to 60 columns and rows and 1 to 100 feet per space.',
    );
    await user.clear(columns);
    await user.type(columns, '8');
    const feet = screen.getByRole('textbox', { name: 'Feet per space' });
    await user.clear(feet);
    await user.type(feet, '10');
    await user.click(screen.getByRole('button', { name: 'Apply size' }));
    expect(state()).toMatchObject({ columns: 8, rows: 15, cellFeet: 10 });
    expect(screen.getByRole('status')).toHaveTextContent(
      'The grid has 8 columns and 15 rows.',
    );

    const input = screen.getByLabelText('Background image');
    fireEvent.change(input, { target: { files: [] } });
    await user.upload(input, new File(['x'], 'map.png', { type: 'image/png' }));
    expect(await screen.findByText('Background image added.')).toBeVisible();
    expect(map().querySelector('image')).toHaveAttribute(
      'href',
      'data:image/png;base64,AA',
    );
    image.error = 'size';
    await user.upload(input, new File(['x'], 'map.png', { type: 'image/png' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/too large/);
    image.error = 'other';
    await user.upload(input, new File(['x'], 'map.png', { type: 'image/png' }));
    expect(await screen.findByText('The image could not be read.')).toBeVisible();
    image.error = '';
    await user.click(screen.getByRole('button', { name: 'Remove background' }));
    expect(state().image).toBe('');

    await user.click(screen.getByRole('button', { name: 'Clear the map' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(state().columns).toBe(8);
    await user.click(screen.getByRole('button', { name: 'Clear the map' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Clear the map',
      }),
    );
    expect(state().columns).toBe(20);
    expect(screen.getByRole('textbox', { name: 'Columns' })).toHaveValue('20');
    expect(screen.getByRole('status')).toHaveTextContent('The map is cleared.');
  });

  it('keeps the token limit and locks hiding for hidden participants', async () => {
    const user = userEvent.setup();
    seedInitiative([row('ghost', { hidden: true })]);
    useBattleMapStore.setState({
      tokens: Array.from({ length: 200 }, (_, index) => ({
        id: String(index),
        name: 'T' + index,
        x: index % 20,
        y: Math.floor(index / 20),
        size: 1,
        color: 'gray' as const,
        combatantId: index === 0 ? 'ghost' : null,
        hidden: false,
      })),
    });
    mount();
    await user.type(screen.getByLabelText('Token name'), 'One more{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent(
      'The map already has the most tokens it can hold.',
    );
    await user.click(screen.getByRole('button', { name: 'ghost' }));
    expect(screen.getByRole('checkbox', { name: 'Hide from players' })).toBeDisabled();
    act(() => {
      localStorage.setItem(INITIATIVE_KEY, 'broken');
      window.dispatchEvent(new StorageEvent('storage', { key: INITIATIVE_KEY }));
    });
    expect(screen.getByRole('button', { name: 'T0' })).toBeVisible();
  });

  it('shows the players only what is revealed and the current turn', () => {
    seedInitiative(
      [
        row('mira', { name: 'Mira', isPlayer: true }),
        row('ogre'),
        row('spy', { hidden: true }),
      ],
      'mira',
      2,
    );
    useBattleMapStore.setState({
      fog: true,
      revealed: ['0'],
      tokens: [
        {
          id: 'a',
          name: 'Mira',
          x: 0,
          y: 0,
          size: 1,
          color: 'blue',
          combatantId: 'mira',
          hidden: false,
        },
        {
          id: 'b',
          name: 'Ogre',
          x: 5,
          y: 5,
          size: 1,
          color: 'red',
          combatantId: 'ogre',
          hidden: false,
        },
      ],
    });
    mount(true);
    expect(screen.getByRole('heading', { name: 'Battle Map for players' })).toBeVisible();
    expect(screen.getByText('Round 2, turn: Mira')).toBeVisible();
    expect(
      within(map()).getByRole('img', { name: 'Mira, column 1, row 1, M' }),
    ).toBeInTheDocument();
    expect(within(map()).queryByRole('img', { name: /Ogre/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to the Battle Map' })).toBeVisible();
    act(() => seedInitiative([row('mira', { name: ' ' })], 'mira', 3));
    expect(screen.getByText('Round 3, turn: Unnamed')).toBeVisible();
    act(() => seedInitiative([row('spy', { hidden: true })], 'spy', 4));
    expect(screen.getByText('Round 4')).toBeVisible();
    act(() => {
      localStorage.setItem(INITIATIVE_KEY, 'broken');
      window.dispatchEvent(new StorageEvent('storage', { key: INITIATIVE_KEY }));
    });
    expect(
      within(map()).getByRole('img', { name: 'Mira, column 1, row 1, M' }),
    ).toBeInTheDocument();
  });

  it('enters and leaves full screen on the player view', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      value: true,
    });
    let element: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => element,
    });
    HTMLElement.prototype.requestFullscreen = vi.fn(() => {
      element = document.querySelector('.page-shell');
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    document.exitFullscreen = vi.fn(() => {
      element = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    mount(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    });
    expect(screen.queryByRole('link', { name: 'Back to the Battle Map' })).toBeNull();
    expect(screen.queryByText(/second screen/)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }));
    });
    expect(screen.getByRole('link', { name: 'Back to the Battle Map' })).toBeVisible();
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      value: false,
    });
  });

  it('switches to hexes and keeps measuring, painting and fog working', async () => {
    const user = userEvent.setup();
    mount();
    state().addToken({
      name: 'Wolf',
      size: 2,
      color: 'gray',
      combatantId: null,
      hidden: false,
      x: 18,
      y: 13,
    });
    await act(async () => undefined);
    fireEvent.change(screen.getByRole('combobox', { name: 'Grid' }), {
      target: { value: 'hex' },
    });
    expect(state().grid).toBe('hex');
    expect(screen.getByRole('status')).toHaveTextContent('The map uses hexes.');
    expect(state().tokens[0]).toMatchObject({ x: 18, y: 13 });
    const board = map();
    expect(board.querySelectorAll('polygon')).toHaveLength(300);
    const width = 20 * 40 + 20;
    const height = 14 * 1.5 * (40 / Math.sqrt(3)) + 2 * (40 / Math.sqrt(3));
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width,
      height,
    } as DOMRect);
    const hexAt = (x: number, y: number) => ({
      clientX: x * 40 + 20 + (y % 2 ? 20 : 0),
      clientY: 40 / Math.sqrt(3) + y * 1.5 * (40 / Math.sqrt(3)),
      pointerId: 1,
    });
    fireEvent.pointerDown(board, hexAt(18, 13));
    fireEvent.pointerMove(board, hexAt(3, 1));
    fireEvent.pointerUp(board);
    expect(state().tokens[0]).toMatchObject({ x: 3, y: 1 });

    await user.click(screen.getByRole('button', { name: 'Measure' }));
    fireEvent.pointerDown(board, hexAt(0, 0));
    fireEvent.pointerMove(board, hexAt(2, 4));
    fireEvent.pointerUp(board);
    expect(screen.getByRole('status')).toHaveTextContent('Distance: 20 ft (4 spaces)');

    await user.click(screen.getByRole('checkbox', { name: 'Fog of war for players' }));
    expect(board.querySelectorAll('polygon')).toHaveLength(600);
    await user.click(screen.getByRole('button', { name: 'Reveal' }));
    fireEvent.pointerDown(board, hexAt(0, 0));
    fireEvent.pointerMove(board, hexAt(1, 0));
    expect(board.querySelectorAll('polygon')).toHaveLength(602);
    fireEvent.pointerUp(board);
    expect(state().revealed).toEqual(['0-1']);
    await user.click(screen.getByRole('button', { name: 'Cover' }));
    fireEvent.pointerDown(board, hexAt(1, 0));
    fireEvent.pointerUp(board);
    expect(state().revealed).toEqual(['0']);
    await user.click(screen.getByRole('button', { name: 'Wolf' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Reveal radius' }), {
      target: { value: '1' },
    });
    await user.click(screen.getByRole('button', { name: 'Reveal around' }));
    expect(state().revealed.length).toBeGreaterThan(1);
    fireEvent.change(screen.getByRole('combobox', { name: 'Grid' }), {
      target: { value: 'square' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('The map uses squares.');
    expect(state().tokens[0]).toMatchObject({ x: 3, y: 1 });
  });

  it('works without a grid', async () => {
    const user = userEvent.setup();
    mount();
    state().addToken({
      name: 'Wolf',
      size: 1,
      color: 'gray',
      combatantId: null,
      hidden: false,
      x: 2,
      y: 2,
    });
    await act(async () => undefined);
    const point = (x: number, y: number) => ({
      clientX: x * 40,
      clientY: y * 40,
      pointerId: 1,
    });
    const grid = screen.getByRole('combobox', { name: 'Grid' });
    fireEvent.change(grid, { target: { value: 'none' } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'The map has no grid. Tokens can stand anywhere.',
    );
    expect(screen.queryByRole('button', { name: 'Set scale' })).toBeNull();
    const board = map();
    expect(board.querySelectorAll('rect[fill^="url"]')).toHaveLength(0);
    fireEvent.pointerDown(board, point(9, 9));
    fireEvent.pointerUp(board);
    fireEvent.pointerDown(board, point(2.5, 2.5));
    fireEvent.pointerMove(board, point(4.25, 5));
    fireEvent.pointerUp(board);
    expect(state().tokens[0]).toMatchObject({ x: 3.75, y: 4.5 });
    const wolf = within(board).getByRole('button', { name: 'Wolf, column 5, row 6, W' });
    fireEvent.keyDown(wolf, { key: 'ArrowRight' });
    fireEvent.keyDown(wolf, { key: 'ArrowUp', shiftKey: true });
    expect(state().tokens[0]).toMatchObject({ x: 4, y: 3.5 });

    await user.click(screen.getByRole('button', { name: 'Measure' }));
    expect(screen.getByRole('status')).toHaveTextContent('Drag between two points');
    fireEvent.pointerDown(board, point(0, 0));
    fireEvent.pointerMove(board, point(3, 4));
    fireEvent.pointerUp(board);
    expect(screen.getByRole('status')).toHaveTextContent(/^Distance: 25 ft$/);

    await user.click(screen.getByRole('checkbox', { name: 'Fog of war for players' }));
    await user.click(screen.getByRole('button', { name: 'Reveal' }));
    fireEvent.pointerDown(board, point(0.5, 0.5));
    fireEvent.pointerMove(board, point(1.5, 0.5));
    fireEvent.pointerUp(board);
    expect(state().revealed).toEqual(['0-1']);

    await user.click(screen.getByText('Map settings'));
    expect(screen.getByText(/More columns make the tokens smaller/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Apply size' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'The map is 20 spaces wide and 15 high.',
    );
    fireEvent.change(grid, { target: { value: 'square' } });
    expect(state().tokens[0]).toMatchObject({ x: 4, y: 4 });
  });

  it('matches the scale to the spaces drawn on the map', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText('Map settings'));
    const upload = () =>
      user.upload(
        screen.getByLabelText('Background image'),
        new File(['x'], 'map.png', { type: 'image/png' }),
      );
    await upload();
    expect(state()).toMatchObject({ columns: 20, rows: 15 });
    fireEvent.change(screen.getByRole('combobox', { name: 'Grid' }), {
      target: { value: 'none' },
    });
    await waitFor(() => expect(state()).toMatchObject({ columns: 20, rows: 10 }));
    expect(screen.getByRole('textbox', { name: 'Rows' })).toHaveValue('10');
    expect(screen.getByText(/The image keeps its proportions/)).toBeVisible();
    const board = map();
    expect(board.querySelector('image')).toHaveAttribute(
      'preserveAspectRatio',
      'xMinYMin meet',
    );
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 800,
      height: 400,
    } as DOMRect);
    const draw = async (length: number) => {
      await user.click(screen.getByRole('button', { name: 'Set scale' }));
      fireEvent.pointerDown(board, { clientX: 0, clientY: 0, pointerId: 1 });
      fireEvent.pointerMove(board, { clientX: length, clientY: 0, pointerId: 1 });
    };
    await draw(4);
    expect(within(board).getByText('1 space')).toBeInTheDocument();
    fireEvent.pointerUp(board);
    expect(screen.getByRole('status')).toHaveTextContent('The line is too short.');
    fireEvent.change(screen.getByRole('combobox', { name: 'Line length' }), {
      target: { value: '5' },
    });
    await draw(100);
    fireEvent.pointerUp(board);
    await waitFor(() => expect(state()).toMatchObject({ columns: 40, rows: 20 }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'The map is 40 spaces wide and 20 high.',
    );
    expect(screen.getByRole('button', { name: 'Move', pressed: true })).toBeVisible();
    await draw(40);
    fireEvent.pointerUp(board);
    await waitFor(() => expect(state()).toMatchObject({ columns: 60, rows: 30 }));
    expect(screen.getByRole('status')).toHaveTextContent(/outside the limits/);
    image.aspect = 0;
    await draw(400);
    fireEvent.pointerUp(board);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('could not be read'),
    );
    await upload();
    fireEvent.change(screen.getByRole('combobox', { name: 'Grid' }), {
      target: { value: 'square' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Grid' }), {
      target: { value: 'none' },
    });
    await act(async () => undefined);
    expect(state()).toMatchObject({ columns: 60, rows: 30 });
    image.aspect = 1;
    await upload();
    await waitFor(() => expect(state()).toMatchObject({ columns: 60, rows: 60 }));
    image.aspect = 2;
    await user.click(screen.getByRole('button', { name: 'Set scale' }));
    await user.click(screen.getByRole('button', { name: 'Remove background' }));
    expect(screen.getByRole('button', { name: 'Move', pressed: true })).toBeVisible();
  });

  it('says when the map image cannot be loaded', () => {
    useBattleMapStore.setState({ image: 'data:image/png;base64,AA' });
    mount(true);
    expect(screen.queryByText('The map image could not be loaded.')).toBeNull();
    fireEvent.error(map().querySelector('image')!);
    expect(map().querySelector('image')).toBeNull();
    expect(screen.getByText('The map image could not be loaded.')).toBeVisible();
    act(() => useBattleMapStore.setState({ image: 'data:image/png;base64,BB' }));
    expect(map().querySelector('image')).toBeInTheDocument();
  });

  it('draws hex fog for the players', () => {
    useBattleMapStore.setState({ grid: 'hex', fog: true, revealed: ['0-9'] });
    mount(true);
    const fog = [...map().querySelectorAll('polygon')].filter(
      (polygon) => polygon.getAttribute('fill') === '#000000',
    );
    expect(fog).toHaveLength(290);
    expect(fog[0]).toHaveAttribute('opacity', '1');
  });
});
