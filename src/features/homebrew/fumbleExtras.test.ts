import { describe, expect, it } from 'vitest';
import { fumbleExtras } from './fumbleExtras';
import { fumbleHomebrewItems } from './fumbleHomebrew';

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

describe('Fumble homebrew index', () => {
  it('lists every Fumble entry with its campaigns and category', () => {
    expect([...fumbleExtras].sort(byId)).toEqual(
      fumbleHomebrewItems('en')
        .map(({ id, category, campaigns, alwaysVisible }) => ({
          id,
          category,
          campaigns,
          ...(alwaysVisible === undefined ? {} : { alwaysVisible }),
        }))
        .sort(byId),
    );
  });
});
