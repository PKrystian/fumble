import {
  armorClass,
  effectiveMaxHp,
  type InventoryItem,
} from '@/features/character/model';
import type { CreatorData } from '@/features/creator/data';
import { buildCharacter } from '@/features/creator/model';
import { resolve } from '@/features/creator/resolve';
import { premadeDraft, type Premade } from './premades';

export interface PremadeSheet {
  armorClass: number;
  hitPoints: number;
  items: Array<Pick<InventoryItem, 'name' | 'quantity'>>;
  gold: number;
  feat: { id: string; name: string } | null;
}

export function premadeSheet(data: CreatorData, item: Premade): PremadeSheet | null {
  const draft = premadeDraft(item, item.name);
  const resolved = resolve(data, draft);
  const { clsPair, speciesPair, featPairs } = resolved;
  if (!clsPair || !speciesPair) return null;
  const character = buildCharacter(draft, {
    ...resolved,
    items: data.items,
    spellNames: new Map(data.spells.map((spell) => [spell.id, spell])),
    languageNames: data.languages,
    originFeatName: '',
    originFeatNotes: '',
    names: { cls: clsPair.local.name, species: speciesPair.local.name },
    labels: {
      lineage: '',
      lineageNames: {},
      size: '',
      sizes: { S: '', M: '' },
    },
  });
  return {
    armorClass: armorClass(character),
    hitPoints: effectiveMaxHp(character.hp),
    items: character.inventory,
    gold: character.currency.gp,
    feat: featPairs.background
      ? { id: featPairs.background.id, name: featPairs.background.local.name }
      : null,
  };
}
