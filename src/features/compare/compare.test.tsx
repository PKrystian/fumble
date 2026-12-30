import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  comparePairFor,
  comparePairs,
  compareRows,
  relatedPairs,
  isCompareCategory,
  textChanged,
  type ComparableItem,
  type CompareFormat,
} from './compare';
import { CompareIndexPage } from './CompareIndexPage';
import { ComparePage } from './ComparePage';

const mocks = vi.hoisted(() => ({
  status: 'ready' as 'ready' | 'loading' | 'error',
  items: {} as Record<string, unknown[]>,
}));

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id }),
}));
vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: (category: { id: string }) => ({
    status: mocks.status,
    items: mocks.items[category.id] ?? [],
  }),
}));

const modernFireball: ComparableItem = {
  id: 'fireball',
  name: 'Fireball',
  source: 'XPHB',
  srd: true,
  level: 3,
  school: 'Evocation',
  range: '150 feet',
  concentration: false,
  classes: ['Sorcerer', 'Wizard'],
  components: 'V, S, M (a ball of bat guano and sulfur)',
  entries: ['A bright streak {@b flashes}.'],
  entriesHigherLevel: [
    { type: 'entries', name: 'Using a Higher-Level Spell Slot', entries: ['More.'] },
  ],
  otherVersions: [{ id: 'fireball-phb', source: 'PHB' }],
};
const legacyFireball: ComparableItem = {
  ...modernFireball,
  id: 'fireball-phb',
  source: 'PHB',
  srd: false,
  hidden: true,
  components: 'V, S, M (a tiny ball of bat guano and sulfur)',
  entries: ['A bright streak flashes.'],
  otherVersions: [{ id: 'fireball', source: 'XPHB' }],
};
const shield: ComparableItem = {
  id: 'shield',
  name: 'Shield',
  source: 'XPHB',
  srd: true,
  level: 0,
  range: '',
  otherVersions: [{ id: 'shield-phb', source: 'PHB' }],
};
const shieldOld: ComparableItem = {
  ...shield,
  id: 'shield-phb',
  source: 'PHB',
  hidden: true,
};
const unpaired: ComparableItem[] = [
  {
    id: 'xge',
    name: 'Other',
    source: 'XGE',
    otherVersions: [{ id: 'fireball-phb', source: 'PHB' }],
  },
  {
    id: 'nosrd',
    name: 'No SRD',
    source: 'XPHB',
    srd: false,
    otherVersions: [{ id: 'fireball-phb', source: 'PHB' }],
  },
  {
    id: 'missing',
    name: 'Missing',
    source: 'XPHB',
    srd: true,
    otherVersions: [{ id: 'gone', source: 'PHB' }],
  },
  { id: 'lone', name: 'Lone', source: 'XPHB', srd: true },
];

const format: CompareFormat = {
  dice: (text) => text,
  yes: 'Yes',
  no: 'No',
  none: 'None',
  spellLevel: (level) => (level ? `Level ${level}` : 'Cantrip'),
  featureLevel: (level) => `Level ${level} features`,
};

function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/compare" element={<CompareIndexPage />} />
        <Route path="/compare/:category/:id" element={<ComparePage />} />
        <Route path="/compare/:category" element={<ComparePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('comparison data', () => {
  it('orders related comparisons by shared level and school', () => {
    const make = (id: string, level: number, school: string) => ({
      modern: { id, name: id, source: 'XPHB', level, school },
      legacy: { id: `${id}-phb`, name: id, source: 'PHB', hidden: true },
    });
    const current = make('fireball', 3, 'Evocation');
    const pairs = [
      current,
      make('zeta', 3, 'Evocation'),
      make('alpha', 1, 'Abjuration'),
      make('beta', 3, 'Illusion'),
      make('gamma', 1, 'Evocation'),
      { modern: { id: 'plain', name: 'plain', source: 'XPHB' }, legacy: current.legacy },
    ];
    expect(relatedPairs(pairs, current).map((pair) => pair.modern.id)).toEqual([
      'zeta',
      'beta',
      'gamma',
      'alpha',
      'plain',
    ]);
    expect(relatedPairs(pairs, current, 2)).toHaveLength(2);
  });

  it('pairs only visible SRD 2024 entries with their hidden 2014 printing', () => {
    const items = [modernFireball, legacyFireball, shield, shieldOld, ...unpaired];
    expect(comparePairs(items).map((pair) => pair.modern.id)).toEqual([
      'fireball',
      'shield',
    ]);
    expect(comparePairFor(items, 'fireball-phb')?.modern.id).toBe('fireball');
    expect(comparePairFor(items, 'lone')).toBeNull();
    expect(isCompareCategory('spells')).toBe(true);
    expect(isCompareCategory('items')).toBe(false);
    expect(isCompareCategory(undefined)).toBe(false);
  });

  it('lists rule details and marks what changed', () => {
    const rows = compareRows(
      'spells',
      { modern: modernFireball, legacy: legacyFireball },
      format,
    );
    expect(rows.find((row) => row.field === 'level')).toMatchObject({
      legacy: 'Level 3',
      changed: false,
    });
    expect(rows.find((row) => row.field === 'components')).toMatchObject({
      changed: true,
    });
    expect(rows.find((row) => row.field === 'concentration')?.modern).toBe('No');
    expect(rows.find((row) => row.field === 'ritual')?.modern).toBe('None');
    expect(rows.find((row) => row.field === 'classes')?.modern).toBe('Sorcerer, Wizard');
    expect(textChanged({ modern: modernFireball, legacy: legacyFireball })).toBe(true);
    expect(textChanged({ modern: shield, legacy: shieldOld })).toBe(false);
    expect(
      compareRows(
        'spells',
        { modern: { ...shield, level: 0, ritual: true }, legacy: shieldOld },
        format,
      )
        .slice(0, 1)
        .concat(),
    ).toEqual([{ field: 'level', legacy: 'Cantrip', modern: 'Cantrip', changed: false }]);
  });

  it('compares class features level by level', () => {
    const modern = {
      ...shield,
      hitDie: 'd12',
      features: [
        { level: 1, name: 'Rage' },
        { level: 1, name: 'Weapon Mastery' },
        { level: 9, name: 'Brutal Strike' },
        { level: 2 },
      ],
    };
    const legacy = {
      ...shieldOld,
      hitDie: 'd12',
      features: [
        { level: 1, name: 'Rage' },
        { level: 3, name: 'Primal Path' },
      ],
    };
    const swapped = {
      ...shieldOld,
      features: [
        { level: 1, name: 'Weapon Mastery' },
        { level: 1, name: 'Rage' },
      ],
    };
    expect(
      compareRows('classes', { modern, legacy: swapped }, format).find(
        (row) => row.field === 'level-1',
      ),
    ).toMatchObject({ legacy: 'Weapon Mastery, Rage', changed: false });
    const rows = compareRows('classes', { modern, legacy }, format);
    expect(rows.filter((row) => row.field.startsWith('level-'))).toEqual([
      {
        field: 'level-1',
        label: 'Level 1 features',
        legacy: 'Rage',
        modern: 'Rage, Weapon Mastery',
        changed: true,
      },
      {
        field: 'level-3',
        label: 'Level 3 features',
        legacy: 'Primal Path',
        modern: 'None',
        changed: true,
      },
      {
        field: 'level-9',
        label: 'Level 9 features',
        legacy: 'None',
        modern: 'Brutal Strike',
        changed: true,
      },
    ]);
    expect(
      compareRows('classes', { modern: shield, legacy: shieldOld }, format),
    ).toHaveLength(6);
    expect(
      compareRows(
        'classes',
        {
          modern: { ...shield, hitDie: 'd8', primaryAbility: 'Wisdom' },
          legacy: { ...shieldOld, hitDie: 'd8', primaryAbility: 'Wisdom' },
        },
        { ...format, dice: (value) => value.replace('d', 'k') },
      ).slice(0, 2),
    ).toMatchObject([
      { field: 'hitDie', modern: 'k8', changed: false },
      { field: 'primaryAbility', modern: 'Wisdom' },
    ]);
  });
});

describe('comparison pages', () => {
  beforeEach(() => {
    mocks.status = 'ready';
    mocks.items = {
      spells: [modernFireball, legacyFireball, shield, shieldOld],
      classes: [],
    };
  });

  it('shows a spell side by side with a summary of changes', () => {
    mount('/compare/spells/fireball');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Fireball: D&D 2014 vs 2024' }),
    ).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'What changed' });
    expect(
      within(summary)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Components: V, S, M (a tiny ball of bat guano and sulfur) in 2014, V, S, M (a ball of bat guano and sulfur) in 2024.',
      'The rules text was rewritten; compare both versions below.',
    ]);
    expect(screen.getAllByText('Changed')).toHaveLength(1);
    expect(screen.getByRole('region', { name: '2014 version' })).toHaveTextContent(
      'A bright streak flashes.',
    );
    expect(screen.getByRole('region', { name: '2024 version' })).toHaveTextContent(
      'Using a Higher-Level Spell Slot',
    );
    expect(screen.getByRole('link', { name: 'Open the 2024 version' })).toHaveAttribute(
      'href',
      '/compendium/spells/fireball/',
    );
    expect(screen.getByRole('link', { name: 'Open the 2014 version' })).toHaveAttribute(
      'href',
      '/compendium/spells/fireball-phb/',
    );
  });

  it('says when nothing changed', () => {
    mount('/compare/spells/shield');
    expect(
      screen.getByText('The rule details are the same in both versions.'),
    ).toBeVisible();
    expect(screen.getByText('None of the 9 rule details changed.')).toBeVisible();
  });

  it('adds a verdict, unchanged details, context, and related comparisons', () => {
    mount('/compare/spells/fireball');
    expect(screen.getByText('1 of 9 rule details changed.')).toBeVisible();
    expect(
      screen.getByText(/The 2024 Player's Handbook revised many spells/),
    ).toBeVisible();
    const same = screen.getByRole('region', { name: 'What stayed the same' });
    expect(within(same).getAllByRole('listitem')).toHaveLength(8);
    expect(within(same).getByText('Range: 150 feet.')).toBeVisible();
    const related = screen.getByRole('navigation', { name: 'More comparisons' });
    expect(
      within(related).getByRole('link', { name: 'Shield: D&D 2014 vs 2024' }),
    ).toHaveAttribute('href', '/compare/spells/shield/');
  });

  it('says when every detail changed and skips related links without other pairs', () => {
    mocks.items.feats = [
      {
        id: 'alert',
        name: 'Alert',
        source: 'XPHB',
        srd: true,
        category: 'Origin',
        prerequisite: 'None',
        otherVersions: [{ id: 'alert-phb', source: 'PHB' }],
      },
      {
        id: 'alert-phb',
        name: 'Alert',
        source: 'PHB',
        hidden: true,
        category: 'General',
        prerequisite: 'Level 4',
        otherVersions: [{ id: 'alert', source: 'XPHB' }],
      },
    ];
    mount('/compare/feats/alert');
    expect(screen.getByText('Every rule detail changed.')).toBeVisible();
    expect(screen.getByText('2 of 2 rule details changed.')).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'More comparisons' })).toBeNull();
  });

  it('hides full texts for classes', () => {
    mocks.items.classes = [
      {
        ...shield,
        id: 'fighter',
        name: 'Fighter',
        features: [{ level: 1, name: 'Second Wind' }],
        otherVersions: [{ id: 'fighter-phb', source: 'PHB' }],
      },
      { ...shieldOld, id: 'fighter-phb', name: 'Fighter' },
    ];
    mount('/compare/classes/fighter');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Fighter: D&D 2014 vs 2024' }),
    ).toBeVisible();
    expect(screen.queryByRole('region', { name: '2014 version' })).toBeNull();
    expect(screen.getByRole('rowheader', { name: /Level 1 features/ })).toBeVisible();
  });

  it('handles loading, errors, and unknown entries', () => {
    mocks.status = 'loading';
    const { unmount } = render(
      <MemoryRouter initialEntries={['/compare/spells/fireball']}>
        <Routes>
          <Route path="/compare/:category/:id" element={<ComparePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    unmount();
    mocks.status = 'error';
    mount('/compare/spells/fireball');
    expect(screen.getByText(/could not be loaded|failed/i)).toBeInTheDocument();
  });

  it('shows not found for unknown pages', () => {
    mount('/compare/spells/nothing');
    expect(screen.queryByRole('heading', { name: /2014 vs 2024/ })).toBeNull();
    mount('/compare/items/fireball');
    mount('/compare/spells');
    expect(screen.queryByRole('heading', { name: /2014 vs 2024/ })).toBeNull();
  });

  it('lists comparisons by category with search', () => {
    mount('/compare');
    expect(
      screen.getByRole('heading', { level: 1, name: 'D&D 2014 vs 2024' }),
    ).toBeVisible();
    const spells = screen.getByRole('region', { name: /Spells/ });
    expect(
      within(spells)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Fireball', 'Shield']);
    expect(screen.queryByRole('region', { name: /Classes/ })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'shi' } });
    expect(
      within(spells)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Shield']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(within(spells).getAllByRole('link')).toHaveLength(2);
  });

  it('shows loading and error states on the index', () => {
    mocks.status = 'loading';
    const { unmount } = render(
      <MemoryRouter>
        <CompareIndexPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByText('Loading...').length).toBeGreaterThan(0);
    unmount();
    mocks.status = 'error';
    render(
      <MemoryRouter>
        <CompareIndexPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/could not be loaded|failed/i).length).toBeGreaterThan(0);
  });
});
