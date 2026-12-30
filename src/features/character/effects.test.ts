import { describe, expect, it, vi } from 'vitest';
import { readCharacter } from './characterData';
import {
  castsPreset,
  cleanEffect,
  describeEffect,
  describeModifier,
  EFFECT_PRESETS,
  modifier,
  presetConcentrates,
  presetEffect,
  rageDamage,
  removeEffect,
  saveEffect,
  setEffectActive,
} from './effects';
import {
  abilityCheckBonus,
  activeEffects,
  armorClass,
  armorClassBreakdown,
  combineRolls,
  createCharacter,
  EFFECT_LIMIT,
  effectBonus,
  effectDice,
  effectRoll,
  initiativeBonus,
  passiveScore,
  savingThrowBonus,
  SKILLS,
  skillBonus,
  spellAttackBonus,
  unarmedStrike,
  weaponAttack,
  type ActiveEffect,
  type Character,
} from './model';
import { useSheetRoll } from './rolls';
import { walkingSpeed } from './situations';

const t = (key: string) => key;

function effect(patch: Partial<ActiveEffect> = {}): ActiveEffect {
  return {
    id: 'e',
    name: 'Effect',
    active: true,
    concentration: false,
    modifiers: [],
    ...patch,
  };
}

function hero(effects: ActiveEffect[], patch: Partial<Character> = {}): Character {
  return { ...createCharacter('Ayla'), effects, ...patch };
}

const weapon = {
  damage: '1d8',
  damageType: 'slashing',
  ability: 'auto' as const,
  ranged: false,
  finesse: false,
  proficient: true,
  range: '',
  properties: '',
  mastery: '',
};

describe('character effects', () => {
  it('works out Mage Armor from the armor class without armor', () => {
    const bare = {
      ...createCharacter('Mira'),
      abilities: { str: 10, dex: 16, con: 10, int: 16, wis: 10, cha: 10 },
    };
    const preset = EFFECT_PRESETS.find((entry) => entry.id === 'mageArmor')!;
    expect(preset.modifiers(bare)).toEqual([
      modifier('ac', { bonus: 3, unarmored: true }),
    ]);
  });

  it('works only while active and, for concentration, while concentrating', () => {
    const on = effect({ id: 'a', modifiers: [modifier('ac', { bonus: 1 })] });
    const off = effect({ id: 'b', active: false });
    const focus = effect({ id: 'c', name: ' Bless ', concentration: true });
    expect(activeEffects(hero([on, off, focus])).map((e) => e.id)).toEqual(['a']);
    expect(
      activeEffects(hero([on, focus], { concentration: 'Bless' })).map((e) => e.id),
    ).toEqual(['a', 'c']);
  });

  it('sums bonuses, dice, and roll modes by target and ability', () => {
    const character = hero([
      effect({
        modifiers: [
          modifier('save', { bonus: 2, dice: '1d4' }),
          modifier('save', { scope: 'str', bonus: 1, dice: '-1d6', roll: 'advantage' }),
          modifier('attack', { roll: 'disadvantage' }),
          modifier('attack', { roll: 'advantage' }),
        ],
      }),
    ]);
    expect(effectBonus(character, 'save', 'str')).toBe(3);
    expect(effectBonus(character, 'save', 'dex')).toBe(2);
    expect(effectDice(character, 'save', 'str')).toBe('+1d4-1d6');
    expect(effectDice(character, 'check')).toBe('');
    expect(effectRoll(character, 'save', 'str')).toBe('advantage');
    expect(effectRoll(character, 'save', 'dex')).toBe('normal');
    expect(effectRoll(character, 'attack')).toBe('normal');
    expect(
      effectRoll(
        hero([effect({ modifiers: [modifier('check', { roll: 'disadvantage' })] })]),
        'check',
      ),
    ).toBe('disadvantage');
  });

  it('combines roll modes', () => {
    expect(combineRolls('normal', 'advantage')).toBe('advantage');
    expect(combineRolls('advantage', 'normal')).toBe('advantage');
    expect(combineRolls('advantage', 'advantage')).toBe('advantage');
    expect(combineRolls('advantage', 'disadvantage')).toBe('normal');
  });

  it('changes sheet numbers', () => {
    const base = hero([]);
    const boosted = hero([
      effect({
        name: 'Boost',
        modifiers: [
          modifier('ac', { bonus: 2 }),
          modifier('save', { bonus: 1 }),
          modifier('check', { bonus: 1 }),
          modifier('initiative', { bonus: 3 }),
          modifier('speed', { bonus: 10 }),
          modifier('attack', { bonus: 1 }),
          modifier('damage', { bonus: 2, dice: '1d6' }),
        ],
      }),
    ]);
    expect(armorClass(boosted)).toBe(armorClass(base) + 2);
    expect(armorClassBreakdown(boosted).parts).toContain('Boost: +2');
    expect(savingThrowBonus(boosted, 'wis')).toBe(savingThrowBonus(base, 'wis') + 1);
    expect(abilityCheckBonus(boosted, 'str')).toBe(abilityCheckBonus(base, 'str') + 1);
    expect(skillBonus(boosted, SKILLS[0]!)).toBe(skillBonus(base, SKILLS[0]!) + 1);
    expect(passiveScore(boosted, 'perception')).toBe(
      passiveScore(base, 'perception') + 1,
    );
    expect(initiativeBonus(boosted)).toBe(initiativeBonus(base) + 3);
    expect(initiativeBonus({ ...boosted, initiativeOverride: 1 })).toBe(4);
    expect(walkingSpeed(boosted)).toBe(base.speed.walk + 10);
    expect(
      walkingSpeed(hero([effect({ modifiers: [modifier('speed', { bonus: -50 })] })])),
    ).toBe(0);
    expect(spellAttackBonus(boosted)).toBeNull();
    expect(spellAttackBonus({ ...boosted, spellcastingAbility: 'int' })).toBe(
      spellAttackBonus({ ...base, spellcastingAbility: 'int' })! + 1,
    );
    const attack = weaponAttack(boosted, weapon);
    expect(attack.toHit).toBe(weaponAttack(base, weapon).toHit + 1);
    expect(attack.damage).toBe('1d8+1d6+2');
    expect(attack.critical).toBe('2d8+2d6+2');
    expect(unarmedStrike(boosted)).toMatchObject({
      toHit: unarmedStrike(base).toHit + 1,
      damage: '3+1d6',
      critical: '3+2d6',
    });
    expect(unarmedStrike(base).damage).toBe('1');
    expect(
      unarmedStrike(hero([effect({ modifiers: [modifier('damage', { dice: 'd6' })] })]))
        .critical,
    ).toBe('1+2d6');
  });

  it('adds effects to a manual armor class', () => {
    const character = hero(
      [
        effect({ name: 'Shield', modifiers: [modifier('ac', { bonus: 5 })] }),
        effect({ id: 'x' }),
      ],
      { acOverride: 14 },
    );
    expect(armorClassBreakdown(character)).toEqual({
      total: 19,
      parts: ['manual', 'Shield: +5'],
      manual: true,
    });
  });

  it('builds presets', () => {
    expect([rageDamage(1), rageDamage(9), rageDamage(16)]).toEqual([2, 3, 4]);
    const character = hero([], { level: 9 });
    for (const preset of EFFECT_PRESETS) {
      const made = presetEffect(preset.id, character, preset.id);
      expect(made).toMatchObject({ name: preset.id, active: true });
      expect(cleanEffect(made)).toEqual(made);
    }
    expect(presetEffect('rage', character, 'Rage').modifiers[0]).toMatchObject({
      bonus: 3,
    });
    expect(presetEffect('haste', character, 'Haste').modifiers[2]).toMatchObject({
      target: 'speed',
      bonus: 30,
    });
  });

  it('starts and ends concentration with an effect', () => {
    const bless = effect({ id: 'b', name: 'Bless', concentration: true, active: false });
    const plain = effect({ id: 'p' });
    const character = hero([bless, plain], { concentration: 'Hold Person' });
    expect(setEffectActive(character, 'missing', true)).toEqual({});
    expect(setEffectActive(character, 'p', false)).toEqual({
      effects: [bless, { ...plain, active: false }],
    });
    expect(setEffectActive(character, 'b', true)).toMatchObject({
      concentration: 'Bless',
    });
    expect(setEffectActive(character, 'b', false)).not.toHaveProperty('concentration');
    expect(
      setEffectActive({ ...character, concentration: 'Bless' }, 'b', false),
    ).toMatchObject({ concentration: '' });
    expect(removeEffect({ ...character, concentration: 'Bless' }, 'b')).toEqual({
      effects: [plain],
      concentration: '',
    });
  });

  it('saves new and edited effects', () => {
    const character = hero([effect({ id: 'a', active: false }), effect({ id: 'c' })]);
    expect(saveEffect(character, effect({ id: 'b' })).effects).toHaveLength(3);
    expect(saveEffect(character, effect({ id: 'a', name: 'Renamed' })).effects).toEqual([
      effect({ id: 'a', name: 'Renamed' }),
      effect({ id: 'c' }),
    ]);
  });

  it('cleans effects from the editor', () => {
    expect(
      cleanEffect(effect({ name: ' ', modifiers: [modifier('ac', { bonus: 1 })] })),
    ).toBeNull();
    expect(
      cleanEffect(
        effect({ name: 'x'.repeat(121), modifiers: [modifier('ac', { bonus: 1 })] }),
      ),
    ).toBeNull();
    expect(cleanEffect(effect({ modifiers: [modifier('ac')] }))).toBeNull();
    expect(
      cleanEffect(effect({ modifiers: [modifier('attack', { dice: '2x' })] })),
    ).toBeNull();
    expect(
      cleanEffect(effect({ modifiers: [modifier('ac', { bonus: 1.5 })] })),
    ).toBeNull();
    expect(
      cleanEffect(effect({ modifiers: [modifier('ac', { bonus: 51 })] })),
    ).toBeNull();
    expect(
      cleanEffect(
        effect({
          name: ' Mixed ',
          modifiers: [
            modifier('ac', { bonus: 1, scope: 'str', dice: '1d4', roll: 'advantage' }),
            modifier('save', { scope: 'dex', dice: ' 1D4 ', roll: 'disadvantage' }),
            modifier('speed', { dice: '1d4' }),
          ],
        }),
      ),
    ).toEqual(
      effect({
        name: 'Mixed',
        modifiers: [
          modifier('ac', { bonus: 1 }),
          modifier('save', { scope: 'dex', dice: '1d4', roll: 'disadvantage' }),
        ],
      }),
    );
  });

  it('describes effects', () => {
    expect(
      describeModifier(
        modifier('save', { scope: 'str', bonus: 2, dice: '1d4', roll: 'advantage' }),
        t,
        'en',
      ),
    ).toBe(
      'character.effects.targets.save (character.sheet.abilityAbbr.str) +2 +1d4 character.effects.rolls.advantage',
    );
    expect(describeModifier(modifier('attack', { dice: '1d4' }), t, 'pl')).toBe(
      'character.effects.targets.attack +1k4',
    );
    expect(describeModifier(modifier('ac', { bonus: 3, unarmored: true }), t, 'en')).toBe(
      'character.effects.targets.ac +3 character.effects.unarmored',
    );
    expect(
      describeEffect(
        effect({
          modifiers: [
            modifier('attack', { dice: '-1d4' }),
            modifier('ac', { bonus: -1 }),
          ],
        }),
        t,
        'en',
      ),
    ).toBe('character.effects.targets.attack -1d4, character.effects.targets.ac -1');
  });

  it('stores only valid effects and fills them in for older characters', () => {
    const base = createCharacter('Old');
    const old: Partial<Character> = { ...base };
    delete old.effects;
    expect(readCharacter(old)?.effects).toEqual([]);
    const valid = effect({ modifiers: [modifier('attack', { dice: '1d4' })] });
    expect(readCharacter({ ...base, effects: [valid] })?.effects).toEqual([valid]);
    for (const bad of [
      [{ ...valid, name: '' }],
      [{ ...valid, name: 'x'.repeat(121) }],
      [{ ...valid, modifiers: [modifier('attack', { dice: 'd3' })] }],
      [{ ...valid, modifiers: [modifier('attack', { bonus: 99 })] }],
      [{ ...valid, modifiers: [{ ...modifier('attack'), target: 'hp' }] }],
      [{ ...valid, modifiers: Array.from({ length: 11 }, () => modifier('ac')) }],
      Array.from({ length: EFFECT_LIMIT + 1 }, () => valid),
    ])
      expect(readCharacter({ ...base, effects: bad })).toBeNull();
  });
});

describe('sheet rolls with effects', () => {
  it('adds effect dice and advantage to d20 rolls', async () => {
    const { useRollStore } = await import('@/features/dice/rollStore');
    const roll = vi.spyOn(useRollStore.getState(), 'roll');
    const { renderHook } = await import('@testing-library/react');
    const character = hero([
      effect({ modifiers: [modifier('save', { dice: '1d4', roll: 'advantage' })] }),
    ]);
    const { result } = renderHook(() => useSheetRoll(character, 'Unnamed'));
    result.current.rollCheck('Save', 2, { target: 'save', ability: 'dex' });
    expect(roll).toHaveBeenLastCalledWith('1d20+2+1d4', 'advantage', 'Ayla: Save');
    result.current.rollCheck('Check', 0);
    expect(roll).toHaveBeenLastCalledWith('1d20', 'normal', 'Ayla: Check');
    roll.mockRestore();
  });

  it('holds concentration only for spells the character casts', () => {
    const hero = createCharacter('Ayla');
    expect(presetConcentrates('bless')).toBe(true);
    expect(presetConcentrates('mageArmor')).toBe(false);
    expect(castsPreset(hero, 'bless')).toBe(false);
    const spell = { id: 's', name: 'Bless', level: 1, prepared: true };
    expect(castsPreset({ ...hero, spells: [spell] }, 'bless')).toBe(false);
    expect(
      castsPreset({ ...hero, spells: [{ ...spell, spellId: 'bless-phb' }] }, 'bless'),
    ).toBe(true);
    expect(presetEffect('bless', hero, 'Bless').concentration).toBe(true);
    expect(presetEffect('bless', hero, 'Bless', true).concentration).toBe(false);
  });
});
