import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import type { SpellbookCatalog } from '@/features/spellbook/catalog';
import {
  className,
  levelFeatures,
  planClasses,
  planSummary,
  subclassOptions,
  tableExtras,
} from './catalog';
import { parsePlanFile, planBackupText } from './files';
import {
  classLevelAt,
  classLevels,
  createPlan,
  dieSize,
  hitPointGain,
  hitPoints,
  isPlan,
  isPlansBackup,
  isPlansData,
  MAX_LEVEL,
  PLAN_LIMIT,
  PLANS_KEY,
  readPlansBackup,
  serializePlans,
  spellbookSettings,
  type Plan,
} from './model';

const classes = generatedItems('classes') as ClassEntry[];
const catalog: SpellbookCatalog = { classes, localizedClasses: classes, spells: [] };

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    ...createPlan(
      'p1',
      { name: 'Blade', edition: '2024', characterId: '', con: 2 },
      'wizard',
      1,
    ),
    ...overrides,
  };
}

const levels = (...ids: string[]) => ids.map((classId) => ({ classId, notes: '' }));

async function freshStore() {
  vi.resetModules();
  return (await import('./store')).usePlansStore;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('plan model', () => {
  it('counts class levels, hit points, and spellbook settings', () => {
    const blade = plan({
      levels: levels('wizard', 'wizard', 'fighter', 'wizard'),
      subclasses: { wizard: 'Abjurer|XPHB' },
    });
    expect([...classLevels(blade.levels)]).toEqual([
      ['wizard', 3],
      ['fighter', 1],
    ]);
    expect([...classLevels(blade.levels, 2)]).toEqual([['wizard', 2]]);
    expect([0, 1, 2, 3].map((index) => classLevelAt(blade.levels, index))).toEqual([
      1, 2, 1, 3,
    ]);
    expect(spellbookSettings(blade, 4, 'Book')).toEqual({
      name: 'Book',
      edition: '2024',
      classId: 'wizard',
      subclass: 'Abjurer|XPHB',
      level: 3,
      modifier: 3,
      multiclass: [{ classId: 'fighter', subclass: '', level: 1, modifier: 3 }],
    });
    expect(spellbookSettings(plan({ levels: [] }), 0, '')).toBeNull();
    expect(dieSize('1d10')).toBe(10);
    expect(dieSize('d6')).toBe(6);
    expect(dieSize('')).toBe(0);
    expect(hitPointGain(10, 2, true)).toBe(12);
    expect(hitPointGain(10, 2, false)).toBe(8);
    expect(hitPointGain(6, -5, false)).toBe(1);
    expect(hitPointGain(0, 3, true)).toBe(0);
    expect(hitPoints(blade.levels, (id) => (id === 'wizard' ? 6 : 10), 1)).toEqual([
      { gain: 7, total: 7 },
      { gain: 5, total: 12 },
      { gain: 7, total: 19 },
      { gain: 5, total: 24 },
    ]);
    expect(
      createPlan('x', { name: '', edition: '2014', characterId: '', con: 0 }, '', 1)
        .levels,
    ).toEqual([]);
  });

  it('validates stored plans', () => {
    const blade = plan({ subclasses: { wizard: 'Abjurer|XPHB' } });
    expect(isPlan(blade)).toBe(true);
    for (const change of [
      { id: 1 },
      { name: 'x'.repeat(81) },
      { edition: '2030' },
      { characterId: null },
      { con: 1.5 },
      { con: -6 },
      { con: 11 },
      { subclasses: null },
      {
        subclasses: Object.fromEntries(
          Array.from({ length: 21 }, (_, index) => [index, 'x']),
        ),
      },
      { subclasses: { a: 1 } },
      { levels: 'x' },
      { levels: levels(...Array(MAX_LEVEL + 1).fill('wizard')) },
      { levels: [null] },
      { levels: [{ classId: '', notes: '' }] },
      { levels: [{ classId: 'wizard', notes: 1 }] },
      { createdAt: 'x' },
      { updatedAt: Infinity },
    ])
      expect(isPlan({ ...blade, ...change })).toBe(false);
    expect(isPlan(null)).toBe(false);
    expect(isPlansData({ plans: [blade] })).toBe(true);
    expect(isPlansData({ plans: [blade, blade] })).toBe(false);
    expect(isPlansData({ plans: Array(PLAN_LIMIT + 1).fill(blade) })).toBe(false);
    expect(isPlansData({ plans: [{}] })).toBe(false);
    expect(isPlansData([])).toBe(false);
    const stored = JSON.parse(serializePlans({ plans: [blade] }));
    expect(readPlansBackup(stored)).toEqual({ plans: [blade] });
    expect(isPlansBackup(stored)).toBe(true);
    expect(readPlansBackup({ ...stored, version: 2 })).toBeNull();
    expect(readPlansBackup({ version: 1, state: {} })).toBeNull();
    expect(readPlansBackup(null)).toBeNull();
  });
});

describe('plan catalog helpers', () => {
  it('lists classes, features, table columns, and subclasses', () => {
    const collator = new Intl.Collator('en');
    const modern = planClasses(catalog, '2024', collator).map((item) => item.id);
    expect(modern).toContain('wizard');
    expect(modern).not.toContain('wizard-phb');
    expect(modern).not.toContain('expert-sidekick');
    expect(planClasses(catalog, '2014', collator).map((item) => item.id)).toContain(
      'wizard-phb',
    );
    const local: SpellbookCatalog = {
      ...catalog,
      localizedClasses: classes.filter((item) => item.id !== 'fighter'),
    };
    expect(planClasses(local, '2024', collator).map((item) => item.id)).toContain(
      'fighter',
    );

    const features = levelFeatures(catalog, 'wizard', 3, 'Abjurer|XPHB');
    expect(features.map((item) => [item.feature.name, item.subclass])).toEqual([
      ['Wizard Subclass', false],
      ['Abjurer', true],
    ]);
    expect(levelFeatures(catalog, 'wizard', 3, '').map((item) => item.subclass)).toEqual([
      false,
    ]);
    expect(levelFeatures(catalog, 'missing', 1, '')).toEqual([]);
    const sparse: SpellbookCatalog = {
      ...catalog,
      localizedClasses: classes.map((item) =>
        item.id === 'wizard'
          ? {
              ...item,
              features: [],
              subclasses: item.subclasses.map((sub) => ({ ...sub, features: [] })),
            }
          : item,
      ),
    };
    expect(levelFeatures(sparse, 'wizard', 3, 'Abjurer|XPHB')).toHaveLength(2);
    expect(
      levelFeatures({ ...catalog, localizedClasses: [] }, 'wizard', 1, ''),
    ).not.toEqual([]);
    const noSubs: SpellbookCatalog = {
      ...catalog,
      localizedClasses: classes.map((item) =>
        item.id === 'wizard' ? { ...item, subclasses: [] } : item,
      ),
    };
    expect(levelFeatures(noSubs, 'wizard', 3, 'Abjurer|XPHB')[1]!.feature.name).toBe(
      'Abjurer',
    );

    expect(tableExtras(catalog, 'wizard', 1)).toEqual([
      { label: 'Cantrips', value: '3' },
      { label: 'Prepared Spells', value: '4' },
    ]);
    expect(tableExtras(catalog, 'missing', 1)).toEqual([]);
    expect(tableExtras(catalog, 'wizard', 30)).toEqual([]);
    const noHeaders: SpellbookCatalog = {
      ...catalog,
      localizedClasses: classes.map((item) =>
        item.id === 'wizard' ? { ...item, table: { ...item.table, headers: [] } } : item,
      ),
    };
    expect(tableExtras(noHeaders, 'wizard', 1)[0]!.label).toBe('Cantrips');
    expect(tableExtras({ ...catalog, localizedClasses: [] }, 'wizard', 1)).toHaveLength(
      2,
    );

    expect(subclassOptions(catalog, 'wizard')[0]).toEqual({
      value: 'Abjurer|XPHB',
      name: 'Abjurer',
    });
    expect(subclassOptions(catalog, 'missing')).toEqual([]);
    expect(subclassOptions(noSubs, 'wizard')[0]!.name).toBe('Abjurer');
    expect(subclassOptions({ ...catalog, localizedClasses: [] }, 'wizard')).not.toEqual(
      [],
    );
    expect(className(catalog, 'wizard')).toBe('Wizard');
    expect(className({ ...catalog, localizedClasses: [] }, 'wizard')).toBe('Wizard');
    expect(className(catalog, 'missing')).toBe('missing');
    const blade = plan({ levels: levels('wizard', 'fighter') });
    expect(planSummary(blade, catalog)).toBe('Wizard 1 / Fighter 1');
    expect(planSummary(blade, null)).toBe('wizard 1 / fighter 1');
  });
});

describe('plan files', () => {
  it('exports and reads backups', () => {
    const data = { plans: [plan()] };
    expect(parsePlanFile(planBackupText(data)).data).toEqual(data);
    const full = JSON.stringify({
      app: 'fumble',
      version: 1,
      exportedAt: new Date(0).toISOString(),
      data: { [PLANS_KEY]: serializePlans(data) },
    });
    expect(parsePlanFile(full).data).toEqual(data);
    expect(() =>
      parsePlanFile(
        JSON.stringify({
          app: 'fumble',
          version: 1,
          exportedAt: new Date(0).toISOString(),
          data: {},
        }),
      ),
    ).toThrow('plans-backup-invalid');
    expect(() => parsePlanFile('null')).toThrow('plans-backup-invalid');
    expect(() =>
      parsePlanFile(
        JSON.stringify({ app: 'x', version: 1, exportedAt: new Date(0).toISOString() }),
      ),
    ).toThrow('plans-backup-invalid');
    expect(() =>
      parsePlanFile(
        JSON.stringify({
          app: 'fumble-plans',
          version: 1,
          exportedAt: new Date(0).toISOString(),
          plans: {},
        }),
      ),
    ).toThrow('plans-backup-invalid');
    expect(() => parsePlanFile('x'.repeat(30 * 1024 * 1024))).toThrow(
      'plans-backup-too-large',
    );
  });
});

describe('plan store', () => {
  it('creates and edits plans and levels', async () => {
    const store = await freshStore();
    const id = store
      .getState()
      .create({ name: 'Blade', edition: '2024', characterId: '', con: 2 }, 'wizard')!;
    store
      .getState()
      .update(id, { name: 'Edge', edition: '2014', characterId: 'c', con: 1 });
    store
      .getState()
      .update('missing', { name: 'x', edition: '2024', characterId: '', con: 0 });
    expect(store.getState().data.plans[0]).toMatchObject({
      name: 'Edge',
      edition: '2014',
      con: 1,
    });
    store.getState().addLevel(id, 'fighter');
    store.getState().setLevelClass(id, 1, 'rogue');
    store.getState().setLevelNotes(id, 1, 'Sneak');
    store.getState().setLevelNotes(id, 9, 'x');
    store.getState().setSubclass(id, 'rogue', 'Thief|XPHB');
    expect(store.getState().data.plans[0]).toMatchObject({
      levels: [
        { classId: 'wizard', notes: '' },
        { classId: 'rogue', notes: 'Sneak' },
      ],
      subclasses: { rogue: 'Thief|XPHB' },
    });
    store.getState().removeLastLevel(id);
    store.getState().removeLastLevel(id);
    store.getState().removeLastLevel(id);
    expect(store.getState().data.plans[0]!.levels).toEqual([]);
    store.getState().replaceData({
      plans: [plan({ levels: levels(...Array(MAX_LEVEL).fill('wizard')) })],
    });
    store.getState().addLevel('p1', 'wizard');
    expect(store.getState().data.plans[0]!.levels).toHaveLength(MAX_LEVEL);
    expect(JSON.parse(localStorage.getItem(PLANS_KEY)!).state.plans).toHaveLength(1);
  });

  it('duplicates, removes, and restores plans', async () => {
    const store = await freshStore();
    store.getState().replaceData({ plans: [plan()] });
    const copy = store.getState().duplicate('p1', 'Copy')!;
    store
      .getState()
      .update('p1', { name: 'Renamed', edition: '2024', characterId: '', con: 2 });
    expect(store.getState().data.plans[1]!.name).toBe('Copy');
    expect(store.getState().data.plans[1]).toMatchObject({ id: copy, name: 'Copy' });
    expect(store.getState().duplicate('missing', 'x')).toBeNull();
    store.getState().remove('missing');
    store.getState().remove('p1');
    expect(store.getState().undoRemove()).toBe('p1');
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().remove('p1');
    store.getState().replaceData({ plans: [plan()] });
    store.setState({ deleted: { plan: plan(), index: 0 } });
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().replaceData({
      plans: Array.from({ length: PLAN_LIMIT }, (_, index) => plan({ id: `p${index}` })),
    });
    expect(
      store
        .getState()
        .create({ name: '', edition: '2024', characterId: '', con: 0 }, 'wizard'),
    ).toBeNull();
    expect(store.getState().duplicate('p0', 'x')).toBeNull();
  });

  it('protects unreadable data and retries failed writes', async () => {
    localStorage.setItem(PLANS_KEY, '{broken');
    let store = await freshStore();
    expect(store.getState()).toMatchObject({
      blocked: true,
      saved: false,
      raw: '{broken',
    });
    expect(
      store
        .getState()
        .create({ name: '', edition: '2024', characterId: '', con: 0 }, 'wizard'),
    ).toBeNull();
    store.setState({ deleted: { plan: plan(), index: 0 } });
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().replaceData({ plans: [] });
    store.getState().replaceUnreadable();
    expect(store.getState()).toMatchObject({ blocked: false, saved: true });
    store.getState().replaceData({ plans: [plan()] });
    store.setState({ blocked: true });
    expect(store.getState().duplicate('p1', 'x')).toBeNull();
    store.getState().remove('p1');
    expect(store.getState().deleted).toBeNull();

    localStorage.setItem(PLANS_KEY, JSON.stringify({ state: {}, version: 1 }));
    store = await freshStore();
    expect(store.getState().blocked).toBe(true);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.getState().replaceUnreadable();
    expect(store.getState().blocked).toBe(true);
    setItem.mockRestore();
    localStorage.removeItem(PLANS_KEY);
    store.getState().reload();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store
      .getState()
      .create({ name: '', edition: '2024', characterId: '', con: 0 }, 'wizard');
    expect(store.getState().saved).toBe(false);
    vi.restoreAllMocks();
    store.getState().retrySave();
    expect(store.getState().saved).toBe(true);
  });

  it('follows other tabs only when saved', async () => {
    const store = await freshStore();
    store
      .getState()
      .create({ name: '', edition: '2024', characterId: '', con: 0 }, 'wizard');
    localStorage.setItem(PLANS_KEY, serializePlans({ plans: [] }));
    window.dispatchEvent(new StorageEvent('storage', { key: PLANS_KEY }));
    expect(store.getState().data.plans).toEqual([]);
    store.setState({ saved: false });
    localStorage.setItem(PLANS_KEY, serializePlans({ plans: [plan()] }));
    window.dispatchEvent(new StorageEvent('storage', { key: PLANS_KEY }));
    expect(store.getState().data.plans).toEqual([]);
  });
});
