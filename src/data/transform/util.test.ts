import { describe, expect, it } from 'vitest';
import { markupLabel, stripMarkup } from './util';

describe('markup labels', () => {
  it('reads the display text of each tag', () => {
    const cases: Array<[string, string, string]> = [
      ['spell', 'fire bolt|XPHB', 'fire bolt'],
      ['spell', 'fire bolt|XPHB|the bolt', 'the bolt'],
      ['dc', '15|x|y', '15'],
      ['dice', '1d6|a die', 'a die'],
      ['dice', '1d6', '1d6'],
      ['classFeature', 'Rage|Barbarian|PHB|1', 'Rage'],
      ['classFeature', 'Rage|Barbarian||1|PHB', 'Rage'],
      ['classFeature', 'Rage|Barbarian|PHB|1|PHB|fury', 'fury'],
      ['classFeature', 'Rage|Barbarian|PHB|1|PHB', 'Rage'],
      ['subclassFeature', 'Frenzy|Barbarian||Berserker||3||mad', 'mad'],
      ['quickref', 'cover||3||total cover', 'total cover'],
      ['quickref', 'cover||3', 'cover'],
      ['book', 'chapter 1|PHB|1', 'chapter 1'],
      ['card', 'Fates|Deck|BMT', 'Fates'],
      ['unit', '1|foot|feet', '1 foot'],
      ['unit', '5|foot|feet', '5 feet'],
    ];
    for (const [tag, content, label] of cases)
      expect([tag, content, markupLabel(tag, content)]).toEqual([tag, content, label]);
  });

  it('unwraps nested tags', () => {
    expect(stripMarkup('{@b Use {@item rope|PHB|a rope}} now')).toBe('Use a rope now');
  });
});
