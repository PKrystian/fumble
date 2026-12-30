import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFTextField, type PDFFont } from 'pdf-lib';
import type { SpellEntry } from '@/data/compendium/types';
import type { AttackRow } from './attacks';
import {
  abilityScore,
  ABILITY_KEYS,
  CURRENCY_KEYS,
  ABILITY_NAMES,
  SKILLS,
  type AbilityKey,
  type Character,
  type FeatureItem,
  type HitPoints,
  type KnownSpell,
  abilityModifier,
  armorClass,
  formatModifier,
  initiativeBonus,
  passiveScore,
  proficiencyBonus,
  savingThrowBonus,
  skillBonus,
  slotPools,
  spellAttackBonus,
  spellSaveDc,
} from './model';

export type SheetEdition = '2024' | '2014';

export interface SheetNames {
  className: string;
  subclass: string;
  species: string;
  background: string;
}

export function defaultSheetNames(character: Character): SheetNames {
  return {
    className: character.className,
    subclass: character.subclass.replace(/\|.*$/, ''),
    species: character.species,
    background: character.background,
  };
}

export interface SheetLabels {
  feet: (value: number) => string;
  dice: (value: string) => string;
  armor: string;
  weapons: string;
  tools: string;
  languages: string;
  abilities: Readonly<Record<AbilityKey, string>>;
  species: string;
  background: string;
}

export interface SheetExtras {
  attacks?: readonly AttackRow[];
  spells?: Pick<ReadonlyMap<string, SpellEntry>, 'get'>;
  size?: string;
  labels?: SheetLabels;
}

const DEFAULT_LABELS: SheetLabels = {
  feet: (value) => `${value} ft.`,
  dice: (value) => value,
  armor: 'Armor',
  weapons: 'Weapons',
  tools: 'Tools',
  languages: 'Languages',
  abilities: ABILITY_NAMES,
  species: 'Species',
  background: 'Background',
};

type FieldMap = Record<string, string | boolean | string[]>;

function isProficientSkill(character: Character, skillId: string): boolean {
  return (
    character.skillProficiencies.includes(skillId) ||
    character.skillExpertise.includes(skillId)
  );
}

function maxHpText(hp: HitPoints): string {
  const bonus = (hp.maxBonus ?? 0) + (hp.featureBonus ?? 0);
  return bonus ? `${hp.max}+${bonus}` : String(hp.max);
}

function formatNamedList(items: Array<{ name: string; notes: string }>): string {
  return items
    .filter((i) => i.name.trim())
    .map((i) =>
      i.notes.trim() ? `${i.name} - ${i.notes.replace(/\n{2,}/g, '\n')}` : i.name,
    )
    .join('\n');
}

const NOTE_LENGTHS = [160, 110, 75, 50, 30];

const EMPTY_INTRO =
  /^[^.:!?]*(?:following benefits|nast\u0119puj\u0105ce korzy\u015bci)[^.:!?]*[.:]\s*/i;

const SUBHEADING = /^([^\n]{0,60}[^\s.,:;!?])\n{2,}/;

function firstSentence(notes: string): string {
  const text = notes
    .trim()
    .replace(SUBHEADING, '$1: ')
    .replace(/\s+/g, ' ')
    .replace(EMPTY_INTRO, '');
  return /^.*?[.!?](?= |$)/.exec(text)?.[0] ?? text;
}

function shorten(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length - 3);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).replace(/[,;:.]+$/, '')}...`;
}

function featureTexts(features: readonly FeatureItem[]): string[] {
  const named = features.filter((feature) => feature.name.trim());
  const cut = (notesOf: (notes: string) => string) =>
    formatNamedList(named.map(({ name, notes }) => ({ name, notes: notesOf(notes) })));
  return [
    formatNamedList(named),
    cut(firstSentence),
    ...NOTE_LENGTHS.map((length) =>
      cut((notes) => shorten(firstSentence(notes), length)),
    ),
    named.map((feature) => feature.name).join('\n'),
    named.map((feature) => feature.name).join(', '),
  ];
}

function featureGroups(character: Character, names: SheetNames, labels: SheetLabels) {
  const species: FeatureItem[] = [];
  const feats: FeatureItem[] = [];
  const own: FeatureItem[] = [];
  for (const feature of character.features) {
    const from = (...sources: string[]) =>
      Boolean(feature.source) && sources.includes(feature.source);
    if (feature.featId || from(labels.background, names.background)) feats.push(feature);
    else if (from(labels.species, names.species)) species.push(feature);
    else own.push(feature);
  }
  return { species, feats, own };
}

function inventoryText(character: Character): string {
  return character.inventory
    .filter((item) => item.name.trim())
    .map((item) => (item.quantity > 1 ? `${item.name} x${item.quantity}` : item.name))
    .join(', ');
}

function attackDamage(row: AttackRow, labels: SheetLabels): string {
  return [labels.dice(row.attack.damage), row.damageType].filter(Boolean).join(' ');
}

function listedSpells(character: Character): KnownSpell[] {
  return character.spells
    .filter((spell) => spell.name.trim())
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

interface SlotTotal {
  max: number;
  used: number;
}

function slotTotals(character: Character): Map<number, SlotTotal> {
  const totals = new Map<number, SlotTotal>();
  for (const { level, max, used } of slotPools(character)) {
    const total = totals.get(level) ?? { max: 0, used: 0 };
    totals.set(level, { max: total.max + max, used: total.used + used });
  }
  return totals;
}

const MOD_FIELD_2024: Record<AbilityKey, string> = {
  str: 'Text21',
  dex: 'Text22',
  con: 'Text24',
  int: 'Text20',
  wis: 'Text23',
  cha: 'Text25',
};

const SCORE_FIELD_2024: Record<AbilityKey, string> = {
  str: 'Text64',
  dex: 'Text66',
  con: 'Text67',
  int: 'Text63',
  wis: 'Text65',
  cha: 'Text68',
};

const SAVE_FIELD_2024: Record<AbilityKey, { text: string; box: string }> = {
  str: { text: 'Text91', box: 'Check Box37' },
  dex: { text: 'Text87', box: 'Check Box33' },
  con: { text: 'Text86', box: 'Check Box32' },
  int: { text: 'Text69', box: 'Check Box4' },
  wis: { text: 'Text75', box: 'Check Box21' },
  cha: { text: 'Text81', box: 'Check Box26' },
};

const SKILL_FIELD_2024: Record<string, { text: string; box: string }> = {
  athletics: { text: 'Text92', box: 'Check Box38' },
  acrobatics: { text: 'Text88', box: 'Check Box34' },
  'sleight-of-hand': { text: 'Text89', box: 'Check Box35' },
  stealth: { text: 'Text90', box: 'Check Box36' },
  arcana: { text: 'Text70', box: 'Check Box16' },
  history: { text: 'Text71', box: 'Check Box17' },
  investigation: { text: 'Text72', box: 'Check Box19' },
  nature: { text: 'Text73', box: 'Check Box20' },
  religion: { text: 'Text74', box: 'Check Box18' },
  'animal-handling': { text: 'Text76', box: 'Check Box22' },
  insight: { text: 'Text77', box: 'Check Box23' },
  medicine: { text: 'Text78', box: 'Check Box25' },
  perception: { text: 'Text79', box: 'Check Box31' },
  survival: { text: 'Text80', box: 'Check Box24' },
  deception: { text: 'Text82', box: 'Check Box27' },
  intimidation: { text: 'Text83', box: 'Check Box28' },
  performance: { text: 'Text84', box: 'Check Box30' },
  persuasion: { text: 'Text85', box: 'Check Box29' },
};

const ARMOR_BOX_2024: ReadonlyArray<readonly [RegExp, string]> = [
  [/light|lekk|all armor|wszystkie/i, 'Check Box13'],
  [/medium|średni|all armor|wszystkie/i, 'Check Box14'],
  [/heavy|ciężk|all armor|wszystkie/i, 'Check Box15'],
  [/shield|tarcz/i, 'Check Box12'],
];

const ATTACK_ROWS_2024 = 6;
const FIRST_ATTACK_FIELD_2024 = 30;

const SLOT_FIELDS_2024 = [
  { total: 'Text112', boxes: [227, 228, 229, 230] },
  { total: 'Text113', boxes: [231, 232, 233] },
  { total: 'Text114', boxes: [234, 235, 236] },
  { total: 'Text117', boxes: [237, 238, 239] },
  { total: 'Text116', boxes: [240, 241, 242] },
  { total: 'Text115', boxes: [243, 244] },
  { total: 'Text118', boxes: [245, 246] },
  { total: 'Text119', boxes: [247] },
  { total: 'Text120', boxes: [248] },
];

const SPELL_NOTES_2024 = [
  108, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223,
  224, 225, 227, 228, 229, 230, 244, 231, 232, 233, 234, 235, 236,
];

function spellBoxes2024(row: number): [string, string, string] {
  if (row < 7)
    return [`Check Box252.${row}`, `Check Box253.${row}`, `Check Box254.0.${row}`];
  const [base, index] = row < 20 ? [255, row - 7] : [258, row - 20];
  return [
    `Check Box${base}.${index}`,
    `Check Box${base + 1}.${index}`,
    `Check Box${base + 2}.${index}`,
  ];
}

const CURRENCY_FIELD_2024 = {
  cp: 'Text226',
  sp: 'Text267',
  ep: 'Text268',
  gp: 'Text269',
  pp: 'Text270',
};

const TIME_LABELS: readonly [RegExp, string][] = [
  [/bonus action/i, 'Bonus'],
  [/akcja dodatkowa/i, 'Dodatkowa'],
  [/reaction/i, 'Reaction'],
  [/reakcj/i, 'Reakcja'],
  [/^(?:1 )?action/i, 'Action'],
  [/^(?:1 )?akcja/i, 'Akcja'],
];

function shortTime(time: string): string {
  return TIME_LABELS.find(([pattern]) => pattern.test(time))?.[1] ?? time.split(',')[0]!;
}

function shortRange(text: string): string {
  return text
    .replace(/\s*\(.*$/, '')
    .replace(/ (?:feet|foot)$/, ' ft.')
    .replace(/ st(?:\u00f3p|opy|opa)$/, ' st.');
}

function build2024Fields(
  character: Character,
  names: SheetNames,
  extras: SheetExtras,
): FieldMap {
  const labels = extras.labels ?? DEFAULT_LABELS;
  const { species, feats, own } = featureGroups(character, names, labels);
  const half = Math.ceil(own.length / 2);
  const fields: FieldMap = {
    Text1: character.name,
    Text6: names.background,
    Text7: names.className,
    Text8: names.species,
    Text9: names.subclass,
    Text11: String(character.level),
    Text12: String(character.xp),
    Text19: formatModifier(proficiencyBonus(character)),
    Text13: String(armorClass(character)),
    Text26: formatModifier(initiativeBonus(character)),
    Text27: labels.feet(character.speed.walk),
    Text28: extras.size ?? '',
    Text29: String(passiveScore(character, 'perception')),
    Text14: String(character.hp.current),
    Text15: String(character.hp.temp),
    Text16: maxHpText(character.hp),
    Text17: labels.dice(character.hitDice),
    Text18: String(character.hitDiceUsed),
    Text59: character.weaponProficiencies,
    Text60: character.toolProficiencies,
    Text54: featureTexts(own.slice(0, half)),
    Text55: featureTexts(own.slice(half)),
    Text57: featureTexts(species),
    Text58: featureTexts(feats),
    Text98: character.languages,
    Text99: inventoryText(character),
    Text97: character.notes,
  };

  for (const key of ABILITY_KEYS) {
    fields[SCORE_FIELD_2024[key]] = String(abilityScore(character, key));
    fields[MOD_FIELD_2024[key]] = formatModifier(
      abilityModifier(abilityScore(character, key)),
    );
    fields[SAVE_FIELD_2024[key].text] = formatModifier(savingThrowBonus(character, key));
    fields[SAVE_FIELD_2024[key].box] = character.savingThrowProficiencies.includes(key);
  }

  for (const skill of SKILLS) {
    const mapping = SKILL_FIELD_2024[skill.id]!;
    fields[mapping.text] = formatModifier(skillBonus(character, skill));
    fields[mapping.box] = isProficientSkill(character, skill.id);
  }

  for (const [pattern, box] of ARMOR_BOX_2024)
    if (pattern.test(character.armorProficiencies)) fields[box] = true;

  (extras.attacks ?? []).slice(0, ATTACK_ROWS_2024).forEach((row, i) => {
    const first = FIRST_ATTACK_FIELD_2024 + i * 4;
    fields[`Text${first}`] = row.name;
    fields[`Text${first + 1}`] = formatModifier(row.attack.toHit);
    fields[`Text${first + 2}`] = attackDamage(row, labels);
    fields[`Text${first + 3}`] = row.details.join(', ');
  });

  if (character.spellcastingAbility) {
    fields.Text111 = labels.abilities[character.spellcastingAbility];
    fields.Text93 = formatModifier(
      abilityModifier(abilityScore(character, character.spellcastingAbility)),
    );
    fields.Text94 = String(spellSaveDc(character));
    fields.Text95 = formatModifier(spellAttackBonus(character)!);
  }

  for (const [level, { max, used }] of slotTotals(character)) {
    const slot = SLOT_FIELDS_2024[level - 1]!;
    fields[slot.total] = String(max);
    for (const box of slot.boxes.slice(0, used)) fields[`Check Box${box}`] = true;
  }

  listedSpells(character)
    .slice(0, SPELL_NOTES_2024.length)
    .forEach((spell, row) => {
      const entry = spell.spellId ? extras.spells?.get(spell.spellId) : undefined;
      const [concentration, ritual, material] = spellBoxes2024(row);
      fields[`Text105.${row}`] = String(spell.level);
      fields[`Text106.${row}`] = spell.name;
      fields[`Text107.${row}`] = shortTime(entry?.castingTime ?? '');
      fields[`Text109.${row}`] = shortRange(entry?.range ?? '');
      fields[`Text${SPELL_NOTES_2024[row]}`] = spell.source ?? '';
      fields[concentration] = Boolean(entry?.concentration ?? spell.concentration);
      fields[ritual] = Boolean(entry?.ritual);
      fields[material] = /\bM\b/.test(entry?.components ?? '');
    });

  for (const key of CURRENCY_KEYS)
    fields[CURRENCY_FIELD_2024[key]] = String(character.currency[key]);

  character.inventory
    .filter((item) => item.attuned)
    .slice(0, 3)
    .forEach((item, i) => {
      fields[`Check Box${249 + i}`] = true;
      fields[`Text${101 + i}`] = item.name;
    });

  return fields;
}

const SCORE_FIELD_2014: Record<AbilityKey, string> = {
  str: 'STR',
  dex: 'DEX',
  con: 'CON',
  int: 'INT',
  wis: 'WIS',
  cha: 'CHA',
};

const MOD_FIELD_2014: Record<AbilityKey, string> = {
  str: 'STRmod',
  dex: 'DEXmod ',
  con: 'CONmod',
  int: 'INTmod',
  wis: 'WISmod',
  cha: 'CHamod',
};

const SAVE_FIELD_2014: Record<AbilityKey, { text: string; box: string }> = {
  str: { text: 'ST Strength', box: 'Check Box 11' },
  dex: { text: 'ST Dexterity', box: 'Check Box 18' },
  con: { text: 'ST Constitution', box: 'Check Box 19' },
  int: { text: 'ST Intelligence', box: 'Check Box 20' },
  wis: { text: 'ST Wisdom', box: 'Check Box 21' },
  cha: { text: 'ST Charisma', box: 'Check Box 22' },
};

const SKILL_FIELD_2014: Record<string, { text: string; box: string }> = {
  acrobatics: { text: 'Acrobatics', box: 'Check Box 23' },
  'animal-handling': { text: 'Animal', box: 'Check Box 24' },
  arcana: { text: 'Arcana', box: 'Check Box 25' },
  athletics: { text: 'Athletics', box: 'Check Box 26' },
  deception: { text: 'Deception ', box: 'Check Box 27' },
  history: { text: 'History ', box: 'Check Box 28' },
  insight: { text: 'Insight', box: 'Check Box 29' },
  intimidation: { text: 'Intimidation', box: 'Check Box 30' },
  investigation: { text: 'Investigation ', box: 'Check Box 31' },
  medicine: { text: 'Medicine', box: 'Check Box 32' },
  nature: { text: 'Nature', box: 'Check Box 33' },
  perception: { text: 'Perception ', box: 'Check Box 34' },
  performance: { text: 'Performance', box: 'Check Box 35' },
  persuasion: { text: 'Persuasion', box: 'Check Box 36' },
  religion: { text: 'Religion', box: 'Check Box 37' },
  'sleight-of-hand': { text: 'SleightofHand', box: 'Check Box 38' },
  stealth: { text: 'Stealth ', box: 'Check Box 39' },
  survival: { text: 'Survival', box: 'Check Box 40' },
};

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const SPELL_ROWS_2014: readonly number[][] = [
  [1014, ...range(1016, 1022)],
  [1015, ...range(1023, 1033)],
  [1046, ...range(1034, 1045)],
  [1048, 1047, ...range(1049, 1059)],
  [1061, 1060, ...range(1062, 1072)],
  [1074, 1073, ...range(1075, 1081)],
  [1083, 1082, ...range(1084, 1090)],
  [1092, 1091, ...range(1093, 1099)],
  [10101, 10100, ...range(10102, 10106)],
  [10108, 10107, 10109, ...range(101010, 101013)],
];

const PREPARED_BOXES_2014: readonly number[][] = [
  [],
  [251, 309, ...range(3010, 3019)],
  [313, 310, ...range(3020, 3030)],
  [315, 314, ...range(3031, 3041)],
  [317, 316, ...range(3042, 3052)],
  [319, 318, ...range(3053, 3059)],
  [321, 320, ...range(3060, 3066)],
  [323, 322, ...range(3067, 3073)],
  [325, 324, ...range(3074, 3078)],
  [327, 326, ...range(3079, 3083)],
];

const WEAPON_FIELDS_2014 = [
  ['Wpn Name', 'Wpn1 AtkBonus', 'Wpn1 Damage'],
  ['Wpn Name 2', 'Wpn2 AtkBonus ', 'Wpn2 Damage '],
  ['Wpn Name 3', 'Wpn3 AtkBonus  ', 'Wpn3 Damage '],
] as const;

function build2014Fields(
  character: Character,
  names: SheetNames,
  extras: SheetExtras,
): FieldMap {
  const labels = extras.labels ?? DEFAULT_LABELS;
  const attacks = extras.attacks ?? [];
  const fields: FieldMap = {
    CharacterName: character.name,
    'CharacterName 2': character.name,
    ClassLevel: [names.className, names.subclass, `${character.level}`]
      .filter(Boolean)
      .join(' '),
    Background: names.background,
    XP: String(character.xp),
    'Race ': names.species,
    ProfBonus: formatModifier(proficiencyBonus(character)),
    AC: String(armorClass(character)),
    Initiative: formatModifier(initiativeBonus(character)),
    Speed: labels.feet(character.speed.walk),
    HPMax: maxHpText(character.hp),
    HPCurrent: String(character.hp.current),
    HPTemp: String(character.hp.temp),
    HD: labels.dice(character.hitDice),
    HDTotal: String(character.level),
    Passive: String(passiveScore(character, 'perception')),
    ProficienciesLang: [
      character.armorProficiencies && `${labels.armor}: ${character.armorProficiencies}`,
      character.weaponProficiencies &&
        `${labels.weapons}: ${character.weaponProficiencies}`,
      character.toolProficiencies && `${labels.tools}: ${character.toolProficiencies}`,
      character.languages && `${labels.languages}: ${character.languages}`,
    ]
      .filter(Boolean)
      .join('\n'),
    Equipment: inventoryText(character),
    'Features and Traits': featureTexts(character.features),
    Backstory: character.notes,
    AttacksSpellcasting: [
      ...attacks
        .slice(WEAPON_FIELDS_2014.length)
        .map(
          (row) =>
            `${row.name} ${formatModifier(row.attack.toHit)}, ${attackDamage(row, labels)}`,
        ),
      formatNamedList(character.actions),
    ]
      .filter(Boolean)
      .join('\n'),
  };

  for (const key of ABILITY_KEYS) {
    fields[SCORE_FIELD_2014[key]] = String(abilityScore(character, key));
    fields[MOD_FIELD_2014[key]] = formatModifier(
      abilityModifier(abilityScore(character, key)),
    );
    fields[SAVE_FIELD_2014[key].text] = formatModifier(savingThrowBonus(character, key));
    fields[SAVE_FIELD_2014[key].box] = character.savingThrowProficiencies.includes(key);
  }

  for (const skill of SKILLS) {
    const mapping = SKILL_FIELD_2014[skill.id]!;
    fields[mapping.text] = formatModifier(skillBonus(character, skill));
    fields[mapping.box] = isProficientSkill(character, skill.id);
  }

  WEAPON_FIELDS_2014.forEach(([name, bonus, damage], i) => {
    const row = attacks[i];
    if (!row) return;
    fields[name] = row.name;
    fields[bonus] = formatModifier(row.attack.toHit);
    fields[damage] = attackDamage(row, labels);
  });

  for (const key of CURRENCY_KEYS)
    fields[key.toUpperCase()] = String(character.currency[key]);

  if (character.spellcastingAbility) {
    fields['Spellcasting Class 2'] = names.className;
    fields['SpellcastingAbility 2'] = labels.abilities[character.spellcastingAbility];
    fields['SpellSaveDC  2'] = String(spellSaveDc(character));
    fields['SpellAtkBonus 2'] = formatModifier(spellAttackBonus(character)!);
  }

  for (const [level, { max, used }] of slotTotals(character)) {
    fields[`SlotsTotal ${18 + level}`] = String(max);
    fields[`SlotsRemaining ${18 + level}`] = String(used);
  }

  const spells = listedSpells(character);
  SPELL_ROWS_2014.forEach((rows, level) =>
    spells
      .filter((spell) => spell.level === level)
      .slice(0, rows.length)
      .forEach((spell, i) => {
        fields[`Spells ${rows[i]}`] = spell.name;
        const box = PREPARED_BOXES_2014[level]![i];
        if (box) fields[`Check Box ${box}`] = spell.prepared;
      }),
  );

  return fields;
}

function buildFields(
  character: Character,
  edition: SheetEdition,
  names: SheetNames,
  extras: SheetExtras,
): FieldMap {
  return edition === '2024'
    ? build2024Fields(character, names, extras)
    : build2014Fields(character, names, extras);
}

const MIN_FONT_SIZE = 5;
const MAX_FONT_SIZE = 11;
const SHORT_VALUE = 4;
const SHORT_FONT_SIZE = 18;
const BLOCK_FONT_SIZE = 9;
const MIN_BLOCK_FONT_SIZE = 4;
const READABLE_FONT_SIZE = 6;
const LINE_SPACING = 1.2;
const FIELD_PADDING = 4;

function wrappedLines(value: string, width: number, font: PDFFont): number {
  return value.split('\n').reduce((total, line) => {
    let lines = 1;
    let used = 0;
    for (const word of line.split(' ')) {
      const size = font.widthOfTextAtSize(`${word} `, 1);
      if (used > 0 && used + size > width) {
        lines += 1;
        used = 0;
      }
      lines += Math.floor(size / width);
      used += size;
    }
    return total + lines;
  }, 0);
}

function blockFontSize(
  value: string,
  box: { width: number; height: number },
  font: PDFFont,
  smallest: number,
): number | null {
  const lineHeight = font.heightAtSize(1) * LINE_SPACING;
  for (let size = BLOCK_FONT_SIZE; size >= smallest; size -= 0.5)
    if (
      wrappedLines(value, (box.width - FIELD_PADDING * 2) / size, font) *
        size *
        lineHeight <=
      box.height - FIELD_PADDING
    )
      return size;
  return null;
}

function fitBlock(field: PDFTextField, versions: readonly string[], font: PDFFont): void {
  const box = field.acroField.getWidgets()[0]!.getRectangle();
  for (const smallest of [READABLE_FONT_SIZE, MIN_BLOCK_FONT_SIZE])
    for (const value of versions) {
      const size = blockFontSize(value, box, font, smallest);
      if (size === null) continue;
      field.setText(value);
      setFontSize(field, size);
      return;
    }
  field.setText(versions.at(-1)!);
  setFontSize(field, MIN_BLOCK_FONT_SIZE);
}

const templateFontSize = (field: PDFTextField): number =>
  Number(/([\d.]+) Tf/.exec(field.acroField.getDefaultAppearance() ?? '')?.[1] ?? 0);

function setFontSize(field: PDFTextField, size: number): void {
  field.acroField.setDefaultAppearance(`/Helv ${size.toFixed(2)} Tf 0 g`);
}

function fitText(field: PDFTextField, value: string, font: PDFFont): void {
  if (field.isMultiline()) {
    fitBlock(field, [value], font);
    return;
  }
  field.setText(value);
  const box = field.acroField.getWidgets()[0]!.getRectangle();
  const perPoint = font.widthOfTextAtSize(value, 1);
  const largest =
    templateFontSize(field) ||
    Math.min(
      value.length <= SHORT_VALUE ? SHORT_FONT_SIZE : MAX_FONT_SIZE,
      box.height * 0.75,
    );
  const width = box.width - FIELD_PADDING;
  const size = Math.min(largest, width / perPoint);
  setFontSize(field, Math.max(MIN_FONT_SIZE, size));
  if (size >= MIN_FONT_SIZE || value.includes('\n')) return;
  let length = value.length - 1;
  while (
    length > 4 &&
    font.widthOfTextAtSize(shorten(value, length), MIN_FONT_SIZE) > width
  )
    length -= 1;
  field.setText(shorten(value, length));
}

export async function fillCharacterSheetPdf(
  character: Character,
  edition: SheetEdition,
  names: SheetNames = defaultSheetNames(character),
  extras: SheetExtras = {},
): Promise<Blob> {
  const url = `${import.meta.env.BASE_URL}character-sheets/dnd${edition}.pdf`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load the ${edition} sheet template.`);
  const bytes = await response.arrayBuffer();
  const fontResponse = await fetch(
    `${import.meta.env.BASE_URL}fonts/fumble-sheet-sans.ttf`,
  );
  if (!fontResponse.ok) throw new Error('Could not load the character sheet font.');
  const fontBytes = await fontResponse.arrayBuffer();

  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: false });
  const form = doc.getForm();

  for (const [name, value] of Object.entries(
    buildFields(character, edition, names, extras),
  )) {
    try {
      if (typeof value === 'boolean') {
        const checkbox = form.getCheckBox(name);
        if (value) checkbox.check();
      } else if (Array.isArray(value)) {
        if (value[0]) fitBlock(form.getTextField(name), value, font);
      } else if (value) {
        fitText(form.getTextField(name), value, font);
      }
    } catch {
      // Missing optional PDF field
    }
  }

  for (const field of form.getFields())
    if (field instanceof PDFTextField && field.needsAppearancesUpdate())
      field.defaultUpdateAppearances(font);
  const filled = await doc.save({ updateFieldAppearances: false });
  const blobBytes = Uint8Array.from(filled);
  return new Blob([blobBytes.buffer], { type: 'application/pdf' });
}
