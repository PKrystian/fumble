import type { Entry } from '@/data/compendium/entry';
import type { ClassEntry, FeatEntry, SpellEntry } from '@/data/compendium/types';
import { sourceEdition } from '@/data/compendium/sources';
import { slugifySpell } from '@/features/character/compendiumSync';
import type { FeatureGrants } from '@/features/character/model';

export const ORDER_IDS = ['protector', 'thaumaturge', 'magician', 'warden'] as const;
export type OrderId = (typeof ORDER_IDS)[number];

export const ORDER_NAMES: Readonly<Record<OrderId, string>> = {
  protector: 'Protector',
  thaumaturge: 'Thaumaturge',
  magician: 'Magician',
  warden: 'Warden',
};

const CLASS_ORDERS: Readonly<Record<string, readonly OrderId[]>> = {
  Cleric: ['protector', 'thaumaturge'],
  Druid: ['magician', 'warden'],
};

export const ORDER_GRANTS: Readonly<Record<OrderId, FeatureGrants>> = {
  protector: { armor: ['heavy'], weapons: ['martial'] },
  thaumaturge: {
    cantrips: 1,
    skillAbility: { ability: 'wis', skills: ['arcana', 'religion'] },
  },
  magician: {
    cantrips: 1,
    skillAbility: { ability: 'wis', skills: ['arcana', 'nature'] },
  },
  warden: { armor: ['medium'], weapons: ['martial'] },
};

function englishName(entry: { name: string; englishName?: string }): string {
  return entry.englishName ?? entry.name;
}

export function classOrders(cls: ClassEntry | undefined): readonly OrderId[] {
  if (!cls || sourceEdition(cls.source) !== '2024') return [];
  return CLASS_ORDERS[englishName(cls)] ?? [];
}

export function orderTitle(orders: readonly OrderId[]): 'divine' | 'primal' {
  return orders.includes('protector') ? 'divine' : 'primal';
}

export function orderCantrips(order: string | undefined): number {
  return (ORDER_IDS as readonly string[]).includes(order ?? '')
    ? (ORDER_GRANTS[order as OrderId].cantrips ?? 0)
    : 0;
}

export const FEAT_SLOTS = ['background', 'origin', 'extra', 'style', 'tome'] as const;
export type FeatSlot = (typeof FEAT_SLOTS)[number];

export const ANY_LIST = '*';

export interface FeatSpellChoice {
  lists: readonly string[];
  cantrips: number;
  spells: number;
  ritual?: boolean;
}

export interface FeatSpellPick {
  list: string;
  cantrips: string[];
  spells: string[];
}

export const FEAT_SPELL_CHOICES: Readonly<Record<string, FeatSpellChoice>> = {
  'magic-initiate': { lists: ['Cleric', 'Druid', 'Wizard'], cantrips: 2, spells: 1 },
  'aberrant-dragonmark': { lists: ['Sorcerer'], cantrips: 1, spells: 1 },
  'druidic-warrior': { lists: ['Druid'], cantrips: 2, spells: 0 },
  'blessed-warrior': { lists: ['Cleric'], cantrips: 2, spells: 0 },
  'pact-of-the-tome': { lists: [ANY_LIST], cantrips: 3, spells: 2, ritual: true },
};

export function featChoice(featId: string | null | undefined): FeatSpellChoice | null {
  return (featId && FEAT_SPELL_CHOICES[featId]) || null;
}

export function fixedList(choice: FeatSpellChoice, label = ''): string | null {
  if (choice.lists.length === 1) return choice.lists[0]!;
  const detail = /\(([^)]+)\)\s*$/.exec(label)?.[1]?.trim().toLowerCase();
  return choice.lists.find((list) => list.toLowerCase() === detail) ?? null;
}

export function emptyPick(list = ''): FeatSpellPick {
  return { list, cantrips: [], spells: [] };
}

export function pickComplete(
  choice: FeatSpellChoice,
  pick: FeatSpellPick | undefined,
): boolean {
  return Boolean(
    pick &&
    choice.lists.includes(pick.list) &&
    pick.cantrips.length === choice.cantrips &&
    pick.spells.length === choice.spells,
  );
}

export function onClassList(spell: SpellEntry, list: string): boolean {
  const classes = spell._englishClasses ?? spell.classes ?? [];
  return list === ANY_LIST ? classes.length > 0 : classes.includes(list);
}

export function featSpellOptions(
  spells: readonly SpellEntry[],
  list: string,
  level: 0 | 1,
  ritual = false,
): SpellEntry[] {
  return spells.filter(
    (spell) =>
      spell.level === level &&
      onClassList(spell, list) &&
      (!ritual || Boolean(spell.ritual)),
  );
}

const SPELL_TAG = /\{@spell ([^}|]+)/g;
const GRANT = /\b(you know|you learn|always have)\b/i;
const CHOICE = /\bof your choice\b|\bchoose a level\b/i;
const LEVEL_GATE = /\bcharacter level (\d+)/i;

function plainStrings(entries: Entry[] | undefined, out: string[]): string[] {
  for (const entry of entries ?? []) {
    if (typeof entry === 'string') out.push(entry);
    else if (entry && typeof entry === 'object' && entry.type !== 'table')
      plainStrings((entry as { entries?: Entry[] }).entries, out);
  }
  return out;
}

export function fixedFeatSpellSlugs(
  feat: FeatEntry | undefined,
  level: number,
): string[] {
  if (!feat || FEAT_SPELL_CHOICES[feat.id]) return [];
  const slugs: string[] = [];
  for (const text of plainStrings(feat.entries, []))
    for (const sentence of text.split(/(?<=\.)\s+/)) {
      if (CHOICE.test(sentence) || !GRANT.test(sentence)) continue;
      const gate = Number(LEVEL_GATE.exec(sentence)?.[1] ?? 1);
      if (gate > level) continue;
      for (const match of sentence.matchAll(SPELL_TAG))
        slugs.push(slugifySpell(match[1]!));
    }
  return [...new Set(slugs)];
}
