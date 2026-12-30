import { describe, expect, it } from 'vitest';
import { previewHomebrewImport } from './homebrewFiles';
import { tidyImported } from './tidyImported';

const preview = (document: unknown) =>
  previewHomebrewImport(JSON.stringify(document), 'en', []);

describe('imported 5etools entries', () => {
  it('accepts numbers in tables, lists and text fields', () => {
    const { entries, invalid } = preview({
      feat: [
        {
          name: 'Genie Pact',
          source: 'HB',
          entries: [
            {
              colLabels: ['d4', 2],
              rows: [[1, 'Dao'], { type: 'row', row: [2, 'Efreeti'] }],
            },
            { name: 'Bonus', entries: ['Gain it.'] },
            { type: 'list', items: [3, 'four'] },
          ],
        },
      ],
      recipe: [
        {
          name: 'Soup',
          source: 'HB',
          makes: 6,
          ingredients: ['Water'],
          instructions: [],
        },
      ],
    });
    expect(invalid).toBe(0);
    expect(entries).toHaveLength(2);
    expect(JSON.stringify(entries)).toContain('["1","Dao"]');
    expect(entries[0]).toMatchObject({
      data: {
        entries: [
          {
            type: 'table',
            colLabels: ['d4', '2'],
            rows: [['1', 'Dao'], { row: ['2', 'Efreeti'] }],
          },
          { type: 'entries', name: 'Bonus' },
          { type: 'list', items: ['3', 'four'] },
        ],
      },
    });
  });

  it('names the entries it had to leave out', () => {
    const { rejected, invalid } = preview({
      feat: [
        {
          name: 'Broken',
          source: 'HB',
          entries: [{ type: 'list', items: [{ odd: true }] }],
        },
        { source: 'HB', entries: [] },
      ],
      recipe: [{ name: 'No steps', source: 'HB', ingredients: [null] }],
    });
    expect(invalid).toBe(3);
    expect(rejected.sort()).toEqual(['Broken', 'No steps']);
  });

  it('leaves other values as they are', () => {
    const data = { name: 'Bolt', level: 3, entries: ['Hit.', null] };
    expect(tidyImported('spells', data)).toEqual(data);
  });
});
