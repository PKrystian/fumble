import { describe, expect, it } from 'vitest';
import {
  SKILLS,
  attunedCount,
  concentrationDc,
  concentrationSpells,
  isIncapacitated,
  setConditions,
  abilityModifier,
  applyDamage,
  applyDeathSave,
  clamp,
  damageCharacter,
  deathSaveResult,
  healCharacter,
  hitDiceRemaining,
  hitDieSize,
  longRest,
  averageHitPoints,
  longRestHitDice,
  shortRest,
  spendHitDie,
  applyHealing,
  effectiveMaxHp,
  setMaxHpBonus,
  withFeatureHp,
  classHitDice,
  recalculatedHp,
  armorClass,
  armorClassBreakdown,
  createCharacter,
  formatModifier,
  initiativeBonus,
  abilityCheckBonus,
  hasMastery,
  knownMasteries,
  parseArmorType,
  slotPools,
  type FeatureItem,
  isDmCharacter,
  passiveScore,
  proficiencyBonus,
  savingThrowBonus,
  skillBonus,
  skillGrantBonus,
  grantedCantrips,
  spellSaveDc,
  setSpellSlot,
  type Character,
} from './model';

function make(overrides: Partial<Character> = {}): Character {
  return { ...createCharacter('Tester'), ...overrides };
}

const stealth = SKILLS.find((s) => s.id === 'stealth')!;

describe('character math', () => {
  it('computes ability modifiers', () => {
    expect(abilityModifier(10)).toBe(0);
    expect(abilityModifier(20)).toBe(5);
    expect(abilityModifier(7)).toBe(-2);
  });

  it('formats positive and negative modifiers', () => {
    expect(formatModifier(2)).toBe('+2');
    expect(formatModifier(-2)).toBe('-2');
  });

  it('scales proficiency bonus by level and respects overrides', () => {
    expect(proficiencyBonus(make({ level: 1 }))).toBe(2);
    expect(proficiencyBonus(make({ level: 5 }))).toBe(3);
    expect(proficiencyBonus(make({ level: 17 }))).toBe(6);
    expect(proficiencyBonus(make({ level: 1, proficiencyBonusOverride: 4 }))).toBe(4);
  });

  it('adds proficiency to proficient saving throws only', () => {
    const character = make({
      level: 5,
      abilities: { ...createCharacter().abilities, con: 14 },
      savingThrowProficiencies: ['con'],
    });
    expect(savingThrowBonus(character, 'con')).toBe(2 + 3);
    expect(savingThrowBonus(character, 'str')).toBe(0);
  });

  it('doubles proficiency for expertise skills', () => {
    const abilities = { ...createCharacter().abilities, dex: 16 };
    const proficient = make({ level: 5, abilities, skillProficiencies: [stealth.id] });
    const expert = make({ level: 5, abilities, skillExpertise: [stealth.id] });
    expect(skillBonus(proficient, stealth)).toBe(3 + 3);
    expect(skillBonus(expert, stealth)).toBe(3 + 6);
  });

  it('adds order bonuses to the named skills only', () => {
    const arcana = SKILLS.find((s) => s.id === 'arcana')!;
    const grant = (ability: 'wis', skills: string[]) => ({
      id: 'o',
      name: 'Order',
      source: 'Druid',
      notes: '',
      grants: { skillAbility: { ability, skills } },
    });
    const druid = make({
      abilities: { ...createCharacter().abilities, int: 10, wis: 16 },
      features: [grant('wis', ['arcana', 'nature'])],
    });
    expect(skillBonus(druid, arcana)).toBe(3);
    expect(skillBonus(druid, stealth)).toBe(0);
    expect(skillGrantBonus(druid, 'nature')).toBe(3);
    const low = { ...druid, abilities: { ...druid.abilities, wis: 8 } };
    expect(skillGrantBonus(low, 'arcana')).toBe(1);
    expect(grantedCantrips([])).toBe(0);
    expect(
      grantedCantrips([
        { ...grant('wis', []), grants: { cantrips: 4 } },
        { ...grant('wis', []), grants: { cantrips: 3 } },
        grant('wis', []),
      ]),
    ).toBe(5);
  });

  it('derives passive scores from 10 + skill bonus', () => {
    const character = make({
      abilities: { ...createCharacter().abilities, wis: 14 },
      skillProficiencies: ['perception'],
      level: 1,
    });
    expect(passiveScore(character, 'perception')).toBe(10 + 2 + 2);
    expect(passiveScore(character, 'missing')).toBe(10);
  });

  it('uses initiative overrides and ability modifiers', () => {
    expect(initiativeBonus(make({ initiativeOverride: 7 }))).toBe(7);
    expect(
      initiativeBonus(make({ abilities: { ...createCharacter().abilities, dex: 14 } })),
    ).toBe(2);
  });

  it('uses default armor and shield values through the total helper', () => {
    expect(armorClassBreakdown(make()).parts).toContain('Base: 10');
    const character = make({
      inventory: [
        {
          id: 'armor',
          name: 'Armor',
          notes: '',
          quantity: 1,
          equipped: true,
          armorType: 'light',
        },
        {
          id: 'shield',
          name: 'Shield',
          notes: '',
          quantity: 1,
          equipped: true,
          armorType: 'shield',
        },
      ],
    });
    expect(armorClass(character)).toBe(12);
    expect(armorClassBreakdown(character).parts).toContain('Shield: +2');
  });

  it('adds and updates sorted spell slots', () => {
    const added = setSpellSlot([], 2, { longRestMax: 3 });
    expect(added[0]).toMatchObject({ level: 2, longRestMax: 3, usedLongRest: 0 });
    const sorted = setSpellSlot(added, 1, { shortRestMax: 1 });
    expect(sorted.map((slot) => slot.level)).toEqual([1, 2]);
    const updated = setSpellSlot(sorted, 2, { usedLongRest: 1 });
    expect(updated.find((slot) => slot.level === 2)?.usedLongRest).toBe(1);
  });

  it('computes spell save DC only with a casting ability', () => {
    expect(spellSaveDc(make())).toBeNull();
    const caster = make({
      level: 1,
      spellcastingAbility: 'int',
      abilities: { ...createCharacter().abilities, int: 16 },
    });
    expect(spellSaveDc(caster)).toBe(8 + 2 + 3);
  });

  it('drains temporary HP before current HP on damage', () => {
    expect(applyDamage({ current: 20, max: 20, temp: 5 }, 8)).toEqual({
      current: 17,
      max: 20,
      temp: 0,
    });
  });

  it('never heals above maximum', () => {
    expect(applyHealing({ current: 18, max: 20, temp: 0 }, 10)).toEqual({
      current: 20,
      max: 20,
      temp: 0,
    });
  });

  it('flags DM characters and defaults missing role to party', () => {
    expect(isDmCharacter(make({ role: 'dm' }))).toBe(true);
    expect(isDmCharacter(make({ role: 'party' }))).toBe(false);
    const legacy = make();
    delete legacy.role;
    expect(isDmCharacter(legacy)).toBe(false);
  });
});

describe('hit points, rests and death saves', () => {
  const hero = () => {
    const character = createCharacter('Hero');
    character.level = 5;
    character.hp = { current: 10, max: 40, temp: 0 };
    character.hitDice = '5d10';
    return character;
  };

  it('ignores negative and fractional amounts', () => {
    expect(applyDamage({ current: 10, max: 10, temp: 0 }, -5)).toEqual({
      current: 10,
      max: 10,
      temp: 0,
    });
    expect(applyHealing({ current: 50, max: 10, temp: 0 }, 3.7)).toEqual({
      current: 50,
      max: 10,
      temp: 0,
    });
    expect(clamp(5, 1, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
  });

  it('applies hit points granted by features', () => {
    const base = { current: 20, max: 30, temp: 0, maxBonus: 2 };
    const gifted = withFeatureHp(base, 4.6, ['Crimson Gift']);
    expect(gifted).toEqual({
      ...base,
      current: 24,
      featureBonus: 4,
      featureSources: ['Crimson Gift'],
    });
    expect(effectiveMaxHp(gifted)).toBe(36);
    expect(withFeatureHp({ ...gifted, current: 36 }, 2, ['Crimson Gift']).current).toBe(
      34,
    );
    expect(withFeatureHp({ ...gifted, current: 36 }, 0, [])).toEqual({
      ...base,
      current: 32,
    });
  });

  it('recalculates the maximum from the average and keeps the difference', () => {
    const fighter = make({
      level: 7,
      hitDice: '7d10',
      abilities: { ...createCharacter().abilities, con: 14 },
      hp: { current: 60, max: 72, temp: 0, maxBonus: 5 },
    });
    expect(recalculatedHp(fighter, { ...fighter, level: 8 })).toEqual({
      current: 68,
      max: 80,
      temp: 0,
      maxBonus: 5,
    });
    expect(recalculatedHp(fighter, { ...fighter, level: 5 })).toMatchObject({
      current: 60,
      max: 56,
    });
    expect(recalculatedHp(fighter, { ...fighter, level: 1 })).toMatchObject({
      current: 17,
      max: 12,
    });
    expect(recalculatedHp(fighter, { ...fighter, hitDice: '' })).toBe(fighter.hp);
    const unknown = { ...fighter, hitDice: '' };
    expect(recalculatedHp(unknown, fighter)).toEqual(fighter.hp);
    const empty = { ...unknown, hp: { current: 0, max: 0, temp: 0 } };
    expect(recalculatedHp(empty, fighter)).toEqual({ current: 60, max: 60, temp: 0 });
    const frail = { ...fighter, hp: { current: 9, max: 9, temp: 0 } };
    expect(recalculatedHp(frail, { ...frail, level: 2 }).max).toBe(1);
  });

  it('reads class hit dice and falls back to the saved die', () => {
    const mixed = make({
      className: 'fighter',
      level: 5,
      hitDice: '5d10',
      multiclass: [
        { id: 'a', className: 'wizard', subclass: '', level: 2 },
        { id: 'b', className: 'custom', subclass: '', level: 1 },
      ],
    });
    const dice: Record<string, number> = { fighter: 12, wizard: 6 };
    expect(classHitDice(mixed, (name) => dice[name] ?? 0)).toBe('2d12 + 2d6');
    expect(classHitDice(mixed, () => 0)).toBe('2d10');
    expect(classHitDice(make(), () => 0)).toBe('');
  });

  it('adds a temporary maximum hit point bonus', () => {
    const base = { current: 20, max: 30, temp: 0 };
    expect(effectiveMaxHp(base)).toBe(30);
    const aided = setMaxHpBonus(base, 10);
    expect(aided).toEqual({ current: 30, max: 30, temp: 0, maxBonus: 10 });
    expect(effectiveMaxHp(aided)).toBe(40);
    expect(applyHealing({ ...aided, current: 35 }, 20).current).toBe(40);
    expect(setMaxHpBonus({ ...aided, current: 40 }, 4.8)).toEqual({
      current: 34,
      max: 30,
      temp: 0,
      maxBonus: 4,
    });
    expect(setMaxHpBonus({ ...aided, current: 25 }, 15).current).toBe(30);
    expect(setMaxHpBonus({ ...aided, current: 40 }, 0)).toEqual({
      current: 30,
      max: 30,
      temp: 0,
    });
    expect(setMaxHpBonus(base, -5)).toEqual(base);
    const character = { ...hero(), hp: { current: 3, max: 40, temp: 2, maxBonus: 10 } };
    expect(longRest(character).hp).toEqual({
      current: 50,
      max: 40,
      temp: 0,
      maxBonus: 10,
    });
  });

  it('clears death saves after healing above zero', () => {
    const character = hero();
    character.hp.current = 0;
    character.deathSaves = { successes: 1, failures: 2 };
    expect(healCharacter(character, 0)).toEqual({ hp: character.hp });
    expect(healCharacter(character, 4)).toEqual({
      hp: { current: 4, max: 40, temp: 0 },
      deathSaves: { successes: 0, failures: 0 },
    });
    expect(damageCharacter(character, 3)).toEqual({
      hp: character.hp,
      deathSaves: { successes: 1, failures: 3 },
    });
    character.deathSaves = { successes: 3, failures: 0 };
    expect(damageCharacter(character, 1).deathSaves).toEqual({
      successes: 0,
      failures: 1,
    });
    character.hp = { current: 10, max: 40, temp: 5 };
    expect(damageCharacter(character, 54).deathSaves).toBeUndefined();
    expect(damageCharacter(character, 55).deathSaves).toEqual({
      successes: 0,
      failures: 3,
    });
    character.hp = { current: 0, max: 40, temp: 5 };
    expect(damageCharacter(character, 5).deathSaves).toBeUndefined();
  });

  it('applies every death save result', () => {
    expect(deathSaveResult(20)).toBe('critical');
    expect(deathSaveResult(1)).toBe('fumble');
    expect(deathSaveResult(10)).toBe('success');
    expect(deathSaveResult(9)).toBe('failure');
    const character = hero();
    character.hp.current = 0;
    character.deathSaves = { successes: 2, failures: 2 };
    expect(applyDeathSave(character, 'critical')).toEqual({
      hp: { ...character.hp, current: 1 },
      deathSaves: { successes: 0, failures: 0 },
    });
    expect(applyDeathSave(character, 'success').deathSaves).toEqual({
      successes: 3,
      failures: 2,
    });
    expect(applyDeathSave(character, 'failure').deathSaves).toEqual({
      successes: 2,
      failures: 3,
    });
    expect(applyDeathSave(character, 'fumble').deathSaves).toEqual({
      successes: 2,
      failures: 3,
    });
  });

  it('spends hit dice and recovers them on a long rest', () => {
    const character = hero();
    expect(hitDieSize(character)).toBe(10);
    expect(hitDieSize({ ...character, hitDice: '' })).toBeNull();
    expect(hitDieSize({ ...character, hitDice: '1d0' })).toBeNull();
    expect(hitDiceRemaining(character)).toBe(5);
    expect(spendHitDie(character, 7)).toMatchObject({
      hp: { current: 17 },
      hitDiceUsed: 1,
    });
    expect(spendHitDie({ ...character, hitDiceUsed: 5 }, -2)).toMatchObject({
      hp: { current: 10 },
      hitDiceUsed: 5,
    });
    expect(hitDiceRemaining({ ...character, hitDiceUsed: 9 })).toBe(0);

    character.hitDiceUsed = 4;
    character.hp.temp = 3;
    character.deathSaves = { successes: 1, failures: 1 };
    character.spellSlots = [
      { level: 1, longRestMax: 2, usedLongRest: 2, shortRestMax: 1, usedShortRest: 1 },
    ];
    character.exhaustion = 2;
    character.resources = [
      { id: 'a', name: 'Rage', max: 3, used: 2, reset: 'long' },
      { id: 'b', name: 'Channel Divinity', max: 2, used: 1, reset: 'short' },
      { id: 'c', name: 'Wish', max: 1, used: 1, reset: 'none' },
    ];
    expect(longRestHitDice(character)).toBe(4);
    expect(longRest(character)).toEqual({
      hp: { current: 40, max: 40, temp: 0 },
      deathSaves: { successes: 0, failures: 0 },
      hitDiceUsed: 0,
      spellSlots: [
        { level: 1, longRestMax: 2, usedLongRest: 0, shortRestMax: 1, usedShortRest: 0 },
      ],
      resources: [
        { id: 'a', name: 'Rage', max: 3, used: 0, reset: 'long' },
        { id: 'b', name: 'Channel Divinity', max: 2, used: 0, reset: 'short' },
        { id: 'c', name: 'Wish', max: 1, used: 1, reset: 'none' },
      ],
      inventory: [],
      exhaustion: 1,
    });
    expect(longRest({ ...character, exhaustion: 0 }).exhaustion).toBe(0);
    expect(shortRest(character)).toEqual({
      spellSlots: [
        { level: 1, longRestMax: 2, usedLongRest: 2, shortRestMax: 1, usedShortRest: 0 },
      ],
      resources: [
        { id: 'a', name: 'Rage', max: 3, used: 2, reset: 'long' },
        { id: 'b', name: 'Channel Divinity', max: 2, used: 0, reset: 'short' },
        { id: 'c', name: 'Wish', max: 1, used: 1, reset: 'none' },
      ],
      inventory: [],
    });
    const rage = { id: 'd', name: 'Rage', max: 4, used: 3, reset: 'oneShort' as const };
    const raging = { ...character, resources: [rage, { ...rage, id: 'e', used: 0 }] };
    expect(shortRest(raging).resources!.map((item) => item.used)).toEqual([2, 0]);
    expect(longRest(raging).resources!.map((item) => item.used)).toEqual([0, 0]);
    expect(longRestHitDice({ ...character, level: 1, hitDiceUsed: 1 })).toBe(1);
    expect(longRestHitDice({ ...character, hitDiceUsed: 0 })).toBe(0);
  });

  it('computes average hit points for the level', () => {
    const character = createCharacter('Ava');
    expect(averageHitPoints(character)).toBeNull();
    character.hitDice = '3d10';
    character.level = 3;
    character.abilities.con = 14;
    expect(averageHitPoints(character)).toBe(12 + 8 + 8);
    character.abilities.con = 1;
    character.hitDice = '3d6';
    expect(averageHitPoints(character)).toBe(1 + 1 + 1);
  });
});

describe('concentration, conditions and attunement', () => {
  it('sets the save DC from the damage taken', () => {
    expect(concentrationDc(1)).toBe(10);
    expect(concentrationDc(25)).toBe(12);
    expect(concentrationDc(200)).toBe(30);
  });

  it('ends concentration at 0 hit points only', () => {
    const character = {
      ...createCharacter('Mira'),
      hp: { current: 10, max: 10, temp: 0 },
      concentration: 'Bless',
    };
    expect(damageCharacter(character, 4)).toEqual({
      hp: { current: 6, max: 10, temp: 0 },
    });
    expect(damageCharacter(character, 12)).toEqual({
      hp: { current: 0, max: 10, temp: 0 },
      concentration: '',
    });
    expect(damageCharacter({ ...character, concentration: '' }, 12)).toEqual({
      hp: { current: 0, max: 10, temp: 0 },
    });
  });

  it('orders conditions and ends concentration when incapacitated', () => {
    const character = { ...createCharacter('Mira'), concentration: 'Bless' };
    expect(setConditions(character, ['prone', 'blinded'])).toEqual({
      conditionIds: ['blinded', 'prone'],
    });
    expect(setConditions(character, ['stunned'])).toEqual({
      conditionIds: ['stunned'],
      concentration: '',
    });
    expect(setConditions({ ...character, concentration: '' }, ['stunned'])).toEqual({
      conditionIds: ['stunned'],
    });
    expect(isIncapacitated(['poisoned'])).toBe(false);
    expect(isIncapacitated(['unconscious'])).toBe(true);
  });

  it('lists concentration spells and counts attuned items', () => {
    const character = createCharacter('Mira');
    character.spells = [
      { id: 'a', name: 'Bless ', level: 1, prepared: true, concentration: true },
      { id: 'b', name: 'Bless', level: 1, prepared: true, concentration: true },
      { id: 'c', name: 'Aid', level: 2, prepared: true, concentration: true },
      { id: 'd', name: 'Shield', level: 1, prepared: true },
      { id: 'e', name: ' ', level: 1, prepared: true, concentration: true },
    ];
    expect(concentrationSpells(character)).toEqual(['Aid', 'Bless']);
    character.inventory = [
      { id: 'a', name: 'Ring', quantity: 1, notes: '', attuned: true },
      { id: 'b', name: 'Rope', quantity: 1, notes: '' },
    ];
    expect(attunedCount(character)).toBe(1);
  });
});

describe('features that change rolls and slots', () => {
  const feature = (patch: Partial<FeatureItem>): FeatureItem => ({
    id: 'f',
    name: 'Feature',
    source: '',
    notes: '',
    ...patch,
  });
  const hero = (...features: FeatureItem[]) => ({
    ...createCharacter('Vex'),
    level: 5,
    abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 },
    features,
  });

  it('adds Alert to initiative', () => {
    expect(initiativeBonus(hero())).toBe(2);
    expect(initiativeBonus(hero(feature({ featId: 'alert' })))).toBe(5);
    expect(initiativeBonus(hero(feature({ featId: 'alert-phb' })))).toBe(7);
    expect(
      initiativeBonus({ ...hero(feature({ featId: 'alert' })), initiativeOverride: 1 }),
    ).toBe(1);
  });

  it('adds half proficiency from Jack of All Trades', () => {
    const modern = {
      ...hero(feature({ grants: { halfProficiency: 'skills' } })),
      skillProficiencies: ['stealth'],
    };
    const skill = (id: string) => SKILLS.find((item) => item.id === id)!;
    expect(skillBonus(modern, skill('acrobatics'))).toBe(3);
    expect(skillBonus(modern, skill('stealth'))).toBe(5);
    expect(abilityCheckBonus(modern, 'dex')).toBe(2);
    expect(initiativeBonus(modern)).toBe(2);
    const old = hero(feature({ grants: { halfProficiency: 'checks' } }));
    expect(skillBonus(old, skill('acrobatics'))).toBe(3);
    expect(abilityCheckBonus(old, 'dex')).toBe(3);
    expect(initiativeBonus(old)).toBe(3);
  });

  it('knows which weapon masteries were chosen', () => {
    const sword = { id: 'i', name: 'Sword', quantity: 1, notes: '', itemId: 'longsword' };
    const own = { id: 'o', name: 'Own', quantity: 1, notes: '' };
    expect(knownMasteries(hero())).toBeNull();
    expect(hasMastery(hero(), sword)).toBe(true);
    const chosen = hero(
      feature({ grants: { masteries: ['dagger'] } }),
      feature({ grants: { masteries: ['mace'] } }),
    );
    expect(knownMasteries(chosen)).toEqual(new Set(['dagger', 'mace']));
    expect(hasMastery(chosen, sword)).toBe(false);
    expect(hasMastery(chosen, { ...sword, itemId: 'mace' })).toBe(true);
    expect(hasMastery(chosen, own)).toBe(true);
  });

  it('keeps Pact Magic apart from regular slots', () => {
    const slot = (level: number, long: number, short: number) => ({
      level,
      longRestMax: long,
      usedLongRest: long ? 1 : 0,
      shortRestMax: short,
      usedShortRest: 0,
    });
    expect(
      slotPools({ spellSlots: [slot(2, 2, 0), slot(1, 4, 2), slot(0, 1, 1)] }),
    ).toEqual([
      { level: 1, kind: 'long', max: 4, used: 1, pact: false },
      { level: 2, kind: 'long', max: 2, used: 1, pact: false },
      { level: 1, kind: 'short', max: 2, used: 0, pact: true },
    ]);
    expect(slotPools({ spellSlots: [slot(1, 0, 2)] })).toMatchObject([{ pact: false }]);
  });

  it('reads armor types in both languages', () => {
    expect(parseArmorType('Light Armor')).toBe('light');
    expect(parseArmorType('Lekki pancerz')).toBe('light');
    expect(parseArmorType('\u015aredni pancerz')).toBe('medium');
    expect(parseArmorType('Ci\u0119\u017cki pancerz')).toBe('heavy');
  });
});
