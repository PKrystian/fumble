import { describe, expect, it } from 'vitest';
import * as format from './format';
import { itemMechanics } from './itemMechanics';
import * as normalize from './normalize';

const base = { name: 'Entry', source: 'XPHB', entries: ['Text'] };

describe('range and duration', () => {
  it('writes areas that start from the caster', () => {
    const cone = { type: 'cone', distance: { type: 'miles', amount: 5 } };
    expect(format.formatRange(cone)).toBe('Self (5-mile cone)');
    expect(
      format.formatRange(
        { type: 'radius', distance: { type: 'miles', amount: 5 } },
        'pl',
      ),
    ).toBe('Własny (promień 5 mil)');
    expect(
      format.formatRange({ type: 'spiral', distance: { type: 'feet', amount: 5 } }, 'pl'),
    ).toBe('Własny (spiral 5 stóp)');
  });

  it('keeps triggers and upper limits', () => {
    const glyph = [{ type: 'permanent', ends: ['dispel', 'trigger'] }];
    expect(format.formatDuration(glyph)).toBe('Until dispelled or triggered');
    expect(format.formatDuration(glyph, 'pl')).toBe('Do rozproszenia lub wyzwolenia');
    const trick = [{ type: 'timed', duration: { type: 'hour', amount: 1, upTo: true } }];
    expect(format.formatDuration(trick)).toBe('Up to 1 hour');
    expect(format.formatDuration(trick, 'pl')).toBe('Do 1 godziny');
    expect(
      format.formatDuration(
        [{ type: 'timed', duration: { type: 'action', amount: 2, upTo: true } }],
        'pl',
      ),
    ).toBe('Do 2 akcje');
  });
});

describe('prerequisites', () => {
  const both = (prereq: Array<Record<string, unknown>>) => [
    format.formatPrerequisite(prereq),
    format.formatPrerequisite(prereq, 'pl'),
  ];

  it.each([
    [
      [{ optionalfeature: ['pact of the blade|xphb', 'pact of the tome|xphb'] }],
      'Pact of the Blade or Pact of the Tome',
      'Pact of the Blade lub Pact of the Tome',
    ],
    [
      [{ exclusiveFeatCategory: ['D'] }],
      "Can't have another Dragonmark feat",
      'Brak innego atutu smoczego znamienia',
    ],
    [[{ exclusiveFeatCategory: ['G'] }], '', ''],
    [[{ item: ['A suit of armor'] }], 'A suit of armor', 'A suit of armor'],
    [[{ campaign: ['Eberron'] }], 'Eberron campaign', 'Kampania: Eberron'],
    [[{ campaign: [] }], '', ''],
    [
      [{ spell: ['eldritch blast#c'] }],
      'Eldritch Blast cantrip',
      'Sztuczka Upiorny Wybuch',
    ],
    [
      [{ spell: ['hex/curse#x'] }],
      'Hex spell or a warlock feature that curses',
      'Zaklęcie Urok lub cecha Czarownika, która przeklina',
    ],
    [[{ spell: ['light#c'] }], 'Light cantrip', 'Light cantrip'],
    [[{ pact: 'Tome' }], 'Pact of the Tome', 'Pakt Księgi'],
    [[{ pact: 'Star' }], 'Pact of the Star', 'Pakt Star'],
    [
      [{ otherSummary: { entry: 'Fighting Style feature' } }],
      'Fighting Style feature',
      'Fighting Style feature',
    ],
    [
      [
        { level: 4, campaign: ['Eberron'] },
        { spellcasting: true, campaign: ['Eberron'] },
      ],
      'Level 4+ or Spellcasting feature, Eberron campaign',
      'Poziom 4+ lub Cecha rzucania zaklęć, Kampania: Eberron',
    ],
    [
      [
        { level: 4, campaign: ['Eberron'] },
        { level: 5, campaign: ['Ravnica'] },
      ],
      'Level 4+, Eberron campaign or Level 5+, Ravnica campaign',
      'Poziom 4+, Kampania: Eberron lub Poziom 5+, Kampania: Ravnica',
    ],
  ])('%j', (prereq, english, polish) => {
    expect(both(prereq)).toEqual([english, polish]);
  });
});

describe('monster numbers', () => {
  it('shows every armor class with its reason', () => {
    const mage = [12, { ac: 15, condition: 'with {@spell mage armor}', braces: true }];
    expect(format.formatMonsterAc(mage)).toBe('12 (15 with mage armor)');
    expect(format.formatMonsterAc(mage, 'pl')).toBe('12 (15 z zaklęciem Zbroja Maga)');
    expect(
      format.formatMonsterAc([
        { ac: 17, from: ['{@item leather armor|phb}', '{@item shield|phb}'] },
        { ac: 13, condition: 'while prone' },
        {},
      ]),
    ).toBe('17 (leather armor, shield), 13 while prone');
    expect(format.formatMonsterAc([{ special: "11 + the spell's level" }], 'pl')).toBe(
      '11 + krąg zaklęcia',
    );
    expect(format.formatMonsterAc([])).toBe('-');
    expect(format.formatMonsterAc(undefined)).toBe('-');
  });

  it('offers a skill to choose', () => {
    const skills = { arcana: '+7', other: [{ oneOf: { deception: '+4' } }, {}] };
    expect(format.formatKeyedBonuses(skills)).toBe('Arcana +7; one of: Deception +4');
    expect(format.formatKeyedBonuses(skills, false, 'pl')).toContain('; jedna z: ');
  });

  it('adds the challenge rating in a lair or a coven', () => {
    expect(format.formatMonsterCrDisplay({ cr: '10', lair: '11' })).toBe(
      '10 (XP 5,900; PB +4), or 11 in lair (XP 7,200)',
    );
    expect(format.formatMonsterCrDisplay({ cr: '3', coven: '5' }, 'pl')).toMatch(
      /^3 \(PD 700; Premia biegłości \+2\) lub 5 w sabacie \(PD 1.?800\)$/,
    );
    expect(format.formatMonsterCrDisplay({ cr: '3', coven: 'odd' })).toBe(
      '3 (XP 700; PB +2), or odd in a coven',
    );
  });

  it('uses the proficiency bonus written in the source', () => {
    expect(format.formatMonsterCrDisplay('1', 'en', '3')).toContain('PB 3');
    expect(format.formatMonsterCrDisplay('1', 'pl', '3')).toContain('Premia biegłości 3');
    expect(format.formatMonsterCrDisplay(undefined, 'en', 'equals yours')).toBe(
      '- (PB equals your Proficiency Bonus)',
    );
    expect(format.formatMonsterCrDisplay(undefined, 'pl', 'equals yours')).toBe(
      '- (Premia biegłości równa twojej)',
    );
  });
});

describe('vehicle capacity', () => {
  const creatures = (count: number, locale: 'en' | 'pl') =>
    format.formatVehicleCapacity(undefined, undefined, undefined, locale, false, count);
  const cargo = (amount: number, locale: 'en' | 'pl', pounds = false) =>
    format.formatVehicleCapacity(undefined, undefined, amount, locale, pounds);

  it('counts creatures', () => {
    expect([1, 6].map((count) => creatures(count, 'en'))).toEqual([
      '1 Medium creature',
      '6 Medium creatures',
    ]);
    expect([1, 3, 6, 12].map((count) => creatures(count, 'pl'))).toEqual([
      '1 średnie stworzenie',
      '3 średnie stworzenia',
      '6 średnich stworzeń',
      '12 średnich stworzeń',
    ]);
  });

  it('weighs cargo in tons or pounds', () => {
    expect([cargo(1, 'en'), cargo(2, 'en'), cargo(100, 'en', true)]).toEqual([
      'Cargo 1 ton',
      'Cargo 2 tons',
      'Cargo 100 lb.',
    ]);
    expect(
      [1, 2, 0.5, 5, 12]
        .map((amount) => cargo(amount, 'pl'))
        .concat(cargo(100, 'pl', true)),
    ).toEqual([
      'Ładunek 1 tona',
      'Ładunek 2 tony',
      'Ładunek 0,5 tony',
      'Ładunek 5 ton',
      'Ładunek 12 ton',
      'Ładunek 100 funtów',
    ]);
  });
});

describe('fields kept from the source', () => {
  it('keeps the travel numbers of items', () => {
    expect(itemMechanics({ speed: 50, carryingCapacity: 450 }).mount).toEqual({
      speed: 50,
      capacity: 450,
    });
    expect(itemMechanics({ speed: 50 }).mount).toBeUndefined();
    expect(
      itemMechanics({ vehSpeed: 8, crewMin: 10, vehAc: 13, capCargo: 1 }).ship,
    ).toEqual({ ac: 13, speed: 8, crew: 10, cargo: 1 });
    expect(itemMechanics({ reload: 6 }).shots).toBe(6);
  });

  it('adds the ability increase of species and feats', () => {
    const ability = [{ con: 2 }];
    const [heading] = normalize.normalizeSpecies({ ...base, ability }).entries;
    expect(heading).toMatchObject({
      name: 'Ability Score Increase',
      entries: ['Your Constitution score increases by 2.'],
    });
    const races = [{ ...base, name: 'Human' }];
    const human = { source: 'XPHB', raceName: 'Human', raceSource: 'XPHB' };
    expect(
      normalize.mergeUnnamedSubraces(races, [
        { ...human, name: 'Variant', ability },
        { ...human, ability },
      ])[0]!.ability,
    ).toEqual(ability);
    expect(
      normalize.mergeUnnamedSubraces(
        [{ ...races[0]!, ability }],
        [{ ...human, ability }],
      )[0]!.ability,
    ).toEqual(ability);
    expect(
      normalize.mergeUnnamedSubraces(
        [{ ...races[0]!, ability: [{ str: 1 }, { dex: 1 }] }],
        [{ ...human, ability: [{ str: 2 }] }],
      )[0]!.ability,
    ).toEqual([{ str: 2 }, { dex: 1 }]);
    expect(normalize.mergeUnnamedSubraces(races, [])).toEqual(races);
    expect(
      normalize.normalizeSubrace(
        { ...base, ...human, ability, overwrite: { ability: true } },
        undefined,
        'en',
        { ...base, ability: [{ str: 1 }] },
      ).entries[0],
    ).toMatchObject({ entries: ['Your Constitution score increases by 2.'] });
    expect(
      normalize.normalizeSubrace({ ...base, ...human, ability }, undefined, 'en', {
        ...base,
        ability: [{ str: 1 }],
      }).entries[0],
    ).toMatchObject({
      entries: [
        'Your Strength score increases by 1 and your Constitution score increases by 2.',
      ],
    });
  });

  it('keeps every part of a monster', () => {
    const part = [{ name: 'Part', entries: ['Text'] }];
    expect(
      normalize.normalizeMonster({
        ...base,
        gear: ['dagger|xphb'],
        actionNote: 'Choose one.',
        reactionHeader: ['Three reactions.'],
        mythicHeader: ['Mythic.'],
        mythic: part,
        variant: part,
      } as never),
    ).toMatchObject({
      gear: '{@item Dagger|XPHB}',
      actionIntro: 'Choose one.',
      reactionIntro: 'Three reactions.',
      mythicIntro: 'Mythic.',
      mythicActions: part,
      variants: part,
    });
  });

  it('keeps the small fields of other categories', () => {
    expect(
      normalize.normalizeBackground({
        ...base,
        prerequisite: [{ campaign: ['Eberron'] }],
      } as never).prerequisite,
    ).toBe('Eberron campaign');
    expect(
      normalize.normalizeAction({ ...base, fromVariant: 'Mark|DMG' }).entries.at(-1),
    ).toBe(
      'This action is an optional addition to the game, from the optional rule: {@variantrule Mark|DMG}.',
    );
    expect(
      normalize.normalizeAction({ ...base, fromVariant: 'Mark' }, 'pl').entries.at(-1),
    ).toBe(
      'Ta akcja jest dodatkiem do gry z opcjonalnej zasady: {@variantrule Mark|DMG}.',
    );
    expect(normalize.normalizeAction(base).entries).toEqual(['Text']);
    expect(
      normalize.normalizeDeity({
        ...base,
        symbolImg: { href: { path: 'deities/a.webp' } },
        title: 'God of tyranny',
        category: 'Greater',
        province: 'Tyranny',
        altNames: ['Asmodai'],
        worshipers: 'Tyrants',
        plane: 'Nine Hells',
      }),
    ).toMatchObject({
      image: 'deities/a.webp',
      title: 'God of tyranny',
      category: 'Greater',
      province: 'Tyranny',
      altNames: 'Asmodai',
      worshipers: 'Tyrants',
      plane: 'Nine Hells',
    });
    expect(
      normalize.normalizeHazard(
        { ...base, rating: [{ tier: 2, threat: 'setback' }] },
        'Trap',
      ).rating,
    ).toBe('Setback (levels 5-10)');
    expect(
      normalize.normalizeLanguage({ ...base, origin: 'Demons', dialects: ['A', 'B'] }),
    ).toMatchObject({ origin: 'Demons', dialects: 'A, B' });
    expect(
      normalize.normalizeRecipe({
        ...base,
        makes: '12 buns',
        allergenGroups: ['milk'],
        dishTypes: ['bread'],
        equipment: ['Pan'],
        noteCook: ['Stir.'],
      } as never),
    ).toMatchObject({ makes: '12 buns', allergens: 'Milk', dishTypes: 'Bread' });
    expect(
      normalize.normalizeObject({ ...base, speed: { walk: 10 } } as never).speed,
    ).toBe('10 ft.');
    expect(
      normalize.normalizeVehicle({
        ...base,
        conditionImmune: ['charmed'],
        trait: [{ name: 'Trait', entries: ['Text'] }],
      } as never),
    ).toMatchObject({ groups: [{ kind: 'traits' }] });
  });

  it('writes plain weapon names in class proficiencies', () => {
    const [monk] = normalize.normalizeClasses({
      class: [
        {
          ...base,
          startingProficiencies: {
            weapons: ['simple', '{@item shortsword|phb|shortswords}'],
          },
        },
      ],
    } as never);
    expect(monk!.weaponProficiencies).toMatch(/simple.*shortsword$/i);
  });

  it('keeps sizes, rarities, weights, and notes', () => {
    const size = (text: string, locale: 'en' | 'pl') =>
      normalize.normalizeSpecies(
        { ...base, sizeEntry: { entries: [text] } },
        undefined,
        locale,
      ).sizeText;
    expect(size('Medium (about 5-7 feet tall)', 'en')).toBe(
      'Medium (about 5-7 feet tall)',
    );
    expect(
      size(
        'Medium (about 4-7 feet tall) or Small (about 2-4 feet tall), chosen when you select this species',
        'pl',
      ),
    ).toBe(
      'Średni (wzrost około 4-7 stóp) lub Mały (wzrost około 2-4 stóp), do wyboru wraz z gatunkiem',
    );
    expect(normalize.normalizeSpecies(base).sizeText).toBeUndefined();
    expect(normalize.normalizeBoon({ ...base, rarity: 'very rare' }).rarity).toBe(
      'Very Rare',
    );
    const vehicle = {
      ...base,
      weight: 500,
      capCrew: 3,
      capCrewNote: '({@creature Beholder||beholders})',
    } as never;
    expect(normalize.normalizeVehicle(vehicle)).toMatchObject({
      weight: '500 lb.',
      capacity: 'Crew 3 (beholders)',
    });
    expect(normalize.normalizeVehicle(vehicle, undefined, 'pl')).toMatchObject({
      weight: '500 funtów',
      capacity: 'Załoga 3 (obserwatorzy)',
    });
    expect(
      format.formatVehicleCapacity(
        1,
        undefined,
        undefined,
        'pl',
        false,
        undefined,
        'odd',
      ),
    ).toBe('Załoga 1 odd');
    expect(
      normalize.normalizeMonster({
        ...base,
        alignmentPrefix: 'typically ',
        reactionNote: 'Three reactions.',
      } as never),
    ).toMatchObject({ typicalAlignment: true, reactionIntro: 'Three reactions.' });
  });

  it('writes a stat block inside a boon as a list', () => {
    const raw = {
      ...base,
      entries: [
        'Text',
        {
          type: 'statblockInline',
          data: { name: 'Snake', source: 'ToA', size: ['T'], ac: 13, hp: 2, speed: 30 },
        },
      ],
    };
    const [, english] = normalize.normalizeBoon(raw as never).entries;
    expect(english).toMatchObject({
      type: 'inset',
      name: 'Snake',
      entries: [
        {
          items: [
            { name: 'Size:', entry: 'Tiny' },
            { name: 'AC:', entry: '13' },
            { name: 'HP:', entry: '2' },
            { name: 'Speed:', entry: '30 ft.' },
          ],
        },
      ],
    });
    expect(JSON.stringify(normalize.normalizeBoon(raw as never, 'pl').entries)).toContain(
      '"KP:"',
    );
  });
});
