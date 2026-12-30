import type { SpellPlace, StatBlockSection } from './types';

type SectionField =
  'actions' | 'bonusActions' | 'reactions' | 'legendaryActions' | 'mythicActions';

const FIELDS: Record<SpellPlace, SectionField> = {
  action: 'actions',
  bonus: 'bonusActions',
  reaction: 'reactions',
  legendary: 'legendaryActions',
  mythic: 'mythicActions',
};

type SpellHost = Partial<Record<SectionField | 'spellcasting', StatBlockSection[]>>;

export function placeSpellcasting<T extends SpellHost>(monster: T): T {
  const sections = Array.isArray(monster.spellcasting) ? monster.spellcasting : [];
  if (!sections.some((section) => section?.displayAs && FIELDS[section.displayAs]))
    return monster;
  const placed: SpellHost = { spellcasting: [] };
  for (const section of sections) {
    const field = (section.displayAs && FIELDS[section.displayAs]) || 'spellcasting';
    placed[field] = [
      ...(placed[field] ?? (field === 'spellcasting' ? [] : (monster[field] ?? []))),
      section,
    ];
  }
  return { ...monster, ...placed };
}
