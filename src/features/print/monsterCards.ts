import { placeSpellcasting } from '@/data/compendium/spellPlaces';
import type { Entry } from '@/data/compendium/entry';
import type { MonsterEntry, StatBlockSection } from '@/data/compendium/types';
import { splitList } from './spellCards';

export const PROPERTY_FIELDS = [
  ['saves', 'savingThrows'],
  ['skills', 'skills'],
  ['vulnerabilities', 'vulnerabilities'],
  ['resistances', 'resistances'],
  ['immunities', 'immunities'],
  ['conditionImmunities', 'conditionImmunities'],
  ['senses', 'senses'],
  ['languages', 'languages'],
  ['gear', 'gear'],
] as const;

export type PropertyField = (typeof PROPERTY_FIELDS)[number][0];
export type PropertyLabel = (typeof PROPERTY_FIELDS)[number][1];
export type HeadingKey =
  | 'actions'
  | 'bonusActions'
  | 'reactions'
  | 'legendaryActions'
  | 'mythicActions'
  | 'lairActions';

export type MonsterBlock =
  | { kind: 'property'; field: PropertyField; label: PropertyLabel; value: string }
  | { kind: 'heading'; title: HeadingKey }
  | { kind: 'section'; name: string; text: string }
  | { kind: 'entry'; entry: Entry };

const entryBlocks = (entries: Entry[]): MonsterBlock[] =>
  entries.flatMap(splitList).map((entry) => ({ kind: 'entry', entry }));

function sectionBlocks(section: StatBlockSection): MonsterBlock[] {
  const [first, ...rest] = section.entries;
  const inline = typeof first === 'string';
  const head: MonsterBlock[] =
    section.name || inline
      ? [{ kind: 'section', name: section.name, text: inline ? first : '' }]
      : [];
  return [...head, ...entryBlocks(inline ? rest : section.entries)];
}

function group(
  title: HeadingKey,
  sections: StatBlockSection[],
  intro = '',
): MonsterBlock[] {
  if (sections.length === 0) return [];
  return [
    { kind: 'heading', title },
    ...(intro ? entryBlocks([intro]) : []),
    ...sections.flatMap(sectionBlocks),
  ];
}

export function monsterBlocks(source: MonsterEntry): MonsterBlock[] {
  const monster = placeSpellcasting(source);
  return [
    ...PROPERTY_FIELDS.flatMap(([field, label]): MonsterBlock[] => {
      const value = monster[field];
      return value ? [{ kind: 'property', field, label, value }] : [];
    }),
    ...monster.traits.flatMap(sectionBlocks),
    ...monster.spellcasting.flatMap(sectionBlocks),
    ...group('actions', monster.actions, monster.actionIntro),
    ...group('bonusActions', monster.bonusActions),
    ...group('reactions', monster.reactions, monster.reactionIntro),
    ...group('legendaryActions', monster.legendaryActions, monster.legendaryIntro),
    ...group('mythicActions', monster.mythicActions ?? [], monster.mythicIntro),
    ...(monster.lairActions.length
      ? [
          { kind: 'heading', title: 'lairActions' } as const,
          ...entryBlocks(monster.lairActions),
        ]
      : []),
  ];
}

export function sortMonsters(
  monsters: MonsterEntry[],
  collator: Intl.Collator,
): MonsterEntry[] {
  const value = (cr: string) => {
    const [top, bottom] = cr.split('/').map(Number);
    const number = bottom ? top! / bottom : top!;
    return Number.isFinite(number) ? number : Infinity;
  };
  return [...monsters].sort(
    (a, b) => value(a.cr) - value(b.cr) || collator.compare(a.name, b.name),
  );
}
