import { describe, expect, it } from 'vitest';
import { copyName } from './copyName';

const words = (copy: string) => (key: string, vars?: Record<string, string | number>) =>
  key === 'common.copyName'
    ? `${vars!.name} (${copy})`
    : `${vars!.name} (${copy} ${vars!.count})`;

describe('names of copies', () => {
  it('numbers copies instead of stacking the mark', () => {
    const t = words('copy');
    expect(copyName('Goblin', [], t)).toBe('Goblin (copy)');
    expect(copyName('Goblin (copy)', ['Goblin (copy)'], t)).toBe('Goblin (copy 2)');
    expect(copyName('Goblin (copy 2)', ['Goblin (copy)', 'Goblin (copy 2)'], t)).toBe(
      'Goblin (copy 3)',
    );
  });

  it('recognizes the mark of the other language and keeps the limit', () => {
    const t = words('kopia');
    expect(copyName('Goblin (copy)', [], t)).toBe('Goblin (kopia)');
    expect(copyName('Goblin szef', [], t, 14)).toBe('Goblin (kopia)');
    expect(copyName('Goblin szef', ['Goblin (kopia)'], t, 14)).toBe('Gobl (kopia 2)');
  });
});
