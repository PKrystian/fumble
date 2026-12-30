import { imageSpan, type Cell, type GridKind, type MapToken } from './model';

export const CELL = 40;
export const HEX_RADIUS = CELL / Math.sqrt(3);
const HEX_ROW = HEX_RADIUS * 1.5;

export function boardSize(
  grid: GridKind,
  columns: number,
  rows: number,
  aspect: number | null = null,
) {
  if (grid === 'none' && aspect) {
    const width = imageSpan(columns, rows, aspect);
    return { width: width * CELL, height: (width / aspect) * CELL };
  }
  return grid === 'hex'
    ? { width: columns * CELL + CELL / 2, height: (rows - 1) * HEX_ROW + 2 * HEX_RADIUS }
    : { width: columns * CELL, height: rows * CELL };
}

export function cellCenter(grid: GridKind, cell: Cell) {
  if (grid === 'none') return { x: cell.x * CELL, y: cell.y * CELL };
  return grid === 'hex'
    ? {
        x: cell.x * CELL + CELL / 2 + (cell.y & 1 ? CELL / 2 : 0),
        y: HEX_RADIUS + cell.y * HEX_ROW,
      }
    : { x: cell.x * CELL + CELL / 2, y: cell.y * CELL + CELL / 2 };
}

export function tokenCenter(grid: GridKind, token: Pick<MapToken, 'x' | 'y' | 'size'>) {
  return grid === 'hex'
    ? cellCenter(grid, token)
    : {
        x: token.x * CELL + (token.size * CELL) / 2,
        y: token.y * CELL + (token.size * CELL) / 2,
      };
}

export function hexPoints(cell: Cell): string {
  const center = cellCenter('hex', cell);
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 180) * (60 * index - 30);
    return `${(center.x + HEX_RADIUS * Math.cos(angle)).toFixed(2)},${(
      center.y +
      HEX_RADIUS * Math.sin(angle)
    ).toFixed(2)}`;
  }).join(' ');
}

export function pointToCell(
  grid: GridKind,
  columns: number,
  rows: number,
  px: number,
  py: number,
): Cell | null {
  let cell: Cell;
  if (grid === 'hex') {
    const x = px - CELL / 2;
    const y = py - HEX_RADIUS;
    const q = ((Math.sqrt(3) / 3) * x - y / 3) / HEX_RADIUS;
    const r = ((2 / 3) * y) / HEX_RADIUS;
    const s = -q - r;
    let rq = Math.round(q);
    let rr = Math.round(r);
    const rs = Math.round(s);
    const dq = Math.abs(rq - q);
    const dr = Math.abs(rr - r);
    const ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    cell = { x: rq + (rr - (rr & 1)) / 2 + 0, y: rr + 0 };
  } else cell = { x: Math.floor(px / CELL), y: Math.floor(py / CELL) };
  return cell.x >= 0 && cell.y >= 0 && cell.x < columns && cell.y < rows ? cell : null;
}

export function pointOnBoard(
  columns: number,
  rows: number,
  px: number,
  py: number,
): Cell {
  return {
    x: Math.min(columns, Math.max(0, px / CELL)),
    y: Math.min(rows, Math.max(0, py / CELL)),
  };
}
