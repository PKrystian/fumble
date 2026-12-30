import { describe, expect, it } from 'vitest';
import {
  CELL,
  HEX_RADIUS,
  boardSize,
  cellCenter,
  hexPoints,
  pointOnBoard,
  pointToCell,
  tokenCenter,
} from './geometry';
import {
  cellsAround,
  clampToken,
  fitToImage,
  freeSpot,
  gridDistance,
  hexDistance,
  imageSpan,
  isBattleMapData,
  scaledGrid,
  squaresBetween,
  tokenAt,
  tokenCells,
  defaultBattleMap,
  type MapToken,
} from './model';

const token = (changes: Partial<MapToken> = {}): MapToken => ({
  id: 't',
  name: 'Ogre',
  x: 2,
  y: 2,
  size: 1,
  color: 'red',
  combatantId: null,
  hidden: false,
  ...changes,
});

describe('hex grids', () => {
  it('measures hex distances on offset rows', () => {
    expect(hexDistance({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe(0);
    expect(hexDistance({ x: 0, y: 0 }, { x: 0, y: 1 })).toBe(1);
    expect(hexDistance({ x: 1, y: 0 }, { x: 0, y: 1 })).toBe(1);
    expect(hexDistance({ x: 0, y: 0 }, { x: 3, y: 0 })).toBe(3);
    expect(hexDistance({ x: 0, y: 0 }, { x: 2, y: 4 })).toBe(4);
    expect(gridDistance('hex', { x: 0, y: 0 }, { x: 0, y: 4 })).toBe(4);
    expect(gridDistance('square', { x: 0, y: 0 }, { x: 3, y: 4 })).toBe(4);
  });

  it('places tokens on hexes by their center', () => {
    expect(tokenCells(token({ size: 1 }), 10, 10, 'hex')).toEqual([22]);
    expect(tokenCells(token({ size: 2 }), 10, 10, 'hex').sort((a, b) => a - b)).toEqual([
      11, 12, 21, 22, 23, 31, 32,
    ]);
    expect(tokenCells(token({ x: 0, y: 0, size: 2 }), 10, 10, 'hex')).toEqual([0, 1, 10]);
    expect(squaresBetween(token({ x: 0, y: 0 }), token({ x: 4, y: 0 }), 'hex')).toBe(4);
    expect(squaresBetween(token({ size: 4 }), token({ x: 3, y: 2 }), 'hex')).toBe(0);
    expect(cellsAround(token({ x: 0, y: 0 }), 1, 10, 10, 'hex')).toEqual([0, 1, 10]);
    expect(clampToken(token({ x: 50, y: 50, size: 4 }), 10, 8, 'hex')).toMatchObject({
      x: 9,
      y: 7,
    });
    expect(freeSpot([token({ x: 0, y: 0, size: 2 })], 10, 10, false, 'hex')).toEqual({
      x: 0,
      y: 2,
    });
    const map = {
      ...defaultBattleMap(),
      grid: 'hex',
      tokens: [token({ x: 19, size: 4 })],
    };
    expect(isBattleMapData(map)).toBe(true);
    expect(isBattleMapData({ ...map, grid: 'square' })).toBe(false);
    expect(isBattleMapData({ ...map, grid: 'triangle' })).toBe(false);
    const legacy: Record<string, unknown> = { ...map, tokens: [] };
    delete legacy.grid;
    expect(isBattleMapData(legacy)).toBe(true);
    expect(isBattleMapData({ ...legacy, image: `fumble-image:${'a'.repeat(24)}` })).toBe(
      true,
    );
    expect(isBattleMapData({ ...legacy, image: 'https://maps.example/map.png' })).toBe(
      false,
    );
  });

  it('draws and hits hexes and squares', () => {
    expect(boardSize('square', 20, 15)).toEqual({ width: 800, height: 600 });
    const hex = boardSize('hex', 10, 3);
    expect(hex.width).toBe(10 * CELL + CELL / 2);
    expect(hex.height).toBeCloseTo(2 * 1.5 * HEX_RADIUS + 2 * HEX_RADIUS);
    expect(cellCenter('hex', { x: 0, y: 1 })).toEqual({
      x: CELL,
      y: HEX_RADIUS * 2.5,
    });
    expect(tokenCenter('square', token({ x: 1, y: 1, size: 2 }))).toEqual({
      x: 80,
      y: 80,
    });
    expect(tokenCenter('hex', token({ x: 0, y: 0 }))).toEqual(
      cellCenter('hex', { x: 0, y: 0 }),
    );
    expect(hexPoints({ x: 0, y: 0 }).split(' ')).toHaveLength(6);
    for (const cell of [
      { x: 0, y: 0 },
      { x: 3, y: 1 },
      { x: 9, y: 2 },
      { x: 4, y: 4 },
    ]) {
      const center = cellCenter('hex', cell);
      expect(pointToCell('hex', 10, 5, center.x, center.y)).toEqual(cell);
      expect(pointToCell('hex', 10, 5, center.x + 10, center.y - 8)).toEqual(cell);
    }
    for (let py = 2; py < 4 * HEX_RADIUS * 1.5; py += 3.7)
      for (let px = 2; px < 8 * CELL; px += 3.3) {
        let best = { x: 0, y: 0 };
        let distance = Infinity;
        for (let y = 0; y < 5; y += 1)
          for (let x = 0; x < 10; x += 1) {
            const center = cellCenter('hex', { x, y });
            const next = Math.hypot(center.x - px, center.y - py);
            if (next < distance) {
              distance = next;
              best = { x, y };
            }
          }
        if (distance < HEX_RADIUS * 0.85)
          expect(pointToCell('hex', 10, 5, px, py)).toEqual(best);
      }
    expect(pointToCell('hex', 10, 5, -30, 5)).toBeNull();
    expect(pointToCell('square', 20, 15, 85, 41)).toEqual({ x: 2, y: 1 });
    expect(pointToCell('square', 20, 15, 801, 41)).toBeNull();
  });
});

describe('maps without a grid', () => {
  it('keeps exact positions and accepts them only without a grid', () => {
    const map = { ...defaultBattleMap(), grid: 'none', tokens: [token({ x: 2.25 })] };
    expect(isBattleMapData(map)).toBe(true);
    expect(isBattleMapData({ ...map, grid: 'square' })).toBe(false);
    for (const x of [-0.5, 19.5, NaN, '2'])
      expect(isBattleMapData({ ...map, tokens: [token({ x: x as number })] })).toBe(
        false,
      );
    expect(clampToken(token({ x: 1.23456, y: 30 }), 10, 8, 'none')).toMatchObject({
      x: 1.23,
      y: 7,
    });
    expect(clampToken(token({ x: 1.6, y: 2.4 }), 10, 8)).toMatchObject({ x: 2, y: 2 });
    expect(clampToken(token({ x: 9.4, y: 2.4 }), 10, 8, 'hex')).toMatchObject({
      x: 9,
      y: 2,
    });
  });

  it('measures straight lines and finds the token under a point', () => {
    expect(gridDistance('none', { x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    const near = token({ x: 0, y: 0 });
    expect(squaresBetween(near, token({ x: 1, y: 0 }), 'none')).toBe(1);
    expect(squaresBetween(near, token({ x: 6, y: 8 }), 'none')).toBe(10);
    expect(squaresBetween(near, token({ x: 0, y: 0, size: 4 }), 'none')).toBeCloseTo(
      0.62,
      1,
    );
    expect(squaresBetween(near, token({ x: 0.1, y: 0 }), 'none')).toBeCloseTo(0.1);
    const low = token({ id: 'low', x: 1.5, y: 1.5, size: 2 });
    const top = token({ id: 'top', x: 2, y: 2 });
    expect(tokenAt([low, top], { x: 2.5, y: 2.5 })?.id).toBe('top');
    expect(tokenAt([low, top], { x: 1.7, y: 2.4 })?.id).toBe('low');
    expect(tokenAt([low, top], { x: 1.5, y: 1.5 })).toBeUndefined();
    expect(pointOnBoard(20, 15, 50, 9000)).toEqual({ x: 1.25, y: 15 });
    expect(pointOnBoard(20, 15, -5, 20)).toEqual({ x: 0, y: 0.5 });
    expect(cellCenter('none', { x: 1.5, y: 2 })).toEqual({ x: 60, y: 80 });
    expect(tokenCells(token({ x: 1.4, y: 0.6 }), 10, 10, 'none')).toEqual([11]);
    expect(cellsAround(token({ x: 0.4, y: 0.4 }), 1, 5, 5, 'none')).toEqual([0, 1, 5, 6]);
  });

  it('works out the size of the map from an image', () => {
    expect(scaledGrid(30.4, 1.5)).toEqual({ columns: 30, rows: 20 });
    expect(scaledGrid(200, 2)).toEqual({ columns: 60, rows: 30 });
    expect(scaledGrid(50, 0.5)).toEqual({ columns: 30, rows: 60 });
    expect(scaledGrid(1, 1)).toEqual({ columns: 5, rows: 5 });
    expect(scaledGrid(60, 0.01)).toEqual({ columns: 5, rows: 60 });
    expect(imageSpan(20, 10, 1)).toBe(10);
    expect(imageSpan(20, 15, 1)).toBe(15);
    expect(imageSpan(20, 21, 1)).toBe(20);
  });

  it('keeps tokens and fog on the same spot of the image', () => {
    const data = {
      ...defaultBattleMap(),
      grid: 'none' as const,
      columns: 10,
      rows: 10,
      revealed: ['0', '99'],
      tokens: [token({ x: 4.5, y: 4.5 })],
    };
    const larger = fitToImage(data, 1, 20, { width: 10, height: 10 });
    expect(larger).toMatchObject({ columns: 20, rows: 20 });
    expect(larger.revealed).toEqual(['0-1', '20-21', '378-379', '398-399']);
    expect(larger.tokens[0]).toMatchObject({ x: 9.5, y: 9.5 });
    const wide = fitToImage(data, 2, 10, { width: 10, height: 10 });
    expect(wide).toMatchObject({ columns: 10, rows: 5, revealed: ['49'] });
    expect(wide.tokens[0]).toMatchObject({ x: 4.5, y: 2 });
    const tall = fitToImage({ ...data, revealed: ['0-99'] }, 1, 10, {
      width: 5,
      height: 5,
    });
    expect(tall.revealed).toEqual(['0-99']);
    const shifted = fitToImage({ ...data, revealed: ['0-99'] }, 1, 10, {
      width: 20,
      height: 20,
    });
    expect(shifted.revealed).toEqual(['0-4', '10-14', '20-24', '30-34', '40-44']);
  });
});

describe('maps with an image', () => {
  it('fits a board without a grid to the image and leaves the grid alone', () => {
    expect(boardSize('none', 20, 10, 1.5)).toEqual({
      width: 15 * CELL,
      height: 10 * CELL,
    });
    expect(boardSize('none', 10, 20, 2)).toEqual({ width: 10 * CELL, height: 5 * CELL });
    expect(boardSize('none', 10, 20)).toEqual({ width: 10 * CELL, height: 20 * CELL });
    expect(boardSize('square', 20, 10, 1.5)).toEqual({
      width: 20 * CELL,
      height: 10 * CELL,
    });
  });

  it('finds room for large tokens', () => {
    const taken = [{ x: 0, y: 0, size: 1 }];
    expect(freeSpot(taken, 4, 4, false, 'square', 4, 2)).toEqual({ x: 0, y: 1 });
    expect(freeSpot([], 4, 4, true, 'square', 4, 2)).toEqual({ x: 2, y: 0 });
  });
});
