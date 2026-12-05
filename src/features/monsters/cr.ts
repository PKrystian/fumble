export interface CrRow {
  cr: string;
  value: number;
  pb: number;
  ac: number;
  hp: [number, number];
  attack: number;
  dpr: [number, number];
  dc: number;
  xp: number;
}

const ROWS: [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
][] = [
  ['0', 0, 2, 13, 1, 6, 3, 0, 1, 13, 10],
  ['1/8', 0.125, 2, 13, 7, 35, 3, 2, 3, 13, 25],
  ['1/4', 0.25, 2, 13, 36, 49, 3, 4, 5, 13, 50],
  ['1/2', 0.5, 2, 13, 50, 70, 3, 6, 8, 13, 100],
  ['1', 1, 2, 13, 71, 85, 3, 9, 14, 13, 200],
  ['2', 2, 2, 13, 86, 100, 3, 15, 20, 13, 450],
  ['3', 3, 2, 13, 101, 115, 4, 21, 26, 13, 700],
  ['4', 4, 2, 14, 116, 130, 5, 27, 32, 14, 1100],
  ['5', 5, 3, 15, 131, 145, 6, 33, 38, 15, 1800],
  ['6', 6, 3, 15, 146, 160, 6, 39, 44, 15, 2300],
  ['7', 7, 3, 15, 161, 175, 6, 45, 50, 15, 2900],
  ['8', 8, 3, 16, 176, 190, 7, 51, 56, 16, 3900],
  ['9', 9, 4, 16, 191, 205, 7, 57, 62, 16, 5000],
  ['10', 10, 4, 17, 206, 220, 7, 63, 68, 16, 5900],
  ['11', 11, 4, 17, 221, 235, 8, 69, 74, 17, 7200],
  ['12', 12, 4, 17, 236, 250, 8, 75, 80, 17, 8400],
  ['13', 13, 5, 18, 251, 265, 8, 81, 86, 18, 10000],
  ['14', 14, 5, 18, 266, 280, 8, 87, 92, 18, 11500],
  ['15', 15, 5, 18, 281, 295, 8, 93, 98, 18, 13000],
  ['16', 16, 5, 18, 296, 310, 9, 99, 104, 18, 15000],
  ['17', 17, 6, 19, 311, 325, 10, 105, 110, 19, 18000],
  ['18', 18, 6, 19, 326, 340, 10, 111, 116, 19, 20000],
  ['19', 19, 6, 19, 341, 355, 10, 117, 122, 19, 22000],
  ['20', 20, 6, 19, 356, 400, 10, 123, 140, 19, 25000],
  ['21', 21, 7, 19, 401, 445, 11, 141, 158, 20, 33000],
  ['22', 22, 7, 19, 446, 490, 11, 159, 176, 20, 41000],
  ['23', 23, 7, 19, 491, 535, 11, 177, 194, 20, 50000],
  ['24', 24, 7, 19, 536, 580, 12, 195, 212, 21, 62000],
  ['25', 25, 8, 19, 581, 625, 12, 213, 230, 21, 75000],
  ['26', 26, 8, 19, 626, 670, 12, 231, 248, 21, 90000],
  ['27', 27, 8, 19, 671, 715, 13, 249, 266, 22, 105000],
  ['28', 28, 8, 19, 716, 760, 13, 267, 284, 22, 120000],
  ['29', 29, 9, 19, 761, 805, 13, 285, 302, 22, 135000],
  ['30', 30, 9, 19, 806, 850, 14, 303, 320, 23, 155000],
];

export const CR_ROWS: CrRow[] = ROWS.map(
  ([cr, value, pb, ac, hpMin, hpMax, attack, dprMin, dprMax, dc, xp]) => ({
    cr,
    value,
    pb,
    ac,
    hp: [hpMin, hpMax],
    attack,
    dpr: [dprMin, dprMax],
    dc,
    xp,
  }),
);

export const CR_VALUES = CR_ROWS.map((row) => row.cr);

export function crRow(cr: string): CrRow {
  return CR_ROWS.find((row) => row.cr === cr) ?? CR_ROWS[0]!;
}

export type Defense = 'none' | 'resistant' | 'immune';

export interface CrInput {
  expected: string;
  hp: number;
  ac: number;
  dpr: number;
  attack: number;
  saveDc: number;
  useSave: boolean;
  defense: Defense;
  flying: boolean;
  saves: number;
  magicResistance: boolean;
  legendaryResistance: number;
}

export interface CrResult {
  effectiveHp: number;
  effectiveAc: number;
  defensive: CrRow;
  offensive: CrRow;
  final: CrRow;
}

function index(value: number, range: (row: CrRow) => [number, number]): number {
  const found = CR_ROWS.findIndex((row) => value <= range(row)[1]);
  return found === -1 ? CR_ROWS.length - 1 : found;
}

function shift(start: number, actual: number, expected: number): number {
  const steps = Math.trunc((actual - expected) / 2);
  return Math.min(CR_ROWS.length - 1, Math.max(0, start + steps));
}

function multiplier(expected: number, defense: Defense): number {
  if (defense === 'none') return 1;
  const bands = defense === 'resistant' ? [2, 1.5, 1.25, 1] : [2, 2, 1.5, 1.25];
  return bands[expected <= 4 ? 0 : expected <= 10 ? 1 : expected <= 16 ? 2 : 3]!;
}

export function calculateCr(input: CrInput): CrResult {
  const expected = crRow(input.expected).value;
  const legendary =
    input.legendaryResistance * (expected <= 4 ? 10 : expected <= 10 ? 20 : 30);
  const effectiveHp = Math.floor(
    Math.max(0, input.hp) * multiplier(expected, input.defense) + legendary,
  );
  const effectiveAc =
    input.ac +
    (input.flying && expected <= 10 ? 2 : 0) +
    (input.saves >= 5 ? 4 : input.saves >= 3 ? 2 : 0) +
    (input.magicResistance ? 2 : 0);
  const hpIndex = index(effectiveHp, (row) => row.hp);
  const defensive = shift(hpIndex, effectiveAc, CR_ROWS[hpIndex]!.ac);
  const dprIndex = index(Math.max(0, input.dpr), (row) => row.dpr);
  const offensive = input.useSave
    ? shift(dprIndex, input.saveDc, CR_ROWS[dprIndex]!.dc)
    : shift(dprIndex, input.attack, CR_ROWS[dprIndex]!.attack);
  const average = (CR_ROWS[defensive]!.value + CR_ROWS[offensive]!.value) / 2;
  const final = CR_ROWS.reduce((best, row) =>
    Math.abs(row.value - average) <= Math.abs(best.value - average) ? row : best,
  );
  return {
    effectiveHp,
    effectiveAc,
    defensive: CR_ROWS[defensive]!,
    offensive: CR_ROWS[offensive]!,
    final,
  };
}
