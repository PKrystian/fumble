import { loadLocalizedItems } from '@/data/compendium/overlay';
import type {
  CompendiumEntryBase,
  ItemEntry,
  MonsterEntry,
  StatBlockSection,
} from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import { type AttackDraft, attackDefaults } from './model';

const NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const NUMBER_WORDS = Object.keys(NUMBERS).join('|');

function sectionText(section: StatBlockSection): string {
  return section.entries.filter((entry) => typeof entry === 'string').join(' ');
}

export function plainName(name: string): string {
  return name
    .replace(/\{@recharge[^}]*\}/g, '')
    .replace(/\{@\w+ ([^|}]*)[^}]*\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function damageTags(segment: string): string {
  return [...segment.matchAll(/\{@damage ([^}]+)\}/g)]
    .map((match) => match[1]!.replace(/\s*([+-])\s*/g, ' $1 ').trim())
    .join(' + ');
}

function firstSentence(text: string): string {
  return text.split(/\.(?:\s|$)/)[0]!;
}

export function parseAction(text: string): Partial<AttackDraft> | null {
  const hit = /\{@hit (-?\d+)\}/.exec(text);
  const onHit = text.indexOf('{@h}');
  if (hit && onHit >= 0) {
    const damage = damageTags(firstSentence(text.slice(onHit + 4)).split(/,? or /)[0]!);
    return damage ? { kind: 'attack', bonus: Number(hit[1]), damage } : null;
  }
  const save = /\{@actSave \w+\} \{@dc (\d+)\}/.exec(text);
  const failure = text.indexOf('{@actSaveFail}');
  if (save && failure >= 0) {
    const [fail, success = ''] = text.slice(failure).split('{@actSaveSuccess}');
    const damage = damageTags(firstSentence(fail!));
    return damage
      ? { kind: 'save', dc: Number(save[1]), damage, half: /half|połow/i.test(success) }
      : null;
  }
  const legacy = /\{@dc (\d+)\}[^.]*saving throw[^.]*/i.exec(text);
  if (legacy) {
    const damage = damageTags(legacy[0]);
    return damage
      ? {
          kind: 'save',
          dc: Number(legacy[1]),
          damage,
          half: /half|połow/i.test(legacy[0]),
        }
      : null;
  }
  return null;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function multiattackCount(text: string, name: string): number {
  const base = escape(name.toLowerCase().replace(/s$/, ''));
  const match = new RegExp(
    `\\b(${NUMBER_WORDS}) (?:attacks? with its |with its )?${base}s?\\b`,
  ).exec(text);
  return match ? NUMBERS[match[1]!]! : 1;
}

export function monsterAttacks(
  local: MonsterEntry,
  english?: MonsterEntry,
): AttackDraft[] {
  const source = english ?? local;
  const sections = [...source.actions, ...source.bonusActions];
  const names = [...local.actions, ...local.bonusActions].map((section) =>
    plainName(section.name),
  );
  const multi = source.actions.find((section) => /multiattack/i.test(section.name));
  const multiText = multi ? sectionText(multi).toLowerCase() : '';
  const attacks = sections.flatMap((section, index) => {
    const parsed = parseAction(sectionText(section));
    if (!parsed) return [];
    const name = plainName(section.name);
    return [
      {
        ...attackDefaults(parsed.kind),
        ...parsed,
        name: names[index] ?? name,
        count: multiattackCount(multiText, name),
      },
    ];
  });
  const generic = new RegExp(
    `makes (${NUMBER_WORDS}) (?:melee |ranged |weapon )?attacks\\b`,
  ).exec(multiText);
  const first = attacks.find((attack) => attack.kind === 'attack');
  if (generic && first && attacks.every((attack) => attack.count === 1))
    first.count = NUMBERS[generic[1]!]!;
  return attacks;
}

export interface Weapon extends CompendiumEntryBase {
  dice: string;
}

export function weaponList(english: ItemEntry[], localized: ItemEntry[]): Weapon[] {
  const names = new Map(localized.map((item) => [item.id, item.name]));
  return english.flatMap((item) => {
    const dice = /^\d+(?:d\d+)?/.exec(item.damage)?.[0];
    if (!item.weaponCategory || item.rarity || !dice) return [];
    return [
      {
        id: item.id,
        name: names.get(item.id) ?? item.name,
        source: item.source,
        srd: item.srd,
        ...(item.hidden ? { hidden: true } : {}),
        ...(item.otherVersions ? { otherVersions: item.otherVersions } : {}),
        dice,
      },
    ];
  });
}

export const loadWeapons = cachedLoader(async (locale) => {
  const items = getCategory('items')!.load as () => Promise<ItemEntry[]>;
  const [english, localized] = await Promise.all([
    items(),
    loadLocalizedItems('items', items, locale),
  ]);
  return weaponList(english, localized as ItemEntry[]);
});

export function weaponAttack(
  weapon: Weapon,
  ability: number,
  proficiency: number,
  magic: number,
): AttackDraft {
  const modifier = ability + magic;
  return {
    ...attackDefaults('attack'),
    name: magic ? `+${magic} ${weapon.name}` : weapon.name,
    bonus: ability + proficiency + magic,
    damage: modifier
      ? `${weapon.dice} ${modifier > 0 ? '+' : '-'} ${Math.abs(modifier)}`
      : weapon.dice,
  };
}
