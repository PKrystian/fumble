import { loadLocalizedItems } from '@/data/compendium/overlay';
import type {
  CompendiumEntryBase,
  ItemEntry,
  MonsterEntry,
  StatBlockSection,
} from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import { damageAverage } from './math';
import { type AttackDraft, attackDefaults, parseDamage } from './model';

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

function nestedText(entry: unknown): string {
  if (typeof entry === 'string') return entry;
  if (Array.isArray(entry)) return entry.map(nestedText).join(' ');
  if (typeof entry !== 'object' || entry === null) return '';
  const { entries, entry: single, items } = entry as Record<string, unknown>;
  return [entries, single, items].map(nestedText).join(' ').trim();
}

export function plainName(name: string): string {
  return name
    .replace(/\{@recharge[^}]*\}/g, '')
    .replace(/\{@\w+ ([^|}]*)[^}]*\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const CONDITIONAL_DAMAGE = /,? (?:plus|and) [^,]*\bif\b.*/i;

function damageTags(segment: string): string {
  return [...segment.replace(CONDITIONAL_DAMAGE, '').matchAll(/\{@damage ([^}]+)\}/g)]
    .map((match) => match[1]!.replace(/\s*([+-])\s*/g, ' $1 ').trim())
    .join(' + ');
}

function firstSentence(text: string): string {
  return text.split(/\.(?:\s|$)/)[0]!;
}

const SAVE_START = /\{@dc (\d+)\}[^.]*saving throw/i;
const SAVE_REACH = 4;

function olderSave(text: string): Partial<AttackDraft> | null {
  const save = SAVE_START.exec(text);
  if (!save) return null;
  const sentences = text
    .slice(save.index)
    .split(/\.(?:\s|$)/)
    .slice(0, SAVE_REACH);
  const index = sentences.findIndex(
    (sentence, position) =>
      damageTags(sentence) &&
      (position === 0 || /\b(?:fail\w*|takes?|taking|deals?)\b/i.test(sentence)),
  );
  if (index < 0) return null;
  return {
    kind: 'save',
    dc: Number(save[1]),
    damage: damageTags(sentences[index]!),
    half: /half as much|half (?:the )?damage|połow/i.test(
      sentences.slice(index).join('. '),
    ),
  };
}

export function parseAction(text: string): Partial<AttackDraft> | null {
  const hit = /\{@hit ([+-]?\d+)\}/.exec(text);
  const onHit = text.search(/\{@h(?:om)?\}/);
  if (hit && onHit >= 0) {
    const damage = damageTags(
      firstSentence(text.slice(text.indexOf('}', onHit) + 1)).split(/,? or /)[0]!,
    );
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
  return olderSave(text);
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const OWNER = '(?:its|his|her|their|the) ';
const REPEATS: Record<string, number> = { once: 1, twice: 2, thrice: 3 };
const REPEAT_WORDS = `once|twice|thrice|(?:${NUMBER_WORDS}) times`;

function repeatCount(word: string): number {
  return REPEATS[word] ?? NUMBERS[word.split(' ')[0]!]!;
}

interface Mention {
  start: number;
  end: number;
  count: number | null;
}

function mentionOf(text: string, name: string): Mention | null {
  const base = escape(
    name
      .toLowerCase()
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/s$/, ''),
  );
  if (!base) return null;
  const words = `${base}(?:e?s)?\\b`;
  const patterns: [RegExp, (word: string) => number | null][] = [
    [
      new RegExp(
        `\\b(${NUMBER_WORDS}) (?:attacks? with (?:${OWNER})?|with (?:${OWNER})?)?${words}`,
      ),
      (word) => NUMBERS[word]!,
    ],
    [new RegExp(`\\b(${REPEAT_WORDS}) with (?:${OWNER})?${words}`), repeatCount],
    [new RegExp(`\\b${words} (${REPEAT_WORDS})\\b`), repeatCount],
    [new RegExp(`\\b${words}`), () => null],
  ];
  for (const [pattern, count] of patterns) {
    const match = pattern.exec(text);
    if (match)
      return {
        start: match.index,
        end: match.index + match[0].length,
        count: count(match[1] ?? ''),
      };
  }
  return null;
}

function findMention(text: string, name: string): Mention | null {
  return (
    mentionOf(text, name) ??
    mentionOf(text, / of /.test(name) ? name.split(' of ')[0]! : '')
  );
}

export function multiattackCount(text: string, name: string): number {
  return findMention(text, name)?.count ?? 1;
}

function attackValue({ damage, count }: AttackDraft): number {
  const parsed = parseDamage(damage);
  return parsed ? damageAverage(parsed, 'none').total * count : 0;
}

function strongest(attacks: AttackDraft[]): AttackDraft[] {
  return attacks.length
    ? [attacks.reduce((top, item) => (attackValue(item) > attackValue(top) ? item : top))]
    : [];
}

const total = (attacks: AttackDraft[]) =>
  attacks.reduce((sum, attack) => sum + attackValue(attack), 0);

const bestRoutine = (routines: AttackDraft[][]) =>
  routines.reduce((top, routine) => (total(routine) > total(top) ? routine : top));

const MIXED = /\b(?:(?:any|a) combination|one of each)\b/;

const ALTERNATIVE =
  /^\s*(?:or\b|alternatively|(?:in|while in|as) [^,]*(?:form|shape|guise)\b)/;

function sentenceRoutine(sentence: string, attacks: AttackDraft[], names: string[]) {
  const mentions = attacks
    .flatMap((attack, index) => {
      const mention = findMention(sentence, names[index]!);
      return mention ? [{ ...mention, attack }] : [];
    })
    .sort((a, b) => a.start - b.start);
  if (mentions.length > 1 && MIXED.test(sentence)) {
    const from = Math.max(0, sentence.search(/\battacks?,? using\b/));
    const fixed = mentions.filter(({ start }) => start < from);
    const choice = mentions.filter(({ start }) => start >= from);
    const shared = attackTotal(sentence);
    return [
      ...fixed.map(({ attack, count }) => ({ ...attack, count: count ?? 1 })),
      ...strongest(
        choice.map(({ attack, count }) => ({ ...attack, count: count ?? shared })),
      ),
    ];
  }
  if (mentions.length && /only one of which/.test(sentence)) {
    const single = mentions[0]!.attack;
    const others = attacks
      .filter((attack) => attack.name !== single.name)
      .map((attack) => ({ ...attack, count: attackTotal(sentence) - 1 }));
    return [{ ...single, count: 1 }, ...strongest(others.filter(({ count }) => count))];
  }
  const routines: AttackDraft[][] = [[]];
  mentions.forEach((mention, index) => {
    const before = mentions[index - 1];
    const link = before ? sentence.slice(before.end, mention.start) : '';
    const either = /\bor\b/.test(
      sentence.slice(before?.end ?? mention.start, mention.end),
    );
    const routine = routines.at(-1)!;
    if (either && mention.count === null) {
      const rival = routine.pop()!;
      routine.push(...strongest([rival, { ...mention.attack, count: rival.count }]));
    } else if (either && !/,/.test(link.replace(/,? or\b.*/, ''))) {
      routines.push([{ ...mention.attack, count: mention.count! }]);
    } else {
      const shared = !before && /\bor\b/.test(sentence.slice(0, mention.start));
      const count = mention.count ?? (shared ? attackTotal(sentence) : 1);
      routine.push({ ...mention.attack, count });
    }
  });
  return bestRoutine(routines);
}

function attackTotal(text: string): number {
  const match = new RegExp(
    `\\b(?:makes|attacks) (${NUMBER_WORDS}|twice|thrice)\\b(?: (?:[\\w'-]+ ){0,3}attacks\\b| times\\b)?`,
  ).exec(text);
  return match ? (REPEATS[match[1]!] ?? NUMBERS[match[1]!]!) : 1;
}

function turnAttacks(multiText: string, attacks: AttackDraft[], names: string[]) {
  if (!multiText) return strongest(attacks);
  const routines: AttackDraft[][] = [[]];
  for (const sentence of multiText.split(/\.(?:\s|$)/)) {
    if (/\b(?:replac|substitut|instead|if )/.test(sentence)) continue;
    const routine = sentenceRoutine(sentence, attacks, names);
    if (ALTERNATIVE.test(sentence)) routines.push(routine);
    else
      for (const attack of routine)
        if (!routines[0]!.some((item) => item.name === attack.name))
          routines[0]!.push(attack);
  }
  const used = bestRoutine(routines);
  return used.length
    ? used
    : strongest(attacks).map((attack) => ({ ...attack, count: attackTotal(multiText) }));
}

interface ParsedSection {
  draft: AttackDraft;
  name: string;
  limited: boolean;
}

export function monsterAttacks(
  local: MonsterEntry,
  english?: MonsterEntry,
): AttackDraft[] {
  const source = english ?? local;
  const read = (sections: StatBlockSection[], shown: StatBlockSection[]) =>
    sections.flatMap((section, index): ParsedSection[] => {
      const parsed =
        parseAction(sectionText(section)) ?? parseAction(nestedText(section.entries));
      if (!parsed?.damage || !parseDamage(parsed.damage)) return [];
      const name = plainName(section.name);
      return [
        {
          draft: {
            ...attackDefaults(parsed.kind),
            ...parsed,
            name: shown[index] ? plainName(shown[index].name) : name,
          },
          name,
          limited: /\{@recharge|\/ ?(?:day|rest|turn)/i.test(section.name),
        },
      ];
    });
  const actions = read(source.actions, local.actions);
  const multi = source.actions.find((section) => /multiattack/i.test(section.name));
  const multiText = multi ? plainName(sectionText(multi)).toLowerCase() : '';
  const regular = actions.filter(
    ({ limited, name }) => !limited || findMention(multiText, name),
  );
  const turn = turnAttacks(
    multiText,
    regular.map(({ draft }) => draft),
    regular.map(({ name }) => name),
  );
  return [
    ...turn,
    ...actions.filter((item) => !regular.includes(item)).map(({ draft }) => draft),
    ...strongest(read(source.bonusActions, local.bonusActions).map(({ draft }) => draft)),
  ];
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
