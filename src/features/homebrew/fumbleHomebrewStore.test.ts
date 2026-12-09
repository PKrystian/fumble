import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { setExtras, testProfile } from '@/features/campaign/testCampaign';
import { isFumbleIdVisible, useFumbleVisible } from './fumbleHomebrewStore';

describe('Fumble extras visibility', () => {
  beforeEach(() => {
    localStorage.clear();
    setExtras(false);
  });

  it('decides visibility for any compendium id from the campaign in use', () => {
    expect(isFumbleIdVisible('fireball', null)).toBe(true);
    expect(isFumbleIdVisible('paladin-oathbreaker-ua', null)).toBe(true);
    expect(isFumbleIdVisible('witch', null)).toBe(false);
    expect(isFumbleIdVisible('witch', testProfile({ extras: ['glod-smoka'] }))).toBe(
      true,
    );
    expect(
      isFumbleIdVisible('witch', testProfile({ extras: ['grobowiec-zaglady'] })),
    ).toBe(false);
    expect(
      isFumbleIdVisible(
        'witch',
        testProfile({ extras: ['glod-smoka'], extraCategories: ['items'] }),
      ),
    ).toBe(false);
  });

  it('exposes a visibility check that follows the campaign in use', () => {
    const { result } = renderHook(() => useFumbleVisible());
    expect(result.current(undefined)).toBe(true);
    expect(result.current('cackle')).toBe(false);
    act(() => setExtras(true));
    expect(result.current('cackle')).toBe(true);
  });
});
