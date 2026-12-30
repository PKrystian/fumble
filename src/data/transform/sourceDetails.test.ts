import { describe, expect, it } from 'vitest';
import { polishArmorNote } from './armorNotes';
import {
  cultEntries,
  formatAllergens,
  formatDeityNames,
  formatDishTypes,
  formatGear,
  formatHazardRating,
  recipeExtras,
  trapEntries,
  vehicleArmor,
  vehicleGroups,
  vehicleHitPoints,
} from './sourceDetails';

describe('source details', () => {
  it('links the gear of a monster', () => {
    expect(formatGear(undefined)).toBe('');
    expect(
      formatGear([
        'leather armor|xphb',
        { item: 'dagger|xphb', quantity: 3 },
        { item: 'rod of the vonindod|skt' },
        'light crossbow',
        'the red axe|dmg',
      ]),
    ).toBe(
      '{@item Leather Armor|XPHB}, 3 x {@item Dagger|XPHB}, {@item Rod of the Vonindod|SKT}, {@item Light Crossbow|XPHB}, {@item The Red Axe|DMG}',
    );
  });

  it('lists the other names of a deity', () => {
    expect(formatDeityNames(['Asmodai', 'Lord of Nessus'])).toBe(
      'Asmodai, Lord of Nessus',
    );
    expect(formatDeityNames(undefined)).toBe('');
  });

  it('rates hazards by levels and threat', () => {
    const rating = [{ tier: 1, threat: 'deadly' }, { threat: 'nuisance' }, { tier: 9 }];
    expect(formatHazardRating(rating)).toBe('Deadly (levels 1-4), Nuisance');
    expect(formatHazardRating(rating, 'pl')).toBe('Zabójcze (poziomy 1-4), Uciążliwe');
    expect(formatHazardRating([{ threat: 'odd' }])).toBe('odd');
    expect(formatHazardRating(undefined)).toBe('');
  });

  it('writes every part of a trap', () => {
    const raw = {
      hauntBonus: '+2',
      trigger: ['Step.'],
      effect: ['Fall.'],
      duration: ['Long.'],
      initiative: 3,
      initiativeNote: 'losing ties',
      eActive: ['Blade.'],
      eDynamic: ['Faster.'],
      eConstant: ['Smoke.'],
      countermeasures: ['Oil.'],
    };
    const names = (locale?: 'en' | 'pl') =>
      trapEntries(raw, locale).map((entry) =>
        typeof entry === 'string' ? entry : entry.name,
      );
    expect(names()).toEqual([
      'Haunt Bonus',
      'Trigger',
      'Effect',
      'Duration',
      'Initiative',
      'Active Elements',
      'Dynamic Elements',
      'Constant Elements',
      'Countermeasures',
    ]);
    expect(names('pl')).toContain('Przeciwdziałanie');
    expect(trapEntries({ initiative: 3, initiativeNote: 'losing ties' })).toEqual([
      {
        type: 'entries',
        name: 'Initiative',
        entries: [
          'The trap acts on initiative count 20 and initiative count 10 (losing ties).',
        ],
      },
    ]);
    expect(trapEntries({ initiative: 1 }, 'pl')).toEqual([
      {
        type: 'entries',
        name: 'Inicjatywa',
        entries: ['Pułapka działa przy inicjatywie 10.'],
      },
    ]);
    expect(trapEntries({ trigger: [] })).toEqual([]);
  });

  it('lists the goal and the followers of a cult', () => {
    expect(
      cultEntries({ goal: { entry: 'Power.' }, cultists: {}, ability: { entry: '+2' } }),
    ).toEqual([
      {
        type: 'list',
        style: 'list-hang-notitle',
        items: [
          { type: 'item', name: 'Goals:', entry: 'Power.' },
          { type: 'item', name: 'Ability Score Adjustment:', entry: '+2' },
        ],
      },
    ]);
    expect(cultEntries({}, 'pl')).toEqual([]);
  });

  it('names allergens and dish types', () => {
    expect(formatAllergens(['milk', 'nuts', 'pollen'])).toBe('Milk, Nuts, pollen');
    expect(formatAllergens(['milk'], 'pl')).toBe('Mleko');
    expect(formatAllergens(undefined)).toBe('');
    expect(formatDishTypes(['bread'])).toBe('Bread');
    expect(formatDishTypes(['bread', 'soup'], 'pl')).toBe('Pieczywo, Zupa');
  });

  it('keeps the equipment and the notes of a recipe', () => {
    expect(recipeExtras({ equipment: ['Pan'], notes: [] })).toEqual({
      equipment: [
        {
          type: 'entries',
          name: 'Equipment',
          entries: [{ type: 'list', items: ['Pan'] }],
        },
      ],
      notes: [],
    });
    expect(
      recipeExtras({ equipment: [], notes: ['Stir.'] }, 'pl').notes[0],
    ).toMatchObject({ name: 'Uwagi kucharza' });
  });

  it('groups the parts of a vehicle', () => {
    const raw = {
      trait: [{ name: 'Billowing', entries: ['Smoke.'] }],
      action: ['It can act.'],
      control: [{ name: 'Helm', ac: 16, hp: 50, crew: 1, entries: ['Steer.'] }],
      movement: [
        {
          name: 'Sails',
          hp: 100,
          hpNote: '-10 ft. speed per 25 damage taken',
          speed: [{ mode: 'water', entries: ['45 ft.'] }, { mode: 'odd' }],
        },
      ],
      station: [{ name: 'Gunner', action: [{ name: 'Shoot', entries: ['Bang.'] }, {}] }],
      actionStation: [{ entries: ['Bite.'] }],
      reaction: [{ name: 'Dodge' }],
    };
    expect(vehicleGroups(raw)).toEqual([
      { kind: 'traits', sections: [{ name: 'Billowing', entries: ['Smoke.'] }] },
      { kind: 'actions', sections: [{ name: '', entries: ['It can act.'] }] },
      {
        kind: 'control',
        sections: [{ name: 'Helm', entries: ['AC 16, HP 50, Crew 1', 'Steer.'] }],
      },
      {
        kind: 'movement',
        sections: [
          {
            name: 'Sails',
            entries: [
              'HP 100 (-10 ft. speed per 25 damage taken)',
              { type: 'entries', name: 'Speed (water)', entries: ['45 ft.'] },
              { type: 'entries', name: 'odd', entries: [] },
            ],
          },
        ],
      },
      {
        kind: 'stations',
        sections: [
          {
            name: 'Gunner',
            entries: [
              { type: 'entries', name: 'Shoot', entries: ['Bang.'] },
              { type: 'entries', name: '', entries: [] },
            ],
          },
          { name: '', entries: ['Bite.'] },
        ],
      },
      { kind: 'reactions', sections: [{ name: 'Dodge', entries: [] }] },
    ]);
    const polish = JSON.stringify(vehicleGroups(raw, 'pl'));
    expect(polish).toContain('KP 16, PW 50, Załoga 1');
    expect(polish).toContain('-10 stóp szybkości za każde 25 otrzymanych obrażeń');
    expect(vehicleGroups({})).toEqual([]);
  });

  it('reads the armor and hit points of a vehicle', () => {
    expect(vehicleArmor({ hull: { ac: 15 } })).toBe('15');
    expect(vehicleArmor({ ac: 12 })).toBe('12');
    expect(vehicleArmor({ ac: { ac: 13 } })).toBe('13');
    expect(vehicleArmor({})).toBe('');
    expect(vehicleArmor({ vehicleType: 'INFWAR' })).toBe('19');
    expect(vehicleArmor({ vehicleType: 'INFWAR', dex: 14 })).toBe(
      '21 (19 while motionless)',
    );
    expect(vehicleArmor({ vehicleType: 'INFWAR', dex: 14 }, 'pl')).toBe(
      '21 (19 w bezruchu)',
    );
    expect(vehicleHitPoints({})).toBe('');
    expect(vehicleHitPoints({ hp: 30 })).toBe('30');
    expect(vehicleHitPoints({ hp: { average: 40 } })).toBe('40');
    expect(vehicleHitPoints({ hull: { hp: 300, dt: 15 } })).toBe(
      '300 (damage threshold 15)',
    );
    expect(vehicleHitPoints({ hp: { hp: 30, dt: 5, mt: 10 } }, 'pl')).toBe(
      '30 (próg obrażeń 5, próg awarii 10)',
    );
    expect(vehicleHitPoints({ hp: { hp: 30, dt: 5, mt: 10 } })).toBe(
      '30 (damage threshold 5, mishap threshold 10)',
    );
  });
});

describe('armor notes in Polish', () => {
  it.each([
    ['natural armor', 'naturalny pancerz'],
    ['leather armor, shield', 'skórzana zbroja, tarcza'],
    ['with mage armor', 'z zaklęciem Zbroja Maga'],
    ['+1 studded leather', 'ćwiekowana skóra +1'],
    ['+2 unknown plating', '+2 unknown plating'],
    ['13 + PB (natural armor)', '13 + PB (naturalny pancerz)'],
    ["11 + the spell's level", '11 + krąg zaklęcia'],
    ['odd shell', 'odd shell'],
  ])('%s', (note, polish) => {
    expect(polishArmorNote(note)).toBe(polish);
  });
});
