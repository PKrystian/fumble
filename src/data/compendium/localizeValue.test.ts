import { describe, expect, it } from 'vitest';
import { localizeCompendiumValue, repairLocalizedMeasurements } from './localizeValue';

describe('localizeCompendiumValue', () => {
  it('localizes known untranslated Polish overlay values', () => {
    expect(localizeCompendiumValue('Standard', 'pl', 'languageType')).toBe('Standardowy');
    expect(localizeCompendiumValue('Mały lub Mały', 'pl', 'objectSize')).toBe(
      'Malutki lub Mały',
    );
    expect(localizeCompendiumValue('Zaklęcie zaklęć', 'pl', 'vehicleType')).toBe(
      'Spelljammer',
    );
    expect(localizeCompendiumValue('status', 'pl', 'kind')).toBe('status');
    expect(localizeCompendiumValue('Mały lub Mały', 'pl', 'size')).toBe(
      'Malutki lub Mały',
    );
    expect(
      localizeCompendiumValue('Concentration, up to 1 minute', 'pl', 'duration'),
    ).toBe('Koncentracja, do 1 minuty');
    expect(localizeCompendiumValue('Transmutation', 'pl', 'school')).toBe('Przemiana');
    expect(localizeCompendiumValue('Two-Handed, Heavy', 'pl', 'properties')).toBe(
      'Dwuręczna, Ciężka',
    );
  });

  it('keeps English and unknown values unchanged', () => {
    expect(localizeCompendiumValue('Standard', 'en', 'languageType')).toBe('Standard');
    expect(localizeCompendiumValue('Custom', 'pl', 'languageType')).toBe('Custom');
    expect(localizeCompendiumValue(undefined, 'pl', 'languageType')).toBeUndefined();
  });

  it('repairs translated measurement values without changing the unit language', () => {
    expect(
      repairLocalizedMeasurements(
        'The target is within 90 feet.',
        'Cel jest w odległości 30 metrów.',
      ),
    ).toBe('Cel jest w odległości 90 stóp.');
    expect(
      repairLocalizedMeasurements(
        'Range 10 feet or 1 mile.',
        'Zasięg 3 stóp lub 1 mila.',
      ),
    ).toBe('Zasięg 10 stóp lub 1 mila.');
    expect(
      repairLocalizedMeasurements('Within 1,000 feet.', 'W promieniu 1000 stóp.'),
    ).toBe('W promieniu 1000 stóp.');
    expect(
      repairLocalizedMeasurements('Above 20,000 feet.', 'Powyżej 6000 metrów.'),
    ).toBe('Powyżej 20 000 stóp.');
    expect(repairLocalizedMeasurements('No distance.', 'Brak odległości.')).toBe(
      'Brak odległości.',
    );
  });

  it('localizes shared Fumble metadata', () => {
    expect(localizeCompendiumValue('Medium or Small', 'pl', 'size')).toBe(
      'Średni lub Mały',
    );
    expect(localizeCompendiumValue('Construct (Talent)', 'pl', 'creatureType')).toBe(
      'Konstrukt (Talent)',
    );
    expect(localizeCompendiumValue('Humanoid', 'pl', 'creatureType')).toBe('Humanoid');
    expect(
      localizeCompendiumValue(
        '30 ft.; Climb 30 ft. (Land only); Fly 40 ft. (Air only); Swim 30 ft. (Water only); Burrow 20 ft.',
        'pl',
        'speed',
      ),
    ).toBe(
      '30 stóp; wspinaczka 30 stóp (tylko ląd); lot 40 stóp (tylko powietrze); pływanie 30 stóp (tylko woda); kopanie 20 stóp',
    );
    expect(localizeCompendiumValue('5 ft., fly 40 ft. (hover)', 'pl', 'speed')).toBe(
      '5 stóp, lot 40 stóp (zawis)',
    );
    expect(localizeCompendiumValue('120 feet (120-foot cone)', 'pl', 'range')).toBe(
      '120 stóp (stożek 120 stóp)',
    );
    expect(localizeCompendiumValue('30/120 ft.', 'pl', 'range')).toBe('30/120 stóp');
    expect(localizeCompendiumValue('1 bonus', 'pl', 'castingTime')).toBe(
      '1 akcja dodatkowa',
    );
    expect(localizeCompendiumValue('Action', 'pl', 'castingTime')).toBe('Akcja');
    expect(localizeCompendiumValue('1 action', 'pl', 'castingTime')).toBe('1 akcja');
    expect(localizeCompendiumValue('2 reaction', 'pl', 'castingTime')).toBe('2 reakcja');
    expect(
      localizeCompendiumValue('Reaction after the trigger', 'pl', 'castingTime'),
    ).toBe('Reakcja po wyzwalaczu');
    expect(localizeCompendiumValue('1 minute', 'pl', 'castingTime')).toBe('1 minuta');
    expect(localizeCompendiumValue('2 minutes', 'pl', 'castingTime')).toBe('2 minut');
    expect(localizeCompendiumValue('1 foot', 'pl', 'castingTime')).toBe('1 stopa');
    expect(localizeCompendiumValue('2 feet', 'pl', 'castingTime')).toBe('2 stóp');
    expect(localizeCompendiumValue('1 mile', 'pl', 'castingTime')).toBe('1 mila');
    expect(localizeCompendiumValue('2 miles', 'pl', 'castingTime')).toBe('2 mil');
    expect(localizeCompendiumValue('1 hour', 'pl', 'castingTime')).toBe('1 godzina');
    expect(localizeCompendiumValue('2 hours', 'pl', 'castingTime')).toBe('2 godzin');
    expect(localizeCompendiumValue('1 day', 'pl', 'castingTime')).toBe('1 dzień');
    expect(localizeCompendiumValue('2 days', 'pl', 'castingTime')).toBe('2 dni');
    expect(
      localizeCompendiumValue(
        'Reaction, which you take when a creature within range is reduced to 0 Hit Points or fails a Death Saving Throw',
        'pl',
        'castingTime',
      ),
    ).toBe(
      'Reakcja, którą wykonujesz, gdy stworzenie w zasięgu zostanie zredukowane do 0 PW lub nie zda rzutu obronnego przed śmiercią',
    );
    expect(localizeCompendiumValue('24 hours or 366 days', 'pl', 'duration')).toBe(
      '24 godziny lub 366 dni',
    );
    expect(localizeCompendiumValue('Adventuring Gear', 'pl', 'type')).toBe(
      'Ekwipunek podróżny',
    );
    expect(
      localizeCompendiumValue(
        'Uncommon (+1), Rare (+2), or Very Rare (+3)',
        'pl',
        'rarity',
      ),
    ).toBe('Niepospolita (+1), rzadka (+2) lub bardzo rzadka (+3)');
    expect(localizeCompendiumValue('Finesse, Light, Loading', 'pl', 'properties')).toBe(
      'Finezja, Lekka, Ładowanie',
    );
    expect(localizeCompendiumValue('Fighting Style, FS:P', 'pl', 'featureType')).toBe(
      'Styl walki, FS:P',
    );
    expect(localizeCompendiumValue('120 feet (120-foot cone)', 'en', 'range')).toBe(
      '120 feet (120-foot cone)',
    );
  });

  it('localizes damage types and legacy damage labels', () => {
    expect(localizeCompendiumValue('Force', 'pl', 'damageType')).toBe('Moc');
    expect(localizeCompendiumValue('Błyskawica; Grzmot', 'pl', 'resistances')).toBe(
      'Piorun; Gromu',
    );
    expect(localizeCompendiumValue('1d8 siłowe; 2d6 psychiczny', 'pl', 'damage')).toBe(
      '1d8 moc; 2d6 psychiczne',
    );
    expect(
      localizeCompendiumValue('obrażenia od mocy; obrażenia od gromu', 'pl', 'immune'),
    ).toBe('obrażenia od mocy; obrażenia od gromu');
    expect(localizeCompendiumValue('Force; Lightning', 'en', 'resistances')).toBe(
      'Force; Lightning',
    );
  });

  it('localizes secondary stat-block and metadata fields', () => {
    expect(localizeCompendiumValue('Common, Elvish', 'pl', 'languages')).toBe(
      'Wspólny, Elficki',
    );
    expect(localizeCompendiumValue('Urban, Underdark', 'pl', 'habitat')).toBe(
      'Miejski, Podmrok',
    );
    expect(
      localizeCompendiumValue(
        'Acheron, Any, Astral, Beastlands, Earth, Elemental Chaos, Ethereal, Fire, Gehenna, Mechanus, Water',
        'pl',
        'habitat',
      ),
    ).toBe(
      'Acheron, Dowolne, Plan Astralny, Kraina Bestii, Ziemia, Chaos Żywiołów, Plan Eteryczny, Ogień, Gehenna, Mechanus, Woda',
    );
    expect(localizeCompendiumValue('Woda', 'pl', 'habitat')).toBe('Woda');
    expect(localizeCompendiumValue('Implements, Individual', 'pl', 'treasure')).toBe(
      'Narzędzia, Indywidualny',
    );
    expect(localizeCompendiumValue('poisoned; prone', 'pl', 'conditionImmunities')).toBe(
      'zatruty; powalony',
    );
    expect(
      localizeCompendiumValue('darkvision 60 ft., Passive Perception 12', 'pl', 'senses'),
    ).toBe('widzenie w ciemności 60 stóp, Pasywna Percepcja 12');
    expect(localizeCompendiumValue('Life, Trickery', 'pl', 'domains')).toBe(
      'Życie, Oszustwo',
    );
    expect(localizeCompendiumValue('4 as a snack', 'pl', 'serves')).toBe(
      '4 jako przekąska',
    );
    expect(localizeCompendiumValue('Krwawy, Podmrocze', 'pl', 'habitat')).toBe(
      'Krwawy, Podmrok',
    );
    expect(localizeCompendiumValue('Niezrozumiały', 'pl', 'space')).toBe('Ciasna');
    expect(localizeCompendiumValue('Umożliwiać, Zbiór', 'pl', 'orders')).toBe(
      'Wzmacnianie, Zbiory',
    );
    expect(localizeCompendiumValue('Grunt, Przestrzeń', 'pl', 'terrain')).toBe(
      'Ląd, Kosmos',
    );
    expect(
      localizeCompendiumValue(
        'paraliż; skamienienie; leżenie',
        'pl',
        'conditionImmunities',
      ),
    ).toBe('sparaliżowany; skamieniały; powalony');
    expect(localizeCompendiumValue('Arcana, Naciągnięcie', 'pl', 'domains')).toBe(
      'Arkana, Oszustwo',
    );
    expect(localizeCompendiumValue('4 jako przekąskę', 'pl', 'serves')).toBe(
      '4 jako przekąska',
    );
    expect(
      localizeCompendiumValue(
        '{@filter Krwawy|bestiary|environment=mountain}, {@filter Urban|bestiary|environment=urban}',
        'pl',
        'habitat',
      ),
    ).toBe(
      '{@filter Krwawy|bestiary|environment=mountain}, {@filter Miejski|bestiary|environment=urban}',
    );
    expect(
      localizeCompendiumValue('rozumie Gianta i Common, ale nie mówi', 'pl', 'languages'),
    ).toBe('rozumie Olbrzymi i Wspólny, ale nie mówi');
    expect(localizeCompendiumValue('telepathy 120 ft.', 'pl', 'languages')).toBe(
      'telepatia 120 stóp',
    );
    expect(
      localizeCompendiumValue('Str +17, Con +15, Int +13, Cha +16', 'pl', 'saves'),
    ).toBe('Sił +17, Kon +15, Int +13, Cha +16');
    expect(
      localizeCompendiumValue(
        'Insight +14, Perception +22, Persuasion +18',
        'pl',
        'skills',
      ),
    ).toBe('Intuicja +14, Percepcja +22, Perswazja +18');
    expect(localizeCompendiumValue('4 (XP 1,100; PB +2)', 'pl', 'crDisplay')).toBe(
      '4 (PD 1100; Premia biegłości +2)',
    );
    expect(
      localizeCompendiumValue(
        '21 (PD 33,000, or 41,000 in lair; Premia biegłości +7)',
        'pl',
        'crDisplay',
      ),
    ).toBe('21 (PD 33\u00a0000 lub 41\u00a0000 w legowisku; Premia biegłości +7)');
  });

  it('covers sparse metadata fields and localization fallbacks', () => {
    expect(localizeCompendiumValue('', 'pl', 'languageType')).toBe('');
    expect(localizeCompendiumValue('Unknown (Custom)', 'pl', 'creatureType')).toBe(
      'Unknown (Custom)',
    );
    expect(localizeCompendiumValue(' (Custom)', 'pl', 'creatureType')).toBe(' (Custom)');
    expect(localizeCompendiumValue(' force ', 'pl', 'damage')).toBe(' moc ');
    expect(localizeCompendiumValue('Fighting Style, Unknown', 'pl', 'featureType')).toBe(
      'Styl walki, Unknown',
    );
    expect(localizeCompendiumValue('Arcana, Unknown', 'pl', 'typicalSpeakers')).toBe(
      'Arcana, Unknown',
    );
    expect(localizeCompendiumValue('Carnivore, Unknown', 'pl', 'diet')).toBe(
      'Carnivore, Unknown',
    );
    for (const [value, local] of [
      ['1 minute', '1 minuta'],
      ['1 hour', '1 godzina'],
      ['1 day', '1 dzień'],
      ['2 hours', '2 godziny'],
      ['12 hours', '12 godzin'],
      ['Concentration, up to 1 day', 'Koncentracja, do 1 dnia'],
      ['Concentration, up to 2 hours', 'Koncentracja, do 2 godzin'],
    ])
      expect(localizeCompendiumValue(value, 'pl', 'duration')).toBe(local);
    expect(localizeCompendiumValue('Self', 'pl', 'range')).toBe('Własny');
    expect(localizeCompendiumValue('Self (point)', 'pl', 'range')).toBe('Własny');
    expect(localizeCompendiumValue('Self (15-foot cone)', 'pl', 'range')).toBe(
      'Własny (stożek o długości 15 stóp)',
    );
    expect(localizeCompendiumValue('Self (5-mile radius)', 'pl', 'range')).toBe(
      'Własny (promień 5 mil)',
    );
    expect(
      localizeCompendiumValue('Until dispelled or triggered', 'pl', 'duration'),
    ).toBe('Do rozproszenia lub wyzwolenia');
    expect(localizeCompendiumValue('Up to 1 hour', 'pl', 'duration')).toBe(
      'Do 1 godziny',
    );
    expect(localizeCompendiumValue('Touch', 'pl', 'range')).toBe('Dotyk');
    expect(localizeCompendiumValue('Sight', 'pl', 'range')).toBe('Zasięg wzroku');
    expect(localizeCompendiumValue('Special', 'pl', 'range')).toBe('Specjalny');
    expect(localizeCompendiumValue('Unlimited', 'pl', 'range')).toBe('Nieograniczony');
    expect(localizeCompendiumValue('Instantaneous', 'pl', 'duration')).toBe(
      'Natychmiastowa',
    );
    expect(localizeCompendiumValue('Special', 'pl', 'duration')).toBe('Specjalna');
    expect(localizeCompendiumValue('Until dispelled', 'pl', 'duration')).toBe(
      'Do rozproszenia',
    );
    expect(localizeCompendiumValue('Reaction', 'pl', 'castingTime')).toBe('Reakcja');
  });
});
