import { describe, expect, it } from 'vitest';
import items from '../generated/items.json';
import polishItems from '../generated/pl/items.json';
import { expandItemEntries } from './itemEntries';

const templates = [
  {
    name: 'Ring of Resistance',
    source: 'DMG',
    entriesTemplate: [
      'You resist {{item.resist}} damage. The ring is set with {{item.detail1}}.',
    ],
  },
  {
    name: 'Tattoo',
    source: 'TCE',
    entriesTemplate: [
      {
        type: 'table',
        rows: [['{{getFullImmRes item.resist}}', 3, null]],
      },
    ],
  },
];

describe('expandItemEntries', () => {
  it('replaces a reference with the filled template and keeps other entries', () => {
    expect(
      expandItemEntries(
        ['{#itemEntry Ring of Resistance}', 'Own text.', { type: 'list', items: [] }],
        { resist: ['cold', 'fire'], detail1: 'pearl' },
        templates as never,
      ),
    ).toEqual([
      'You resist cold, fire damage. The ring is set with pearl.',
      'Own text.',
      { type: 'list', items: [] },
    ]);
  });

  it('fills nested values and leaves missing fields empty', () => {
    expect(
      expandItemEntries(['{#itemEntry Tattoo|TCE}'], {}, templates as never),
    ).toEqual([{ type: 'table', rows: [['', 3, null]] }]);
    expect(expandItemEntries(undefined, {}, [])).toEqual([]);
  });

  it('picks the article for the filled word', () => {
    const scroll = [
      {
        name: 'Scroll',
        source: 'XDMG',
        entriesTemplate: ['If an {{item.detail1}} enters.'],
      },
    ];
    const text = (detail1: string) =>
      expandItemEntries(['{#itemEntry Scroll|XDMG}'], { detail1 }, scroll as never)[0];
    expect(text('Beast')).toBe('If a Beast enters.');
    expect(text('Ooze')).toBe('If an Ooze enters.');
  });

  it('fails on an unknown template', () => {
    expect(() => expandItemEntries(['{#itemEntry Nothing|XDMG}'], {}, [])).toThrow(
      'Nothing|XDMG',
    );
  });

  it('leaves no template reference in the shipped items', () => {
    expect(JSON.stringify(items)).not.toContain('{#item');
    expect(JSON.stringify(polishItems)).not.toContain('{#item');
    expect(JSON.stringify(items)).not.toContain('{{item');
  });
});
