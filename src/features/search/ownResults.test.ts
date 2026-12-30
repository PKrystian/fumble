import { describe, expect, it } from 'vitest';
import { createCharacter } from '@/features/character/model';
import type { Npc } from '@/features/npcs/model';
import type { Session } from '@/features/session-log/store';
import type { Spellbook } from '@/features/spellbook/model';
import { buildOwnResults } from './ownResults';

describe('own results', () => {
  it('links characters, people, spellbooks, and sessions', () => {
    const hero = { ...createCharacter(' Kira '), id: 'k 1', level: 4 };
    const results = buildOwnResults(
      {
        characters: [hero, { ...hero, id: 'blank', name: ' ' }],
        npcs: [{ id: 'n1', name: 'Mirt', role: 'Moneylender' } as Npc],
        books: [{ id: 'b1', name: 'Travel spells' } as Spellbook],
        sessions: [
          { id: 's1', title: 'The mill', campaign: 'Barovia' } as Session,
          { id: 's2', title: 'The road' } as Session,
        ],
      },
      'en',
    );
    expect(results.map(({ name, subtitle, to }) => [name, subtitle, to])).toEqual([
      ['Kira', 'Level 4', '/character/k%201'],
      ['Mirt', 'Moneylender', '/npcs?npc=n1'],
      ['Travel spells', '', '/spellbooks/b1'],
      ['The mill', 'Barovia', '/session-log?session=s1'],
      ['The road', '', '/session-log?session=s2'],
    ]);
    expect(new Set(results.map(({ categoryLabel }) => categoryLabel)).size).toBe(4);
  });
});
