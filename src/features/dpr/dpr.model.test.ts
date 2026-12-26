import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemEntry, MonsterEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  loadWeapons,
  monsterAttacks,
  multiattackCount,
  parseAction,
  plainName,
  weaponAttack,
  weaponList,
} from './importers';
import {
  attackChances,
  d20,
  damageAverage,
  damageCurve,
  dieAverage,
  formatNumber,
  formatPercent,
  saveFailChance,
  setupResult,
} from './math';
import {
  attackDefaults,
  copySetup,
  defaultDprData,
  defaultTarget,
  DPR_VERSION,
  type DprData,
  type DprSetup,
  isDprBackup,
  isDprData,
  newAttack,
  newSetup,
  parseDamage,
} from './model';
import { useDprStore } from './store';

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

const close = (value: number, expected: number) => expect(value).toBeCloseTo(expected, 6);

function setup(patch: Partial<DprSetup> = {}): DprSetup {
  return { ...newSetup(), ...patch };
}

const monsters = () => generatedItems('bestiary') as MonsterEntry[];
const monster = (id: string) => monsters().find((item) => item.id === id)!;

describe('damage expressions', () => {
  it('parses dice, modifiers, and Polish dice', () => {
    expect(parseDamage('2d6 + 4')).toEqual({
      terms: [{ sign: 1, count: 2, sides: 6 }],
      flat: 4,
    });
    expect(parseDamage('1k8+d6-1d4-1')).toEqual({
      terms: [
        { sign: 1, count: 1, sides: 8 },
        { sign: 1, count: 1, sides: 6 },
        { sign: -1, count: 1, sides: 4 },
      ],
      flat: -1,
    });
    expect(parseDamage('5')).toEqual({ terms: [], flat: 5 });
    expect(parseDamage('', true)).toEqual({ terms: [], flat: 0 });
  });

  it('rejects empty, malformed, and oversized expressions', () => {
    for (const text of [
      '',
      'abc',
      '2d',
      '2d6+',
      '0d6',
      '101d6',
      '1d0',
      '1d101',
      '1000',
      `${'1+'.repeat(40)}1`,
      Array.from({ length: 13 }, () => 'd4').join('+'),
    ])
      expect(parseDamage(text)).toBeNull();
  });
});

describe('dice and d20 math', () => {
  it('averages damage dice with fighting styles', () => {
    close(dieAverage(6, 'none'), 3.5);
    close(dieAverage(6, 'gwf'), 4);
    close(dieAverage(6, 'gwf2014'), 25 / 6);
    close(dieAverage(6, 'adept'), 22 / 6);
    const average = damageAverage(parseDamage('2d6 - 1d4 + 3')!, 'gwf');
    close(average.dice, 8 - 2.5);
    close(average.total, 8.5);
  });

  it('builds d20 distributions', () => {
    for (const mode of ['normal', 'advantage', 'disadvantage', 'elven'] as const) {
      close(
        d20(mode).reduce((sum, value) => sum + value, 0),
        1,
      );
    }
    close(d20('normal')[19]!, 0.05);
    close(d20('advantage')[19]!, 0.0975);
    close(d20('elven')[19]!, 1 - 0.95 ** 3);
    close(d20('disadvantage')[0]!, 0.0975);
    close(d20('normal', true)[0]!, 1 / 400);
    close(d20('normal', true)[5]!, 1 / 20 + 1 / 400);
  });

  it('splits attack rolls into hits, critical hits, and misses', () => {
    const plain = attackChances(5, 15, 20, 'normal');
    close(plain.hit, 0.5);
    close(plain.crit, 0.05);
    close(plain.miss, 0.45);
    close(attackChances(30, 15, 20, 'normal').miss, 0.05);
    close(attackChances(0, 30, 20, 'normal').hit, 0);
    close(attackChances(0, 30, 19, 'normal').crit, 0.1);
  });

  it('counts failed saving throws without natural results', () => {
    close(saveFailChance(15, 2, 'normal'), 0.6);
    close(saveFailChance(15, 2, 'advantage'), 0.36);
    close(saveFailChance(5, 10, 'normal'), 0);
    close(saveFailChance(40, 0, 'disadvantage'), 1);
  });

  it('formats numbers for the locale', () => {
    expect(formatNumber(4.35, 'en')).toBe('4.4');
    expect(formatNumber(4.35, 'pl')).toBe('4,4');
    expect(formatPercent(0.5, 'en')).toBe('50%');
  });
});

describe('damage per round', () => {
  const target = defaultTarget();

  it('averages attack rolls with critical hits and misses', () => {
    const one = setup({ attacks: [newAttack()] });
    const result = setupResult(one, target);
    close(result.total, 0.5 * 7.5 + 0.05 * 12);
    close(result.anyHit!, 0.55);
    expect(result.rounds).toBeNull();
    expect(result.attacks[0]).toMatchObject({ valid: true, normal: 7.5, critical: 12 });

    const extra = setup({
      attacks: [newAttack({ ...attackDefaults(), count: 2, critExtra: '1d8', miss: 3 })],
    });
    close(
      setupResult(extra, { ...target, hp: 30 }).total,
      2 * (0.5 * 7.5 + 0.05 * 16.5 + 0.45 * 3),
    );
    close(
      setupResult(extra, { ...target, hp: 30 }).rounds!,
      30 / (2 * (0.5 * 7.5 + 0.05 * 16.5 + 0.45 * 3)),
    );
  });

  it('adds once per turn damage to the first hit', () => {
    const rogue = setup({
      attacks: [newAttack({ ...attackDefaults(), count: 2 })],
      riders: [{ id: 'sneak', name: 'Sneak Attack', damage: '3d6' }],
    });
    const result = setupResult(rogue, target);
    const once = 0.5 * 10.5 + 0.05 * 21;
    close(result.riders[0]!.total, once + 0.45 * once);
    close(result.anyHit!, 1 - 0.45 ** 2);
  });

  it('handles saving throws, automatic hits, and defenses', () => {
    const caster = setup({
      attacks: [
        newAttack({ ...attackDefaults('save'), dc: 15, targets: 2 }),
        newAttack({ ...attackDefaults('save'), dc: 15, half: false }),
        newAttack(attackDefaults('auto')),
      ],
    });
    const result = setupResult(caster, target);
    close(result.attacks[0]!.total, 2 * (0.6 * 28 + 0.4 * 14));
    close(result.attacks[1]!.total, 0.6 * 28);
    close(result.attacks[2]!.total, 10.5);
    expect(result.anyHit).toBeNull();
    close(
      setupResult(caster, { ...target, defense: 'resistant' }).attacks[2]!.total,
      5.25,
    );
    close(
      setupResult(caster, { ...target, defense: 'vulnerable' }).attacks[2]!.total,
      21,
    );
  });

  it('applies Halfling Luck to attack rolls', () => {
    const lucky = setup({ lucky: true });
    expect(setupResult(lucky, target).total).toBeGreaterThan(
      setupResult(setup(), target).total,
    );
  });

  it('marks invalid damage and keeps damage at zero or more', () => {
    const broken = setup({
      attacks: [
        newAttack({ ...attackDefaults(), damage: 'x' }),
        newAttack({ ...attackDefaults(), critExtra: 'y' }),
        newAttack({ ...attackDefaults('auto'), damage: '1d4 - 10' }),
      ],
      riders: [{ id: 'bad', name: '', damage: 'z' }],
    });
    const result = setupResult(broken, { ...target, hp: 10 });
    expect(result.attacks.map((attack) => attack.valid)).toEqual([false, false, true]);
    expect(result.riders[0]).toEqual({ id: 'bad', valid: false, total: 0 });
    expect(result.total).toBe(0);
    expect(result.rounds).toBeNull();
    expect(result.anyHit).toBeNull();
  });

  it('draws a curve from AC 10 to 25', () => {
    const curve = damageCurve(setup(), target);
    expect(curve).toHaveLength(16);
    expect(curve[0]).toBeGreaterThan(curve[15]!);
  });
});

describe('stored data', () => {
  it('validates data and backups', () => {
    const data = defaultDprData();
    expect(isDprData(data)).toBe(true);
    expect(isDprBackup({ version: DPR_VERSION, state: data })).toBe(true);
    expect(isDprBackup({ version: 99, state: data })).toBe(false);
    expect(isDprBackup('x')).toBe(false);
    const attack = data.setups[0]!.attacks[0]!;
    const variants: unknown[] = [
      null,
      [],
      { ...data, setups: [] },
      { ...data, setups: 'x' },
      { ...data, target: { ...data.target, ac: 0 } },
      { ...data, target: { ...data.target, defense: 'x' } },
      { ...data, target: null },
      { ...data, active: 'missing' },
      { ...data, setups: [data.setups[0], data.setups[0]] },
      { ...data, setups: Array.from({ length: 5 }, () => data.setups[0]) },
      { ...data, setups: [{ ...data.setups[0], id: '' }] },
      { ...data, setups: [{ ...data.setups[0], lucky: 'x' }] },
      { ...data, setups: [{ ...data.setups[0], riders: [{ id: 'a', name: 'a' }] }] },
      { ...data, setups: [{ ...data.setups[0], riders: 'x' }] },
      {
        ...data,
        setups: [
          {
            ...data.setups[0],
            riders: Array.from({ length: 7 }, (_, index) => ({
              id: `r${index}`,
              name: '',
              damage: '1d6',
            })),
          },
        ],
      },
      { ...data, setups: [{ ...data.setups[0], attacks: 'x' }] },
      {
        ...data,
        setups: [
          { ...data.setups[0], attacks: Array.from({ length: 13 }, () => attack) },
        ],
      },
      ...(
        [
          ['kind', 'x'],
          ['count', 0],
          ['count', 1.5],
          ['bonus', 31],
          ['mode', 'x'],
          ['critMin', 14],
          ['damage', 'x'.repeat(81)],
          ['critExtra', 1],
          ['miss', -1],
          ['dc', 41],
          ['half', 'x'],
          ['targets', 0],
          ['rule', 'x'],
          ['name', 'x'.repeat(81)],
          ['id', 'x'.repeat(65)],
        ] as const
      ).map(([key, value]) => ({
        ...data,
        setups: [{ ...data.setups[0], attacks: [{ ...attack, [key]: value }] }],
      })),
    ];
    for (const variant of variants) expect(isDprData(variant)).toBe(false);
  });

  it('copies setups with new ids', () => {
    const original = setup({ riders: [{ id: 'r', name: 'Sneak', damage: '1d6' }] });
    const copy = copySetup(original, 'Copy');
    expect(copy.name).toBe('Copy');
    expect(copy.id).not.toBe(original.id);
    expect(copy.attacks[0]!.id).not.toBe(original.attacks[0]!.id);
    expect(copy.riders[0]).toMatchObject({ name: 'Sneak', damage: '1d6' });
    expect(copy.riders[0]!.id).not.toBe('r');
  });
});

describe('importers', () => {
  it('reads attack rolls and saving throws from monster actions', () => {
    expect(
      parseAction(
        '{@atkr m} {@hit 14}, reach 10 ft. {@h}13 ({@damage 1d10 + 8}) Slashing damage plus 5 ({@damage 2d4}) Fire damage.',
      ),
    ).toEqual({ kind: 'attack', bonus: 14, damage: '1d10 + 8 + 2d4' });
    expect(
      parseAction(
        '{@atk mw} {@hit 4} to hit. {@h}6 ({@damage 1d8 + 2}) piercing damage, or 7 ({@damage 1d10 + 2}) piercing damage if used with two hands.',
      ),
    ).toEqual({ kind: 'attack', bonus: 4, damage: '1d8 + 2' });
    expect(
      parseAction('{@atkr m} {@hit 4}, reach 5 ft. {@h}The target is grappled.'),
    ).toBeNull();
    expect(
      parseAction(
        '{@actSave dex} {@dc 21}, cone. {@actSaveFail} 59 ({@damage 17d6}) Fire damage. {@actSaveSuccess} Half damage.',
      ),
    ).toEqual({ kind: 'save', dc: 21, damage: '17d6', half: true });
    expect(
      parseAction(
        '{@actSave con} {@dc 12}. {@actSaveFail} 7 ({@damage 2d6}) Poison damage.',
      ),
    ).toEqual({ kind: 'save', dc: 12, damage: '2d6', half: false });
    expect(
      parseAction('{@actSave wis} {@dc 12}. {@actSaveFail} The target is Frightened.'),
    ).toBeNull();
    expect(
      parseAction(
        'Each creature must make a {@dc 18} Dexterity saving throw, taking 54 ({@damage 12d8}) fire damage on a failed save, or half as much damage on a successful one.',
      ),
    ).toEqual({ kind: 'save', dc: 18, damage: '12d8', half: true });
    expect(
      parseAction('It must succeed on a {@dc 13} Wisdom saving throw or flee.'),
    ).toBeNull();
    expect(parseAction('The dragon roars.')).toBeNull();
  });

  it('reads multiattack counts', () => {
    expect(multiattackCount('the dragon makes three rend attacks.', 'Rend')).toBe(3);
    expect(
      multiattackCount(
        'makes three attacks: one with its bite and two with its claws.',
        'Claws',
      ),
    ).toBe(2);
    expect(
      multiattackCount(
        'makes three attacks: one with its bite and two with its claws.',
        'Bite',
      ),
    ).toBe(1);
    expect(multiattackCount('makes two attacks with its claws.', 'Claw')).toBe(2);
    expect(multiattackCount('', 'Claw')).toBe(1);
    expect(plainName('Fire Breath {@recharge 5}')).toBe('Fire Breath');
    expect(plainName('Bite ({@condition Grappled|XPHB})')).toBe('Bite (Grappled)');
  });

  it('builds the attacks of a monster', () => {
    const dragon = monster('adult-red-dragon');
    const attacks = monsterAttacks(dragon);
    expect(attacks.map(({ name, kind, count }) => ({ name, kind, count }))).toEqual([
      { name: 'Rend', kind: 'attack', count: 3 },
      { name: 'Fire Breath', kind: 'save', count: 1 },
    ]);
    const local = {
      ...dragon,
      actions: dragon.actions.map((action) => ({ ...action, name: `PL ${action.name}` })),
    };
    expect(monsterAttacks(local, dragon)[0]).toMatchObject({ name: 'PL Rend', count: 3 });
    const short = { ...dragon, actions: dragon.actions.slice(0, 2), bonusActions: [] };
    expect(monsterAttacks({ ...short, actions: [] }, short)[0]!.name).toBe('Rend');
  });

  it('uses a plain multiattack count for the strongest attack', () => {
    const base = monster('adult-red-dragon');
    const generic: MonsterEntry = {
      ...base,
      actions: [
        { name: 'Multiattack', entries: ['The knight makes two attacks.'] },
        { name: 'Slam', entries: [base.actions[1]!.entries[0]!] },
        { name: 'Kick', entries: [base.actions[1]!.entries[0]!] },
        { name: 'Shout', entries: ['It shouts.', { type: 'list', items: [] }] },
      ],
      bonusActions: [],
    };
    expect(monsterAttacks(generic).map((attack) => attack.count)).toEqual([2]);
    const none = { ...generic, actions: generic.actions.slice(1) };
    expect(monsterAttacks(none).map((attack) => attack.count)).toEqual([1]);
  });

  it('counts what a monster can do in one turn', () => {
    const turn = (id: string) =>
      monsterAttacks(monster(id)).map(({ name, count, damage }) => [count, name, damage]);
    expect(turn('goblin-warrior')).toEqual([[1, 'Scimitar', '1d6 + 2']]);
    expect(turn('ogre')).toEqual([[1, 'Greatclub', '2d8 + 4']]);
    expect(turn('archmage')).toEqual([[4, 'Arcane Burst', '4d10 + 5']]);
    expect(turn('bandit-captain')).toEqual([[2, 'Pistol', '1d10 + 3']]);
    expect(turn('zephyros')).toEqual([[2, 'Staff of the Magi', '3d6 + 10']]);
    expect(turn('azaka-stormfang')).toHaveLength(1);
    expect(turn('auril-third-form')).toEqual([[2, 'Polar Ray', '4d6']]);
    expect(turn('ancient-sea-serpent').map(([, name]) => name)).toEqual([
      'Bite',
      'Constrict',
      'Rime Breath',
    ]);
    expect(turn('archduke-zariel-of-avernus').map(([count]) => count)).toEqual([2, 1]);
    expect(turn('wererat-mm').map(([count]) => count)).toEqual([1, 1]);
    expect(turn('adult-brass-dragon-mm').at(-1)).toEqual([1, 'Breath Weapons', '13d6']);
    expect(turn('aartuk-elder')).toEqual([[2, 'Branch', '2d6 + 4']]);
    expect(turn('adult-amethyst-dragon').at(-1)).toEqual([
      1,
      'Singularity Breath',
      '10d8',
    ]);
  });

  it('reads damage from the sentence after the saving throw', () => {
    expect(
      parseAction(
        'Each creature in that area must make a {@dc 20} Strength saving throw. On a failed save, the creature takes 45 ({@damage 10d8}) force damage. On a successful save, the creature takes half as much damage.',
      ),
    ).toEqual({ kind: 'save', dc: 20, damage: '10d8', half: true });
    expect(
      parseAction(
        '{@atk mw} {@hit +13} to hit. {@h}15 ({@damage 2d8 + 6}) force damage.',
      ),
    ).toEqual({ kind: 'attack', bonus: 13, damage: '2d8 + 6' });
  });

  it('builds weapon attacks', () => {
    const items = generatedItems('items') as ItemEntry[];
    const weapons = weaponList(items, [
      { ...items.find((i) => i.id === 'longsword')!, name: 'Miecz długi' },
    ]);
    const longsword = weapons.find((weapon) => weapon.id === 'longsword')!;
    expect(longsword).toMatchObject({ name: 'Miecz długi', dice: '1d8' });
    expect(weapons.some((weapon) => weapon.hidden)).toBe(true);
    expect(weapons.every((weapon) => weapon.dice)).toBe(true);
    expect(weapons.find((weapon) => weapon.id === 'longsword-phb')?.name).toBe(
      'Longsword',
    );
    expect(weaponAttack(longsword, 3, 2, 0)).toMatchObject({
      name: 'Miecz długi',
      bonus: 5,
      damage: '1d8 + 3',
    });
    expect(weaponAttack(longsword, -1, 2, 1)).toMatchObject({
      name: '+1 Miecz długi',
      bonus: 2,
      damage: '1d8',
    });
    expect(weaponAttack(longsword, -2, 2, 0).damage).toBe('1d8 - 2');
  });

  describe('loading weapons', () => {
    beforeEach(() => {
      vi.stubGlobal('fetch', async (url: string) => ({
        ok: true,
        json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
      }));
      loadWeapons.clear();
    });
    afterEach(() => vi.unstubAllGlobals());

    it('loads English and Polish weapon names', async () => {
      const english = await loadWeapons('en');
      expect(english.find((weapon) => weapon.id === 'dagger')?.name).toBe('Dagger');
      const polish = await loadWeapons('pl');
      expect(polish.find((weapon) => weapon.id === 'dagger')?.name).not.toBe('Dagger');
    });
  });
});

describe('store', () => {
  const state = () => useDprStore.getState();
  const active = () => state().setups.find((item) => item.id === state().active)!;

  beforeEach(() => {
    localStorage.clear();
    state().reset();
  });

  it('imports shared setups', () => {
    const shared = { ...newSetup(), name: 'Shared' };
    expect(state().importSetup(shared)).toBe(true);
    expect(active()).toMatchObject({ name: 'Shared' });
    expect(active().id).not.toBe(shared.id);
    state().importSetup(shared);
    state().importSetup(shared);
    expect(state().importSetup(shared)).toBe(false);
  });

  it('manages setups', () => {
    state().updateSetup({ name: 'Fighter', lucky: true });
    expect(active()).toMatchObject({ name: 'Fighter', lucky: true });
    expect(state().addSetup('Fighter (copy)', true)).toBe(true);
    expect(active()).toMatchObject({ name: 'Fighter (copy)', lucky: true });
    expect(state().addSetup('', false)).toBe(true);
    expect(active()).toMatchObject({ name: '', lucky: false });
    expect(state().addSetup('', false)).toBe(true);
    expect(state().addSetup('', false)).toBe(false);
    const [first, second, third] = state().setups;
    state().select('missing');
    state().select(first!.id);
    expect(state().active).toBe(first!.id);
    state().removeSetup(third!.id);
    expect(state().active).toBe(first!.id);
    state().removeSetup(first!.id);
    expect(state().active).toBe(second!.id);
    state().removeSetup(second!.id);
    state().removeSetup(state().setups[0]!.id);
    expect(state().setups).toHaveLength(1);
    state().addSetup('', false);
    state().updateSetup({ name: 'Second' });
    expect(state().setups.map((item) => item.name)).toEqual(['', 'Second']);
    state().setTarget({ ac: 18 });
    expect(state().target.ac).toBe(18);
  });

  it('manages attacks and once per turn damage', () => {
    const first = active().attacks[0]!.id;
    expect(state().addAttacks([attackDefaults('save'), attackDefaults('auto')])).toBe(2);
    const ids = active().attacks.map((attack) => attack.id);
    state().moveAttack(ids[2]!, -1);
    expect(active().attacks.map((attack) => attack.kind)).toEqual([
      'attack',
      'auto',
      'save',
    ]);
    state().moveAttack(first, -1);
    state().moveAttack('missing', 1);
    expect(active().attacks[0]!.id).toBe(first);
    state().updateAttack(first, { name: 'Longsword' });
    expect(active().attacks[0]!.name).toBe('Longsword');
    state().removeAttack(first);
    expect(active().attacks).toHaveLength(2);
    expect(state().addAttacks(Array.from({ length: 20 }, () => attackDefaults()))).toBe(
      10,
    );
    expect(state().addAttacks([attackDefaults()])).toBe(0);

    for (let index = 0; index < 6; index += 1) expect(state().addRider()).toBe(true);
    expect(state().addRider()).toBe(false);
    const rider = active().riders[0]!.id;
    state().updateRider(rider, { name: 'Sneak Attack' });
    expect(active().riders[0]!.name).toBe('Sneak Attack');
    state().removeRider(rider);
    expect(active().riders).toHaveLength(5);
  });

  it('restores valid stored data only', async () => {
    const data: DprData = defaultDprData();
    data.target.ac = 21;
    localStorage.setItem(
      'fumble-dpr',
      JSON.stringify({ state: data, version: DPR_VERSION }),
    );
    await useDprStore.persist.rehydrate();
    expect(state().target.ac).toBe(21);
    localStorage.setItem(
      'fumble-dpr',
      JSON.stringify({ state: { setups: [] }, version: 1 }),
    );
    await useDprStore.persist.rehydrate();
    expect(state().target.ac).toBe(21);
    const rehydrate = vi.spyOn(useDprStore.persist, 'rehydrate');
    window.dispatchEvent(new StorageEvent('storage', { key: 'fumble-dpr' }));
    expect(rehydrate).toHaveBeenCalled();
  });
});
