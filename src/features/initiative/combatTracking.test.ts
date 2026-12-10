import { beforeEach, describe, expect, it } from 'vitest';
import { translate } from '@/i18n/translate';
import { parseDc, parseFixedDamage, parseSaveBonus, targetDamage } from './areaEffect';
import { effectText } from './effectText';
import {
  EFFECT_LIMIT,
  INITIATIVE_KEY,
  compactCombatant,
  concentrationDc,
  isUseCounter,
  parseStoredInitiative,
  serializeInitiative,
  sortCombatants,
  tied,
  type Combatant,
} from './model';
import { createInitiativeStore } from './store';

const row = (
  id: string,
  initiative: number,
  extra: Partial<Combatant> = {},
): Combatant => ({
  id,
  name: id,
  initiative,
  ac: null,
  hpCurrent: 20,
  hpMax: 20,
  conditions: '',
  isPlayer: false,
  ...extra,
});

const stored = (combatants: unknown[]) =>
  JSON.stringify({ state: { combatants, round: 0, turnId: null }, version: 2 });

const t = (key: string, values?: Record<string, string | number>) =>
  translate('en', key, values);

beforeEach(() => localStorage.removeItem(INITIATIVE_KEY));

describe('combat tracking data', () => {
  it('puts lair actions after creatures with the same initiative', () => {
    const lair = row('lair', 20, { lair: true });
    const fighter = row('fighter', 20);
    const rogue = row('rogue', 21);
    expect(sortCombatants([lair, fighter, rogue]).map((item) => item.id)).toEqual([
      'rogue',
      'fighter',
      'lair',
    ]);
    expect(tied(fighter, row('wizard', 20))).toBe(true);
    expect(tied(fighter, lair)).toBe(false);
    expect(tied(fighter, rogue)).toBe(false);
    expect(tied(fighter, undefined)).toBe(false);
  });

  it('keeps valid conditions, effects, counters, lair entries and saves', () => {
    const full = row('a', 10, {
      conditionIds: ['prone', 'poisoned'],
      effects: [{ id: 'e', name: 'Bless', rounds: 10, save: '' }],
      concentration: 'Bless',
      legendary: { max: 3, used: 1 },
      resistance: { max: 3, used: 0 },
      lair: true,
      lairOf: 'lich',
      saves: { dex: 2, wis: -1 },
    });
    expect(
      parseStoredInitiative(
        serializeInitiative({ combatants: [full], round: 0, turnId: null }),
      ),
    ).toEqual({
      combatants: [full],
      round: 0,
      turnId: null,
    });
    expect(
      compactCombatant(
        row('b', 1, {
          conditionIds: [],
          effects: [],
          concentration: ' ',
          legendary: undefined,
          lair: false,
          lairOf: 'lich',
          saves: {},
        }),
      ),
    ).toEqual(row('b', 1));
  });

  it.each([
    { conditionIds: 'prone' },
    { conditionIds: ['sleepy'] },
    { conditionIds: ['prone', 'prone'] },
    { effects: {} },
    {
      effects: Array.from({ length: EFFECT_LIMIT + 1 }, (_, index) => ({
        id: String(index),
        name: 'x',
        rounds: null,
        save: '',
      })),
    },
    { effects: [{ id: ' ', name: 'x', rounds: null, save: '' }] },
    { effects: [{ id: 'e', name: ' ', rounds: null, save: '' }] },
    { effects: [{ id: 'e', name: 'x'.repeat(121), rounds: null, save: '' }] },
    { effects: [{ id: 'e', name: 'x', rounds: 0, save: '' }] },
    { effects: [{ id: 'e', name: 'x', rounds: 1.5, save: '' }] },
    { effects: [{ id: 'e', name: 'x', rounds: 1, save: 3 }] },
    { effects: [{ id: 'e', name: 'x', rounds: 1, save: 'x'.repeat(121) }] },
    { effects: [null] },
    {
      effects: [
        { id: 'e', name: 'x', rounds: 1, save: '' },
        { id: 'e', name: 'y', rounds: 1, save: '' },
      ],
    },
    { concentration: 4 },
    { concentration: 'x'.repeat(121) },
    { legendary: { max: 3, used: 4 } },
    { resistance: { max: 0, used: 0 } },
    { lair: 'yes' },
    { lair: true, lairOf: 4 },
    { lair: true, lairOf: 'x'.repeat(201) },
    { saves: { luck: 1 } },
    { saves: { dex: 51 } },
    { saves: [] },
  ])('rejects invalid combat data %#', (extra) => {
    expect(parseStoredInitiative(stored([{ ...row('a', 1), ...extra }]))).toBeNull();
  });

  it('validates use counters and concentration DCs', () => {
    expect(isUseCounter({ max: 3, used: 3 })).toBe(true);
    expect(isUseCounter({ max: 21, used: 0 })).toBe(false);
    expect(isUseCounter({ max: 3, used: -1 })).toBe(false);
    expect(isUseCounter({ max: 3, used: 0, extra: 1 })).toBe(false);
    expect(isUseCounter(null)).toBe(false);
    expect(concentrationDc(4)).toBe(10);
    expect(concentrationDc(31)).toBe(15);
    expect(concentrationDc(100)).toBe(30);
  });

  it('describes effects and computes area damage', () => {
    expect(effectText({ name: 'Bless', rounds: 3, save: '' }, t)).toBe(
      'Bless, rounds left: 3',
    );
    expect(effectText({ name: 'Hold', rounds: null, save: ' Wisdom DC 15 ' }, t)).toBe(
      'Hold, until removed, save: Wisdom DC 15',
    );
    expect(parseDc(' 15 ')).toBe(15);
    expect(parseDc('0')).toBeNull();
    expect(parseDc('100')).toBeNull();
    expect(parseDc('x')).toBeNull();
    expect(parseSaveBonus('')).toBe(0);
    expect(parseSaveBonus('+ 3')).toBe(3);
    expect(parseSaveBonus('-2')).toBe(-2);
    expect(parseSaveBonus('51')).toBeNull();
    expect(parseSaveBonus('x')).toBeNull();
    expect(parseFixedDamage('28')).toBe(28);
    expect(parseFixedDamage('8d6')).toBeNull();
    expect(parseFixedDamage('100001')).toBeNull();
    expect(targetDamage(27, false, true, 'normal')).toBe(27);
    expect(targetDamage(27, true, true, 'normal')).toBe(13);
    expect(targetDamage(27, true, false, 'normal')).toBe(0);
    expect(targetDamage(27, false, true, 'resistant')).toBe(13);
    expect(targetDamage(27, true, true, 'vulnerable')).toBe(26);
    expect(targetDamage(27, false, true, 'immune')).toBe(0);
  });
});

describe('combat tracking store', () => {
  it('adds and removes effects, counts them down and reminds about saves', () => {
    const store = createInitiativeStore();
    store.setState({
      combatants: [row('hero', 20), row('ogre', 10, { legendary: { max: 3, used: 2 } })],
    });
    const state = () => store.getState();
    expect(state().addEffect('ghost', { name: 'Bless', rounds: 2, save: '' })).toBe(
      false,
    );
    expect(state().addEffect('ogre', { name: 'Bless', rounds: 2, save: '' })).toBe(true);
    expect(
      state().addEffect('ogre', { name: 'Faerie Fire', rounds: null, save: '' }),
    ).toBe(true);
    expect(
      state().addEffect('hero', { name: 'Hold', rounds: 1, save: 'Wis DC 15' }),
    ).toBe(true);
    const hold = state().combatants[0]!.effects![0]!;
    state().next();
    expect(state().turnId).toBe('hero');
    expect(state().combatants[0]!.effects).toBeUndefined();
    expect(state().alerts).toEqual([
      expect.objectContaining({ kind: 'expired', combatantId: 'hero', effect: 'Hold' }),
    ]);
    state().dismissAlert(state().alerts[0]!.id);
    expect(state().alerts).toEqual([]);

    expect(
      state().addEffect('hero', { name: 'Web', rounds: null, save: 'Str DC 12' }),
    ).toBe(true);
    state().next();
    expect(state().turnId).toBe('ogre');
    const ogre = state().combatants[1]!;
    expect(ogre.legendary).toEqual({ max: 3, used: 0 });
    expect(ogre.effects!.map((effect) => [effect.name, effect.rounds])).toEqual([
      ['Bless', 1],
      ['Faerie Fire', null],
    ]);
    const web = state().combatants[0]!.effects![0]!;
    expect(state().alerts).toEqual([
      expect.objectContaining({
        kind: 'save',
        combatantId: 'hero',
        effectId: web.id,
        save: 'Str DC 12',
      }),
    ]);
    expect(state().removeEffect('hero', hold.id)).toBe(false);
    expect(state().removeEffect('ghost', web.id)).toBe(false);
    expect(state().removeEffect('hero', web.id)).toBe(true);
    expect(state().alerts).toEqual([]);
    state().next();
    state().next();
    expect(state().combatants[1]!.effects!.map((effect) => effect.name)).toEqual([
      'Faerie Fire',
    ]);
  });

  it('limits effects and reminds about concentration after damage', () => {
    const store = createInitiativeStore();
    const effects = Array.from({ length: EFFECT_LIMIT }, (_, index) => ({
      id: String(index),
      name: 'x',
      rounds: null,
      save: '',
    }));
    store.setState({
      combatants: [
        row('mage', 15, { concentration: 'Fly', effects }),
        row('unknown', 12, { concentration: 'Bless', hpCurrent: null }),
        row('plain', 11),
      ],
    });
    const state = () => store.getState();
    expect(state().addEffect('mage', { name: 'y', rounds: null, save: '' })).toBe(false);
    expect(
      state().updateCombatants({
        mage: { hpCurrent: 6 },
        unknown: { hpCurrent: 3 },
        plain: { hpCurrent: 1 },
      }),
    ).toBe(true);
    expect(state().alerts).toEqual([
      expect.objectContaining({
        kind: 'concentration',
        combatantId: 'mage',
        damage: 14,
        spell: 'Fly',
      }),
    ]);
    state().updateCombatant('mage', { hpCurrent: 9 });
    state().updateCombatant('mage', { concentration: undefined, hpCurrent: 2 });
    expect(state().alerts).toHaveLength(1);
    expect(state().combatants[0]).not.toHaveProperty('concentration');
    expect(state().clear()).toBe(true);
    expect(state().alerts).toEqual([]);
    expect(state().clear()).toBe(false);
  });

  it('keeps reminders when an effect cannot be removed', () => {
    const store = createInitiativeStore();
    store.setState({
      combatants: [
        row('a', 5, { effects: [{ id: 'e', name: 'Web', rounds: null, save: 'x' }] }),
      ],
    });
    store.getState().next();
    store.getState().next();
    expect(store.getState().alerts).toHaveLength(1);
    localStorage.setItem(INITIATIVE_KEY, 'changed elsewhere');
    expect(store.getState().removeEffect('a', 'e')).toBe(false);
    expect(store.getState().alerts).toHaveLength(1);
  });

  it('clears reminders when the saved data is reloaded', () => {
    const store = createInitiativeStore();
    store.setState({ combatants: [row('a', 5, { concentration: 'Bless' })] });
    store.getState().updateCombatant('a', { hpCurrent: 1 });
    expect(store.getState().alerts).toHaveLength(1);
    expect(store.getState().reloadStored()).toBe(true);
    expect(store.getState().alerts).toEqual([]);
  });
});
