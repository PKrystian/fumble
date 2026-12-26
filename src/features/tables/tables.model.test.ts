import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseTableFile, tableBackupText } from './files';
import {
  createTable,
  diceCoverage,
  diceLabel,
  HISTORY_LIMIT,
  isDice,
  isTable,
  isTablesBackup,
  isTablesData,
  parseDice,
  parseRows,
  rangeLabel,
  rangesShifted,
  readTablesBackup,
  ROW_LIMIT,
  rowsFromRanges,
  rowsText,
  serializeTables,
  TABLE_LIMIT,
  TABLES_KEY,
  tableDice,
  tableRanges,
  totalWeight,
  type RandomTable,
} from './model';
import {
  brokenReferences,
  findTable,
  linkedTables,
  NESTING_LIMIT,
  resolveText,
  rollDice,
  rollTable,
} from './roll';

function sequence(values: number[]) {
  let index = 0;
  return () => values[index++ % values.length]!;
}

const face = (value: number, sides: number) => (value - 0.5) / sides;

function table(overrides: Partial<RandomTable> = {}): RandomTable {
  return {
    ...createTable(
      't1',
      'Weather',
      [
        { id: 'a', text: 'Sun', weight: 3 },
        { id: 'b', text: 'Rain', weight: 1 },
      ],
      1,
    ),
    ...overrides,
  };
}

async function freshStore() {
  vi.resetModules();
  return (await import('./store')).useTablesStore;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('table model', () => {
  it('reads dice and ranges', () => {
    expect(parseDice('2d6')).toEqual({ count: 2, sides: 6 });
    expect(parseDice(' k20 ')).toEqual({ count: 1, sides: 20 });
    expect(parseDice('0d6')).toBeNull();
    expect(parseDice('d1')).toBeNull();
    expect(parseDice('101d6')).toBeNull();
    expect(parseDice('d1001')).toBeNull();
    expect(parseDice('2d6+1')).toBeNull();
    expect(isDice('')).toBe(true);
    expect(isDice('x')).toBe(false);
    expect(diceLabel('2d6', 'pl')).toBe('2k6');
    expect(diceLabel('2d6', 'en')).toBe('2d6');
    const weather = table();
    expect(totalWeight(weather.rows)).toBe(4);
    expect(tableDice(weather)).toBe('d4');
    expect(tableDice({ dice: '', rows: [] })).toBe('d1');
    expect(tableDice({ ...weather, dice: '1d8' })).toBe('d8');
    expect(tableDice({ ...weather, dice: '2d6' })).toBe('2d6');
    expect(tableRanges(weather)).toEqual([
      { min: 1, max: 3 },
      { min: 4, max: 4 },
    ]);
    expect(tableRanges({ ...weather, dice: '2d6' })[0]).toEqual({ min: 2, max: 4 });
    expect(rangeLabel({ min: 2, max: 2 })).toBe('2');
    expect(rangeLabel({ min: 2, max: 4 })).toBe('2-4');
    expect(rangesShifted('1-3 | a\n4-6 | b\nplain\n8 | c', '')).toBe(false);
    expect(rangesShifted('1-4 | a\n4-6 | b', '')).toBe(true);
    expect(rangesShifted('1 | a\n5 | b', 'd6')).toBe(true);
    expect(rangesShifted('6-2 | a', '')).toBe(true);
    expect(rangesShifted('91-99 | a\n00 | b', '2d6')).toBe(false);
    expect(diceCoverage(weather)).toBeNull();
    expect(diceCoverage({ ...weather, dice: '2d6' })).toEqual({ min: 2, max: 12 });
    expect(rowsText(weather)).toBe('1-3 | Sun\n4 | Rain');
  });

  it('parses pasted rows', () => {
    let next = 0;
    const id = () => `r${next++}`;
    expect(
      parseRows(
        '01-50 | Calm\n51-00: Storm\n\n7. Fog\n3) Hail\n2\tSnow\nJust text\n12',
        id,
      ),
    ).toEqual([
      { id: 'r0', text: 'Calm', weight: 50 },
      { id: 'r1', text: 'Storm', weight: 50 },
      { id: 'r2', text: 'Fog', weight: 1 },
      { id: 'r3', text: 'Hail', weight: 1 },
      { id: 'r4', text: 'Snow', weight: 1 },
      { id: 'r5', text: 'Just text', weight: 1 },
      { id: 'r6', text: '12', weight: 1 },
    ]);
    expect(parseRows('5-2 Backwards\n1-5000 Huge', id).map((row) => row.weight)).toEqual([
      1, 1000,
    ]);
    expect(
      parseRows(
        Array(ROW_LIMIT + 5)
          .fill('x')
          .join('\n'),
        id,
      ),
    ).toHaveLength(ROW_LIMIT);
  });

  it('converts book table ranges', () => {
    expect(
      rowsFromRanges(
        [
          { range: '01-60', text: 'A' },
          { range: '61-00', text: 'B' },
          { range: 'x', text: 'C' },
          { range: '7', text: 'D' },
        ],
        true,
      ),
    ).toEqual([
      { text: 'A', weight: 60 },
      { text: 'B', weight: 40 },
      { text: 'C', weight: 1 },
      { text: 'D', weight: 1 },
    ]);
    expect(rowsFromRanges([{ range: '1-00', text: 'A' }], false)).toEqual([
      { text: 'A', weight: 1 },
    ]);
  });

  it('validates stored tables', () => {
    const weather = table({
      history: [
        { roll: 2, rowId: 'a', text: 'Sun', at: 1 },
        { roll: 9, rowId: null, text: '', at: 2 },
      ],
    });
    expect(isTable(weather)).toBe(true);
    for (const change of [
      { id: 1 },
      { name: 'x'.repeat(81) },
      { description: 1 },
      { dice: 1 },
      { dice: 'abc' },
      { rows: 'x' },
      { rows: Array(ROW_LIMIT + 1).fill(weather.rows[0]) },
      { rows: [null] },
      { rows: [{ id: 'a', text: 'x', weight: 0 }] },
      { rows: [{ id: 'a', text: 'x', weight: 1.5 }] },
      { rows: [{ id: 'a', text: 'x', weight: 1001 }] },
      { rows: [{ id: 'a', text: 1, weight: 1 }] },
      { history: 'x' },
      { history: Array(HISTORY_LIMIT + 1).fill(weather.history[0]) },
      { history: [null] },
      { history: [{ roll: 1.5, rowId: 'a', text: '', at: 1 }] },
      { history: [{ roll: 1, rowId: 2, text: '', at: 1 }] },
      { history: [{ roll: 1, rowId: 'a', text: 2, at: 1 }] },
      { history: [{ roll: 1, rowId: 'a', text: '', at: 'now' }] },
      { createdAt: 'x' },
      { updatedAt: Infinity },
    ])
      expect(isTable({ ...weather, ...change })).toBe(false);
    expect(isTable(null)).toBe(false);
    expect(isTablesData({ tables: [weather] })).toBe(true);
    expect(isTablesData({ tables: [weather, weather] })).toBe(false);
    expect(isTablesData({ tables: Array(TABLE_LIMIT + 1).fill(weather) })).toBe(false);
    expect(isTablesData({ tables: [{}] })).toBe(false);
    expect(isTablesData([])).toBe(false);
    const stored = JSON.parse(serializeTables({ tables: [weather] }));
    expect(readTablesBackup(stored)).toEqual({ tables: [weather] });
    expect(isTablesBackup(stored)).toBe(true);
    expect(readTablesBackup({ ...stored, version: 2 })).toBeNull();
    expect(readTablesBackup({ version: 1, state: {} })).toBeNull();
    expect(readTablesBackup(null)).toBeNull();
  });
});

describe('table rolls', () => {
  it('rolls weighted rows, dice, and nested tables', () => {
    const weather = table();
    expect(rollTable(weather, [weather], sequence([face(2, 4)]))).toEqual({
      roll: 2,
      rowId: 'a',
      text: 'Sun',
    });
    expect(rollTable(weather, [weather], sequence([face(4, 4)])).text).toBe('Rain');
    const bell = table({ dice: '2d6' });
    expect(rollTable(bell, [bell], sequence([face(1, 6), face(1, 6)]))).toEqual({
      roll: 2,
      rowId: 'a',
      text: 'Sun',
    });
    expect(rollTable(bell, [bell], sequence([face(6, 6)]))).toEqual({
      roll: 12,
      rowId: null,
      text: '',
    });
    expect(rollTable(table({ rows: [] }), [], sequence([0]))).toEqual({
      roll: 0,
      rowId: null,
      text: '',
    });
    expect(rollTable(weather, [weather]).roll).toBeGreaterThan(0);

    const loop = table({
      id: 'l',
      name: 'Loop',
      rows: [{ id: 'x', text: 'A[[@loop]]', weight: 1 }],
    });
    expect(rollTable(loop, [loop], () => 0).text).toBe(
      `${'A'.repeat(NESTING_LIMIT + 1)}[[@loop]]`,
    );
    const tables = [
      weather,
      table({
        id: 't2',
        name: 'Day',
        rows: [
          {
            id: 'd',
            text: '[[@ weather ]] and [[2d4+1]] wolves, [[k6-1]] bats, [[d6]] [[@Missing]] [[0d4]] [[d1]] [[x]]',
            weight: 1,
          },
        ],
      }),
    ];
    expect(rollTable(tables[1]!, tables, () => 0).text).toBe(
      'Sun and 3 wolves, 0 bats, 1 [[@Missing]] [[0d4]] [[d1]] [[x]]',
    );
    expect(resolveText('[[101d6]]', [], () => 0)).toBe('[[101d6]]');
    expect(findTable(tables, ' DAY ')).toBe(tables[1]);
    expect(rollDice(3, 6, () => 0.99)).toBe(18);
  });
});

describe('table files', () => {
  it('finds linked tables and parts that cannot be rolled', () => {
    const rows = (...texts: string[]) =>
      texts.map((text, index) => ({ id: `r${index}`, text, weight: 1 }));
    const nouns = table({ id: 'n', name: 'Nouns', rows: rows('Bear') });
    const adjectives = table({ id: 'a', name: 'Adjectives', rows: rows('[[@Nouns]]') });
    const names = table({
      id: 'x',
      name: 'Names',
      rows: rows('[[@Adjectives]] [[1k12]]', '[[@Names]] [[k%]]', '[[@Missing]] [[3k]]'),
    });
    const tables = [nouns, adjectives, names];
    expect(linkedTables(names, tables)).toEqual([adjectives, nouns]);
    expect(linkedTables(nouns, tables)).toEqual([]);
    expect(brokenReferences(names, tables)).toEqual(['@Missing', '3k']);
    expect(brokenReferences(nouns, tables)).toEqual([]);
    expect(resolveText('[[k%]]', tables, () => face(37, 100))).toBe('37');
  });

  it('exports and reads backups', () => {
    const data = { tables: [table()] };
    expect(parseTableFile(tableBackupText(data)).data).toEqual(data);
    const full = JSON.stringify({
      app: 'fumble',
      version: 1,
      exportedAt: new Date(0).toISOString(),
      data: { [TABLES_KEY]: serializeTables(data) },
    });
    expect(parseTableFile(full).data).toEqual(data);
    expect(() =>
      parseTableFile(
        JSON.stringify({
          app: 'fumble',
          version: 1,
          exportedAt: new Date(0).toISOString(),
          data: {},
        }),
      ),
    ).toThrow('tables-backup-invalid');
    expect(() => parseTableFile('null')).toThrow('tables-backup-invalid');
    expect(() =>
      parseTableFile(
        JSON.stringify({ app: 'x', version: 1, exportedAt: new Date(0).toISOString() }),
      ),
    ).toThrow('tables-backup-invalid');
    expect(() =>
      parseTableFile(
        JSON.stringify({
          app: 'fumble-random-tables',
          version: 1,
          exportedAt: new Date(0).toISOString(),
          tables: {},
        }),
      ),
    ).toThrow('tables-backup-invalid');
    expect(() => parseTableFile('x'.repeat(30 * 1024 * 1024))).toThrow(
      'tables-backup-too-large',
    );
  });
});

describe('table store', () => {
  it('creates and edits tables and rows', async () => {
    const store = await freshStore();
    const id = store.getState().create('Weather', [{ text: 'Sun', weight: 2 }], '2d6')!;
    expect(store.getState().data.tables[0]).toMatchObject({
      name: 'Weather',
      dice: '2d6',
    });
    store.getState().update(id, { description: 'Daily' });
    store.getState().update('missing', { name: 'x' });
    const row = store.getState().addRow(id)!;
    store.getState().updateRow(id, row, { text: 'Rain', weight: 3 });
    expect(store.getState().data.tables[0]!.rows.map((item) => item.text)).toEqual([
      'Sun',
      'Rain',
    ]);
    store.getState().moveRow(id, row, -1);
    expect(store.getState().data.tables[0]!.rows[0]!.text).toBe('Rain');
    store.getState().moveRow(id, row, -1);
    store.getState().moveRow(id, 'missing', 1);
    store.getState().moveRow(id, row, 5);
    store.getState().removeRow(id, row);
    expect(store.getState().data.tables[0]!.rows).toHaveLength(1);
    store.getState().replaceRows(id, [{ id: 'n', text: 'Snow', weight: 1 }], true);
    expect(store.getState().data.tables[0]!.rows).toHaveLength(2);
    store.getState().replaceRows(id, [{ id: 'n', text: 'Snow', weight: 1 }], false);
    expect(store.getState().data.tables[0]!.rows).toHaveLength(1);
    store.getState().replaceRows(
      id,
      Array.from({ length: ROW_LIMIT }, (_, index) => ({
        id: `r${index}`,
        text: 'x',
        weight: 1,
      })),
      false,
    );
    expect(store.getState().addRow(id)).toBeNull();
    expect(JSON.parse(localStorage.getItem(TABLES_KEY)!).state.tables).toHaveLength(1);
  });

  it('rolls, keeps history, duplicates, and removes', async () => {
    const store = await freshStore();
    store.getState().replaceData({ tables: [table(), table({ id: 'empty', rows: [] })] });
    expect(store.getState().roll('empty', 1)).toEqual([]);
    expect(store.getState().roll('missing', 1)).toEqual([]);
    const results = store
      .getState()
      .roll('t1', 3, sequence([face(1, 4), face(4, 4), face(2, 4)]));
    expect(results.map((result) => result.text)).toEqual(['Sun', 'Rain', 'Sun']);
    expect(store.getState().data.tables[0]!.history.map((result) => result.roll)).toEqual(
      [2, 4, 1],
    );
    store.getState().roll('t1', 10);
    store.getState().roll('t1', 10);
    expect(store.getState().data.tables[0]!.history).toHaveLength(HISTORY_LIMIT);
    store.getState().roll('t1', 1);
    store.getState().clearHistory('t1');
    expect(store.getState().data.tables[0]!.history).toEqual([]);
    store.getState().clearHistory('t1');

    const copy = store.getState().duplicate('t1', 'Copy')!;
    expect(store.getState().data.tables[1]).toMatchObject({
      id: copy,
      name: 'Copy',
      history: [],
    });
    expect(store.getState().duplicate('missing', 'x')).toBeNull();
    store.getState().remove('missing');
    store.getState().remove('t1');
    expect(store.getState().undoRemove()).toBe('t1');
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().remove('t1');
    store.getState().replaceData({ tables: [table()] });
    store.setState({ deleted: { table: table(), index: 0 } });
    expect(store.getState().undoRemove()).toBeNull();
  });

  it('respects the table limit', async () => {
    const store = await freshStore();
    store.getState().replaceData({
      tables: Array.from({ length: TABLE_LIMIT }, (_, index) =>
        table({ id: `t${index}` }),
      ),
    });
    expect(store.getState().create('x')).toBeNull();
    expect(store.getState().duplicate('t0', 'x')).toBeNull();
  });

  it('protects unreadable data and retries failed writes', async () => {
    localStorage.setItem(TABLES_KEY, '{broken');
    let store = await freshStore();
    expect(store.getState()).toMatchObject({
      blocked: true,
      saved: false,
      raw: '{broken',
    });
    expect(store.getState().create('x')).toBeNull();
    store.getState().remove('x');
    store.getState().replaceData({ tables: [] });
    store.setState({ deleted: { table: table(), index: 0 } });
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().replaceUnreadable();
    expect(store.getState()).toMatchObject({ blocked: false, saved: true });
    store.getState().replaceData({ tables: [table()] });
    store.setState({ blocked: true });
    expect(store.getState().duplicate('t1', 'x')).toBeNull();
    store.getState().remove('t1');
    expect(store.getState().deleted).toBeNull();

    localStorage.setItem(TABLES_KEY, JSON.stringify({ state: {}, version: 1 }));
    store = await freshStore();
    expect(store.getState().blocked).toBe(true);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.getState().replaceUnreadable();
    expect(store.getState().blocked).toBe(true);
    setItem.mockRestore();
    localStorage.removeItem(TABLES_KEY);
    store.getState().reload();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.getState().create('x');
    expect(store.getState().saved).toBe(false);
    vi.restoreAllMocks();
    store.getState().retrySave();
    expect(store.getState().saved).toBe(true);
  });

  it('follows other tabs only when saved', async () => {
    const store = await freshStore();
    store.getState().create('x');
    localStorage.setItem(TABLES_KEY, serializeTables({ tables: [] }));
    window.dispatchEvent(new StorageEvent('storage', { key: TABLES_KEY }));
    expect(store.getState().data.tables).toEqual([]);
    store.setState({ saved: false });
    localStorage.setItem(TABLES_KEY, serializeTables({ tables: [table()] }));
    window.dispatchEvent(new StorageEvent('storage', { key: TABLES_KEY }));
    expect(store.getState().data.tables).toEqual([]);
  });
});
