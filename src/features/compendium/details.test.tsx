import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import * as normalize from '@/data/transform/normalize';
import { useHomebrewStore } from '@/features/homebrew/store';
import {
  ActionDetail,
  BackgroundDetail,
  BoonDetail,
  CharOptionDetail,
  ClassDetail,
  ConditionDetail,
  CultBoonDetail,
  DeckDetail,
  DeityDetail,
  FacilityDetail,
  FeatDetail,
  HazardDetail,
  ItemDetail,
  LanguageDetail,
  MasteryDetail,
  MonsterDetail,
  ObjectDetail,
  OptionalFeatureDetail,
  RecipeDetail,
  RuleDetail,
  SenseDetail,
  SkillDetail,
  SourceDataDetail,
  SpeciesDetail,
  SpellDetail,
  TableDetail,
  VehicleDetail,
} from './details';

const base = {
  name: 'Test Entry',
  source: 'XPHB',
  entries: ['A useful description.'],
};

const show = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

describe('compendium detail renderers', () => {
  afterEach(() => {
    cleanup();
    useHomebrewStore.setState({ entries: [] });
  });

  it('names feats by category and lists every base item once', () => {
    const feat = (category: string) =>
      show(
        <FeatDetail feat={{ ...normalize.normalizeFeat(base), category } as never} />,
      ).container.querySelector('article')!;
    expect(feat('Feat')).toHaveTextContent(/Feat/);
    expect(feat('Feat')).not.toHaveTextContent('Feat feat');
    expect(feat('Origin')).toHaveTextContent('Origin feat');
    cleanup();
    const baseItems = [
      { name: 'Dagger', source: 'PHB' },
      { name: 'Dagger', source: 'XPHB' },
      { name: 'Dagger', source: 'PHB' },
      { name: 'Yklwa', source: 'ToA' },
    ];
    show(
      <ItemDetail
        item={normalize.normalizeItem({
          ...base,
          variant: { inherits: { namePrefix: '+3 ' }, baseItems },
        })}
      />,
    );
    const list = screen
      .getByRole('heading', { name: 'Base items' })
      .parentElement!.querySelectorAll('li');
    expect([...list].map((item) => item.textContent)).toEqual(['Dagger', 'Yklwa']);
  });

  it('shows how mounts, ships, and firearms work', () => {
    const item = (extra: object) =>
      show(<ItemDetail item={{ ...normalize.normalizeItem(base), ...extra } as never} />)
        .container;
    const camel = item({ mount: { speed: 50, capacity: 450 }, shots: 6 });
    expect(camel).toHaveTextContent('50 ft.');
    expect(camel).toHaveTextContent('450 lb');
    const rows = (ship: object) => {
      cleanup();
      return item({ ship }).textContent;
    };
    const airship = rows({
      ac: 13,
      hp: 300,
      threshold: 10,
      speed: 8,
      crew: 10,
      crewMax: 15,
      passengers: 20,
      cargo: 1,
    });
    for (const text of ['8 mph', '10 to 15', '300', '20'])
      expect(airship).toContain(text);
    expect(rows({ crew: 3 })).toContain('3');
    expect(rows({ speed: 2 })).toContain('2 mph');
  });

  it('shows heights, typical alignments, weights, and rarities', () => {
    const { container } = show(
      <>
        <SpeciesDetail
          species={{ ...normalize.normalizeSpecies(base), sizeText: 'Medium (5-7 feet)' }}
        />
        <MonsterDetail
          monster={normalize.normalizeMonster({
            ...base,
            alignment: ['N', 'E'],
            alignmentPrefix: 'typically ',
          } as never)}
        />
        <VehicleDetail
          vehicle={normalize.normalizeVehicle({ ...base, weight: 500 } as never)}
        />
        <BoonDetail boon={normalize.normalizeBoon({ ...base, rarity: 'rare' })} />
      </>,
    );
    for (const text of ['Medium (5-7 feet)', 'typically Neutral Evil', '500 lb.', 'Rare'])
      expect(container).toHaveTextContent(text);
  });

  it('shows the other new fields of the source', () => {
    const { container } = show(
      <>
        <BackgroundDetail
          background={normalize.normalizeBackground({
            ...base,
            prerequisite: [{ campaign: ['Eberron'] }],
          } as never)}
        />
        <HazardDetail
          hazard={normalize.normalizeHazard(
            { ...base, rating: [{ tier: 1, threat: 'deadly' }] },
            'Trap',
          )}
        />
        <VehicleDetail
          vehicle={normalize.normalizeVehicle({
            ...base,
            trait: [{ name: 'Billowing Smoke', entries: ['Text'] }],
          } as never)}
        />
      </>,
    );
    expect(container).toHaveTextContent('Eberron campaign');
    expect(container).toHaveTextContent('Deadly (levels 1-4)');
    expect(container).toHaveTextContent('Billowing Smoke');
  });

  it('renders every standard normalized entry type', () => {
    const nodes = [
      <SpellDetail
        spell={normalize.normalizeSpell({ ...base, level: 1, school: 'A' })}
      />,
      <SpeciesDetail species={normalize.normalizeSpecies(base)} />,
      <FeatDetail feat={normalize.normalizeFeat(base)} />,
      <BackgroundDetail background={normalize.normalizeBackground(base)} />,
      <RuleDetail rule={normalize.normalizeRule(base)} />,
      <ActionDetail action={normalize.normalizeAction(base)} />,
      <OptionalFeatureDetail feature={normalize.normalizeOptionalFeature(base)} />,
      <DeityDetail deity={normalize.normalizeDeity(base)} />,
      <HazardDetail hazard={normalize.normalizeHazard(base, 'Hazard')} />,
      <BoonDetail boon={normalize.normalizeBoon(base)} />,
      <ItemDetail item={normalize.normalizeItem(base)} />,
      <MonsterDetail monster={normalize.normalizeMonster(base)} />,
      <ConditionDetail condition={normalize.normalizeCondition(base, 'condition')} />,
      <SkillDetail skill={normalize.normalizeSkill(base)} />,
      <SenseDetail sense={normalize.normalizeSense(base)} />,
      <LanguageDetail language={normalize.normalizeLanguage(base)} />,
      <CultBoonDetail cultBoon={normalize.normalizeCultBoon(base, 'Cult')} />,
      <FacilityDetail facility={normalize.normalizeFacility(base)} />,
      <RecipeDetail recipe={normalize.normalizeRecipe(base)} />,
      <ObjectDetail object={normalize.normalizeObject(base)} />,
      <VehicleDetail vehicle={normalize.normalizeVehicle(base)} />,
      <MasteryDetail mastery={normalize.normalizeMastery(base)} />,
      <CharOptionDetail option={normalize.normalizeCharOption(base)} />,
      <TableDetail table={normalize.normalizeTable(base)} />,
      <DeckDetail deck={normalize.normalizeDeck(base)} />,
      <SourceDataDetail
        entry={{
          id: 'source-entry',
          name: 'Test Entry',
          source: 'TEST',
          srd: false,
          collection: 'test',
          data: { name: 'Test Entry', source: 'TEST', entries: ['Source text.'] },
          entries: ['Source text.'],
        }}
      />,
    ];

    for (const node of nodes) {
      const view = show(node);
      expect(screen.getByRole('heading', { name: 'Test Entry' })).toBeVisible();
      view.unmount();
    }
  });

  it('renders sparse detail metadata without optional values', () => {
    const sparse = { ...base, entries: [] };
    const nodes = [
      <SpellDetail
        spell={
          {
            ...sparse,
            level: 1,
            school: 'A',
            castingTime: undefined,
            range: undefined,
            components: undefined,
            duration: undefined,
            ritual: false,
            classes: [],
            subclasses: [],
          } as never
        }
      />,
      <SpeciesDetail
        species={
          {
            ...sparse,
            size: undefined,
            speed: undefined,
            creatureType: undefined,
            parentRace: undefined,
          } as never
        }
      />,
      <FeatDetail
        feat={{ ...sparse, category: undefined, prerequisite: undefined } as never}
      />,
      <BackgroundDetail
        background={
          {
            ...sparse,
            abilityScores: undefined,
            skills: undefined,
            tools: undefined,
            feat: 'Alert',
          } as never
        }
      />,
      <RuleDetail rule={{ ...sparse, ruleType: undefined } as never} />,
      <ActionDetail action={{ ...sparse, time: undefined } as never} />,
      <OptionalFeatureDetail
        feature={
          { ...sparse, featureType: undefined, prerequisite: 'General feat' } as never
        }
      />,
      <DeityDetail
        deity={
          {
            ...sparse,
            pantheon: undefined,
            alignment: undefined,
            domains: undefined,
            symbol: undefined,
          } as never
        }
      />,
      <HazardDetail hazard={{ ...sparse, hazardType: undefined } as never} />,
      <BoonDetail boon={{ ...sparse, boonType: undefined } as never} />,
      <ItemDetail
        item={
          {
            ...sparse,
            type: undefined,
            rarity: undefined,
            attunement: undefined,
            weight: undefined,
            value: undefined,
            damage: undefined,
            ac: undefined,
            properties: undefined,
          } as never
        }
      />,
      <MonsterDetail
        monster={
          {
            ...sparse,
            size: undefined,
            creatureType: undefined,
            alignment: undefined,
            ac: undefined,
            initiative: undefined,
            hp: '',
            speed: undefined,
            str: 10,
            dex: 10,
            con: 10,
            int: 10,
            wis: 10,
            cha: 10,
            saves: undefined,
            skills: undefined,
            vulnerabilities: undefined,
            resistances: undefined,
            immunities: undefined,
            conditionImmunities: undefined,
            senses: undefined,
            languages: undefined,
            cr: '',
            crDisplay: '',
            habitat: undefined,
            treasure: undefined,
            traits: [],
            spellcasting: [],
            actions: [],
            bonusActions: [],
            reactions: [],
            legendaryActions: [],
            legendaryIntro: undefined,
            lairActions: [],
            regionalEffects: [],
          } as never
        }
      />,
      <ConditionDetail condition={{ ...sparse, kind: undefined } as never} />,
      <SkillDetail skill={{ ...sparse, ability: undefined } as never} />,
      <SenseDetail sense={sparse as never} />,
      <LanguageDetail
        language={
          {
            ...sparse,
            languageType: undefined,
            script: undefined,
            typicalSpeakers: undefined,
          } as never
        }
      />,
      <CultBoonDetail
        cultBoon={{ ...sparse, category: undefined, kind: undefined } as never}
      />,
      <FacilityDetail
        facility={
          {
            ...sparse,
            facilityType: undefined,
            level: undefined,
            prerequisite: undefined,
            space: undefined,
            orders: undefined,
          } as never
        }
      />,
      <RecipeDetail
        recipe={
          {
            ...sparse,
            recipeType: undefined,
            serves: undefined,
            diet: undefined,
          } as never
        }
      />,
      <ObjectDetail
        object={
          {
            ...sparse,
            size: undefined,
            objectType: undefined,
            ac: undefined,
            hp: undefined,
            str: 10,
            dex: 10,
            con: 10,
            int: 10,
            wis: 10,
            cha: 10,
            immune: undefined,
            senses: undefined,
            actions: [],
          } as never
        }
      />,
      <VehicleDetail
        vehicle={
          {
            ...sparse,
            vehicleType: undefined,
            size: undefined,
            dimensions: undefined,
            terrain: undefined,
            capacity: undefined,
            pace: undefined,
            speed: undefined,
            cost: undefined,
            ac: undefined,
            hp: undefined,
            immune: undefined,
            weapons: [],
          } as never
        }
      />,
      <CharOptionDetail
        option={
          { ...sparse, optionType: undefined, prerequisite: 'General feat' } as never
        }
      />,
    ];

    for (const node of nodes) {
      const view = show(node);
      expect(view.getByRole('heading', { name: 'Test Entry' })).toBeVisible();
      view.unmount();
    }

    const classView = show(
      <ClassDetail
        cls={{
          id: 'wizard',
          name: 'Wizard',
          source: 'XPHB',
          srd: true,
          hitDie: 'd6',
          primaryAbility: 'Intelligence',
          savingThrows: 'Intelligence, Wisdom',
          proficiencies: '',
          armorProficiencies: '',
          weaponProficiencies: '',
          toolProficiencies: '',
          subclassTitle: 'Arcane Tradition',
          table: { headers: ['Level'], rows: [['1']] },
          features: [],
          subclasses: [
            {
              id: 'lore',
              name: 'Lore',
              source: 'XPHB',
              features: [],
              lore: ['Lore text.'],
            },
          ],
        }}
        selectedSubclassId="lore"
      />,
    );
    expect(classView.container).toHaveTextContent('Lore text.');
    classView.unmount();
  });

  it('renders nested source loot tables as rollable tables', () => {
    const view = show(
      <SourceDataDetail
        entry={{
          id: 'ancient-dragon',
          name: 'Ancient',
          source: 'FTD',
          srd: false,
          collection: 'dragon',
          data: {
            name: 'Ancient',
            source: 'FTD',
            gems: {
              amount: '6d6',
              typeTable: [
                { min: 1, max: 50, type: 100 },
                { min: 51, max: 100, type: 500 },
              ],
            },
            magicItems: [
              {
                amount: '2d6',
                typeTable: [{ min: 1, max: 100, type: 'I' }],
              },
            ],
          },
          entries: [],
        }}
      />,
    );
    expect(view.getAllByRole('table')).toHaveLength(2);
    expect(view.getByText('6d6')).toBeVisible();
    expect(view.getByText('2d6')).toBeVisible();
    expect(view.getAllByText('Gemstones')).toHaveLength(2);
    view.unmount();
  });

  it('links loot items, translates coins, and hides raw codes', () => {
    const table = (row: Record<string, unknown>) => ({
      option: 'Hoard',
      diceExpression: 'd100',
      table: [{ min: 1, max: 100, ...row }],
    });
    const view = show(
      <SourceDataDetail
        entry={
          {
            id: 'loot',
            name: 'Loot',
            source: 'XDMG',
            srd: false,
            collection: 'loot',
            data: {
              name: 'Loot',
              source: 'XDMG',
              seeAlsoCreature: ['beholder|xmm'],
              tableValue: table({
                coins: { cp: '4d6*100', pp: '1d6*10' },
                choose: { fromItems: ['Manual of Clay Golems|XDMG'] },
              }),
            },
            entries: [],
          } as unknown as Parameters<typeof SourceDataDetail>[0]['entry']
        }
      />,
    );
    expect(view.container).not.toHaveTextContent('|XDMG');
    expect(view.container).not.toHaveTextContent('|xmm');
    expect(view.container).toHaveTextContent('4d6 x 100 cp, 1d6 x 10 pp');
    expect(view.getByText('Manual of Clay Golems')).toBeVisible();
    expect(view.getByText('beholder')).toBeVisible();
    view.unmount();
  });

  it('renders the supported source data value shapes', () => {
    const view = show(
      <SourceDataDetail
        entry={{
          id: 'source-shapes',
          name: 'Source Shapes',
          source: 'TEST',
          srd: false,
          collection: 'test',
          data: {
            camelCaseField: 'plain text',
            numberField: 3,
            booleanField: true,
            emptyField: null,
            entriesArray: [{ type: 'entries', entries: ['Structured entry.'] }],
            primitiveArray: ['text', 2, null, true],
            tableValue: {
              option: 'Clan',
              diceExpression: 'd100',
              table: [
                {
                  min: 0,
                  max: 0,
                  result: 'First',
                  item: ['Sword', 2, null, true],
                  coins: { cp: 1, gp: { min: 2, max: 3 } },
                  gems: { amount: '2d6', type: 50 },
                  artObjects: { amount: 2 },
                  magicItems: { item: 'Wand', amount: 1 },
                  cost: { min: 5, max: 5 },
                  customField: { nestedValue: 'Nested' },
                },
                {
                  min: 1,
                  max: 3,
                  result: 'Range',
                  gems: {},
                  artObjects: { type: 10 },
                  cost: { min: 6, max: 8 },
                },
                {
                  result: 'Sparse cost',
                  cost: { min: 'unknown' },
                },
                'Primitive row',
              ],
            },
            tableArray: [
              { option: 'Female', table: [{ min: 1, max: 1, result: 'Female result' }] },
              { option: 'Male', table: [{ min: 2, max: 2, result: 'Male result' }] },
              { option: 'Unknown', table: [{ min: 3, max: 3, result: 'Other result' }] },
            ],
            levelTable: {
              minlvl: 1,
              maxlvl: 4,
              table: [{ min: 1, max: 4, result: 'Level result' }],
            },
            typeTables: [
              {
                amount: '1d6',
                typeTable: [
                  { min: 1, max: 50, type: 'I', typeAltChoose: 'II' },
                  { type: 'II', otherField: 'Other' },
                  'Type result',
                ],
              },
            ],
            mmValue: { mm: 5, entry: '{@b Measure}' },
            renderableValue: { type: 'entries', entries: ['Renderable entry.'] },
            namedValue: {
              name: 'Named value',
              cost: { min: 2, max: 4 },
              entries: ['Named entry.'],
            },
            namedWithoutCost: { name: 'No cost', entries: [] },
            fallbackValue: {
              unknownField: 'Unknown field',
              renderableWithoutEntries: { type: 'unknown' },
              nestedEmpty: { '': ['Empty key item'] },
            },
            '': [{ typeTable: [{ type: 'Empty key type' }] }],
          },
          entries: ['Top-level entry.'],
        }}
      />,
    );
    expect(view.container).toHaveTextContent('Source Shapes');
    expect(view.container).toHaveTextContent('Structured entry.');
    expect(view.container).toHaveTextContent('Named value');
    expect(view.getAllByRole('table').length).toBeGreaterThan(3);
    view.unmount();

    const tableView = show(
      <SourceDataDetail
        entry={{
          id: 'root-table',
          name: 'Root Table',
          source: 'TEST',
          srd: false,
          collection: 'test',
          data: { table: [{ result: 'Root result' }] },
          entries: [],
        }}
      />,
    );
    expect(tableView.getByText('Root result')).toBeVisible();
    tableView.unmount();

    const typeTableView = show(
      <SourceDataDetail
        entry={{
          id: 'root-type-table',
          name: 'Root Type Table',
          source: 'TEST',
          srd: false,
          collection: 'test',
          data: { typeTable: [{ type: 'I' }] },
          entries: [],
        }}
      />,
    );
    expect(typeTableView.getByText('I')).toBeVisible();
  });

  it('shows armor limits, two-handed damage, and what a magic item changes', () => {
    const base = {
      id: 'x',
      name: 'Thing',
      source: 'XPHB',
      srd: false,
      type: 'Medium Armor',
      rarity: '',
      attunement: '',
      weight: '',
      value: '',
      damage: '',
      ac: '15',
      properties: '',
      range: '',
      entries: [],
    };
    const armor = show(
      <ItemDetail
        item={{
          ...base,
          strength: 13,
          stealth: true,
          bonuses: { ac: 1, save: 2, spellDc: -1 },
          saveAbility: 'wis',
          abilityBonuses: [
            { ability: 'str', value: 21, set: true },
            { ability: 'con', value: 2 },
          ],
        }}
      />,
    );
    for (const text of [
      '15 + Dexterity modifier (up to 2)',
      '13',
      'Disadvantage',
      '+1 Armor Class, +2 Wisdom saving throws, -1 spell save DC, Strength 21, +2 Constitution',
    ])
      expect(screen.getByText(text)).toBeInTheDocument();
    armor.unmount();
    show(
      <ItemDetail
        item={{
          ...base,
          type: 'Light Armor',
          ac: '11',
          damage: '1d8 slashing',
          versatile: '1d10',
          charges: { max: 5, reset: 'dawn', regain: '2' },
        }}
      />,
    );
    expect(screen.getByText('11 + Dexterity modifier')).toBeInTheDocument();
    expect(screen.getByText(/with two hands 1d10/)).toBeInTheDocument();
    expect(screen.getByText(/5, regains 2 /)).toBeInTheDocument();
  });

  it('shows homebrew item bonuses and charges', () => {
    const item = (changes: object) =>
      ({ ...normalize.normalizeItem(base), ...changes }) as never;
    const view = show(
      <ItemDetail
        item={item({
          bonuses: { ac: 1, attack: 2, damage: 2, save: 1 },
          charges: { max: 7, reset: 'dawn', regain: '1d6+1' },
        })}
      />,
    );
    expect(
      screen.getByText(
        '+1 Armor Class, +2 attack rolls, +2 damage rolls, +1 saving throws',
      ),
    ).toBeVisible();
    expect(screen.getByText(/7, regains/)).toHaveTextContent('7, regains 1d6+1 at dawn');
    view.unmount();
    const ret = show(<ItemDetail item={item({ charges: { max: 3, reset: 'long' } })} />);
    expect(screen.getByText('3, all return after a Long Rest')).toBeVisible();
    expect(screen.queryByText('Bonuses:')).toBeNull();
    ret.unmount();
    show(<ItemDetail item={item({ charges: { max: 2, reset: 'none' } })} />);
    expect(screen.getByText('Charges:').parentElement).toHaveTextContent('Charges: 2');
  });

  it('renders populated monster, item, table and vehicle fields', () => {
    const monster = normalize.normalizeMonster({
      ...base,
      size: ['L'],
      type: 'dragon',
      alignment: ['C', 'E'],
      ac: [18],
      hp: { average: 100, formula: '10d12+30' },
      speed: { walk: 40, fly: 80 },
      str: 20,
      dex: 14,
      con: 17,
      int: 16,
      wis: 15,
      cha: 18,
      cr: '10',
      save: { str: '+9', dex: '-1' },
      skill: { perception: '+7', stealth: '-2' },
      vulnerable: ['cold'],
      resist: ['fire'],
      immune: ['poison'],
      conditionImmune: ['poisoned'],
      senses: ['darkvision 120 ft.'],
      passive: 17,
      languages: ['Common', 'Draconic', 'telepathy 120 ft.'],
      environment: ['mountain'],
      treasure: ['arcana'],
      trait: [{ name: 'Keen Senses', entries: ['The dragon is alert.'] }],
      action: [{ name: 'Bite', entries: ['Melee attack.'] }],
      bonus: [{ entries: ['A bonus action.'] }],
      reaction: [{ name: 'Parry', entries: ['Raise its defense.'] }],
      legendary: [
        { name: 'Wing Attack', entries: ['The dragon beats its wings.'] },
        { entries: ['The dragon moves.'] },
      ],
      legendaryActions: 4,
      legendaryActionsLair: 2,
    });
    const monsterView = show(<MonsterDetail monster={monster} />);
    expect(monsterView.container).toHaveTextContent('Keen Senses');
    expect(monsterView.container).toHaveTextContent('Bite');
    expect(monsterView.getByRole('link', { name: 'Mountain' })).toHaveAttribute(
      'href',
      '/compendium/bestiary/?habitat=Mountain',
    );
    monsterView.unmount();

    const itemView = show(
      <ItemDetail
        item={normalize.normalizeItem({
          ...base,
          type: 'HA',
          rarity: 'rare',
          reqAttune: true,
          weight: 20,
          value: 150,
          dmg1: '1d8',
          dmgType: 'S',
          property: ['F'],
        })}
      />,
    );
    expect(itemView.container).toHaveTextContent('Heavy Armor');
    expect(itemView.container).toHaveTextContent('Requires attunement');
    itemView.unmount();

    const sparseItemView = show(
      <ItemDetail
        item={normalize.normalizeItem({
          ...base,
          property: ['|XPHB', 'Missing|XPHB'],
          mastery: ['|XPHB', 'Missing|XPHB'],
          variant: { customField: 'Custom value' },
        })}
      />,
    );
    expect(sparseItemView.container).toHaveTextContent('Variant data');
    expect(sparseItemView.container).toHaveTextContent('Custom value');
    sparseItemView.unmount();

    const variantItemView = show(
      <ItemDetail
        item={normalize.normalizeItem({
          ...base,
          entries: ['You gain a {=bonusAc} bonus.'],
          variant: {
            inherits: {
              namePrefix: '+1 ',
              bonusAc: '+1',
              classFeatures: ['Replicate Magic Item'],
              lootTables: ['Armaments - Rare|XDMG'],
            },
            baseItems: [{ name: 'Breastplate', source: 'XPHB' }],
          },
        })}
      />,
    );
    expect(variantItemView.container).toHaveTextContent('You gain a +1 bonus.');
    expect(variantItemView.container).toHaveTextContent('Base items');
    expect(variantItemView.container).toHaveTextContent('Breastplate');
    expect(variantItemView.container).toHaveTextContent('Found On');
    expect(variantItemView.container).toHaveTextContent('Replicate Magic Item');
    variantItemView.unmount();

    const tableView = show(
      <TableDetail
        table={normalize.normalizeTable({
          ...base,
          caption: 'Results',
          colLabels: ['Roll', 'Outcome'],
          rows: [['1', 'Success']],
        })}
      />,
    );
    expect(tableView.container).toHaveTextContent('Success');
    tableView.unmount();

    const vehicleView = show(
      <VehicleDetail
        vehicle={normalize.normalizeVehicle({
          ...base,
          vehicleType: 'SHIP',
          size: 'L',
          capCrew: 4,
          capPassenger: 10,
          hull: { ac: 15, hp: 100 },
          weapon: [{ name: 'Ballista', entries: ['Ranged attack.'] }],
        })}
      />,
    );
    expect(vehicleView.container).toHaveTextContent('Ballista');
  });

  it('renders alternate spell, species, action, monster, skill and table fields', () => {
    const spell = normalize.normalizeSpell({ ...base, level: 0, school: 'A' });
    Object.assign(spell, {
      ritual: true,
      entriesHigherLevel: ['At higher levels.'],
      classes: ['Wizard'],
      subclasses: ['Evoker'],
    });
    const spellView = show(<SpellDetail spell={spell} />);
    expect(spellView.container).toHaveTextContent('At higher levels.');
    spellView.unmount();

    const species = normalize.normalizeSpecies(base);
    species.parentRace = 'Elf';
    const speciesView = show(<SpeciesDetail species={species} />);
    expect(speciesView.container).toHaveTextContent('Elf');
    speciesView.unmount();

    const action = normalize.normalizeAction(base);
    action.time = 'Reaction';
    const actionView = show(<ActionDetail action={action} />);
    expect(actionView.container).toHaveTextContent('Reaction');
    actionView.unmount();

    const monster = normalize.normalizeMonster({
      ...base,
      cr: '1',
      int: 8,
      languages: ['Common'],
    });
    monster.crDisplay = '';
    monster.languages = 'Common; telepathy 60 ft.';
    monster.lairActions = ['Lair effect.'];
    monster.regionalEffects = ['Regional effect.'];
    const monsterView = show(<MonsterDetail monster={monster} />);
    expect(monsterView.container).toHaveTextContent('telepathy 60 ft.');
    expect(monsterView.container).toHaveTextContent('Lair effect.');
    expect(monsterView.container).toHaveTextContent('Regional effect.');
    monsterView.unmount();

    monster.languages = "Common, but can't speak (uses {@spell Rary's telepathic bond})";
    const languageMarkupView = show(<MonsterDetail monster={monster} />);
    expect(languageMarkupView.container).toHaveTextContent("Rary's telepathic bond");
    expect(languageMarkupView.container).not.toHaveTextContent('{@spell');
    languageMarkupView.unmount();

    const skill = normalize.normalizeSkill({ ...base, ability: 'Dexterity' });
    const skillView = show(<SkillDetail skill={skill} />);
    expect(skillView.container).toHaveTextContent('Dexterity');
    skillView.unmount();

    const table = normalize.normalizeTable(base);
    table.rows = [[{ type: 'item', entry: 'Structured cell' }]];
    const tableView = show(<TableDetail table={table} />);
    expect(tableView.container).toHaveTextContent('Structured cell');
    tableView.unmount();

    const objectView = show(
      <ObjectDetail object={normalize.normalizeObject({ ...base, str: 8 })} />,
    );
    expect(objectView.container).toHaveTextContent('-1');
  });

  it('links spell class metadata and item attunement requirements', () => {
    const spell = normalize.normalizeSpell({ ...base, level: 1, school: 'A' });
    Object.assign(spell, {
      classes: ['Czarodziej'],
      subclasses: ['Czarodziej: Mechaniczna Dusza'],
      _englishClasses: ['Wizard'],
      _englishSubclasses: ['Sorcerer: Clockwork Soul'],
    });
    const spellView = show(<SpellDetail spell={spell} />);
    expect(screen.getByRole('link', { name: 'Czarodziej' })).toHaveAttribute(
      'href',
      '/compendium/classes/wizard/',
    );
    expect(
      screen.getByRole('link', { name: 'Czarodziej: Mechaniczna Dusza' }),
    ).toHaveAttribute('href', '/compendium/classes/sorcerer/clockwork-soul/');
    spellView.unmount();

    const item = normalize.normalizeItem({ ...base, reqAttune: true });
    item.attunement = 'Requires attunement by a wizard';
    const itemView = show(<ItemDetail item={item} />);
    expect(screen.getByRole('link', { name: 'wizard' })).toHaveAttribute(
      'href',
      '/compendium/classes/wizard/',
    );
    itemView.unmount();
  });

  it('renders markup in spell metadata and weapon ranges', () => {
    const spellView = show(
      <SpellDetail
        spell={normalize.normalizeSpell({
          ...base,
          level: 1,
          school: 'A',
          time: [
            {
              number: 1,
              unit: 'action',
              condition: '{@variantrule Unarmed Strike|XPHB}',
            },
          ],
        })}
      />,
    );
    expect(spellView.container).toHaveTextContent('Unarmed Strike');
    expect(spellView.container).not.toHaveTextContent('{@variantrule');
    spellView.unmount();

    const itemView = render(
      <MemoryRouter initialEntries={['/pl/compendium/items/javelin']}>
        <ItemDetail item={normalize.normalizeItem({ ...base, range: '30/120' })} />
      </MemoryRouter>,
    );
    expect(itemView.container).toHaveTextContent('Zasięg: 30/120 stóp');
    itemView.unmount();
  });

  it('localizes habitat links and keeps their bestiary filter value', () => {
    const monster = normalize.normalizeMonster({
      ...base,
      environment: ['mountain'],
    });
    render(
      <MemoryRouter initialEntries={['/pl/compendium/bestiary/aarakocra']}>
        <MonsterDetail monster={monster} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Góry' })).toHaveAttribute(
      'href',
      '/pl/compendium/bestiary/?habitat=Mountain',
    );
  });

  it('renders weapon mastery and property rules', () => {
    const view = show(
      <ItemDetail
        item={normalize.normalizeItem({
          ...base,
          source: 'XPHB',
          type: 'M|XPHB',
          property: ['H|XPHB', '2H|XPHB'],
          mastery: ['Graze|XPHB'],
        })}
      />,
    );

    expect(view.container).toHaveTextContent('Weapon Mastery');
    expect(view.container).toHaveTextContent('Graze');
    expect(view.container).toHaveTextContent(
      'You have Disadvantage on attack rolls with a Heavy weapon',
    );
    expect(view.container).toHaveTextContent('A Two-Handed weapon requires two hands');
    view.unmount();

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200 })),
      );
    const polishView = render(
      <MemoryRouter initialEntries={['/pl/compendium/items']}>
        <ItemDetail
          item={normalize.normalizeItem({
            ...base,
            source: 'XPHB',
            type: 'M|XPHB',
            property: ['H|XPHB', '2H|XPHB'],
            mastery: ['Graze|XPHB'],
          })}
        />
      </MemoryRouter>,
    );
    expect(polishView.container).toHaveTextContent('Mistrzostwo broni');
    polishView.unmount();
    fetchMock.mockRestore();
  });

  it('switches, selects and merges class subclasses', () => {
    useHomebrewStore.getState().addImportedSubclasses([
      {
        className: 'Wizard',
        subclass: {
          name: 'Chronomancer',
          source: 'TIME',
          features: [{ level: 2, name: 'Time Step', entries: ['Shift time.'] }],
        },
      },
      {
        className: 'Paladin',
        subclass: {
          name: 'Oath',
          source: 'HB',
          features: [],
        },
      },
    ]);
    const cls: ClassEntry = {
      id: 'wizard',
      name: 'Wizard',
      source: 'XPHB',
      srd: false,
      hitDie: 'd6',
      primaryAbility: 'Intelligence',
      savingThrows: 'Intelligence, Wisdom',
      proficiencies: 'Daggers',
      armorProficiencies: '',
      weaponProficiencies: 'Daggers',
      toolProficiencies: '',
      subclassTitle: 'Arcane Tradition',
      table: {
        headers: ['Level', 'Features'],
        rows: [
          ['1', 'Spellcasting'],
          ['2', 'Subclass'],
        ],
      },
      features: [
        { level: 1, name: 'Spellcasting', entries: ['Cast spells.'] },
        { level: 2, name: 'Class Feature', entries: ['Learn more.'] },
      ],
      subclasses: [
        {
          name: 'Evoker',
          source: 'XPHB',
          features: [{ level: 2, name: 'Sculpt Spells', entries: ['Shape magic.'] }],
        },
        {
          name: 'Evoker',
          source: 'PHB',
          features: [{ level: 2, name: 'Old Evoker', entries: ['Legacy magic.'] }],
        },
        {
          name: 'Illusionist',
          source: 'XPHB',
          features: [{ level: 2, name: 'Illusions', entries: ['Create images.'] }],
        },
        {
          name: 'Legacy',
          source: 'UA',
          features: [],
        },
        {
          name: 'Legacy',
          source: 'PHB',
          features: [],
        },
      ],
    };
    const view = show(<ClassDetail cls={cls} />);
    expect(view.container).toHaveTextContent('Spellcasting');
    expect(
      screen.getByRole('heading', { name: /Spellcasting/, level: 3 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Subclass view' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: "Evoker (PHB'24)" }));
    expect(view.container).toHaveTextContent('Sculpt Spells');
    fireEvent.click(screen.getByRole('button', { name: "Evoker (PHB'24)" }));
    fireEvent.click(screen.getByRole('button', { name: "Evoker (PHB'24)" }));

    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'all' } });
    expect(screen.getByRole('button', { name: "Evoker (PHB'14)" })).toBeVisible();
    fireEvent.change(select, { target: { value: 'recent' } });

    fireEvent.click(
      screen.getByRole('button', { name: 'Select all visible subclasses' }),
    );
    expect(view.container).toHaveTextContent('Illusions');
    fireEvent.click(
      screen.getByRole('button', { name: 'Select all visible subclasses' }),
    );
    fireEvent.change(select, { target: { value: 'homebrew' } });
    expect(screen.getByRole('button', { name: /Chronomancer/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Chronomancer/ }));
    expect(view.container).toHaveTextContent('Time Step');
    fireEvent.change(select, { target: { value: 'all' } });
    expect(view.container).toHaveTextContent('Time Step');
    fireEvent.change(select, { target: { value: 'homebrew' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pick a random subclass' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset selection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle source labels' }));
    expect(screen.getByRole('button', { name: 'Evoker' })).toBeVisible();

    view.unmount();
    show(
      <ClassDetail
        cls={{
          ...cls,
          primaryAbility: '',
          savingThrows: '',
          subclasses: [],
        }}
      />,
    );
    expect(screen.getAllByText('-')).toHaveLength(1);
  });

  it('adds subclass table columns and stacks the progression when it does not fit', () => {
    let resize: ResizeObserverCallback = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const slots = (prepared: string) => ({
      headers: ['Spells Prepared', '1st', '2nd'],
      rows: [
        ['0', '-', '-'],
        [prepared, '2', '-'],
      ],
    });
    const cls: ClassEntry = {
      id: 'fighter',
      name: 'Fighter',
      source: 'XPHB',
      srd: false,
      hitDie: 'd10',
      primaryAbility: 'Strength',
      savingThrows: 'Strength, Constitution',
      proficiencies: '',
      armorProficiencies: '',
      weaponProficiencies: '',
      toolProficiencies: '',
      subclassTitle: 'Martial Archetype',
      table: {
        headers: ['Level', 'Prof. Bonus', 'Features', 'Second Wind'],
        rows: [
          ['1', '+2', 'Fighting Style', '2'],
          ['2', '+2', '-', '2'],
        ],
      },
      features: [{ level: 1, name: 'Fighting Style', entries: ['Fight.'] }],
      subclasses: [
        { name: 'Eldritch Knight', source: 'XPHB', features: [], table: slots('3') },
        { name: 'Eldritch Knight', source: 'PHB', features: [], table: slots('4') },
        { name: 'Champion', source: 'XPHB', features: [] },
      ],
    };
    show(<ClassDetail cls={cls} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Subclass view' }), {
      target: { value: 'all' },
    });
    fireEvent.click(screen.getByRole('button', { name: "Champion (PHB'24)" }));
    expect(
      screen.queryByRole('columnheader', { name: /Eldritch Knight/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: "Eldritch Knight (PHB'24)" }));
    expect(screen.getByRole('columnheader', { name: 'Eldritch Knight' })).toBeVisible();
    expect(screen.getAllByRole('columnheader', { name: '1st' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: "Eldritch Knight (PHB'14)" }));
    expect(
      screen.getByRole('columnheader', { name: 'Eldritch Knight (XPHB)' }),
    ).toBeVisible();
    expect(screen.getAllByRole('columnheader', { name: '1st' })).toHaveLength(2);
    expect(screen.getAllByRole('cell', { name: '4' })[0]).toHaveAttribute(
      'data-label',
      'Spells Prepared',
    );

    const region = screen.getByRole('region', {
      name: 'Table, scroll horizontally if needed',
    });
    Object.defineProperty(region, 'scrollWidth', { configurable: true, value: 900 });
    Object.defineProperty(region, 'clientWidth', { configurable: true, value: 320 });
    act(() => resize([], {} as ResizeObserver));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const levels = screen.getAllByRole('listitem');
    expect(levels[0]).toHaveTextContent('Level 1');
    expect(levels[0]).toHaveTextContent('Fighting Style');
    expect(levels[0]).toHaveTextContent('Second Wind:2');
    expect(levels[1]).toHaveTextContent('Spell slots:1st: 2');
    expect(levels[1]).toHaveTextContent('Spells Prepared:4');

    Object.defineProperty(region, 'scrollWidth', { configurable: true, value: 1000 });
    Object.defineProperty(region, 'clientWidth', { configurable: true, value: 1000 });
    act(() => resize([], {} as ResizeObserver));
    expect(screen.getByRole('table')).toBeVisible();
    vi.unstubAllGlobals();
  });

  it('stacks a progression without extra columns', () => {
    let resize: ResizeObserverCallback = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    show(
      <ClassDetail
        cls={{
          id: 'plain',
          name: 'Plain',
          source: 'HB',
          srd: false,
          hitDie: 'd8',
          primaryAbility: '',
          savingThrows: '',
          proficiencies: '',
          armorProficiencies: '',
          weaponProficiencies: '',
          toolProficiencies: '',
          subclassTitle: 'Path',
          table: {
            headers: ['Level', 'Prof. Bonus', 'Features'],
            rows: [['1', '+2', '-']],
          },
          features: [],
          subclasses: [],
        }}
      />,
    );
    const region = screen.getByRole('region', {
      name: 'Table, scroll horizontally if needed',
    });
    Object.defineProperty(region, 'scrollWidth', { configurable: true, value: 500 });
    Object.defineProperty(region, 'clientWidth', { configurable: true, value: 300 });
    act(() => resize([], {} as ResizeObserver));
    expect(screen.getByRole('listitem')).toHaveTextContent('Level 1Prof. Bonus +2');
    expect(screen.getByRole('region', { name: 'Progression' })).not.toHaveAttribute(
      'tabindex',
    );
    vi.unstubAllGlobals();
  });

  it('renders media for a selected subclass', () => {
    const cls: ClassEntry = {
      id: 'monk',
      name: 'Monk',
      source: 'XPHB',
      srd: true,
      hitDie: 'd8',
      primaryAbility: 'Wisdom',
      savingThrows: 'Strength and Dexterity',
      proficiencies: '',
      armorProficiencies: '',
      weaponProficiencies: '',
      toolProficiencies: '',
      subclassTitle: 'Monk Subclass',
      table: { headers: ['Level'], rows: [['1']] },
      features: [{ level: 1, name: 'Class Feature', entries: ['Base.'] }],
      subclasses: [
        {
          id: 'zerth-warrior',
          name: 'Zerth Warrior',
          source: 'Fumble',
          image: 'https://example.com/zerth.webp',
          lore: ['Lore.'],
          features: [{ level: 3, name: 'Psionic Wellspring', entries: ['Power.'] }],
        },
      ],
    };

    const view = show(<ClassDetail cls={cls} selectedSubclassId="zerth-warrior" />);
    const image = screen.getByRole('img', { name: 'Zerth Warrior' });
    expect(image).toHaveAttribute('src', 'https://example.com/zerth.webp');
    const classFeature = screen.getByRole('heading', { name: /Class Feature/ });
    expect(
      classFeature.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText('Lore.')).toBeInTheDocument();
    fireEvent.error(image);
    expect(image).toHaveStyle({ display: 'none' });
    view.unmount();
  });

  it('makes a selected subclass shareable through its route', () => {
    const cls: ClassEntry = {
      id: 'monk',
      name: 'Monk',
      source: 'XPHB',
      srd: true,
      hitDie: 'd8',
      primaryAbility: 'Wisdom',
      savingThrows: 'Strength and Dexterity',
      proficiencies: '',
      armorProficiencies: '',
      weaponProficiencies: '',
      toolProficiencies: '',
      subclassTitle: 'Monk Subclass',
      table: { headers: ['Level'], rows: [['1']] },
      features: [],
      subclasses: [
        { id: 'zerth-warrior', name: 'Zerth Warrior', source: 'Fumble', features: [] },
      ],
    };
    render(
      <MemoryRouter initialEntries={['/compendium/classes/monk']}>
        <Routes>
          <Route path="/compendium/classes/:id" element={<ClassDetail cls={cls} />} />
          <Route
            path="/compendium/classes/:id/:subclass"
            element={<ClassDetail cls={cls} />}
          />
        </Routes>
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Zerth Warrior (Fumble)' }));
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/classes/monk/zerth-warrior',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reset selection' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/compendium/classes/monk');
  });

  it('adds the Artificer overview and subclass comparison', () => {
    const baseClass: ClassEntry = {
      id: 'artificer',
      name: 'Artificer',
      source: 'EFA',
      srd: false,
      hitDie: 'd8',
      primaryAbility: 'Intelligence',
      savingThrows: 'Constitution, Intelligence',
      proficiencies: 'Tools',
      armorProficiencies: 'Light',
      weaponProficiencies: 'Simple',
      toolProficiencies: "Tinker's tools",
      subclassTitle: 'Artificer Subclass',
      table: { headers: ['Level'], rows: [['1']] },
      features: [],
      subclasses: [],
    };

    const noRows = show(
      <ClassDetail
        cls={{
          ...baseClass,
          subclasses: [{ name: 'Unknown', source: 'EFA', features: [] }],
        }}
      />,
    );
    expect(
      screen.queryByRole('heading', { name: 'Artificer subclass comparison' }),
    ).not.toBeInTheDocument();
    noRows.unmount();

    const view = show(
      <ClassDetail
        cls={{
          ...baseClass,
          subclasses: [
            { name: 'Alchemist', source: 'EFA', features: [] },
            { name: 'Armorer', source: 'EFA', features: [] },
          ],
        }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeVisible();
    expect(view.container).toHaveTextContent(
      'Artificers are Intelligence-focused inventors',
    );
    expect(
      screen.getByRole('heading', { name: 'Artificer subclass comparison' }),
    ).toBeVisible();
    const tables = screen.getAllByRole('table');
    const comparison = tables[1]!;
    expect(comparison).toHaveTextContent('Support and utility');
    expect(comparison).toHaveTextContent('Defense and infiltration');
    expect(comparison).toHaveTextContent('Create elixirs');
    view.unmount();

    const polishView = render(
      <MemoryRouter initialEntries={['/pl/compendium/classes/artificer/']}>
        <ClassDetail
          cls={{
            ...baseClass,
            name: 'Rzemieślnik',
            subclasses: [{ name: 'Alchemik', source: 'EFA', features: [] }],
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Opis' })).toBeVisible();
    const polishComparison = screen.getAllByRole('table')[1]!;
    expect(polishComparison).toHaveTextContent('Alchemik');
    expect(polishComparison).toHaveTextContent('Wsparcie i użyteczność');
    polishView.unmount();
  });

  it('shows starting equipment and multiclassing of a class', () => {
    const cls = {
      ...base,
      hitDie: 'd8',
      primaryAbility: 'Charisma',
      savingThrows: 'Charisma',
      features: [],
      subclasses: [],
      table: { headers: [], rows: [] },
      multiclassRequirement: 'Charisma 13',
    };
    const view = show(
      <ClassDetail
        cls={
          {
            ...cls,
            startingEquipment: ['Choose A or B.'],
            multiclassProficiencies: 'Light armor',
          } as never
        }
      />,
    );
    expect(screen.getByRole('region', { name: 'Starting equipment' })).toHaveTextContent(
      'Choose A or B.',
    );
    expect(screen.getByRole('region', { name: 'Multiclassing' })).toHaveTextContent(
      /Charisma 13.*Light armor/,
    );
    view.unmount();
    show(<ClassDetail cls={cls as never} />);
    expect(screen.queryByRole('region', { name: 'Starting equipment' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Multiclassing' })).toBeVisible();
  });
});
