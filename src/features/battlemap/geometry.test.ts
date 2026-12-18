import { describe, expect, it } from 'vitest';
import {
  CELL,
  HEX_RADIUS,
  boardSize,
  cellCenter,
  hexPoints,
  pointToCell,
  tokenCenter,
} from './geometry';
import {
  cellsAround,
  clampToken,
  freeSpot,
  gridDistance,
  hexDistance,
  isBattleMapData,
  squaresBetween,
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
