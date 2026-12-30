import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpellEntry } from '@/data/compendium/types';
import { armorClass, createCharacter } from './model';
import { fillCharacterSheetPdf } from './pdfExport';

const setText = vi.fn();
const check = vi.fn();
const sizes: number[] = [];
let appearance: string | undefined = '/Helv 10 Tf 0 g';
const texts = new Map<string, string>();
const boxes = new Set<string>();
let multiline = false;
let width = 60;
let height = 20;
const getTextField = vi.fn((name: string) => ({
  setText: (value: string) => {
    texts.set(name, value);
    setText(value);
  },
  isMultiline: () => multiline,
  acroField: {
    getWidgets: () => [{ getRectangle: () => ({ width, height }) }],
    getDefaultAppearance: () => appearance,
    setDefaultAppearance: (value: string) => {
      sizes.push(Number(/([\d.]+) Tf/.exec(value)![1]));
    },
  },
}));
const getCheckBox = vi.fn((name: string) => ({
  check: () => {
    boxes.add(name);
    check();
  },
}));
const save = vi.fn(async () => new Uint8Array([1, 2, 3]));
const updateFieldAppearances = vi.fn();
const registerFontkit = vi.fn();
const font = {
  name: 'font',
  heightAtSize: (size: number) => size,
  widthOfTextAtSize: (text: string, size: number) => text.length * size * 0.5,
};
const embedFont = vi.fn(async () => font);

vi.mock('@pdf-lib/fontkit', () => ({ default: { name: 'fontkit' } }));

const updatePlain = vi.fn();
const { FakeTextField } = vi.hoisted(() => ({
  FakeTextField: class {
    needsAppearancesUpdate: () => boolean;
    defaultUpdateAppearances: (font: unknown) => void;
    constructor(changed: boolean, update: (font: unknown) => void) {
      this.needsAppearancesUpdate = () => changed;
      this.defaultUpdateAppearances = update;
    }
  },
}));

vi.mock('pdf-lib', () => ({
  PDFTextField: FakeTextField,
  PDFDocument: {
    load: vi.fn(async () => ({
      getForm: () => ({
        getTextField,
        getCheckBox,
        getFields: () => [
          new FakeTextField(true, updateFieldAppearances),
          new FakeTextField(false, updatePlain),
          { needsAppearancesUpdate: () => true, defaultUpdateAppearances: updatePlain },
        ],
      }),
      registerFontkit,
      embedFont,
      save,
    })),
  },
}));

describe('character PDF export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    texts.clear();
    boxes.clear();
    multiline = false;
    width = 60;
    height = 20;
    sizes.length = 0;
    appearance = '/Helv 10 Tf 0 g';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(4),
      })),
    );
  });

  it.each(['2024', '2014'] as const)('fills the %s character sheet', async (edition) => {
    const character = createCharacter('Aria');
    character.className = 'Wizard';
    character.subclass = 'Evoker|XPHB';
    character.species = 'Elf';
    character.background = 'Sage';
    character.level = 5;
    character.ac = 15;
    character.hp = { current: 20, max: 30, temp: 4 };
    character.spellcastingAbility = 'int';
    character.savingThrowProficiencies = ['int', 'wis'];
    character.skillProficiencies = ['arcana'];
    character.skillExpertise = ['history'];
    character.armorProficiencies = 'Light armor, shields';
    character.weaponProficiencies = 'Simple weapons';
    character.toolProficiencies = 'Calligrapher tools';
    character.languages = 'Common, Elvish';
    character.actions = [{ id: 'a', name: 'Quarterstaff', notes: '1d6 bludgeoning' }];
    character.features = [
      { id: 'f', name: 'Arcane Recovery', notes: 'Once daily', source: '' },
    ];
    character.inventory = [{ id: 'i', name: 'Spellbook', notes: '', quantity: 1 }];
    character.notes = 'A travelling scholar.';
    character.xp = 6789;

    const result = await fillCharacterSheetPdf(character, edition);
    expect(result).toBeInstanceOf(Blob);
    expect(result.type).toBe('application/pdf');
    expect(setText).toHaveBeenCalledWith('Aria');
    expect(setText).toHaveBeenCalledWith('6789');
    expect(check).toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith({ updateFieldAppearances: false });
    expect(registerFontkit).toHaveBeenCalled();
    expect(updateFieldAppearances).toHaveBeenCalledWith(font);
    expect(updatePlain).not.toHaveBeenCalled();
    expect(setText).toHaveBeenCalledWith(
      edition === '2024' ? 'Evoker' : 'Wizard Evoker 5',
    );
  });

  it('uses localized display names and the selected hit dice', async () => {
    const character = createCharacter('Żółć');
    character.className = 'barbarian';
    character.subclass = 'Ścieżka Berserkera|XPHB';
    character.hitDice = '3d12';
    character.hitDiceUsed = 1;
    await fillCharacterSheetPdf(character, '2024', {
      className: 'Barbarzyńca',
      subclass: 'Ścieżka Berserkera',
      species: 'Krasnolud',
      background: 'Akolita',
    });
    expect(setText).toHaveBeenCalledWith('Barbarzyńca');
    expect(setText).toHaveBeenCalledWith('Ścieżka Berserkera');
    expect(setText).toHaveBeenCalledWith('Krasnolud');
    expect(setText).toHaveBeenCalledWith('Akolita');
    expect(setText).toHaveBeenCalledWith('3d12');
    character.hp = { current: 96, max: 79, temp: 0, maxBonus: 17 };
    await fillCharacterSheetPdf(character, '2014');
    expect(setText).toHaveBeenCalledWith('79+17');
    character.hp = { current: 1, max: 79, temp: 0, maxBonus: 17, featureBonus: 3 };
    await fillCharacterSheetPdf(character, '2014');
    expect(setText).toHaveBeenCalledWith('79+20');
    expect(setText).toHaveBeenCalledWith('1');
    expect(setText).not.toHaveBeenCalledWith('barbarian');
  });

  const caster = () => {
    const character = createCharacter('Mira');
    character.className = 'Cleric';
    character.level = 5;
    character.abilities = { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 13 };
    character.spellcastingAbility = 'wis';
    character.armorProficiencies = 'Lekki, Średni, Tarcza';
    character.languages = 'Common, Elvish';
    character.currency = { cp: 1, sp: 2, ep: 3, gp: 39, pp: 4 };
    character.spellSlots = [
      {
        level: 1,
        longRestMax: 4,
        usedLongRest: 2,
        shortRestMax: 1,
        usedShortRest: 1,
      },
      { level: 3, longRestMax: 2, usedLongRest: 0, shortRestMax: 0, usedShortRest: 0 },
    ];
    character.spells = [
      {
        id: 's1',
        name: 'Bless',
        level: 1,
        prepared: true,
        spellId: 'bless',
        source: 'Cleric',
      },
      { id: 's2', name: 'Light', level: 0, prepared: false },
      { id: 's3', name: ' ', level: 0, prepared: false },
    ];
    character.features = [
      { id: 'a', name: 'Channel Divinity', notes: 'One.\n\nTwo.', source: 'Cleric 2' },
      { id: 'b', name: 'Sear Undead', notes: '', source: 'Cleric 5' },
      { id: 'c', name: 'Elf', notes: 'Trance.', source: 'Species' },
      { id: 'd', name: 'Healer', notes: '', source: 'Background' },
      { id: 'e', name: 'Lucky', notes: '', source: 'Cleric 4', featId: 'lucky' },
    ];
    character.inventory = [
      {
        id: 'i1',
        name: 'Leather',
        notes: '',
        quantity: 1,
        armorType: 'light',
        baseAc: 11,
        equipped: true,
      },
      {
        id: 'i2',
        name: 'Ring',
        notes: '',
        quantity: 2,
        attunement: true,
        attuned: true,
      },
    ];
    return character;
  };
  const attack = (name: string) => ({
    id: name,
    name,
    attack: { ability: 'str' as const, toHit: 5, damage: '1d6+2', critical: '2d6+2' },
    damageType: 'bludgeoning',
    details: ['Versatile', 'Mastery: Sap'],
  });
  const extras = {
    attacks: ['Mace', 'Club', 'Staff', 'Unarmed'].map(attack),
    spells: new Map([
      [
        'bless',
        {
          castingTime: '1 action',
          range: '30 ft.',
          components: 'V, S, M (holy water)',
          concentration: true,
          ritual: true,
        } as SpellEntry,
      ],
    ]),
    size: 'Medium',
  };

  it('puts every 2024 value in its own field', async () => {
    height = 200;
    const character = caster();
    await fillCharacterSheetPdf(character, '2024', undefined, extras);
    expect(texts.get('Text13')).toBe(String(armorClass(character)));
    expect(texts.get('Text13')).toBe('13');
    expect([texts.get('Text23'), texts.get('Text65')]).toEqual(['+4', '18']);
    expect([texts.get('Text111'), texts.get('Text93')]).toEqual(['Wisdom', '+4']);
    expect([texts.get('Text94'), texts.get('Text95')]).toEqual(['15', '+7']);
    expect([texts.get('Text27'), texts.get('Text28')]).toEqual(['30 ft.', 'Medium']);
    expect(['Text30', 'Text31', 'Text32', 'Text33'].map((id) => texts.get(id))).toEqual([
      'Mace',
      '+5',
      '1d6+2 bludgeoning',
      'Versatile...',
    ]);
    expect(texts.get('Text42')).toBe('Unarmed');
    expect([texts.get('Text112'), texts.get('Text114')]).toEqual(['5', '2']);
    expect(['227', '228', '229', '230'].map((id) => boxes.has(`Check Box${id}`))).toEqual(
      [true, true, true, false],
    );
    expect([texts.get('Text106.0'), texts.get('Text106.1')]).toEqual(['Light', 'Bless']);
    expect([texts.get('Text107.1'), texts.get('Text109.1')]).toEqual([
      'Action',
      '30 ft.',
    ]);
    for (const box of ['Check Box252.1', 'Check Box253.1', 'Check Box254.0.1'])
      expect(boxes).toContain(box);
    expect(boxes).not.toContain('Check Box252.0');
    for (const box of ['Check Box13', 'Check Box14', 'Check Box12'])
      expect(boxes).toContain(box);
    expect(boxes).not.toContain('Check Box15');
    expect([texts.get('Text54'), texts.get('Text55')]).toEqual([
      'Channel Divinity - One.\nTwo.',
      'Sear Undead',
    ]);
    expect([texts.get('Text57'), texts.get('Text58')]).toEqual([
      'Elf - Trance.',
      'Healer\nLucky',
    ]);
    expect(texts.get('Text98')).toBe('Common, Elvish');
    expect(texts.get('Text99')).toBe('Leather, Ring x2');
    expect([boxes.has('Check Box249'), texts.get('Text101')]).toEqual([true, 'Ring']);
    expect(
      ['226', '267', '268', '269', '270'].map((id) => texts.get(`Text${id}`)),
    ).toEqual(['1', '2', '3', '39', '4']);
  });

  it('uses all 30 spell rows of the 2024 sheet', async () => {
    const character = caster();
    character.spells = Array.from({ length: 32 }, (_, i) => ({
      id: String(i),
      name: `Spell ${String(i).padStart(2, '0')}`,
      level: 1,
      prepared: true,
      concentration: true,
    }));
    await fillCharacterSheetPdf(character, '2024', undefined, extras);
    expect(texts.get('Text106.29')).toBe('Spell 29');
    expect(texts.has('Text106.30')).toBe(false);
    for (const box of ['252.6', '255.0', '255.12', '258.0', '258.9'])
      expect(boxes).toContain(`Check Box${box}`);
  });

  it('fills weapons, spells and coins on the 2014 sheet', async () => {
    const labels = {
      feet: (value: number) => `${value} stóp`,
      dice: (value: string) => value.replace('d', 'k'),
      armor: 'Pancerz',
      weapons: 'Bronie',
      tools: 'Narzędzia',
      languages: 'Języki',
      abilities: {
        str: 'Siła',
        dex: 'Zręczność',
        con: 'Kondycja',
        int: 'Inteligencja',
        wis: 'Mądrość',
        cha: 'Charyzma',
      },
      species: 'Gatunek',
      background: 'Pochodzenie',
    };
    multiline = true;
    await fillCharacterSheetPdf(caster(), '2014', undefined, { ...extras, labels });
    expect(texts.get('AC')).toBe('13');
    expect(texts.get('Speed')).toBe('30 stóp');
    expect(texts.get('ProficienciesLang')).toBe(
      'Pancerz: Lekki, Średni, Tarcza\nJęzyki: Common, Elvish',
    );
    expect([texts.get('Wpn Name 2'), texts.get('Wpn2 AtkBonus ')]).toEqual([
      'Club',
      '+5',
    ]);
    expect(texts.get('Wpn3 Damage ')).toBe('1k6+2 bludgeoning');
    expect(texts.get('AttacksSpellcasting')).toBe('Unarmed +5, 1k6+2 bludgeoning');
    expect([texts.get('GP'), texts.get('PP')]).toEqual(['39', '4']);
    expect(texts.get('SpellcastingAbility 2')).toBe('Mądrość');
    expect([texts.get('SlotsTotal 19'), texts.get('SlotsRemaining 19')]).toEqual([
      '5',
      '3',
    ]);
    expect([texts.get('Spells 1014'), texts.get('Spells 1015')]).toEqual([
      'Light',
      'Bless',
    ]);
    expect(boxes).toContain('Check Box 251');
  });

  it('shortens features that do not fit and shrinks long lines', async () => {
    const character = caster();
    character.name = 'A very long character name indeed';
    character.features = [
      {
        id: 's',
        name: 'Magic',
        notes: `Two Tricks\n\nYou learn. ${'z'.repeat(999)}`,
        source: '',
      },
    ];
    width = 3000;
    await fillCharacterSheetPdf(character, '2024');
    expect(texts.get('Text54')).toBe('Magic - Two Tricks: You learn.');
    width = 60;
    character.features = [
      { id: 'a', name: 'Long', notes: `First.  Second. ${'x'.repeat(1300)}`, source: '' },
      { id: 'b', name: 'Wall', notes: 'y'.repeat(1300), source: '' },
    ];
    await fillCharacterSheetPdf(character, '2024');
    expect([texts.get('Text54'), texts.get('Text55')]).toEqual([
      'Long - First.',
      'Wall - y...',
    ]);
    expect(texts.get('Text1')).toMatch(/^A very long.*\.\.\.$/);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(5);
    sizes.length = 0;
    width = 200;
    multiline = true;
    character.notes = 'word '.repeat(60);
    await fillCharacterSheetPdf(character, '2024');
    expect(new Set(sizes).size).toBeGreaterThan(1);
    expect(Math.min(...sizes)).toBe(4);
    sizes.length = 0;
    width = 4000;
    multiline = false;
    appearance = undefined;
    await fillCharacterSheetPdf(character, '2024');
    expect(Math.max(...sizes)).toBeLessThanOrEqual(15);
  });

  it('skips fields absent from a template', async () => {
    getTextField.mockImplementationOnce(() => {
      throw new Error('missing field');
    });
    await expect(
      fillCharacterSheetPdf(createCharacter(), '2024'),
    ).resolves.toBeInstanceOf(Blob);
  });

  it('reports a failed template request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false })),
    );
    await expect(fillCharacterSheetPdf(createCharacter(), '2014')).rejects.toThrow(
      'Could not load the 2014 sheet template.',
    );
  });
});

it('reports a missing sheet font', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.endsWith('.ttf')
        ? { ok: false }
        : { ok: true, arrayBuffer: async () => new ArrayBuffer(4) },
    ),
  );
  await expect(fillCharacterSheetPdf(createCharacter(), '2024')).rejects.toThrow(
    'Could not load the character sheet font.',
  );
});
