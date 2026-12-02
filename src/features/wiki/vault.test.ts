import { describe, expect, it } from 'vitest';
import {
  convertPrivateCallouts,
  DEFAULT_WIKI_SETTINGS,
  isSettingsNote,
  prepareObsidianBody,
  stripComments,
  stripPluginBlocks,
  wikiSettings,
} from './vault';

describe('wiki settings note', () => {
  it('recognizes only notes marked as wiki settings', () => {
    expect(isSettingsNote({ wiki: 'settings' })).toBe(true);
    expect(isSettingsNote({ title: 'Home' })).toBe(false);
  });

  it('defaults to player visibility, no reveals and plain hidden links', () => {
    const settings = wikiSettings({ wiki: 'settings' });
    expect(settings.defaultVisibility).toBe('player');
    expect([...settings.revealed]).toEqual([]);
    expect(settings.maskHiddenLinks).toBe(false);
    expect(DEFAULT_WIKI_SETTINGS.defaultVisibility).toBe('player');
  });

  it('reads default visibility, revealed keys and link masking', () => {
    const settings = wikiSettings({
      wiki: 'settings',
      'default-visibility': 'dm',
      'hidden-links': 'mask',
      revealed: ['Truth-Of-Gods', 'first-city'],
    });
    expect(settings.defaultVisibility).toBe('dm');
    expect(settings.maskHiddenLinks).toBe(true);
    expect([...settings.revealed]).toEqual(['truth-of-gods', 'first-city']);
  });

  it('rejects unknown setting values', () => {
    expect(() => wikiSettings({ 'default-visibility': 'hidden' })).toThrow(
      'Invalid default visibility',
    );
    expect(() => wikiSettings({ 'hidden-links': 'blur' })).toThrow(
      'Invalid hidden links value',
    );
  });
});

describe('stripComments', () => {
  it('removes inline, multiline and unclosed Obsidian comments', () => {
    expect(stripComments('Public %%private%% text')).toBe('Public  text');
    expect(stripComments('A\n%%\nhidden\n%%\nB')).toBe('A\n\nB');
    expect(stripComments('Visible\n%% everything after')).toBe('Visible\n');
  });
});

describe('stripPluginBlocks', () => {
  it('removes plugin-only code blocks and keeps other code', () => {
    const body = [
      'Before',
      '```statblock',
      'monster: Goblin',
      '```',
      '```encounter',
      'creatures:',
      '```',
      '~~~dataview',
      'TABLE x',
      '~~~',
      '```js',
      'const a = 1;',
      '```',
      'After',
    ].join('\n');
    const out = stripPluginBlocks(body);
    expect(out).not.toContain('Goblin');
    expect(out).not.toContain('creatures');
    expect(out).not.toContain('TABLE');
    expect(out).toContain('const a = 1;');
    expect(out).toContain('Before');
    expect(out).toContain('After');
  });

  it('turns inline dice rolls into plain formulas', () => {
    expect(stripPluginBlocks('Roll `dice: 2d6+1` now')).toBe('Roll 2d6+1 now');
    expect(stripPluginBlocks('`dice-mod: 1d20`')).toBe('1d20');
  });
});

describe('convertPrivateCallouts', () => {
  it('turns secret, dm and locked callouts into private blocks', () => {
    expect(convertPrivateCallouts('> [!secret] Title\n> hidden\nAfter')).toBe(
      ':::secret\nhidden\n:::\nAfter',
    );
    expect(convertPrivateCallouts('> [!dm]-\n> note')).toBe(':::secret\nnote\n:::');
    expect(convertPrivateCallouts('> [!locked|truth] Hint\n>more')).toBe(
      ':::locked truth\nmore\n:::',
    );
    expect(convertPrivateCallouts('> [!LOCKED]\n> ')).toBe('');
    expect(convertPrivateCallouts('A\n> [!secret]\nB')).toBe('A\nB');
  });

  it('converts nested private callouts and leaves other callouts alone', () => {
    const out = convertPrivateCallouts(
      '> [!locked|a]\n> Public later\n> > [!secret]\n> > Never\n\n> [!note]\n> Normal',
    );
    expect(out).toBe(
      ':::locked a\nPublic later\n:::secret\nNever\n:::\n:::\n\n> [!note]\n> Normal',
    );
  });
});

describe('prepareObsidianBody', () => {
  it('normalizes line endings before stripping and converting', () => {
    expect(
      prepareObsidianBody('A %%x%%\r\n> [!secret]\r\n> s\r\n```dice\r\n1d4\r\n```\r\nB'),
    ).toBe('A \n:::secret\ns\n:::\nB');
  });
});
