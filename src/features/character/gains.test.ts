import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  ClassEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { loadCreatorData, type CreatorData } from '@/features/creator/data';
import { translate } from '@/i18n/translate';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { itemRow } from './compendiumRows';
import { findSubclass, syncClassFeatures } from './compendiumSync';
import {
  featSource,
  resolveGains,
  type GainContext,
  type GainPicks,
  type GainSource,
} from './gains';
import {
  armorClass,
  createCharacter,
  initiativeBonus,
  savingThrowBonus,
  type Character,
  type FeatureItem,
} from './model';
import { buildSyncPatch, syncSignature, trainedInventory } from './sync';
import {
  FEAT_EFFECTS,
  NATURAL_ARMOR,
  PROFICIENCY_LABELS,
  SUBCLASS_GAINS,
  subclassGains,
  type ProficiencyLabel,
} from './trainingRules';

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return category && { ...category, load: () => Promise.resolve(generatedItems(id)) };
    },
  };
});

let data: CreatorData;
beforeAll(async () => {
  data = await loadCreatorData('en');
});

const classes = generatedItems('classes') as ClassEntry[];
const cls = (id: string) => classes.find((entry) => entry.id === id)!;
const species = (id: string) =>
  (generatedItems('species') as SpeciesEntry[]).find((entry) => entry.id === id)!;
const item = (id: string) =>
  (generatedItems('items') as ItemEntry[]).find((entry) => entry.id === id)!;
const labels = Object.fromEntries(
  PROFICIENCY_LABELS.map((key) => [
    key,
    translate('en', `character.multiclass.proficiencies.${key}`),
  ]),
) as Record<ProficiencyLabel, string>;

function hero(patch: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Vex'),
    abilities: { str: 10, dex: 14, con: 16, int: 10, wis: 14, cha: 14 },
    ...patch,
  };
}

function sync(
  classId: string,
  subclass: string,
  level: number,
  patch: Partial<Character> = {},
  speciesId = 'human',
): Partial<Character> {
  const entry = cls(classId);
  return syncClassFeatures(
    hero({ className: classId, subclass, level, ...patch }),
    entry,
    findSubclass(entry, subclass),
    species(speciesId),
    undefined,
    { proficiencyLabels: labels },
  );
}

function context(patch: Partial<GainContext> = {}): GainContext {
  return {
    data,
    locale: 'en',
    skills: [],
    expertise: [],
    classSkills: null,
    saves: [],
    languages: 'Common',
    tools: '',
    options: [],
    feats: [],
    spells: [],
    maxSpellLevel: 3,
    visible: () => true,
    skillName: (id) => id,
    abilityName: (key) => key,
    variantName: (name) => name,
    proficiencies: 'Proficiencies',
    ...patch,
  };
}

function fill(source: GainSource, base: GainContext) {
  const picks: GainPicks = {};
  for (let round = 0; round < 30; round += 1) {
    const result = resolveGains([source], picks, base);
    const open = result.groups.find((group) => !picks[group.key]);
    if (!open) return { result, picks };
    picks[open.key] = (open.spells ?? open.options)
      .slice(0, open.max)
      .map((entry) => entry.id);
  }
  throw new Error(`endless choices: ${source.id}`);
}

describe('class, subclass, and species mechanics', () => {
  it('knows every subclass, feat, tool, and species in the tables', () => {
    const subclasses = new Set(
      classes.flatMap((entry) =>
        entry.subclasses.map((subclass) => `${subclass.name}|${subclass.source}`),
      ),
    );
    expect(Object.keys(SUBCLASS_GAINS).filter((key) => !subclasses.has(key))).toEqual([]);
    expect(Object.keys(FEAT_EFFECTS).filter((id) => !data.feats.has(id))).toEqual([]);
    expect(Object.keys(NATURAL_ARMOR).filter((id) => !species(id))).toEqual([]);
  });

  it('adds fixed proficiencies of a subclass and lets its weapons use them', () => {
    expect(sync('artificer', 'Armorer|EFA', 3)).toMatchObject({
      armorProficiencies: expect.stringContaining('Heavy'),
      toolProficiencies: expect.stringContaining("Smith's Tools"),
    });
    const valor = sync('bard', 'College of Valor|XPHB', 3);
    expect(valor.armorProficiencies).toBe('Light, Medium, Shield');
    expect(valor.weaponProficiencies).toBe('Simple, Martial');
    expect(sync('bard', 'College of Valor|XPHB', 2).weaponProficiencies).toBe(
      'Simple, Martial',
    );
    expect(sync('rogue', 'Scout|XGE', 9)).toMatchObject({
      skillProficiencies: ['nature', 'survival'],
      speed: expect.objectContaining({ walk: 40 }),
    });

    const items = new Map(
      ['rapier', 'greatsword', 'longbow'].map((id) => [id, item(id)]),
    );
    const inventory = [...items.values()].map((entry) => itemRow(entry));
    const trained = (proficiencies: string) =>
      trainedInventory(inventory, items, proficiencies)?.map(
        (row) => row.weapon!.proficient,
      );
    expect(trained(labels.bladesinger)).toEqual([true, false, false]);
    expect(trained(`Simple, ${labels.rangedMartial}`)).toEqual([false, false, true]);
    expect(trained('Simple')).toBeUndefined();
    expect(
      trainedInventory([{ ...inventory[0]!, itemId: 'none' }], items, 'Martial'),
    ).toBe(null);
  });

  it('counts class speed only in the right armor', () => {
    const plate = { ...itemRow(item('plate-armor')), equipped: true };
    const shield = { ...itemRow(item('shield')), equipped: true };
    expect(sync('barbarian', '', 5).speed!.walk).toBe(40);
    expect(sync('barbarian-phb', '', 5, { inventory: [shield] }).speed!.walk).toBe(40);
    expect(sync('barbarian', '', 5, { inventory: [plate] }).speed!.walk).toBe(30);
    expect(
      [2, 6, 10, 14, 18].map((level) => sync('monk', '', level).speed!.walk),
    ).toEqual([40, 45, 50, 55, 60]);
    expect(sync('monk', '', 6, { inventory: [shield] }).speed!.walk).toBe(30);
    expect(sync('ranger', '', 6).speed).toEqual({
      walk: 40,
      swim: 40,
      climb: 40,
      fly: 0,
    });
    const speedy: FeatureItem = {
      id: 's',
      name: 'Speedy',
      source: 'Fighter 4',
      notes: '',
      featId: 'speedy',
    };
    expect(sync('fighter', '', 4, { features: [speedy] }).speed!.walk).toBe(40);
  });

  it('counts saving throws from classes, subclasses, and feats', () => {
    expect(sync('monk', '', 13).savingThrowProficiencies).toEqual(['str', 'dex']);
    expect(sync('monk', '', 14).savingThrowProficiencies).toHaveLength(6);
    expect(sync('monk-phb', '', 14).savingThrowProficiencies).toHaveLength(6);
    expect(sync('rogue', '', 15).savingThrowProficiencies).toEqual([
      'dex',
      'int',
      'wis',
      'cha',
    ]);
    expect(sync('rogue-phb', '', 15).savingThrowProficiencies).toEqual([
      'dex',
      'int',
      'wis',
    ]);
    expect(sync('ranger', 'Gloom Stalker|XPHB', 7).savingThrowProficiencies).toContain(
      'wis',
    );
    const paladin = hero({ level: 6, ...sync('paladin', '', 6) });
    expect(savingThrowBonus(paladin, 'str')).toBe(2);
    expect(
      savingThrowBonus(
        { ...paladin, abilities: { ...paladin.abilities, cha: 8 } },
        'str',
      ),
    ).toBe(1);
  });

  it('reads 2014 unarmored defense and natural armor', () => {
    const ac = (classId: string, speciesId = 'human', patch: Partial<Character> = {}) =>
      armorClass(hero({ ...sync(classId, '', 3, patch, speciesId), ...patch }));
    const shield = { ...itemRow(item('shield')), equipped: true };
    const leather = { ...itemRow(item('leather-armor')), equipped: true };
    const plate = { ...itemRow(item('plate-armor')), equipped: true };
    expect(ac('barbarian-phb')).toBe(15);
    expect(ac('barbarian-phb', 'human', { inventory: [shield] })).toBe(17);
    expect(ac('monk-phb')).toBe(14);
    expect(sync('monk-phb', '', 1).unarmoredDefense).toMatchObject({
      allowShield: false,
    });
    expect(ac('fighter', 'tortle')).toBe(17);
    expect(ac('fighter', 'tortle', { inventory: [leather, shield] })).toBe(19);
    expect(ac('fighter', 'lizardfolk', { inventory: [plate] })).toBe(18);
    expect(ac('fighter', 'loxodon')).toBe(15);
    expect(ac('barbarian', 'autognome')).toBe(15);
    expect(ac('fighter', 'warforged')).toBe(13);
    const draconic = sync('sorcerer', 'Draconic Sorcery|XPHB', 3);
    expect(draconic.unarmoredDefense).toMatchObject({ base: 10, allowShield: true });
    expect(
      sync('sorcerer-phb', 'Draconic Bloodline|PHB', 1).unarmoredDefense,
    ).toMatchObject({ base: 13, abilities: ['dex'] });
  });

  it('adds initiative bonuses from subclasses and species', () => {
    const initiative = (
      classId: string,
      subclass: string,
      level: number,
      race = 'human',
    ) => {
      const character = hero({ className: classId, subclass, level });
      return initiativeBonus({
        ...character,
        ...sync(classId, subclass, level, {}, race),
      });
    };
    expect(initiative('rogue', 'Swashbuckler|XGE', 3)).toBe(4);
    expect(initiative('ranger', 'Gloom Stalker|XPHB', 3)).toBe(4);
    expect(initiative('wizard', 'War Magic|XGE', 3)).toBe(2);
    expect(initiative('fighter', '', 5, 'harengon')).toBe(5);
    expect(initiative('fighter', '', 5)).toBe(2);
  });

  it('uses the speed and traits of a lineage together with its parent', () => {
    const speed = (race: string) => sync('fighter', '', 1, {}, race).speed;
    expect(speed('elf-wood')).toMatchObject({ walk: 35 });
    expect(speed('elf-sea')).toMatchObject({ walk: 30, swim: 30 });
    expect(speed('tiefling-variant-winged')).toMatchObject({ walk: 30, fly: 30 });
    expect(speed('dwarf-duergar')).toMatchObject({ walk: 25 });
    expect(JSON.stringify(species('elf-wood').entries)).toContain('Fey Ancestry');
    const notes = sync('fighter', '', 1, {}, 'elf-wood').features!.at(-1)!.notes;
    expect(notes).toContain('Trance');
  });

  it('adds spells that a subclass names in its traits', () => {
    const spells = generatedItems('spells') as SpellEntry[];
    const known = (classId: string, subclass: string, level: number) => {
      const entry = cls(classId);
      return syncClassFeatures(
        hero({ className: classId, subclass, level }),
        entry,
        findSubclass(entry, subclass),
        undefined,
        undefined,
        { spellIndex: new Map(spells.map((spell) => [spell.id, spell])) },
      ).spells!.map((spell) => spell.name);
    };
    expect(known('druid', 'Circle of Spores|TCE', 3)).toContain('Chill Touch');
    expect(known('rogue', 'Arcane Trickster|XPHB', 3)).toEqual(['Mage Hand']);
    expect(known('druid', 'Circle of the Moon|PHB', 13)).not.toContain('Alter Self');
    expect(known('druid', 'Circle of the Moon|PHB', 14)).toContain('Alter Self');
  });

  it('keeps hit dice usable for classes without a hit die', () => {
    expect(sync('expert-sidekick', '', 5, { hitDice: '1d8' }).hitDice).toBe('5d8');
    expect(sync('expert-sidekick', '', 5, { hitDice: '-' }).hitDice).toBe('');
  });

  it('drops the empty subclass row once a subclass is chosen', () => {
    const names = (subclass: string) =>
      sync('bard', subclass, 3).features!.map((feature) => feature.name);
    expect(names('')).toContain('Bard Subclass');
    expect(names('College of Lore|XPHB')).not.toContain('Bard Subclass');
  });
});

describe('sheet refresh', () => {
  const computed = {
    speed: { walk: 40, swim: 0, climb: 0, fly: 0 },
    toolProficiencies: 'x',
  };
  const old = JSON.stringify(['monk', '', 2, 'human', '']);
  const monk = (patch: Partial<Character> = {}) =>
    hero({ className: 'monk', level: 2, species: 'human', syncSignature: old, ...patch });

  it('updates older sheets only where the value was not changed by hand', () => {
    const baseline = { speed: createCharacter('x').speed, toolProficiencies: 'y' };
    expect(buildSyncPatch(monk(), computed, false, [baseline])).toEqual({
      speed: computed.speed,
      syncSignature: syncSignature(monk()),
    });
    expect(
      buildSyncPatch(monk({ manualFields: ['speed'] }), computed, false, [baseline]),
    ).not.toHaveProperty('speed');
  });

  it('corrects the old lineage speed of a sheet from the previous version', () => {
    const previous = syncSignature(monk()).replace('[2,', '[');
    const baseline = { speed: { walk: 30, swim: 0, climb: 0, fly: 0 } };
    const sheet = (walk: number) =>
      monk({ speed: { ...baseline.speed, walk }, syncSignature: previous });
    expect(buildSyncPatch(sheet(30), computed, false, [baseline])).toMatchObject({
      speed: computed.speed,
    });
    expect(buildSyncPatch(sheet(45), computed, false, [baseline])).not.toHaveProperty(
      'speed',
    );
  });

  it('refreshes proficiencies when armor or a granting feat changes', () => {
    const settled = monk({ syncSignature: syncSignature(monk()) });
    expect(buildSyncPatch(settled, computed)).toEqual({});
    const armored = {
      ...settled,
      inventory: [{ ...itemRow(item('plate-armor')), equipped: true }],
    };
    expect(buildSyncPatch(armored, computed)).toMatchObject(computed);
    const trained = {
      ...settled,
      features: [
        { id: 'a', name: 'Rage', source: '', notes: '', auto: true },
        { id: 'b', name: 'Note', source: '', notes: '' },
        {
          id: 'c',
          name: 'Resilient',
          source: '',
          notes: '',
          grants: { saves: ['dex' as const] },
        },
      ],
    };
    expect(buildSyncPatch(trained, computed)).toMatchObject(computed);
    const legacy = monk({ syncSignature: 'legacy' });
    const adopted = { ...legacy, ...buildSyncPatch(legacy, computed) };
    expect(
      buildSyncPatch({ ...adopted, inventory: armored.inventory }, computed),
    ).toEqual({});
  });
});

describe('choices from subclasses and feats', () => {
  it('can finish the choices of every subclass and every feat', () => {
    for (const entry of classes)
      for (const subclass of entry.subclasses) {
        const steps = subclassGains(subclass);
        if (!steps.length) continue;
        const { result } = fill(
          { id: 'subclass', title: subclass.name, steps, level: 20, synced: true },
          context({ classSkills: data.builder.classes[entry.id]?.skills?.from ?? null }),
        );
        expect(result.complete, subclass.name).toBe(true);
      }
    for (const [id, gains] of Object.entries(data.builder.gains!)) {
      const source = featSource(gains, id, id, 20, 'wis')!;
      const { result } = fill(source, context());
      expect(result.complete, id).toBe(true);
      expect(
        result.features.length +
          result.skills.length +
          result.languages.length +
          result.spells.length,
        id,
      ).toBeGreaterThan(0);
    }
  });

  it('offers the same choices of every feat in Polish and in English', async () => {
    vi.stubGlobal('fetch', (url: string) =>
      Promise.resolve(new Response(readFileSync(join(process.cwd(), url), 'utf8'))),
    );
    const polish = await loadCreatorData('pl');
    vi.unstubAllGlobals();
    const offered = (from: CreatorData, locale: 'en' | 'pl', id: string) => {
      const source = featSource(from.builder.gains![id]!, 'source', id, 20, 'wis');
      if (!source) return [];
      return resolveGains([source], {}, context({ data: from, locale })).groups.map(
        (group) => [
          group.key,
          group.max,
          (group.spells ?? group.options).map((entry) => entry.id).sort(),
        ],
      );
    };
    const different = Object.keys(data.builder.gains!).filter(
      (id) =>
        JSON.stringify(offered(data, 'en', id)) !==
        JSON.stringify(offered(polish, 'pl', id)),
    );
    expect(different).toEqual([]);
  });

  it('asks for skills with expertise, languages, and spells of a list', () => {
    const steps = subclassGains({ name: 'Knowledge Domain', source: 'PHB' });
    const { result } = fill({ id: 'k', title: 'Knowledge', steps, level: 1 }, context());
    expect(result.skills).toHaveLength(2);
    expect(result.expertise).toEqual(result.skills);
    expect(result.languages).toHaveLength(2);

    const nature = resolveGains(
      [
        {
          id: 'n',
          title: 'Nature',
          steps: subclassGains({ name: 'Nature Domain', source: 'PHB' }),
          level: 1,
        },
      ],
      {},
      context({ skills: ['nature'] }),
    );
    expect(nature.complete).toBe(false);
    expect(nature.groups.map((group) => [group.kind, group.max])).toEqual([
      ['skill', 1],
      ['cantrip', 1],
    ]);
    expect(nature.groups[0]!.options.map((entry) => entry.id)).toEqual([
      'skill:animal-handling',
      'skill:survival',
    ]);
  });

  it('offers a replacement when the fixed proficiency is already known', () => {
    const groups = (name: string, source: string, patch: Partial<GainContext>, at = 20) =>
      resolveGains(
        [
          {
            id: 's',
            title: name,
            steps: subclassGains({ name, source }),
            level: at,
            synced: true,
          },
        ],
        { 's:0:save': ['cha'] },
        context(patch),
      );
    expect(groups('Artillerist', 'EFA', {}).groups).toEqual([]);
    expect(
      groups('Artillerist', 'EFA', { tools: "Woodcarver's Tools" }).groups,
    ).toHaveLength(1);
    expect(groups('Gloom Stalker', 'XPHB', {}).features).toEqual([]);
    const taken = groups('Gloom Stalker', 'XPHB', { saves: ['wis'] });
    expect(taken.features[0]).toMatchObject({ grants: { saves: ['cha'] }, notes: 'cha' });
    expect(
      groups('Purple Dragon Knight (Banneret)', 'SCAG', { skills: ['persuasion'] }),
    ).toMatchObject({ expertise: ['persuasion'], groups: [{ kind: 'skill' }] });
    expect(
      groups('Drakewarden', 'FTD', { languages: 'Common, Draconic' }).groups,
    ).toHaveLength(1);
  });

  it('limits runes and disciplines by level and kensei weapons by their properties', () => {
    const rune = (level: number) =>
      resolveGains(
        [
          {
            id: 'r',
            title: 'Rune Knight',
            steps: subclassGains({ name: 'Rune Knight', source: 'TCE' }).slice(0, 1),
            level,
          },
        ],
        {},
        context(),
      ).groups[0]!.options.length;
    expect(rune(3)).toBeLessThan(rune(7));
    const kensei = resolveGains(
      [
        {
          id: 'k',
          title: 'Kensei',
          steps: subclassGains({ name: 'Way of the Kensei', source: 'XGE' }).slice(0, 1),
          level: 3,
        },
      ],
      {},
      context(),
    ).groups.map((group) => group.options.map((entry) => entry.id));
    expect(kensei[0]).toContain('weapon:longsword');
    expect(kensei[0]).not.toContain('weapon:greatsword');
    expect(kensei[1]).toContain('weapon:longbow');
    expect(kensei[1]).not.toContain('weapon:heavy-crossbow');
  });

  it('shows feat versions with readable names and later gains of a feat', () => {
    const gains = data.builder.gains!;
    const versions = (id: string) =>
      resolveGains([featSource(gains[id], id, id, 4, 'wis')!], {}, context())
        .groups.find((group) => group.kind === 'variant')!
        .options.map((entry) => entry.name);
    expect(versions('magic-initiate-phb')).toContain('Bard');
    expect(versions('strixhaven-initiate')).toContain('Lorehold: Light, Sacred Flame');
    expect(versions('divinely-favored')).toEqual(['Evil', 'Good', 'Neutral']);
    expect(versions('cold-caster')).toEqual(['Ray of Frost', 'Wizard']);
    expect(featSource(undefined, 'x', 'x', 4, undefined)).toBeNull();
    expect(featSource(gains.resilient, 'x', 'x', 4, undefined)).toBeNull();
    expect(featSource(gains['ritual-caster'], 'x', 'x', 5, undefined, 4)!.steps).toEqual([
      { at: 5, spellChoices: [{ count: 1, levels: [1], ritual: true }] },
    ]);
  });
});
