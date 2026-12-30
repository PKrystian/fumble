import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Entry } from '@/data/compendium/entry';
import { EntryRenderer } from './EntryRenderer';

vi.mock('./ReferenceLink', () => ({
  ReferenceLink: ({
    category,
    slug,
    label,
    source = '',
  }: {
    category: string;
    slug: string;
    label: string;
    source?: string;
  }) => <a href={`/${category}/${slug}/${source}`}>{label}</a>,
}));

const show = (entries: Entry[]) =>
  render(
    <MemoryRouter>
      <EntryRenderer entries={entries} />
    </MemoryRouter>,
  );

describe('class options and formulas', () => {
  it('lists class options as links', () => {
    show([
      {
        type: 'options',
        entries: [
          { type: 'refOptionalfeature', optionalfeature: 'Parry|XPHB' },
          { type: 'refOptionalfeature', optionalfeature: 'Dueling' },
          { type: 'refFeat', feat: 'Blessed Warrior|XPHB' },
        ],
      },
    ]);
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Parry',
      'Dueling',
      'Blessed Warrior',
    ]);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/optionalfeatures/parry/XPHB',
      '/optionalfeatures/dueling/PHB',
      '/feats/blessed-warrior/XPHB',
    ]);
  });

  it('shows named options and features without a page as text', () => {
    show([
      {
        type: 'options',
        entries: [{ type: 'entries', name: 'Bear', entries: ['Rage.'] }],
      },
      { type: 'options' },
      {
        type: 'list',
        items: [
          {
            type: 'refSubclassFeature',
            subclassFeature: 'Field|Artificer|TCE|Armorer|TCE|3',
          },
          {
            type: 'refSubclassFeature',
            subclassFeature: 'Field|Artificer|TCE|Armorer|TCE|3|Pole',
          },
        ],
      },
      { type: 'refSubclassFeature' },
    ]);
    expect(screen.getByRole('heading', { name: 'Bear' })).toBeVisible();
    expect(screen.getByText('Rage.')).toBeVisible();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Field',
      'Pole',
    ]);
  });

  it('writes out save DC and attack formulas', () => {
    show([
      { type: 'abilityDc', name: 'Maneuver', attributes: ['str', 'dex'] },
      { type: 'abilityAttackMod', name: 'Spell', attributes: ['spellcasting'] },
      { type: 'abilityAttackMod', name: 'Melee', attributes: ['ul'] },
      { type: 'abilityDc' },
    ]);
    expect(
      screen.getByText(
        'Maneuver save DC = 8 + your Proficiency Bonus + your Strength or Dexterity modifier.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Spell attack modifier = your Proficiency Bonus + your spellcasting ability modifier.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(/^Melee attack modifier .*Strength modifier\.$/),
    ).toBeVisible();
  });
});
