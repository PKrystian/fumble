import { describe, expect, it } from 'vitest';
import { HOMEBREW_SOURCE } from '@/features/homebrew/store';
import { sourceLabel } from './sourceLabel';

describe('source labels', () => {
  it('shortens book codes and names own content', () => {
    const t = (key: string) => key;
    expect(sourceLabel('XPHB', t)).toBe("PHB'24");
    expect(sourceLabel(HOMEBREW_SOURCE, t)).toBe('nav.homebrew');
  });
});
