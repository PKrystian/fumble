import { describe, expect, it } from 'vitest';
import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { xpForLevel } from './model';
import sample from './__fixtures__/ddbCharacter.json';
import {
  DDB_TEXT_LIMIT,
  ddbCharacterId,
  ddbJsonUrl,
  fromDdb,
  readDdbJson,
  stripHtml,
  type DdbCatalog,
} from './ddbImport';

const SAMPLE = sample;

const catalog: DdbCatalog = {
  classes: generatedItems('classes') as ClassEntry[],
  species: generatedItems('species') as SpeciesEntry[],
  backgrounds: generatedItems('backgrounds') as BackgroundEntry[],
  feats: generatedItems('feats') as FeatEntry[],
  items: generatedItems('items') as ItemEntry[],
  spells: generatedItems('spells') as SpellEntry[],
};
const labels = {
  personality: 'Personality',
  ideals: 'Ideals',
  bonds: 'Bonds',
  flaws: 'Flaws',
  backstory: 'Backstory',
  allies: 'Allies',
  other: 'Other',
  feat: 'Feat',
};
const data = (patch: Record<string, unknown> = {}) => ({
  ...(JSON.parse(JSON.stringify(SAMPLE.data)) as Record<string, unknown>),
  ...patch,
});

describe('D&D Beyond import', () => {
  it('reads links, JSON, and HTML text', () => {
    expect(ddbCharacterId('https://www.dndbeyond.com/characters/123')).toBe('123');
    expect(ddbCharacterId('dndbeyond.com/profile/Bob/characters/456/builder')).toBe(
      '456',
    );
    expect(ddbCharacterId('https://example.com')).toBeNull();
    expect(ddbJsonUrl('1')).toBe(
      'https://character-service.dndbeyond.com/character/v5/character/1',
    );
    expect(readDdbJson(JSON.stringify(SAMPLE))).toMatchObject({
      name: 'Thalia Brightwood',
    });
    expect(readDdbJson(JSON.stringify(SAMPLE.data))).toMatchObject({ id: 12345678 });
    expect(readDdbJson('{broken')).toBeNull();
    expect(readDdbJson('[]')).toBeNull();
    expect(readDdbJson('{"name":"x"}')).toBeNull();
    expect(readDdbJson('x'.repeat(DDB_TEXT_LIMIT + 1))).toBeNull();
    expect(
      stripHtml(
        '<p>One&nbsp;&amp; two</p><br/><li>&lt;three&gt; &quot;q&quot; it&#39;s</li>\n\n\n\nend',
      ),
    ).toBe('One & two\n\n<three> "q" it\'s\n\nend');
    expect(stripHtml('&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;');
    expect(stripHtml('<<script>script>alert(1)</script>')).toBe('alert(1)');
    expect(stripHtml('a <scr<b>ipt x')).not.toContain('<');
  });

  it('builds the character with the starting class first and the others as multiclass', () => {
    const { character, warnings } = fromDdb(data(), catalog, labels);
    expect(warnings).toEqual([]);
    expect(character.multiclass).toEqual([
      { id: expect.any(String), className: 'fighter', subclass: '', level: 1 },
    ]);
    expect(character).toMatchObject({
      name: 'Thalia Brightwood',
      className: 'wizard',
      subclass: 'Evoker|XPHB',
      level: 5,
      background: 'sage',
      abilities: { str: 8, dex: 16, con: 13, int: 17, wis: 12, cha: 10 },
      savingThrowProficiencies: ['int', 'wis'],
      skillExpertise: ['arcana'],
      hp: { max: 29, current: 24, temp: 3 },
      hitDiceUsed: 1,
      deathSaves: { successes: 2, failures: 1 },
      inspiration: true,
      xp: 7000,
      spellcastingAbility: 'int',
      currency: { cp: 12, sp: 3, ep: 0, gp: 45, pp: 1 },
      armorProficiencies: 'Light Armor',
      weaponProficiencies: 'Simple Weapons',
      toolProficiencies: "Calligrapher's Supplies",
      languages: 'Elvish, Common',
      conditionIds: ['prone'],
      exhaustion: 2,
    });
    expect(character.skillProficiencies).toEqual(
      expect.arrayContaining(['perception', 'arcana', 'history']),
    );
    expect(character.spellSlots.map((slot) => [slot.level, slot.longRestMax])).toEqual([
      [1, 4],
      [2, 3],
    ]);
    expect(
      character.spells.map((spell) => [
        spell.name,
        spell.prepared,
        Boolean(spell.spellId),
      ]),
    ).toEqual([
      ['Fire Bolt', true, true],
      ['Magic Missile', true, true],
      ['Detect Magic', false, true],
      ['Homebrew Zap', true, false],
      ['Prestidigitation', true, true],
    ]);
    expect(character.spells[2]!.concentration).toBe(true);
    const [staff, crossbow, armor, ring, pack] = character.inventory;
    expect(staff).toMatchObject({
      name: 'Quarterstaff',
      itemId: expect.any(String),
      equipped: true,
      weight: 4,
      weapon: { damage: '1d6', ranged: false, range: '', properties: 'Versatile' },
    });
    expect(crossbow!.weapon).toMatchObject({ ranged: true, range: '80/320' });
    expect(armor).toMatchObject({ armorType: 'light', baseAc: 11, notes: 'Light Armor' });
    expect(ring).toMatchObject({ attunement: true, attuned: true, notes: 'Ring - Rare' });
    expect(ring).not.toHaveProperty('weight');
    expect(pack).toMatchObject({ container: true, quantity: 1 });
    expect(character.features).toEqual([
      expect.objectContaining({ name: 'Alert', featId: 'alert', notes: '' }),
      expect.objectContaining({
        name: 'Cool Homebrew Feat',
        notes: 'Line one\nLine & two',
      }),
    ]);
    expect(character.notes).toBe(
      'Personality\nCurious.\n\nIdeals\nKnowledge.\n\nFlaws\nArrogant.\n\nBackstory\nGrew up in a library.',
    );
  });

  it('warns about unknown entries and handles sparse data', () => {
    const { character, warnings } = fromDdb(
      data({
        name: ' Ghost ',
        classes: [
          {
            level: 3,
            definition: { name: 'Mystery Class', spellCastingAbilityId: 5 },
            subclassDefinition: { name: 'Odd' },
          },
          { level: 2, definition: {} },
          {
            level: 1,
            definition: { name: 'Hexblade Thing' },
            subclassDefinition: { name: 'Odd' },
          },
        ],
        race: { fullName: 'Zzyx Elf', baseRaceName: 'Zzyx' },
        background: { definition: { name: 'Weird Past' } },
        overrideHitPoints: 50,
        overrideStats: [
          { id: 1, value: 20 },
          { id: 9, value: 3 },
        ],
        conditions: [{ id: 4 }, { id: 99 }],
        currencies: null,
        deathSaves: { failCount: 9 },
        inventory: [
          {
            quantity: 2,
            definition: {
              name: 'Strange Bow',
              filterType: 'Weapon',
              attackType: 2,
              range: 60,
              damage: { diceString: '1d6' },
              type: 'Weapon',
              rarity: 'Common',
            },
          },
          { definition: { name: 'Odd Shield', armorTypeId: 4 } },
          { definition: { filterType: 'Weapon' } },
          {},
          { quantity: 5, definition: { name: 'Torch' } },
          { definition: { name: 'Odd Snack', isConsumable: true } },
        ],
        classSpells: [
          {
            spells: [{ definition: {} }, { definition: { name: 'Fire Bolt', level: 0 } }],
          },
        ],
        spells: {},
        feats: [{ definition: {} }],
        traits: null,
        notes: null,
        inspiration: false,
        currentXp: null,
      }),
      catalog,
      labels,
    );
    expect(warnings).toEqual(['class', 'species', 'background']);
    expect(character.xp).toBe(xpForLevel(character.level));
    expect(character.multiclass).toEqual([
      expect.objectContaining({ className: 'Hexblade Thing', subclass: 'Odd', level: 1 }),
    ]);
    expect(character).toMatchObject({
      name: 'Ghost',
      className: 'Mystery Class',
      subclass: 'Odd',
      level: 4,
      species: 'Zzyx',
      background: 'Weird Past',
      hp: { max: 50 },
      spellcastingAbility: 'wis',
      spellSlots: [],
      exhaustion: 1,
      conditionIds: [],
      currency: { cp: 0, gp: 0 },
      deathSaves: { successes: 0, failures: 3 },
      notes: '',
      features: [],
    });
    expect(character.abilities.str).toBe(20);
    expect(character.inventory).toEqual([
      expect.objectContaining({
        name: 'Strange Bow',
        quantity: 2,
        weapon: expect.objectContaining({ range: '60' }),
      }),
      expect.not.objectContaining({ baseAc: expect.anything() }),
      expect.objectContaining({ name: '?' }),
      expect.objectContaining({ name: '?', quantity: 1 }),
      expect.objectContaining({ name: 'Torch', quantity: 5, consumable: true }),
      expect.objectContaining({ name: 'Odd Snack', consumable: true }),
    ]);
    expect(character.inventory[0]).not.toHaveProperty('consumable');
    expect(character.inventory[2]).not.toHaveProperty('weapon');
    expect(character.spells.map((spell) => spell.name)).toEqual(['Fire Bolt']);
  });

  it('uses defaults without classes or race data', () => {
    const { character, warnings } = fromDdb(
      data({
        classes: [],
        race: null,
        background: null,
        removedHitPoints: 99,
        baseHitPoints: 4,
        modifiers: null,
      }),
      catalog,
      labels,
    );
    expect(warnings).toEqual([]);
    expect(character).toMatchObject({
      className: '',
      subclass: '',
      level: 1,
      species: '',
      background: '',
      spellcastingAbility: null,
      hp: { max: 5, current: 0 },
      speed: { walk: 30, swim: 0, climb: 0, fly: 0 },
    });
  });

  it('keeps a known class without a subclass or spellcasting', () => {
    const { character } = fromDdb(
      data({
        classes: [
          { level: 2, definition: { name: 'Fighter' }, subclassDefinition: null },
        ],
      }),
      catalog,
      labels,
    );
    expect(character).toMatchObject({
      className: 'fighter',
      subclass: '',
      spellcastingAbility: null,
      spellSlots: [],
    });
  });

  it('fills gaps in raw numbers', () => {
    const raw = data();
    const { character } = fromDdb(
      {
        ...raw,
        stats: [{ id: 1 }, { value: 9 }, { id: 3, value: 12 }],
        bonusStats: [{ id: 3, value: 2 }],
        overrideStats: [],
        modifiers: { race: [{ type: 'bonus', subType: 'constitution-score' }] },
        classes: [
          { definition: { name: 'Fighter' }, isStartingClass: false },
          {
            definition: { name: 'Wizard', spellCastingAbilityId: 7 },
            isStartingClass: true,
            subclassDefinition: { name: 'Evoker' },
          },
          {
            level: 1,
            definition: { name: 'Rogue' },
            subclassDefinition: { name: 'Thief' },
          },
        ],
        baseHitPoints: null,
        bonusHitPoints: null,
        removedHitPoints: null,
        temporaryHitPoints: null,
        conditions: [{}],
        deathSaves: {},
        classSpells: [{ spells: [{ definition: { name: 'Odd Spell' } }] }],
      },
      catalog,
      labels,
    );
    expect(character.abilities).toMatchObject({ str: 10, dex: 10, con: 14 });
    expect(character.className).toBe('wizard');
    expect(character.multiclass).toEqual([
      expect.objectContaining({ className: 'fighter', subclass: '', level: 1 }),
      expect.objectContaining({
        className: 'rogue',
        subclass: expect.stringMatching(/^Thief\|/),
        level: 1,
      }),
    ]);
    expect(character.spellcastingAbility).toBe('int');
    expect(character.hp).toEqual({ max: 6, current: 6, temp: 0 });
    expect(character.deathSaves).toEqual({ successes: 0, failures: 0 });
    expect(character.conditionIds).toEqual([]);
    expect(character.spells[0]).toMatchObject({ name: 'Odd Spell', level: 0 });
  });
});
