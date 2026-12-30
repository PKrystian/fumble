import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import type { Locale } from '@/i18n/locales';
import {
  abilityScore,
  ABILITY_KEYS,
  SKILLS,
  armorClass,
  effectiveMaxHp,
  classLevel,
  initiativeBonus,
  passiveScore,
  proficiencyBonus,
  savingThrowBonus,
  skillBonus,
  spellAttackBonus,
  spellSaveDc,
  type AbilityKey,
  type Character,
} from '@/features/character/model';
import { crRow } from '@/features/monsters/cr';
import {
  ABILITIES,
  draftInitiative,
  draftProficiency,
  hitPoints,
  signed,
  type MonsterDraft,
} from '@/features/monsters/model';
import { diceFormula, modifier, roll20Id } from './common';
import { sheetFeatures, type CharacterContext } from './foundry';
import { OWN_VALUES, ownSheetValues } from './ownValues';

const ABILITY_NAMES: Readonly<Record<AbilityKey, string>> = {
  str: 'strength',
  dex: 'dexterity',
  con: 'constitution',
  int: 'intelligence',
  wis: 'wisdom',
  cha: 'charisma',
};

export interface Roll20Attribute {
  name: string;
  current: string;
  max: string;
  id: string;
}

class Attributes {
  readonly list: Roll20Attribute[] = [];

  set(name: string, current: string | number, max: string | number = ''): void {
    this.list.push({ name, current: String(current), max: String(max), id: roll20Id() });
  }

  row(section: string, fields: Record<string, string | number>): void {
    const id = roll20Id();
    for (const [field, value] of Object.entries(fields)) {
      this.set(`repeating_${section}_${id}_${field}`, value);
    }
  }
}

function subclassName(value: string): string {
  return value.replace(/\|.*$/, '').trim();
}

function skillName(id: string): string {
  return id.replace(/-/g, '_');
}

function wrap(name: string, attributes: Attributes, bio: string) {
  return {
    schema_version: 2,
    type: 'character',
    character: {
      name,
      avatar: '',
      bio,
      gmnotes: '',
      defaulttoken: '',
      tags: '[]',
      controlledby: '',
      inplayerjournals: '',
      attribs: attributes.list,
      abilities: [],
    },
  };
}

function html(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\n', '<br>');
}

export function characterToRoll20(character: Character, context: CharacterContext) {
  const attributes = new Attributes();
  const name = character.name.trim() || 'Character';
  const pb = proficiencyBonus(character);
  const classes = [
    {
      className: character.className,
      subclass: character.subclass,
      level: classLevel(character),
    },
    ...character.multiclass,
  ].filter((entry) => entry.className.trim());
  const [main, ...others] = classes;
  attributes.set('character_name', name);
  attributes.set('class', main ? context.names.className(main.className) : '');
  attributes.set('subclass', main ? subclassName(main.subclass) : '');
  attributes.set('base_level', main?.level ?? character.level);
  attributes.set('level', character.level);
  attributes.set('experience', character.xp);
  others.forEach((entry, index) => {
    const slot = index + 1;
    attributes.set(`multiclass${slot}_flag`, 1);
    attributes.set(
      `multiclass${slot}`,
      context.names.className(entry.className).toLowerCase(),
    );
    attributes.set(`multiclass${slot}_subclass`, subclassName(entry.subclass));
    attributes.set(`multiclass${slot}_lvl`, entry.level);
  });
  attributes.set('race', context.names.species);
  attributes.set('background', context.names.background);
  attributes.set('pb', pb);
  for (const key of ABILITY_KEYS) {
    const ability = ABILITY_NAMES[key];
    const score = abilityScore(character, key);
    attributes.set(`${ability}_base`, score);
    attributes.set(ability, score);
    attributes.set(`${ability}_mod`, modifier(score));
    const proficient = character.savingThrowProficiencies.includes(key);
    attributes.set(`${ability}_save_prof`, proficient ? '(@{pb})' : 0);
    attributes.set(`${ability}_save_bonus`, savingThrowBonus(character, key));
  }
  for (const skill of SKILLS) {
    const key = skillName(skill.id);
    const expert = character.skillExpertise.includes(skill.id);
    const proficient = expert || character.skillProficiencies.includes(skill.id);
    attributes.set(`${key}_prof`, proficient ? `(@{pb}*@{${key}_type})` : 0);
    attributes.set(`${key}_type`, expert ? 2 : 1);
    attributes.set(`${key}_bonus`, skillBonus(character, skill));
  }
  attributes.set('passive_wisdom', passiveScore(character, 'perception'));
  attributes.set('initiative_bonus', initiativeBonus(character));
  attributes.set('ac', armorClass(character));
  attributes.set('hp', character.hp.current, effectiveMaxHp(character.hp));
  attributes.set('hp_temp', character.hp.temp || '');
  attributes.set(OWN_VALUES, JSON.stringify(ownSheetValues(character)));
  attributes.set('speed', character.speed.walk);
  attributes.set('inspiration', character.inspiration ? 'on' : 0);
  attributes.set('exhaustion_level', character.exhaustion);
  for (const mark of [1, 2, 3]) {
    attributes.set(
      `deathsave_succ${mark}`,
      character.deathSaves.successes >= mark ? 'on' : 0,
    );
    attributes.set(
      `deathsave_fail${mark}`,
      character.deathSaves.failures >= mark ? 'on' : 0,
    );
  }
  for (const coin of ['cp', 'sp', 'ep', 'gp', 'pp'] as const) {
    attributes.set(coin, character.currency[coin]);
  }
  if (character.spellcastingAbility) {
    attributes.set(
      'spellcasting_ability',
      `@{${ABILITY_NAMES[character.spellcastingAbility]}_mod}+`,
    );
    attributes.set('spell_save_dc', String(spellSaveDc(character)));
    attributes.set('spell_attack_bonus', String(spellAttackBonus(character)));
  }
  const proficiencies = [
    character.languages && { type: 'LANGUAGE', name: character.languages },
    character.weaponProficiencies && {
      type: 'WEAPON',
      name: character.weaponProficiencies,
    },
    character.armorProficiencies && { type: 'ARMOR', name: character.armorProficiencies },
    character.toolProficiencies && { type: 'TOOL', name: character.toolProficiencies },
  ].filter((entry): entry is { type: string; name: string } => Boolean(entry));
  for (const entry of proficiencies) {
    attributes.row('proficiencies', { prof_type: entry.type, name: entry.name });
  }
  for (const feature of sheetFeatures(character)) {
    attributes.row('traits', {
      name: feature.name,
      description: feature.notes,
      source: 'Other',
      source_type: feature.source,
    });
  }
  for (const spell of character.spells) {
    const section = spell.level === 0 ? 'spell-cantrip' : `spell-${spell.level}`;
    const info = spell.spellId ? context.spells.get(spell.spellId) : undefined;
    attributes.row(section, {
      spellname: spell.name,
      spelllevel: spell.level === 0 ? 'cantrip' : spell.level,
      spellschool: (info?.school ?? '').toLowerCase(),
      spellprepared: spell.prepared ? '1' : '0',
      spelldescription: info?.description ?? '',
    });
  }
  for (const entry of character.inventory) {
    attributes.row('inventory', {
      itemname: entry.name,
      itemcount: entry.quantity,
      equipped: entry.equipped === false ? '0' : '1',
      itemcontent: entry.notes,
      ...(entry.armorType ? { itemmodifiers: `AC: ${entry.baseAc ?? 0}` } : {}),
    });
  }
  return wrap(name, attributes, html(character.notes));
}

function npcType(draft: MonsterDraft, locale: Locale): string {
  const size = localizeCompendiumValue(draft.size, locale, 'size') ?? draft.size;
  const kind = [size, draft.creatureType.trim()].filter(Boolean).join(' ');
  return [kind, draft.alignment.trim()].filter(Boolean).join(', ');
}

export function monsterToRoll20(draft: MonsterDraft, locale: Locale = 'en') {
  const attributes = new Attributes();
  const name = draft.name.trim() || 'Monster';
  const hp = hitPoints(draft);
  const row = crRow(draft.cr);
  const pb = draftProficiency(draft);
  attributes.set('npc', 1);
  attributes.set('npc_options-flag', 0);
  attributes.set('npc_name', name);
  attributes.set('npc_type', npcType(draft, locale));
  attributes.set('npc_ac', draft.ac);
  attributes.set('npc_actype', draft.acNote.trim());
  attributes.set('hp', hp.average, hp.average);
  attributes.set('npc_hpformula', diceFormula(hp.formula));
  attributes.set('npc_speed', draft.speed.trim());
  attributes.set('npc_challenge', draft.cr);
  attributes.set('npc_xp', row.xp);
  attributes.set('initiative_bonus', draftInitiative(draft));
  attributes.set('npc_pb', pb);
  attributes.set('pb', pb);
  attributes.set('npc_senses', draft.senses.trim());
  attributes.set('npc_languages', draft.languages.trim());
  attributes.set('npc_vulnerabilities', draft.vulnerabilities.trim());
  attributes.set('npc_resistances', draft.resistances.trim());
  attributes.set('npc_immunities', draft.immunities.trim());
  attributes.set('npc_condition_immunities', draft.conditionImmunities.trim());
  for (const key of ABILITIES) {
    const ability = ABILITY_NAMES[key];
    const score = draft.abilities[key];
    attributes.set(ability, score);
    attributes.set(`${ability}_base`, score);
    attributes.set(`${ability}_mod`, modifier(score));
  }
  if (draft.saves.length > 0) {
    attributes.set('npc_saving_flag', 1);
    for (const key of draft.saves) {
      attributes.set(`npc_${key}_save`, signed(modifier(draft.abilities[key]) + pb));
    }
  }
  if (draft.skills.trim()) {
    attributes.set('npc_skills_flag', 1);
    attributes.set('npc_skills', draft.skills.trim());
  }
  for (const section of draft.sections.traits) {
    attributes.row('npctrait', { name: section.name, description: section.text });
  }
  for (const section of draft.sections.actions) {
    attributes.row('npcaction', { name: section.name, description: section.text });
  }
  for (const section of draft.sections.bonusActions) {
    attributes.row('npcbonusaction', { name: section.name, description: section.text });
  }
  if (draft.sections.bonusActions.length > 0) attributes.set('npcbonusactionsflag', 1);
  for (const section of draft.sections.reactions) {
    attributes.row('npcreaction', { name: section.name, description: section.text });
  }
  if (draft.sections.reactions.length > 0) attributes.set('npcreactionsflag', 1);
  if (draft.sections.legendaryActions.length > 0) {
    attributes.set('npc_legendary_actions', draft.legendaryUses);
    for (const section of draft.sections.legendaryActions) {
      attributes.row('npcaction-l', { name: section.name, description: section.text });
    }
  }
  const mythic = draft.sections.mythicActions ?? [];
  if (mythic.length > 0) {
    attributes.set('npc_mythic_actions', 1);
    for (const section of mythic) {
      attributes.row('npcaction-m', { name: section.name, description: section.text });
    }
  }
  return wrap(name, attributes, '');
}
