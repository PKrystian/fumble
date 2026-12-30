import { isImageRef } from '@/features/storage/imageStore';

export const BATTLE_MAP_KEY = 'fumble-battle-map';
export const BATTLE_MAP_VERSION = 1;
export const MIN_GRID = 5;
export const MAX_GRID = 60;
export const MAX_CELL_FEET = 100;
export const MAX_TOKENS = 200;
export const TOKEN_NAME_LIMIT = 80;
export const MAX_IMAGE_LENGTH = 3_000_000;
export const TOKEN_SIZES = [1, 2, 3, 4] as const;
export const TOKEN_COLORS = ['blue', 'gold', 'red', 'green', 'purple', 'gray'] as const;

export type TokenColor = (typeof TOKEN_COLORS)[number];
export const GRID_KINDS = ['square', 'hex', 'none'] as const;
export type GridKind = (typeof GRID_KINDS)[number];
export const FREE_STEP = 0.25;
export const SCALE_SPANS = [1, 5, 10] as const;
export const MIN_SCALE_LINE = 0.2;

export const TOKEN_FILL: Record<TokenColor, string> = {
  blue: '#1f6feb',
  gold: '#b7791f',
  red: '#c0392b',
  green: '#2f855a',
  purple: '#7e57c2',
  gray: '#4a4a4a',
};

export interface MapToken {
  id: string;
  name: string;
  x: number;
  y: number;
  size: number;
  color: TokenColor;
  combatantId: string | null;
  hidden: boolean;
}

export interface BattleMapData {
  grid: GridKind;
  columns: number;
  rows: number;
  cellFeet: number;
  image: string;
  fog: boolean;
  revealed: string[];
  tokens: MapToken[];
}

export interface Cell {
  x: number;
  y: number;
}

export function defaultBattleMap(): BattleMapData {
  return {
    grid: 'square',
    columns: 20,
    rows: 15,
    cellFeet: 5,
    image: '',
    fog: false,
    revealed: [],
    tokens: [],
  };
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, min: number, max: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

export function decodeRanges(ranges: readonly string[]): Set<number> {
  const cells = new Set<number>();
  for (const range of ranges) {
    const [start, end = start] = range.split('-').map(Number) as [number, number?];
    for (let cell = start; cell <= end; cell += 1) cells.add(cell);
  }
  return cells;
}

export function encodeRanges(cells: Iterable<number>): string[] {
  const sorted = [...new Set(cells)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let index = 0;
  while (index < sorted.length) {
    const start = sorted[index]!;
    let end = start;
    while (sorted[index + 1] === end + 1) {
      index += 1;
      end += 1;
    }
    ranges.push(start === end ? String(start) : `${start}-${end}`);
    index += 1;
  }
  return ranges;
}

function isRange(value: unknown, total: number): boolean {
  if (typeof value !== 'string') return false;
  const match = /^(\d+)(?:-(\d+))?$/.exec(value);
  if (!match) return false;
  const start = Number(match[1]);
  const end = match[2] === undefined ? start : Number(match[2]);
  return start <= end && end < total;
}

export function isMapToken(
  value: unknown,
  columns: number,
  rows: number,
  grid: GridKind = 'square',
): boolean {
  const room = (size: unknown) => (grid === 'hex' ? 1 : (size as number));
  const position = grid === 'none' ? between : integer;
  return (
    record(value) &&
    typeof value.id === 'string' &&
    Boolean(value.id.trim()) &&
    typeof value.name === 'string' &&
    value.name.length <= TOKEN_NAME_LIMIT &&
    TOKEN_SIZES.some((size) => size === value.size) &&
    position(value.x, 0, columns - room(value.size)) &&
    position(value.y, 0, rows - room(value.size)) &&
    TOKEN_COLORS.some((color) => color === value.color) &&
    (value.combatantId === null || typeof value.combatantId === 'string') &&
    typeof value.hidden === 'boolean'
  );
}

export function isBattleMapData(value: unknown): value is BattleMapData {
  if (
    !record(value) ||
    (value.grid !== undefined && !GRID_KINDS.some((kind) => kind === value.grid)) ||
    !integer(value.columns, MIN_GRID, MAX_GRID) ||
    !integer(value.rows, MIN_GRID, MAX_GRID) ||
    !integer(value.cellFeet, 1, MAX_CELL_FEET) ||
    typeof value.image !== 'string' ||
    value.image.length > MAX_IMAGE_LENGTH ||
    (value.image !== '' &&
      !value.image.startsWith('data:image/') &&
      !isImageRef(value.image)) ||
    typeof value.fog !== 'boolean' ||
    !Array.isArray(value.revealed) ||
    !Array.isArray(value.tokens) ||
    value.tokens.length > MAX_TOKENS
  )
    return false;
  const { columns, rows } = value;
  const grid = (value.grid ?? 'square') as GridKind;
  return (
    value.revealed.every((range) => isRange(range, columns * rows)) &&
    value.tokens.every((token) => isMapToken(token, columns, rows, grid)) &&
    new Set(value.tokens.map((token: MapToken) => token.id)).size === value.tokens.length
  );
}

export function isBattleMapBackup(
  value: unknown,
): value is { state: BattleMapData; version: number } {
  return (
    record(value) && value.version === BATTLE_MAP_VERSION && isBattleMapData(value.state)
  );
}

type Spot = Pick<MapToken, 'x' | 'y' | 'size'>;

export function hexDistance(a: Cell, b: Cell): number {
  const aq = a.x - (a.y - (a.y & 1)) / 2;
  const bq = b.x - (b.y - (b.y & 1)) / 2;
  const dq = aq - bq;
  const dr = a.y - b.y;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export const hexReach = (size: number) => Math.floor(size / 2);

export function gridDistance(grid: GridKind, a: Cell, b: Cell): number {
  if (grid === 'none') return Math.hypot(a.x - b.x, a.y - b.y);
  return grid === 'hex'
    ? hexDistance(a, b)
    : Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

const snapped = (spot: Spot, grid: GridKind): Spot =>
  grid === 'none' ? { ...spot, x: Math.round(spot.x), y: Math.round(spot.y) } : spot;

export function tokenAt<T extends Spot>(
  tokens: readonly T[],
  point: Cell,
): T | undefined {
  return tokens.findLast(
    ({ x, y, size }) =>
      Math.hypot(point.x - x - size / 2, point.y - y - size / 2) <= size / 2,
  );
}

function hexCellsWithin(
  center: Cell,
  reach: number,
  columns: number,
  rows: number,
): number[] {
  const cells: number[] = [];
  for (
    let y = Math.max(0, center.y - reach);
    y <= Math.min(rows - 1, center.y + reach);
    y += 1
  )
    for (
      let x = Math.max(0, center.x - reach - 1);
      x <= Math.min(columns - 1, center.x + reach + 1);
      x += 1
    )
      if (hexDistance(center, { x, y }) <= reach) cells.push(y * columns + x);
  return cells;
}

export function clampToken(
  token: MapToken,
  columns: number,
  rows: number,
  grid: GridKind = 'square',
): MapToken {
  const size = Math.min(token.size, columns, rows);
  const room = grid === 'hex' ? 1 : size;
  const steps = grid === 'none' ? 100 : 1;
  const place = (value: number, limit: number) =>
    Math.min(Math.max(0, Math.round(value * steps) / steps), limit - room);
  return { ...token, size, x: place(token.x, columns), y: place(token.y, rows) };
}

export function tokenCells(
  token: Spot,
  columns: number,
  rows: number,
  grid: GridKind = 'square',
): number[] {
  if (grid === 'hex') return hexCellsWithin(token, hexReach(token.size), columns, rows);
  const { x: left, y: top, size } = snapped(token, grid);
  const cells: number[] = [];
  for (let y = top; y < top + size; y += 1)
    for (let x = left; x < left + size; x += 1) cells.push(y * columns + x);
  return cells;
}

function gap(start: number, size: number, otherStart: number, otherSize: number) {
  return Math.max(
    0,
    otherStart - (start + size - 1),
    start - (otherStart + otherSize - 1),
  );
}

export function squaresBetween(a: Spot, b: Spot, grid: GridKind = 'square'): number {
  if (grid === 'hex')
    return Math.max(0, hexDistance(a, b) - hexReach(a.size) - hexReach(b.size));
  if (grid === 'none') {
    const reach = (a.size + b.size) / 2;
    const apart = Math.hypot(
      a.x + a.size / 2 - b.x - b.size / 2,
      a.y + a.size / 2 - b.y - b.size / 2,
    );
    return Math.max(0, apart - reach + 1);
  }
  return Math.max(gap(a.x, a.size, b.x, b.size), gap(a.y, a.size, b.y, b.size));
}

export function cellsAround(
  token: Spot,
  radius: number,
  columns: number,
  rows: number,
  grid: GridKind = 'square',
): number[] {
  if (grid === 'hex')
    return hexCellsWithin(token, hexReach(token.size) + radius, columns, rows);
  const { x: left, y: top, size } = snapped(token, grid);
  const cells: number[] = [];
  for (let y = Math.max(0, top - radius); y < Math.min(rows, top + size + radius); y += 1)
    for (
      let x = Math.max(0, left - radius);
      x < Math.min(columns, left + size + radius);
      x += 1
    )
      cells.push(y * columns + x);
  return cells;
}

export function cellsInRect(from: Cell, to: Cell, columns: number): number[] {
  const cells: number[] = [];
  for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y += 1)
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x += 1)
      cells.push(y * columns + x);
  return cells;
}

export function scaledGrid(
  across: number,
  aspect: number,
): { columns: number; rows: number } {
  const fit = Math.min(MAX_GRID, Math.floor(MAX_GRID * aspect));
  const columns = Math.max(MIN_GRID, Math.min(fit, Math.round(across)));
  const rows = Math.ceil(columns / aspect - 0.01);
  return { columns, rows: Math.min(MAX_GRID, Math.max(MIN_GRID, rows)) };
}

export function imageSpan(columns: number, rows: number, aspect: number): number {
  return Math.min(columns, rows * aspect);
}

export interface ImageArea {
  width: number;
  height: number;
}

export function fitToImage(
  data: Pick<BattleMapData, 'columns' | 'rows' | 'revealed' | 'tokens' | 'grid'>,
  aspect: number,
  across: number,
  before: ImageArea,
): Pick<BattleMapData, 'columns' | 'rows' | 'revealed' | 'tokens'> {
  const { columns, rows } = scaledGrid(across, aspect);
  const width = imageSpan(columns, rows, aspect);
  const ratio = { x: width / before.width, y: width / aspect / before.height };
  const shown = decodeRanges(data.revealed);
  const revealed: number[] = [];
  for (let y = 0; y < rows; y += 1)
    for (let x = 0; x < columns; x += 1) {
      const oldX = Math.floor((x + 0.5) / ratio.x);
      const oldY = Math.floor((y + 0.5) / ratio.y);
      if (oldX < data.columns && shown.has(oldY * data.columns + oldX))
        revealed.push(y * columns + x);
    }
  const move = (value: number, size: number, scale: number) =>
    (value + size / 2) * scale - size / 2;
  return {
    columns,
    rows,
    revealed: encodeRanges(revealed),
    tokens: data.tokens.map((token) =>
      clampToken(
        {
          ...token,
          x: move(token.x, token.size, ratio.x),
          y: move(token.y, token.size, ratio.y),
        },
        columns,
        rows,
        data.grid,
      ),
    ),
  };
}

export const TOKEN_SPREAD = 14;

export function freeSpot(
  tokens: readonly Spot[],
  columns: number,
  rows: number,
  fromRight: boolean,
  grid: GridKind = 'square',
  spread = columns,
  size = 1,
): Cell {
  const lastColumn = Math.max(0, Math.min(columns, spread) - size);
  const fits = (x: number, y: number) =>
    (grid === 'hex' || (x + size <= columns && y + size <= rows)) &&
    tokenCells({ x, y, size }, columns, rows, grid).every((cell) => !taken.has(cell));
  const taken = new Set(
    tokens.flatMap((token) => tokenCells(token, columns, rows, grid)),
  );
  for (let step = 0; step < columns * rows; step += 1) {
    const y = step % rows;
    const column = Math.floor(step / rows);
    const x = !fromRight ? column : column <= lastColumn ? lastColumn - column : column;
    if (fits(x, y)) return { x, y };
  }
  return { x: 0, y: 0 };
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const number = /\d+$/.exec(name.trim())?.[0];
  const letters = words
    .filter((word) => !/^\d+$/.test(word))
    .slice(0, 2)
    .map((word) => [...word][0]!.toUpperCase())
    .join('');
  return (letters || '?') + (number ?? '');
}
