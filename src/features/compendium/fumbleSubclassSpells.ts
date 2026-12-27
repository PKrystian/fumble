import type { ClassFeature, ClassSubclass } from '@/data/compendium/types';
import { collectGrantedSpellSlugs } from '@/features/character/compendiumSync';
import { fumbleHomebrewItems } from '@/features/homebrew/fumbleContent';
import { type FumbleHomebrewItem } from '@/features/homebrew/fumbleIndex';
import type { Locale } from '@/i18n/locales';
import { classFilterLabel } from './classNames';
import { rememberSubclassLabel } from './subclassLabels';

export interface SubclassSpellTag {
  id: string;
  english: string;
  label: string;
}

const fumbleTags = new Map<Locale, Map<string, SubclassSpellTag[]>>();

function subclassList(item: FumbleHomebrewItem): ClassSubclass[] {
  return Array.isArray(item.subclasses) ? (item.subclasses as ClassSubclass[]) : [];
}

export function fumbleSubclassSpells(locale: Locale): Map<string, SubclassSpellTag[]> {
  const cached = fumbleTags.get(locale);
  if (cached) return cached;
  const tags = collectSubclassSpells(
    fumbleHomebrewItems('en'),
    fumbleHomebrewItems(locale),
    locale,
  );
  if (fumbleHomebrewItems('en').length) fumbleTags.set(locale, tags);
  return tags;
}

export function collectSubclassSpells(
  english: FumbleHomebrewItem[],
  localized: FumbleHomebrewItem[],
  locale: Locale,
): Map<string, SubclassSpellTag[]> {
  const tags = new Map<string, SubclassSpellTag[]>();
  const add = (id: string, features: unknown, english: string, label: string) => {
    if (!Array.isArray(features)) return;
    rememberSubclassLabel(locale, english, label);
    for (const slug of collectGrantedSpellSlugs(features as ClassFeature[], 20)) {
      const list = tags.get(slug) ?? [];
      if (!list.some((tag) => tag.english === english)) list.push({ id, english, label });
      tags.set(slug, list);
    }
  };
  english.forEach((item, index) => {
    if (item.category !== 'classes') return;
    const local = localized[index]!;
    if (item.isSubclass) {
      const className = typeof item.className === 'string' ? item.className : '';
      if (!className || !item.subclassName) return;
      add(
        item.id,
        item.features,
        `${className}: ${item.subclassName}`,
        `${classFilterLabel(className, locale)}: ${local.subclassName ?? item.subclassName}`,
      );
      return;
    }
    const localSubclasses = subclassList(local);
    subclassList(item).forEach((subclass, position) =>
      add(
        item.id,
        subclass.features,
        `${item.name}: ${subclass.name}`,
        `${local.name}: ${localSubclasses[position]?.name ?? subclass.name}`,
      ),
    );
  });
  return tags;
}
