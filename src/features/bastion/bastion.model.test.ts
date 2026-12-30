import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { facilityBastion } from '@/data/transform/normalize';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  hirelingCount,
  loadBastionCatalog,
  mergeRules,
  orderLabel,
  orderOptions,
  tableRow,
  type BastionRules,
  type CatalogFacility,
} from './data';
import {
  aidSucceeded,
  aidTotal,
  die,
  eventGold,
  eventKey,
  rollEvent,
  sendAid,
} from './events';
import { bastionBackupText, parseBastionFile } from './files';
import {
  BASTION_LIMIT,
  BASTIONS_KEY,
  createBastion,
  currentTurn,
  FACILITY_LIMIT,
  isBastion,
  isBastionBackup,
  isBastionData,
  isClosed,
  nextSpace,
  readBastionBackup,
  recruitLimit,
  serializeBastions,
  specialSlots,
  TURN_LIMIT,
  type Bastion,
  type BastionEventRecord,
} from './model';

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return category && { ...category, load: () => Promise.resolve(generatedItems(id)) };
    },
  };
});

function sequence(values: number[]) {
  let index = 0;
  return () => values[index++ % values.length]!;
}

const face = (value: number, sides: number) => (value - 0.5) / sides;

function bastion(overrides: Partial<Bastion> = {}): Bastion {
  return {
    ...createBastion({ name: 'Keep', characterId: '', level: 5 }, 'b1', 1, [
      { id: 'f-bed', facilityId: 'bedroom', space: 'cramped' },
    ]),
    ...overrides,
  };
}

const smithy = {
  id: 'f-smithy',
  facilityId: 'smithy',
  kind: 'special',
  space: 'roomy',
  notes: '',
} as const;

async function freshStore() {
  vi.resetModules();
  return (await import('./store')).useBastionStore;
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('bastion model', () => {
  it('follows the special facility table and spaces', () => {
    expect([4, 5, 8, 9, 12, 13, 16, 17, 20].map(specialSlots)).toEqual([
      0, 2, 2, 4, 4, 5, 5, 6, 6,
    ]);
    expect(nextSpace('cramped')).toBe('roomy');
    expect(nextSpace('roomy')).toBe('vast');
    expect(nextSpace('vast')).toBeNull();
    const keep = bastion();
    expect(currentTurn(keep)).toBe(1);
    expect(
      currentTurn({
        ...keep,
        turns: [{ number: 4, maintain: false, orders: [], events: [] }],
      }),
    ).toBe(5);
    expect(isClosed(smithy, 2)).toBe(false);
    expect(isClosed({ ...smithy, closedUntil: 2 }, 2)).toBe(true);
    expect(isClosed({ ...smithy, closedUntil: 2 }, 3)).toBe(false);
    expect(
      createBastion({ name: '', characterId: '', level: 5 }, 'x', 2).facilities,
    ).toEqual([]);
  });

  it('validates stored bastions', () => {
    const keep = bastion({
      facilities: [smithy, { ...smithy, id: 'f2', closedUntil: 3 }],
      draft: {
        maintain: false,
        orders: [{ facility: 'f-smithy', order: 'craft', option: 2 }],
      },
      turns: [
        {
          number: 1,
          maintain: true,
          orders: [],
          events: [
            {
              key: 'attack',
              roll: 52,
              dice: [1, 2],
              lost: 1,
              facility: 'f2',
              accepted: true,
              resolved: true,
              detail: 1,
              gold: 100,
              count: 3,
              gained: 1,
              sent: 2,
            },
          ],
        },
      ],
    });
    expect(isBastion(keep)).toBe(true);
    const bad = (change: Record<string, unknown>) => isBastion({ ...keep, ...change });
    for (const change of [
      { id: 1 },
      { name: 'x'.repeat(81) },
      { characterId: null },
      { level: 4 },
      { level: 21 },
      { defenders: -1 },
      { walls: 'yes' },
      { facilities: 'x' },
      { facilities: Array(FACILITY_LIMIT + 1).fill(smithy) },
      { facilities: [{ ...smithy, kind: 'odd' }] },
      { facilities: [{ ...smithy, space: 'huge' }] },
      { facilities: [{ ...smithy, notes: 1 }] },
      { facilities: [{ ...smithy, closedUntil: -1 }] },
      { facilities: [null] },
      { draft: null },
      { draft: { maintain: 'no', orders: [] } },
      { draft: { maintain: false, orders: 'x' } },
      { draft: { maintain: false, orders: [{ facility: 'a', order: 'dance' }] } },
      {
        draft: {
          maintain: false,
          orders: [{ facility: 'a', order: 'craft', option: -1 }],
        },
      },
      { draft: { maintain: false, orders: [null] } },
      { turns: 'x' },
      { turns: Array(TURN_LIMIT + 1).fill(keep.turns[0]) },
      { turns: [null] },
      { turns: [{ number: 0, maintain: true, orders: [], events: [] }] },
      { turns: [{ number: 1, maintain: 1, orders: [], events: [] }] },
      { turns: [{ number: 1, maintain: true, orders: 'x', events: [] }] },
      { turns: [{ number: 1, maintain: true, orders: [], events: 'x' }] },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: Array(11).fill({ key: 'a', roll: 1 }),
          },
        ],
      },
      { turns: [{ number: 1, maintain: true, orders: [], events: [null] }] },
      {
        turns: [{ number: 1, maintain: true, orders: [], events: [{ key: 1, roll: 1 }] }],
      },
      {
        turns: [
          { number: 1, maintain: true, orders: [], events: [{ key: 'a', roll: 101 }] },
        ],
      },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [{ key: 'a', roll: 1, dice: [7] }],
          },
        ],
      },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [{ key: 'a', roll: 1, dice: 'x' }],
          },
        ],
      },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [{ key: 'a', roll: 1, gold: -1 }],
          },
        ],
      },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [{ key: 'a', roll: 1, facility: 1 }],
          },
        ],
      },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [{ key: 'a', roll: 1, accepted: 1 }],
          },
        ],
      },
      {
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [{ key: 'a', roll: 1, resolved: 1 }],
          },
        ],
      },
      { notes: 'x'.repeat(20001) },
      { createdAt: 'now' },
      { updatedAt: Infinity },
    ])
      expect(bad(change)).toBe(false);
    expect(isBastion(null)).toBe(false);
    expect(isBastionData({ bastions: [keep] })).toBe(true);
    expect(isBastionData({ bastions: [keep, keep] })).toBe(false);
    expect(isBastionData({ bastions: Array(BASTION_LIMIT + 1).fill(keep) })).toBe(false);
    expect(isBastionData({ bastions: 'x' })).toBe(false);
    expect(isBastionData([])).toBe(false);
    const stored = JSON.parse(serializeBastions({ bastions: [keep] }));
    expect(readBastionBackup(stored)).toEqual({ bastions: [keep] });
    expect(isBastionBackup(stored)).toBe(true);
    expect(readBastionBackup({ ...stored, version: 2 })).toBeNull();
    expect(readBastionBackup({ version: 1, state: {} })).toBeNull();
    expect(readBastionBackup(null)).toBeNull();
  });

  it('reads structured facility fields', () => {
    expect(
      facilityBastion({
        name: 'Garden',
        source: 'XDMG',
        facilityType: 'special',
        level: 5,
        space: ['vast', 'roomy'],
        orders: ['harvest', 'dance'],
        hirelings: [{ exact: 1, space: 'roomy' }, { min: 2 }, { space: 'vast' }],
      }),
    ).toEqual({
      basic: false,
      level: 5,
      spaces: ['roomy', 'vast'],
      hirelings: [
        { count: 1, space: 'roomy' },
        { count: 2, min: true },
      ],
      orders: ['harvest'],
    });
    expect(
      facilityBastion({ name: 'Bedroom', source: 'XDMG', facilityType: 'basic' }),
    ).toEqual({
      basic: true,
      level: 0,
      spaces: ['roomy'],
      hirelings: [],
      orders: [],
    });
  });
});

describe('bastion events', () => {
  it('maps rolls to events and dice', () => {
    expect([1, 50, 51, 58, 63, 72, 76, 79, 83, 91, 98, 100].map(eventKey)).toEqual([
      'all-is-well',
      'all-is-well',
      'attack',
      'criminal-hireling',
      'extraordinary-opportunity',
      'friendly-visitors',
      'guest',
      'lost-hirelings',
      'magical-discovery',
      'refugees',
      'request-for-aid',
      'treasure',
    ]);
    expect(die(6, () => 0)).toBe(1);
    expect(die(6, () => 0.999)).toBe(6);
    expect(aidTotal({ key: 'request-for-aid', roll: 95 })).toBe(0);
  });

  it('resolves each event and its effects', () => {
    const keep = bastion({ facilities: [smithy], defenders: 3 });
    const roll = (values: number[], state = keep) =>
      rollEvent(state, 2, sequence(values));
    expect(roll([face(10, 100), face(4, 8)]).event).toEqual({
      key: 'all-is-well',
      roll: 10,
      detail: 4,
    });

    const attack = roll([
      face(52, 100),
      ...[1, 1, 1, 1, 2, 3].map((value) => face(value, 6)),
    ]);
    expect(attack.event).toMatchObject({
      key: 'attack',
      dice: [1, 1, 1, 1, 2, 3],
      lost: 3,
    });
    expect(attack.bastion.defenders).toBe(0);
    const walled = roll([face(52, 100), ...[1, 2, 3, 4].map((value) => face(value, 6))], {
      ...keep,
      walls: true,
    });
    expect(walled.event.dice).toHaveLength(4);
    expect(walled.bastion.defenders).toBe(2);
    const undefended = roll([face(52, 100), 0], {
      ...keep,
      defenders: 0,
      facilities: [smithy, { ...smithy, id: 'f-other' }],
    });
    expect(undefended.bastion.facilities[1]!.closedUntil).toBeUndefined();
    expect(undefended.event).toEqual({
      key: 'attack',
      roll: 52,
      lost: 0,
      facility: 'f-smithy',
    });
    expect(undefended.bastion.facilities[0]!.closedUntil).toBe(3);
    const empty = rollEvent(bastion(), 2, sequence([face(52, 100)]));
    expect(empty.event).toEqual({ key: 'attack', roll: 52, lost: 0 });
    expect(empty.bastion).toEqual(bastion());

    expect(roll([face(57, 100), face(3, 6)]).event).toEqual({
      key: 'criminal-hireling',
      roll: 57,
      gold: 300,
    });
    expect(roll([face(60, 100)]).event).toEqual({
      key: 'extraordinary-opportunity',
      roll: 60,
      resolved: false,
    });
    expect(roll([face(65, 100), face(6, 6)]).event.gold).toBe(600);
    expect(roll([face(74, 100), face(1, 4)]).event).toEqual({
      key: 'guest',
      roll: 74,
      detail: 1,
    });
    expect(roll([face(74, 100), face(2, 4), face(2, 6)]).event).toMatchObject({
      detail: 2,
      gold: 200,
    });
    const mercenary = roll([face(74, 100), face(3, 4)]);
    expect(mercenary.event).toMatchObject({ detail: 3, gained: 1 });
    expect(mercenary.bastion.defenders).toBe(4);
    const lost = roll([face(78, 100), 0]);
    expect(lost.event.facility).toBe('f-smithy');
    expect(lost.bastion.facilities[0]!.closedUntil).toBe(3);
    expect(rollEvent(bastion(), 1, sequence([face(78, 100)])).event).toEqual({
      key: 'lost-hirelings',
      roll: 78,
    });
    expect(roll([face(81, 100)]).event).toEqual({ key: 'magical-discovery', roll: 81 });
    expect(roll([face(85, 100), face(2, 4), face(3, 4), face(1, 6)]).event).toEqual({
      key: 'refugees',
      roll: 85,
      count: 5,
      gold: 100,
    });
    expect(roll([face(93, 100), face(4, 6)]).event).toEqual({
      key: 'request-for-aid',
      roll: 93,
      gold: 400,
      resolved: false,
    });
    expect(roll([face(100, 100), face(77, 100)]).event).toEqual({
      key: 'treasure',
      roll: 100,
      detail: 77,
    });
    expect(
      rollEvent(
        keep,
        1,
        sequence([face(60, 100), face(60, 100), face(5, 100), face(1, 8)]),
        'extraordinary-opportunity',
      ).event.key,
    ).toBe('all-is-well');
    expect(rollEvent(keep, 1).event.roll).toBeGreaterThan(0);
  });

  it('sends defenders to help', () => {
    const keep = bastion({ defenders: 3 });
    const event: BastionEventRecord = {
      key: 'request-for-aid',
      roll: 93,
      gold: 400,
      resolved: false,
    };
    expect(sendAid(keep, event, 0, Math.random)).toEqual({
      event: { ...event, sent: 0, resolved: true },
      bastion: keep,
    });
    expect(sendAid({ ...keep, defenders: 0 }, event, 2, Math.random).event.sent).toBe(0);
    const success = sendAid(
      keep,
      event,
      5,
      sequence([face(4, 6), face(3, 6), face(3, 6)]),
    );
    expect(success.event).toMatchObject({ sent: 3, dice: [4, 3, 3], resolved: true });
    expect(aidSucceeded(success.event)).toBe(true);
    expect(eventGold(success.event)).toBe(400);
    expect(success.bastion.defenders).toBe(3);
    const failure = sendAid(keep, event, 1, sequence([face(2, 6)]));
    expect(failure.event).toMatchObject({ lost: 1, dice: [2] });
    expect(eventGold(failure.event)).toBe(200);
    expect(failure.bastion.defenders).toBe(2);
    expect(eventGold(event)).toBeUndefined();
    expect(eventGold({ ...event, resolved: true, sent: 0 })).toBeUndefined();
    expect(eventGold({ key: 'request-for-aid', roll: 93 })).toBeUndefined();
    expect(eventGold({ key: 'guest', roll: 74, gold: 300 })).toBe(300);
    expect(sendAid(keep, event, 1).event.dice).toHaveLength(1);
  });
});

describe('bastion files', () => {
  it('exports and reads bastion backups', () => {
    const data = { bastions: [bastion()] };
    const file = parseBastionFile(bastionBackupText(data));
    expect(file.data).toEqual(data);
    const full = JSON.stringify({
      app: 'fumble',
      version: 1,
      exportedAt: new Date(0).toISOString(),
      data: { [BASTIONS_KEY]: serializeBastions(data) },
    });
    expect(parseBastionFile(full).data).toEqual(data);
    const fullEmpty = JSON.stringify({
      app: 'fumble',
      version: 1,
      exportedAt: new Date(0).toISOString(),
      data: {},
    });
    expect(() => parseBastionFile(fullEmpty)).toThrow('bastion-backup-invalid');
    expect(() => parseBastionFile('null')).toThrow('bastion-backup-invalid');
    expect(() =>
      parseBastionFile(
        JSON.stringify({
          app: 'other',
          version: 1,
          exportedAt: new Date(0).toISOString(),
        }),
      ),
    ).toThrow('bastion-backup-invalid');
    expect(() =>
      parseBastionFile(
        JSON.stringify({ app: 'fumble-bastions', version: 1, exportedAt: 'later' }),
      ),
    ).toThrow('bastion-backup-invalid');
    expect(() =>
      parseBastionFile(
        JSON.stringify({
          app: 'fumble-bastions',
          version: 1,
          exportedAt: new Date(0).toISOString(),
          bastions: {},
        }),
      ),
    ).toThrow('bastion-backup-invalid');
    expect(() => parseBastionFile('x'.repeat(30 * 1024 * 1024))).toThrow(
      'bastion-backup-too-large',
    );
  });
});

describe('bastion data', () => {
  it('loads facilities and rules in both languages', async () => {
    const en = await loadBastionCatalog('en');
    const pl = await loadBastionCatalog('pl');
    expect(en.rules.events.map((event) => event.key)).toHaveLength(11);
    expect(en.rules.orders.maintain!.name).toBe('Maintain');
    expect(pl.rules.orders.maintain!.name).toBe('Utrzymanie');
    expect(pl.rules.events[0]!.name).toBe('Wszystko w porządku');
    expect(pl.byId.get('smithy')!.name).not.toBe('Smithy');
    expect(pl.english.get('smithy')!.name).toBe('Smithy');
    expect(en.facilities.filter((facility) => facility.bastion.basic)).toHaveLength(6);
  });

  it('merges complete overlays only', () => {
    const rules: BastionRules = {
      events: [{ key: 'a', min: 1, max: 100, id: '1', name: 'A', entries: ['x'] }],
      orders: { craft: { id: '2', name: 'Craft', entries: ['y'] } },
    };
    expect(mergeRules(rules, null)).toBe(rules);
    expect(mergeRules(rules, {})).toEqual(rules);
    expect(
      mergeRules(rules, {
        events: { a: { name: 'Ą', entries: ['x', 'z'] } },
        orders: { craft: { entries: ['ż'] } },
      }),
    ).toEqual({
      events: [{ key: 'a', min: 1, max: 100, id: '1', name: 'Ą', entries: ['x'] }],
      orders: { craft: { id: '2', name: 'Craft', entries: ['ż'] } },
    });
  });

  it('lists order options and hirelings', async () => {
    const { byId, english } = await loadBastionCatalog('en');
    const label = (order: string) => `[${order}]`;
    expect(orderOptions(byId.get('smithy')!, english.get('smithy')!, label)).toEqual([
      { order: 'craft', label: '[craft]' },
    ]);
    const garden = orderOptions(byId.get('garden')!, english.get('garden')!, label);
    expect(garden.length).toBeGreaterThan(0);
    expect(
      garden.every((option) => option.order === 'harvest' && option.option !== undefined),
    ).toBe(true);
    const bare = {
      ...byId.get('smithy')!,
      entries: ['Text', { type: 'entries', name: 'Other', entries: [] }],
      bastion: { ...byId.get('smithy')!.bastion, orders: ['trade'] },
    } as CatalogFacility;
    expect(orderOptions(bare, bare, label)).toEqual([
      { order: 'trade', label: '[trade]' },
    ]);
    const local = { ...bare, entries: ['Tekst'] } as CatalogFacility;
    const withOption = {
      ...bare,
      entries: ['Text', { type: 'entries', name: 'Trade: Goods', entries: [] }],
    } as CatalogFacility;
    expect(orderOptions(local, withOption, label)).toEqual([
      { order: 'trade', option: 1, label: 'Trade: Goods' },
    ]);
    const gardenEntry = byId.get('garden')!;
    expect(hirelingCount(gardenEntry, 'vast')).toEqual({ count: 2, min: false });
    expect(hirelingCount(gardenEntry, 'roomy')).toEqual({ count: 1, min: false });
    expect(hirelingCount(byId.get('bedroom')!, 'roomy')).toBeNull();
    expect(
      hirelingCount(
        {
          ...gardenEntry,
          bastion: { ...gardenEntry.bastion, hirelings: [{ count: 2, min: true }] },
        } as CatalogFacility,
        'vast',
      ),
    ).toEqual({ count: 2, min: true });
  });

  it('finds table rows and order labels', async () => {
    const catalog = await loadBastionCatalog('en');
    const guest = catalog.rules.events.find((event) => event.key === 'guest')!;
    expect(tableRow(guest.entries, 3)).toContain('mercenary');
    expect(tableRow(guest.entries, 9)).toBeNull();
    const treasure = catalog.rules.events.find((event) => event.key === 'treasure')!;
    expect(tableRow(treasure.entries, 100)).toContain('Rare');
    expect(tableRow(['text', null as never, { type: 'table' } as never], 1)).toBeNull();
    const keep = bastion({ facilities: [{ ...smithy, facilityId: 'garden' }] });
    const t = (key: string) => key;
    const option = orderOptions(
      catalog.byId.get('garden')!,
      catalog.english.get('garden')!,
      t,
    )[0]!;
    expect(
      orderLabel(
        catalog,
        keep,
        { facility: 'f-smithy', order: 'harvest', option: option.option! },
        t,
      ),
    ).toBe(`Garden: ${option.label}`);
    expect(orderLabel(catalog, keep, { facility: 'f-smithy', order: 'trade' }, t)).toBe(
      'Garden: bastion.orders.trade',
    );
    expect(
      orderLabel(
        catalog,
        bastion({ facilities: [smithy] }),
        { facility: 'f-smithy', order: 'craft' },
        t,
      ),
    ).toBe('Smithy: bastion.orders.craft');
    expect(orderLabel(catalog, keep, { facility: 'gone', order: 'craft' }, t)).toBe(
      'bastion.facility.removed: bastion.orders.craft',
    );
  });
});

describe('bastion store', () => {
  it('creates, edits, removes, and restores bastions', async () => {
    const store = await freshStore();
    const id = store
      .getState()
      .create({ name: 'Keep', characterId: '', level: 5 }, [
        { facilityId: 'bedroom', kind: 'basic', space: 'cramped' },
      ])!;
    expect(store.getState().data.bastions[0]!.facilities[0]).toMatchObject({
      facilityId: 'bedroom',
      kind: 'basic',
      notes: '',
    });
    store.getState().update(id, { defenders: 2, walls: true });
    expect(store.getState().data.bastions[0]).toMatchObject({
      defenders: 2,
      walls: true,
    });
    store.getState().update('missing', { defenders: 1 });
    expect(
      store
        .getState()
        .addFacility(id, { facilityId: 'smithy', kind: 'special', space: 'roomy' }),
    ).toBe(true);
    const facility = store.getState().data.bastions[0]!.facilities[1]!;
    store.getState().updateFacility(id, facility.id, { notes: 'Anvil' });
    expect(store.getState().data.bastions[0]!.facilities[1]!.notes).toBe('Anvil');
    store.getState().setDraft(id, {
      maintain: false,
      orders: [{ facility: facility.id, order: 'craft' }],
    });
    store.getState().removeFacility(id, facility.id);
    expect(store.getState().data.bastions[0]!.facilities).toHaveLength(1);
    expect(store.getState().data.bastions[0]!.draft.orders).toEqual([]);
    expect(JSON.parse(localStorage.getItem(BASTIONS_KEY)!).state.bastions).toHaveLength(
      1,
    );

    store.getState().remove('missing');
    store.getState().remove(id);
    expect(store.getState().data.bastions).toEqual([]);
    expect(store.getState().undoRemove()).toBe(id);
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().remove(id);
    store.getState().replaceData({ bastions: [bastion({ id })] });
    expect(store.getState().deleted).toBeNull();
    store.setState({ deleted: { bastion: bastion({ id }), index: 0 } });
    expect(store.getState().undoRemove()).toBeNull();
  });

  it('limits bastions and facilities', async () => {
    const store = await freshStore();
    store.getState().replaceData({
      bastions: Array.from({ length: BASTION_LIMIT }, (_, index) =>
        bastion({ id: `b${index}` }),
      ),
    });
    expect(store.getState().create({ name: '', characterId: '', level: 5 })).toBeNull();
    store.getState().replaceData({
      bastions: [
        bastion({
          facilities: Array.from({ length: FACILITY_LIMIT }, (_, index) => ({
            ...smithy,
            id: `f${index}`,
          })),
        }),
      ],
    });
    expect(
      store
        .getState()
        .addFacility('b1', { facilityId: 'smithy', kind: 'special', space: 'roomy' }),
    ).toBe(false);
  });

  it('ends turns with orders or the Maintain order', async () => {
    const store = await freshStore();
    const closed = { ...smithy, id: 'f-closed', closedUntil: 1 };
    store.getState().replaceData({
      bastions: [
        bastion({
          defenders: 1,
          facilities: [smithy, closed],
          draft: {
            maintain: false,
            orders: [
              { facility: 'f-smithy', order: 'craft', option: 1 },
              { facility: 'f-closed', order: 'craft' },
            ],
          },
        }),
      ],
    });
    store.getState().endTurn('b1');
    let keep = store.getState().data.bastions[0]!;
    expect(keep.turns[0]).toEqual({
      number: 1,
      maintain: false,
      orders: [{ facility: 'f-smithy', order: 'craft', option: 1 }],
      events: [],
    });
    expect(keep.draft).toEqual({ maintain: false, orders: [] });
    store.getState().setDraft('b1', {
      maintain: true,
      orders: [{ facility: 'f-smithy', order: 'craft' }],
    });
    store.getState().endTurn('b1', sequence([face(60, 100)]));
    keep = store.getState().data.bastions[0]!;
    expect(keep.turns[0]).toMatchObject({
      number: 2,
      maintain: true,
      orders: [],
      events: [{ key: 'extraordinary-opportunity' }],
    });
    expect(keep.draft.maintain).toBe(true);
    store.getState().endTurn('b1');
    expect(store.getState().data.bastions[0]!.turns).toHaveLength(3);
    expect(store.getState().endedTurn?.number).toBe(3);
    store.getState().undoTurn();
    expect(store.getState().data.bastions[0]!.turns).toHaveLength(2);
    expect(store.getState().endedTurn).toBeNull();
    store.getState().undoTurn();
    expect(store.getState().data.bastions[0]!.turns).toHaveLength(2);
    store.getState().replaceData({
      bastions: [
        bastion({
          turns: Array.from({ length: TURN_LIMIT }, (_, index) => ({
            number: TURN_LIMIT - index,
            maintain: false,
            orders: [],
            events: [],
          })),
        }),
      ],
    });
    store.getState().endTurn('b1');
    expect(store.getState().data.bastions[0]!.turns).toHaveLength(TURN_LIMIT);
    expect(store.getState().data.bastions[0]!.turns[0]!.number).toBe(TURN_LIMIT + 1);
  });

  it('answers opportunities and requests for aid', async () => {
    const store = await freshStore();
    const opportunity = { key: 'extraordinary-opportunity', roll: 60, resolved: false };
    const aid = { key: 'request-for-aid', roll: 93, gold: 400, resolved: false };
    store.getState().replaceData({
      bastions: [
        bastion({
          defenders: 2,
          turns: [
            {
              number: 1,
              maintain: true,
              orders: [],
              events: [opportunity, aid, { key: 'attack', roll: 52, dice: [], lost: 0 }],
            },
          ],
        }),
      ],
    });
    store.getState().replaceData({
      bastions: [
        {
          ...store.getState().data.bastions[0]!,
          turns: [
            ...store.getState().data.bastions[0]!.turns,
            { number: 5, maintain: false, orders: [], events: [] },
          ],
        },
        bastion({ id: 'b2' }),
      ],
    });
    const events = () => store.getState().data.bastions[0]!.turns[0]!.events;
    store.getState().answerOpportunity('b1', 9, 0, true);
    store.getState().answerOpportunity('b1', 1, 7, true);
    store.getState().answerOpportunity('b1', 1, 2, true);
    store.getState().answerOpportunity('b1', 1, 1, true);
    store.getState().answerAid('b1', 1, 0, 1);
    expect(events()[0]).toEqual(opportunity);
    store
      .getState()
      .answerOpportunity('b1', 1, 0, true, sequence([face(5, 100), face(2, 8)]));
    expect(events()[0]).toEqual({
      ...opportunity,
      accepted: true,
      resolved: true,
      gold: 500,
    });
    expect(events()[1]).toEqual({ key: 'all-is-well', roll: 5, detail: 2 });
    store.getState().answerOpportunity('b1', 1, 0, false);
    expect(events()).toHaveLength(4);
    store.getState().answerAid('b1', 1, 2, 2, sequence([face(1, 6), face(2, 6)]));
    expect(events()[2]).toMatchObject({ sent: 2, dice: [1, 2], lost: 1, resolved: true });
    expect(store.getState().data.bastions[0]!.defenders).toBe(1);
    expect(store.getState().data.bastions[1]!.id).toBe('b2');

    store.getState().replaceData({
      bastions: [
        bastion({
          turns: [{ number: 1, maintain: true, orders: [], events: [opportunity] }],
        }),
      ],
    });
    store.getState().answerOpportunity('b1', 1, 0, false);
    expect(events()).toEqual([{ ...opportunity, accepted: false, resolved: true }]);
    store.getState().replaceData({
      bastions: [
        bastion({
          turns: [{ number: 1, maintain: true, orders: [], events: [opportunity, aid] }],
        }),
      ],
    });
    store.getState().answerOpportunity('b1', 1, 0, true);
    store.getState().answerAid('b1', 1, 2, 0);
    expect(events()).toHaveLength(3);
    expect(events()[2]).toMatchObject({ sent: 0, resolved: true });
  });

  it('blocks removal and restoring while data is unreadable', async () => {
    const store = await freshStore();
    store.getState().replaceData({ bastions: [bastion()] });
    store.getState().remove('b1');
    store.setState({ blocked: true });
    expect(store.getState().undoRemove()).toBeNull();
    store.setState({ blocked: false });
    store.getState().replaceData({ bastions: [bastion()] });
    store.setState({ blocked: true, deleted: null });
    store.getState().remove('b1');
    expect(store.getState().deleted).toBeNull();
    store.getState().replaceData({ bastions: [] });
    expect(store.getState().data.bastions).toHaveLength(1);
  });

  it('protects unreadable data and retries failed writes', async () => {
    localStorage.setItem(BASTIONS_KEY, '{broken');
    let store = await freshStore();
    expect(store.getState()).toMatchObject({
      blocked: true,
      saved: false,
      raw: '{broken',
    });
    expect(store.getState().create({ name: '', characterId: '', level: 5 })).toBeNull();
    store.getState().replaceUnreadable();
    expect(store.getState()).toMatchObject({ blocked: false, saved: true, raw: null });

    localStorage.setItem(BASTIONS_KEY, JSON.stringify({ state: {}, version: 1 }));
    store = await freshStore();
    expect(store.getState().blocked).toBe(true);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.getState().replaceUnreadable();
    expect(store.getState().blocked).toBe(true);
    setItem.mockRestore();
    localStorage.removeItem(BASTIONS_KEY);
    store.getState().reload();
    expect(store.getState().blocked).toBe(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.getState().create({ name: '', characterId: '', level: 5 });
    expect(store.getState().saved).toBe(false);
    vi.restoreAllMocks();
    store.getState().retrySave();
    expect(store.getState().saved).toBe(true);
  });

  it('follows changes from other tabs only when saved', async () => {
    const store = await freshStore();
    store.getState().create({ name: '', characterId: '', level: 5 });
    localStorage.setItem(BASTIONS_KEY, serializeBastions({ bastions: [] }));
    window.dispatchEvent(new StorageEvent('storage', { key: BASTIONS_KEY }));
    expect(store.getState().data.bastions).toEqual([]);
    store.setState({ saved: false });
    localStorage.setItem(BASTIONS_KEY, serializeBastions({ bastions: [bastion()] }));
    window.dispatchEvent(new StorageEvent('storage', { key: BASTIONS_KEY }));
    expect(store.getState().data.bastions).toEqual([]);
  });

  it('limits recruits by facility and only for the Recruit order', () => {
    expect(recruitLimit('barrack', 'recruit')).toBe(4);
    expect(recruitLimit('menagerie', 'recruit')).toBe(1);
    expect(recruitLimit('library', 'recruit')).toBe(0);
    expect(recruitLimit('barrack', 'craft')).toBe(0);
  });
});
