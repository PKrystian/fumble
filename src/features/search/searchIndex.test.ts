import { describe, expect, it, vi } from 'vitest';
import { fumbleHomebrewItems } from '@/features/homebrew/fumbleContent';
import {
  buildPool,
  buildToolResults,
  loadSearchIndex,
  scoreResult,
  searchResults,
  type SearchResult,
} from './searchIndex';

const result = (name: string, englishName?: string): SearchResult => ({
  kind: 'compendium',
  id: name.toLowerCase().replaceAll(' ', '-'),
  name,
  ...(englishName ? { englishName } : {}),
  subtitle: '',
  categoryLabel: 'Spells',
  to: '/compendium/spells/example',
});

describe('search index scoring', () => {
  it('ranks exact, prefix, word and substring matches', () => {
    expect(scoreResult(result('Fireball'), 'fireball')).toBe(100);
    expect(scoreResult(result('Fire Bolt'), 'fire')).toBe(80);
    expect(scoreResult(result('Greater Fire Shield'), 'fire')).toBe(60);
    expect(scoreResult(result('Wildfire Spirit'), 'fire')).toBe(40);
    expect(scoreResult(result('Magic Missile'), 'fire')).toBe(0);
  });

  it('lists tools in both languages and finds them by description', () => {
    const english = buildToolResults('en');
    expect(english[0]).toEqual({
      kind: 'tool',
      id: '/compendium',
      name: 'Compendium',
      subtitle: 'Open every available reference category from one searchable index.',
      categoryLabel: 'Tool',
      to: '/compendium',
      keywords: 'Open every available reference category from one searchable index.',
    });
    expect(searchResults(english, 'dice roller')[0]?.to).toBe('/dice');
    expect(searchResults(english, 'treasure').map((item) => item.to)).toEqual([
      '/dm/treasury',
      '/dm/loot',
    ]);
    expect(searchResults(english, 'zzz')).toEqual([]);

    const polish = buildToolResults('pl');
    const dice = polish.find((item) => item.to === '/dice');
    expect(dice).toMatchObject({
      name: 'Rzuty kośćmi',
      englishName: 'Dice Roller',
      categoryLabel: 'Narzędzie',
    });
    expect(polish.find((item) => item.to === '/wiki')).not.toHaveProperty('englishName');
    expect(searchResults(polish, 'kosci').map((item) => item.to)).toContain('/dice');
    expect(searchResults(polish, 'inicjatywa')[0]?.to).toBe('/dm/initiative');
    expect(scoreResult(dice!, 'skroty')).toBe(20);
    expect(scoreResult(dice!, 'sk')).toBe(0);
    expect(
      searchResults(
        [result('Kości Roc'), result('Kościana Naga'), ...polish],
        'kosci',
      ).map((item) => item.name),
    ).toEqual(['Rzuty kośćmi', 'Ekran MG', 'Kości Roc', 'Kościana Naga']);
  });

  it('matches localized entries by their English names and respects the limit', () => {
    const pool = [
      result('Kula Ognia', 'Fireball'),
      result('Fire Bolt'),
      result('Wildfire Spirit'),
      result('Magic Missile'),
    ];

    expect(searchResults(pool, 'fire', 2).map((entry) => entry.name)).toEqual([
      'Fire Bolt',
      'Kula Ognia',
    ]);
    expect(searchResults(pool, '   ')).toEqual([]);
  });

  it('finds names with typing mistakes before partial matches', () => {
    const pool = [
      result('Magic Circle'),
      { ...result('Magic Misile'), to: '/compendium/recipes/misile' },
      result('Magiczny Pocisk', 'Magic Missile'),
    ];
    const names = (query: string) => searchResults(pool, query).map(({ name }) => name);
    expect(names('magic missle')[0]).toBe('Magiczny Pocisk');
    expect(names('magczny pocsk')).toEqual(['Magiczny Pocisk']);
    expect(names('zzz')).toEqual([]);
    expect(names('magic zzzzz')).toContain('Magic Circle');
  });

  it('finds words in any order and offers partial matches only as a last resort', () => {
    const pool = ['Usu\u0144 Kl\u0105tw\u0119', 'Czerwony Smok', 'Smok'].map((name) => ({
      kind: 'compendium' as const,
      id: name,
      name,
      subtitle: '',
      categoryLabel: '',
      to: '/',
    }));
    const names = (query: string) =>
      searchResults(pool, query).map((result) => result.name);
    expect(names('smok czerwony')).toEqual(['Czerwony Smok']);
    expect(names('zdj\u0119cie kl\u0105twy')).toEqual(['Usu\u0144 Kl\u0105tw\u0119']);
    expect(names('smok niebieski')).toEqual(['Smok', 'Czerwony Smok']);
    expect(names('czarny kot i pies')).toEqual([]);
  });

  it('matches Polish names without diacritics', () => {
    expect(searchResults([result('Człowiek')], 'Czlow')).toEqual([
      expect.objectContaining({ name: 'Człowiek' }),
    ]);
  });

  it('keeps Fumble entries out of the pool until enabled', () => {
    const fumble = fumbleHomebrewItems('en').find((item) => item.id === 'flanking')!;
    const index = {
      categories: [{ id: 'rules', label: 'Rules', items: [fumble] }],
      wiki: [],
    };

    expect(buildPool(index, 'all', 'en')).toEqual([]);
    expect(buildPool(index, 'all', 'en', true)).toEqual([
      expect.objectContaining({ name: 'Flanking', to: '/compendium/rules/flanking' }),
    ]);
  });

  it('compacts prebuilt entries, indexes wiki variants and reuses a cached promise', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          categories: [
            {
              id: 'spells',
              items: [
                {
                  id: 'indexed-spell',
                  name: 'Indexed Spell',
                  englishName: 'Indexed Spell English',
                  source: 'XPHB',
                  otherVersions: [
                    { id: 'legacy', source: 'PHB' },
                    { id: 'invalid' },
                    null,
                  ],
                  entries: ['large data omitted'],
                },
                {
                  id: 'sparse-indexed-item',
                  name: 'Sparse Indexed Item',
                  source: 'XPHB',
                  otherVersions: { invalid: true },
                },
              ],
            },
          ],
          wiki: [
            { campaignId: 'campaign', slug: 'with-campaign', title: 'With Campaign' },
            { slug: 'without-campaign', title: 'Without Campaign', category: 'Lore' },
          ],
        }),
      }),
    );

    const first = loadSearchIndex('pl');
    expect(loadSearchIndex('pl')).toBe(first);
    const index = await first;

    expect(index.categories[0]!.items[0]).toMatchObject({
      id: 'indexed-spell',
      englishName: 'Indexed Spell English',
      otherVersions: [{ id: 'legacy', source: 'PHB' }],
    });
    expect(index.wiki).toEqual([
      expect.objectContaining({
        id: 'campaign/with-campaign',
        to: '/wiki/campaign/with-campaign',
      }),
      expect.objectContaining({
        id: 'without-campaign',
        subtitle: 'Lore',
        to: '/wiki/without-campaign',
      }),
    ]);
  });

  it('builds routes for subclasses and unknown categories', () => {
    const pool = buildPool(
      {
        categories: [
          {
            id: 'classes',
            label: 'Classes',
            items: [
              {
                id: 'zerth-warrior',
                name: 'Zerth Warrior',
                source: 'Fumble',
                srd: false,
                isSubclass: true,
                className: 'Monk',
              } as never,
            ],
          },
          {
            id: 'unknown',
            label: 'Unknown',
            items: [{ id: 'custom', name: 'Custom', source: 'HB', srd: false }],
          },
        ],
        wiki: [],
      },
      'all',
      'en',
    );

    expect(pool).toEqual([
      expect.objectContaining({
        name: 'Zerth Warrior',
        to: '/compendium/classes/monk/zerth-warrior',
      }),
      expect.objectContaining({ name: 'Custom', to: '/homebrew' }),
    ]);
  });

  it('finds tools and rules by common names and abbreviations', () => {
    const pool = (locale: 'en' | 'pl') => [
      ...buildToolResults(locale),
      ...[
        ['classes/warlock', 'Czarownik', 'Warlock'],
        ['classes/ranger', 'Łowca', 'Ranger'],
        ['bestiary/scout', 'Tropiciel', 'Scout'],
        ['rules/armor-class', 'Klasa Pancerza', 'Armor Class'],
        ['rules/ability-score-and-modifier', 'Wartość cechy', 'Ability Score'],
        ['species', 'Gatunki', 'Species'],
        ['bestiary/usamigaras', 'Mag Usamigarasa', 'Mage of Usamigaras'],
        ['spells/thaumaturgy', 'Motyw', 'Motif'],
        ['recipes/feywild-eggs', 'Jajka', 'Feywild Eggs'],
        ['items/feywild-shard', 'Odłamek Krainy', 'Feywild Shard'],
        ['actions/hide', 'Ukrycie się', 'Hide'],
      ].map(([to, name, englishName]) => ({
        ...result(name!, englishName),
        id: to!,
        to: `/compendium/${to}`,
      })),
    ];
    const first = (term: string, locale: 'en' | 'pl' = 'pl') =>
      searchResults(pool(locale), term, 10)[0]?.to;
    expect(first('zręczność')).toBe('/compendium/rules/ability-score-and-modifier');
    expect(first('dexterity', 'en')).toBe('/compendium/rules/ability-score-and-modifier');
    expect(first('czarnoksiężnik')).toBe('/compendium/classes/warlock');
    expect(first('kp')).toBe('/compendium/rules/armor-class');
    expect(first('AC', 'en')).toBe('/compendium/rules/armor-class');
    expect(first('rasa')).toBe('/compendium/species');
    expect(first('pdf')).toBe('/character');
    expect(first('5e')).toBe('/compare');
    expect(first('tekst')).toBe('/settings');
    expect(first('feywild')).toBe('/compendium/items/feywild-shard');
    expect(first('ukrywanie')).toBe('/compendium/actions/hide');
    expect(first('hiding', 'en')).toBe('/compendium/actions/hide');
    expect(first('czarnoksię')).toBe('/compendium/classes/warlock');
    expect(
      searchResults(pool('pl'), 'tropiciel', 2)
        .map(({ to }) => to)
        .sort(),
    ).toEqual(['/compendium/bestiary/scout', '/compendium/classes/ranger']);
    expect(
      searchResults(pool('pl'), 'motyw', 2)
        .map(({ to }) => to)
        .sort(),
    ).toEqual(['/compendium/spells/thaumaturgy', '/settings']);
  });
});
