import { describe, expect, it, vi } from 'vitest';
import { loadCreatorData } from '@/features/creator/data';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { optionSource, resolveGains, type GainContext } from './gains';
import { createCharacter } from './model';
import {
  castsAtWill,
  optionGains,
  OPTION_SPELL_LIMITS,
  TOME,
  withoutOption,
} from './optionGains';

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id, load: async () => generatedItems(id) }),
}));

const data = await loadCreatorData('en');
const LESSONS = 'lessons-of-the-first-ones';

const context: GainContext = {
  data,
  locale: 'en',
  skills: [],
  expertise: [],
  classSkills: null,
  saves: [],
  languages: '',
  tools: '',
  options: [],
  feats: ['alert'],
  spells: [],
  maxSpellLevel: 1,
  visible: (id) => id !== 'lucky',
  skillName: (id) => id,
  abilityName: (key) => key,
  variantName: (name) => name,
  proficiencies: 'Proficiencies',
};
const resolve = (id: string, picks: Record<string, string[]> = {}) =>
  resolveGains(optionSource({ id, name: 'Option' }, 'o', 3), picks, context);

describe('gains of class options', () => {
  it('knows the spell of every option that casts one', () => {
    const spells = new Set(
      (generatedItems('spells') as { id: string }[]).map((spell) => spell.id),
    );
    const ids = (generatedItems('optionalfeatures') as { id: string }[]).map(
      (entry) => entry.id,
    );
    const unknown = ids.flatMap((id) =>
      optionGains(id).flatMap((step) =>
        (step.spells ?? []).filter((spell) => !spells.has(spell)),
      ),
    );
    expect(unknown).toEqual([]);
    expect(Object.keys(OPTION_SPELL_LIMITS).filter((id) => !ids.includes(id))).toEqual(
      [],
    );
    expect(optionSource({ id: 'devils-sight', name: "Devil's Sight" }, 'o', 3)).toEqual(
      [],
    );
  });

  it('adds the spell of an invocation', () => {
    expect(resolve('armor-of-shadows')).toMatchObject({
      complete: true,
      groups: [],
      spells: [{ spellId: 'mage-armor', extra: true, source: 'Option' }],
    });
  });

  it('asks for the cantrips and rituals of Pact of the Tome', () => {
    const { groups, complete } = resolve(TOME);
    expect(complete).toBe(false);
    expect(groups.map((group) => [group.max, group.spells!.length > 0])).toEqual([
      [3, true],
      [2, true],
    ]);
    expect(groups[0]!.spells!.every((spell) => spell.level === 0)).toBe(true);
    expect(groups[1]!.spells!.every((spell) => spell.level === 1 && spell.ritual)).toBe(
      true,
    );
  });

  it('gives an origin feat with its own choices', () => {
    const [feats] = resolve(LESSONS).groups;
    const ids = feats!.options.map((option) => option.id);
    expect(feats).toMatchObject({ kind: 'feat', max: 1 });
    expect(ids).toContain('skilled');
    expect(ids).toContain('magic-initiate');
    expect(ids).not.toContain('alert');
    expect(ids).not.toContain('lucky');

    const skilled = resolve(LESSONS, { [feats!.key]: ['skilled'] });
    expect(skilled.features).toMatchObject([{ featId: 'skilled', source: 'Option' }]);
    expect(skilled.groups[1]).toMatchObject({ kind: 'training', max: 3 });
    const initiate = resolve(LESSONS, { [feats!.key]: ['magic-initiate'] });
    expect(initiate.groups.length).toBeGreaterThan(1);
    const tough = resolve(LESSONS, { [feats!.key]: ['tough'] });
    expect(tough).toMatchObject({ complete: true, features: [{ featId: 'tough' }] });
    expect(tough.groups).toHaveLength(1);
  });

  it('casts the spell of an option without slots', () => {
    const feature = {
      id: 'f',
      name: 'Armor of Shadows',
      notes: '',
      source: 'Warlock 1',
      optionalFeatureId: 'armor-of-shadows',
    };
    const character = { ...createCharacter('Vex'), features: [feature] };
    expect(castsAtWill(character, { spellId: 'mage-armor' })).toBe(true);
    expect(castsAtWill(character, { spellId: 'shield' })).toBe(false);
    expect(castsAtWill(createCharacter('Ash'), { spellId: 'mage-armor' })).toBe(false);
  });

  it('removes an option with everything it gave', () => {
    const feature = {
      id: 'f',
      name: 'Lessons of the First Ones',
      notes: '',
      source: 'Warlock 2',
      optionalFeatureId: LESSONS,
    };
    const row = { id: 's', name: 'Light', level: 0, prepared: true };
    const left = withoutOption(
      {
        ...createCharacter('Vex'),
        features: [
          feature,
          { id: 't', name: 'Tough', notes: '', source: feature.name },
          { id: 'a', name: 'Auto', notes: '', source: feature.name, auto: true },
          { id: 'o', name: 'Other', notes: '', source: 'Warlock 2' },
        ],
        spells: [
          { ...row, extra: true, source: feature.name },
          { ...row, id: 'own', source: feature.name },
          { ...row, id: 'class', source: 'Warlock' },
        ],
      },
      feature,
    );
    expect(left.features.map((item) => item.name)).toEqual(['Auto', 'Other']);
    expect(left.spells.map((item) => item.id)).toEqual(['own', 'class']);
  });
});
