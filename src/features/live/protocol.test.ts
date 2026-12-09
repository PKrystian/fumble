import { describe, expect, it } from 'vitest';
import { createCharacter } from '@/features/character/model';
import {
  liveCharacter,
  noteText,
  parseHostMessage,
  parsePlayerMessage,
} from './protocol';

const entry = {
  id: 'roll',
  label: 'Stealth',
  createdAt: 1,
  outcome: { expression: '1d20+3', mode: 'normal', groups: [], modifier: 3, total: 15 },
};

describe('live protocol', () => {
  it('strips private sheet fields and keeps a small embedded portrait', () => {
    const character = {
      ...createCharacter('Ayla'),
      portrait: 'data:image/png;base64,x',
      notes: 'secret',
    };
    expect(liveCharacter(character)).toMatchObject({
      name: 'Ayla',
      portrait: 'data:image/png;base64,x',
      notes: '',
      downtime: [],
    });
    expect(
      liveCharacter({ ...character, portrait: 'https://example.com/a.png' }).portrait,
    ).toBe('');
    expect(
      liveCharacter({
        ...character,
        portrait: `data:image/png;base64,${'x'.repeat(200_000)}`,
      }).portrait,
    ).toBe('');
  });

  it('checks message text', () => {
    expect(noteText('  Hi  ')).toBe('Hi');
    expect(noteText('   ')).toBeNull();
    expect(noteText('x'.repeat(1001))).toBeNull();
  });

  it('reads valid player messages', () => {
    expect(parsePlayerMessage({ type: 'hello', version: 1 })).toEqual({
      type: 'hello',
      version: 1,
    });
    const character = { ...createCharacter('Ayla'), notes: 'secret' };
    expect(parsePlayerMessage({ type: 'character', character })).toMatchObject({
      type: 'character',
      character: { name: 'Ayla', notes: '' },
    });
    expect(parsePlayerMessage({ type: 'roll', entry })).toEqual({ type: 'roll', entry });
  });

  it('rejects invalid, oversized, and unknown player messages', () => {
    expect(parsePlayerMessage(null)).toBeNull();
    expect(parsePlayerMessage([])).toBeNull();
    expect(parsePlayerMessage({ type: 'hello', version: 2 })).toBeNull();
    expect(parsePlayerMessage({ type: 'character', character: { id: '' } })).toBeNull();
    expect(parsePlayerMessage({ type: 'roll', entry: { id: 1 } })).toBeNull();
    expect(parsePlayerMessage({ type: 'other' })).toBeNull();
    expect(
      parsePlayerMessage({ type: 'roll', entry, pad: 'x'.repeat(400_001) }),
    ).toBeNull();
    const loop: Record<string, unknown> = { type: 'hello', version: 1 };
    loop.self = loop;
    expect(parsePlayerMessage(loop)).toBeNull();
  });

  it('reads host messages', () => {
    expect(parseHostMessage({ type: 'welcome', version: 1 })).toEqual({
      type: 'welcome',
      version: 1,
    });
    expect(parseHostMessage({ type: 'full' })).toEqual({ type: 'full' });
    expect(parseHostMessage({ type: 'closed' })).toEqual({ type: 'closed' });
    expect(parseHostMessage({ type: 'welcome' })).toBeNull();
    expect(parseHostMessage({ type: 'other' })).toBeNull();
    expect(parseHostMessage('closed')).toBeNull();
    const bundle = {
      name: 'Ayla',
      coins: { cp: 0, sp: 0, ep: 0, gp: 5, pp: 0 },
      items: [],
    };
    expect(parseHostMessage({ type: 'loot', bundle })).toEqual({ type: 'loot', bundle });
    expect(parseHostMessage({ type: 'loot', bundle: { name: 1 } })).toBeNull();
    expect(parseHostMessage({ type: 'hp', delta: -3 })).toEqual({
      type: 'hp',
      delta: -3,
    });
    for (const delta of [0, 1.5, 10_001, '3'])
      expect(parseHostMessage({ type: 'hp', delta })).toBeNull();
    expect(parseHostMessage({ type: 'conditions', conditionIds: ['prone'] })).toEqual({
      type: 'conditions',
      conditionIds: ['prone'],
    });
    for (const conditionIds of [['prone', 'prone'], ['flying'], 'prone'])
      expect(parseHostMessage({ type: 'conditions', conditionIds })).toBeNull();
    const note = { id: 'n', text: 'Psst', sentAt: 1 };
    expect(parseHostMessage({ type: 'note', note })).toEqual({ type: 'note', note });
    for (const bad of [
      null,
      { ...note, id: 'x'.repeat(101) },
      { ...note, id: 1 },
      { ...note, text: ' Psst' },
      { ...note, text: 5 },
      { ...note, sentAt: Number.NaN },
      { ...note, sentAt: '1' },
    ])
      expect(parseHostMessage({ type: 'note', note: bad })).toBeNull();
    expect(
      parseHostMessage({ type: 'loot', bundle, pad: 'x'.repeat(400_001) }),
    ).toBeNull();
  });
});
