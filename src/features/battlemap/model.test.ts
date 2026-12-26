import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Combatant } from '@/features/initiative/model';
import { boardTokens, visibleToPlayers } from './boardTokens';
import { imageAspect, loadMapImage } from './image';
import {
  BATTLE_MAP_KEY,
  MAX_TOKENS,
  cellsAround,
  cellsInRect,
  clampToken,
  decodeRanges,
  defaultBattleMap,
  encodeRanges,
  freeSpot,
  initials,
  isBattleMapBackup,
  isBattleMapData,
  squaresBetween,
  tokenCells,
  type MapToken,
} from './model';
import { useBattleMapStore } from './store';

const token = (changes: Partial<MapToken> = {}): MapToken => ({
  id: 't',
  name: 'Ogre',
  x: 2,
  y: 3,
  size: 1,
  color: 'red',
  combatantId: null,
  hidden: false,
  ...changes,
});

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

describe('battle map rules', () => {
  it('packs revealed cells into ranges', () => {
    expect(encodeRanges([5, 1, 2, 3, 3, 9])).toEqual(['1-3', '5', '9']);
    expect([...decodeRanges(['1-3', '5'])]).toEqual([1, 2, 3, 5]);
    expect(encodeRanges([])).toEqual([]);
  });

  it('validates stored maps', () => {
    const map = { ...defaultBattleMap(), revealed: ['0-4', '7'], tokens: [token()] };
    expect(isBattleMapData(map)).toBe(true);
    expect(isBattleMapBackup({ version: 1, state: map })).toBe(true);
    expect(isBattleMapBackup({ version: 2, state: map })).toBe(false);
    expect(isBattleMapBackup(null)).toBe(false);
    for (const broken of [
      null,
      [],
      { ...map, columns: 4 },
      { ...map, rows: 61 },
      { ...map, cellFeet: 0 },
      { ...map, image: 1 },
      { ...map, image: 'https://example.com/a.png' },
      { ...map, image: 'data:image/png;' + 'x'.repeat(3_000_000) },
      { ...map, fog: 'yes' },
      { ...map, revealed: 'all' },
      { ...map, revealed: ['5-1'] },
      { ...map, revealed: ['0-300'] },
      { ...map, revealed: ['x'] },
      { ...map, revealed: [3] },
      { ...map, tokens: {} },
      {
        ...map,
        tokens: Array.from({ length: MAX_TOKENS + 1 }, (_, i) =>
          token({ id: String(i) }),
        ),
      },
      { ...map, tokens: [token(), token()] },
      { ...map, tokens: [token({ id: ' ' })] },
      { ...map, tokens: [token({ name: 'x'.repeat(81) })] },
      { ...map, tokens: [token({ size: 5 })] },
      { ...map, tokens: [token({ x: 19, size: 2 })] },
      { ...map, tokens: [token({ y: -1 })] },
      { ...map, tokens: [token({ color: 'pink' as never })] },
      { ...map, tokens: [token({ combatantId: 4 as never })] },
      { ...map, tokens: [token({ hidden: 'no' as never })] },
      { ...map, tokens: [null] },
    ])
      expect(isBattleMapData(broken)).toBe(false);
    expect(isBattleMapData({ ...map, image: 'data:image/png;base64,AA' })).toBe(true);
  });

  it('measures, places and names tokens', () => {
    expect(clampToken(token({ x: -3, y: 40, size: 4 }), 5, 5)).toMatchObject({
      x: 0,
      y: 1,
    });
    expect(clampToken(token({ size: 4 }), 3, 10).size).toBe(3);
    expect(tokenCells(token({ x: 1, y: 1, size: 2 }), 10, 10)).toEqual([11, 12, 21, 22]);
    expect(squaresBetween(token({ x: 0, y: 0 }), token({ x: 6, y: 2 }))).toBe(6);
    expect(squaresBetween(token({ x: 0, y: 0, size: 2 }), token({ x: 2, y: 0 }))).toBe(1);
    expect(squaresBetween(token({ x: 4, y: 4 }), token({ x: 0, y: 0, size: 4 }))).toBe(1);
    expect(squaresBetween(token({ x: 1, y: 1 }), token({ x: 0, y: 0, size: 3 }))).toBe(0);
    expect(cellsAround(token({ x: 0, y: 0 }), 1, 5, 5)).toEqual([0, 1, 5, 6]);
    expect(cellsInRect({ x: 2, y: 1 }, { x: 1, y: 0 }, 5)).toEqual([1, 2, 6, 7]);
    expect(freeSpot([token({ x: 0, y: 0 })], 5, 5, false)).toEqual({ x: 0, y: 1 });
    expect(freeSpot([token({ x: 4, y: 0 })], 5, 5, true)).toEqual({ x: 4, y: 1 });
    expect(freeSpot([token({ x: 0, y: 0, size: 1 })], 1, 1, false)).toEqual({
      x: 0,
      y: 0,
    });
    expect(initials('Goblin Boss 12')).toBe('GB12');
    expect(initials('ogre')).toBe('O');
    expect(initials('  ')).toBe('?');
  });

  it('joins tokens with Initiative and hides them from players', () => {
    const map = {
      ...defaultBattleMap(),
      fog: true,
      revealed: ['0'],
      tokens: [
        token({ id: 'a', x: 0, y: 0, combatantId: 'ogre' }),
        token({ id: 'b', x: 5, y: 5, name: ' ' }),
        token({ id: 'c', x: 1, y: 0, combatantId: 'gone', name: 'Old' }),
        token({ id: 'd', x: 0, y: 1, combatantId: 'hidden' }),
      ],
    };
    const tokens = boardTokens(
      map,
      [row('ogre', { name: 'Ogre 1', hpCurrent: 0 }), row('hidden', { hidden: true })],
      'ogre',
      'Unnamed',
    );
    expect(
      tokens.map((item) => [item.label, item.down, item.active, item.hidden]),
    ).toEqual([
      ['Ogre 1', true, true, false],
      ['Unnamed', false, false, false],
      ['Old', false, false, false],
      ['hidden', false, false, true],
    ]);
    const revealed = decodeRanges(map.revealed);
    expect(tokens.map((item) => visibleToPlayers(item, map, revealed))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(visibleToPlayers(tokens[1]!, { ...map, fog: false }, revealed)).toBe(true);
  });
});

describe('battle map store', () => {
  beforeEach(() => useBattleMapStore.getState().reset());

  it('changes the grid and keeps cells and tokens inside it', () => {
    const store = useBattleMapStore.getState();
    store.reveal([0, 21, 299], true);
    store.addToken({
      name: 'Wolf',
      size: 2,
      color: 'gray',
      combatantId: null,
      hidden: false,
      x: 18,
      y: 13,
    });
    useBattleMapStore.getState().setGrid(10.7, 99, 0);
    const state = useBattleMapStore.getState();
    expect(state).toMatchObject({
      columns: 10,
      rows: 60,
      cellFeet: 1,
      revealed: ['0', '11'],
    });
    expect(state.tokens[0]).toMatchObject({ x: 8, y: 13 });
    expect(JSON.parse(localStorage.getItem(BATTLE_MAP_KEY)!).state.columns).toBe(10);
  });

  it('reveals, covers, and edits tokens', () => {
    const store = useBattleMapStore.getState();
    store.setFog(true);
    store.revealAll();
    expect(useBattleMapStore.getState().revealed).toEqual(['0-299']);
    store.reveal([5], false);
    expect(useBattleMapStore.getState().revealed).toEqual(['0-4', '6-299']);
    store.coverAll();
    expect(useBattleMapStore.getState().revealed).toEqual([]);
    store.setImage('data:image/png;base64,AA');
    expect(useBattleMapStore.getState().image).toBe('data:image/png;base64,AA');
    expect(
      store.addToken({
        name: 'x'.repeat(90),
        size: 1,
        color: 'blue',
        combatantId: null,
        hidden: false,
      }),
    ).toBe(true);
    const id = useBattleMapStore.getState().tokens[0]!.id;
    expect(useBattleMapStore.getState().tokens[0]!.name).toHaveLength(80);
    store.addToken({
      name: 'B',
      size: 1,
      color: 'blue',
      combatantId: null,
      hidden: false,
    });
    expect(useBattleMapStore.getState().tokens[1]).toMatchObject({ x: 0, y: 1 });
    store.updateToken(id, { x: 50, color: 'green' });
    expect(useBattleMapStore.getState().tokens[0]).toMatchObject({
      x: 19,
      color: 'green',
    });
    store.removeToken(id);
    expect(useBattleMapStore.getState().tokens).toHaveLength(1);
  });

  it('adds Initiative participants once and stops at the token limit', () => {
    const store = useBattleMapStore.getState();
    expect(
      store.addFromInitiative([
        row('hero', { isPlayer: true, name: ' Mira ' }),
        row('ogre', { hidden: true }),
        row('lair', { lair: true }),
      ]),
    ).toBe(2);
    expect(useBattleMapStore.getState().tokens).toMatchObject([
      { name: 'Mira', color: 'blue', x: 0, y: 0, combatantId: 'hero', hidden: false },
      { name: 'ogre', color: 'red', x: 13, y: 0, hidden: true },
    ]);
    expect(store.addFromInitiative([row('hero')])).toBe(0);
    useBattleMapStore.setState({
      tokens: Array.from({ length: MAX_TOKENS }, (_, index) =>
        token({ id: String(index), x: index % 20, y: Math.floor(index / 20) % 15 }),
      ),
    });
    expect(store.addFromInitiative([row('late')])).toBe(0);
    expect(
      store.addToken({
        name: 'x',
        size: 1,
        color: 'blue',
        combatantId: null,
        hidden: false,
      }),
    ).toBe(false);
  });

  it('ignores broken stored data', async () => {
    localStorage.setItem(
      BATTLE_MAP_KEY,
      JSON.stringify({ state: { columns: 1 }, version: 1 }),
    );
    await useBattleMapStore.persist.rehydrate();
    expect(useBattleMapStore.getState().columns).toBe(20);
  });

  it('follows changes made in another window', async () => {
    localStorage.setItem(
      BATTLE_MAP_KEY,
      JSON.stringify({ state: { ...defaultBattleMap(), columns: 12 }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: BATTLE_MAP_KEY }));
    await vi.waitFor(() => expect(useBattleMapStore.getState().columns).toBe(12));
  });
});

describe('map images', () => {
  const original = { createImageBitmap: globalThis.createImageBitmap };
  afterEach(() => {
    globalThis.createImageBitmap = original.createImageBitmap;
    vi.restoreAllMocks();
  });
  const file = (type = 'image/png', size = 10) =>
    new File(['x'.repeat(size)], 'map.png', { type });

  it('rejects other files and keeps the original when it cannot resize', async () => {
    await expect(loadMapImage(file('text/plain'))).rejects.toThrow('type');
    const image = await loadMapImage(file());
    expect(image).toMatch(/^data:image\/png;base64,/);
  });

  it('scales large images down and checks the size', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn(async () => ({
      width: 4000,
      height: 1000,
      close,
    })) as never;
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/jpeg;base64,A',
    );
    expect(await loadMapImage(file('image/png', 300))).toBe('data:image/jpeg;base64,A');
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2000, 500);
    expect(close).toHaveBeenCalled();

    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('x'.repeat(1000));
    expect(await loadMapImage(file('image/png', 3))).toMatch(/^data:image\/png/);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await loadMapImage(file('image/png', 3))).toMatch(/^data:image\/png/);
    await expect(loadMapImage(file('image/png', 2_300_000))).rejects.toThrow('size');
  });

  it('reads the proportions of an image', async () => {
    const stub = (size: { naturalWidth: number; naturalHeight: number } | null) =>
      vi.stubGlobal(
        'Image',
        class {
          naturalWidth = size?.naturalWidth;
          naturalHeight = size?.naturalHeight;
          onload = () => undefined;
          onerror = () => undefined;
          set src(_: string) {
            queueMicrotask(() => (size ? this.onload() : this.onerror()));
          }
        },
      );
    stub({ naturalWidth: 300, naturalHeight: 200 });
    expect(await imageAspect('data:image/png;base64,AA')).toBe(1.5);
    stub({ naturalWidth: 0, naturalHeight: 0 });
    expect(await imageAspect('data:image/svg+xml;base64,AA')).toBe(1);
    stub(null);
    await expect(imageAspect('data:image/png;base64,AA')).rejects.toThrow('read');
    vi.unstubAllGlobals();
  });

  it('reports files that cannot be read', async () => {
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ) {
      this.onerror?.(new ProgressEvent('error') as never);
    });
    await expect(loadMapImage(file())).rejects.toThrow('read');
  });
});
