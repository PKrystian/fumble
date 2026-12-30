import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SpellEntry } from '@/data/compendium/types';
import { createCharacter, type Character, type KnownSpell } from './model';

const spells = vi.hoisted(() => ({ index: new Map<string, unknown>(), ready: true }));
vi.mock('./compendiumSync', () => ({ useSpellIndex: () => spells }));

import { CastButton, SpellDescription } from './SpellCast';
import { MemoryRouter } from 'react-router-dom';

const spell = (changes: Partial<KnownSpell> = {}): KnownSpell => ({
  id: 's',
  name: 'Bless',
  level: 1,
  prepared: true,
  ...changes,
});
const slots = (level: number, longRestMax: number, usedLongRest = 0) => ({
  level,
  longRestMax,
  usedLongRest,
  shortRestMax: 0,
  usedShortRest: 0,
});

function mount(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

afterEach(() => {
  spells.index = new Map();
  spells.ready = true;
});

describe('casting from the sheet', () => {
  function Sheet({
    start,
    row,
    ritual,
  }: {
    start: Character;
    row: KnownSpell;
    ritual?: boolean;
  }) {
    const [character, setCharacter] = useState(start);
    return (
      <>
        <CastButton
          spell={row}
          ritual={ritual}
          character={character}
          update={(patch) => setCharacter((current) => ({ ...current, ...patch }))}
        />
        <pre>
          {JSON.stringify({
            used: character.spellSlots.map(
              (slot) => slot.usedLongRest + slot.usedShortRest,
            ),
            free: character.resources.map((resource) => resource.used),
            concentration: character.concentration ?? '',
          })}
        </pre>
      </>
    );
  }
  const state = () => JSON.parse(document.querySelector('pre')!.textContent!);

  it('spends the only free slot, replaces concentration, and can be undone', () => {
    mount(
      <Sheet
        row={spell({ concentration: true })}
        start={{
          ...createCharacter('Mira'),
          concentration: 'Haste',
          spellSlots: [slots(1, 2, 2), slots(2, 2)],
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cast: Bless' }));
    expect(state()).toEqual({ used: [2, 1], free: [], concentration: 'Bless' });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Cast Bless with a level 2 slot. Concentration on Haste ended.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(state()).toEqual({ used: [2, 0], free: [], concentration: 'Haste' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('casts a ritual without spending a slot', () => {
    mount(
      <Sheet
        ritual
        row={spell({ name: 'Alarm' })}
        start={{ ...createCharacter('Mira'), spellSlots: [slots(1, 2)] }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cast: Alarm' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /ritual/i }));
    expect(state().used).toEqual([0]);
    expect(screen.getByRole('status')).toHaveTextContent(/ritual/i);
  });

  it('casts a ritual with every slot spent and says when a spell is not prepared', () => {
    mount(
      <Sheet
        ritual
        row={spell({ name: 'Alarm', prepared: false })}
        start={{ ...createCharacter('Mira'), spellSlots: [slots(1, 2, 2)] }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cast: Alarm' }));
    expect(state().used).toEqual([2]);
    expect(screen.getByRole('status')).toHaveTextContent(/not marked as prepared/i);
  });

  it('lets the player choose a free use or a higher slot', () => {
    const resource = (key: string, name: string) => ({
      id: key,
      key,
      name,
      max: 1,
      used: 0,
      reset: 'long' as const,
    });
    mount(
      <Sheet
        row={spell({ spellId: 'bless', extra: true, source: 'Magic Initiate' })}
        start={{
          ...createCharacter('Mira'),
          resources: [
            resource('feat-lucky', 'Lucky'),
            resource('feat-magic-initiate', 'Magic Initiate'),
          ],
          spellSlots: [slots(1, 2), { ...slots(3, 0), shortRestMax: 1 }],
        }}
      />,
    );
    const open = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Cast: Bless' }));
    open();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Free use (1 of 1 left)',
      'Level 1 slot (2 of 2 left)',
      'Pact Magic, level 3 slot (1 of 1 left)',
    ]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Free use/ }));
    expect(state()).toEqual({ used: [0, 0], free: [0, 1], concentration: '' });
    expect(screen.getByRole('status')).toHaveTextContent('Cast Bless with a free use.');
    open();
    expect(screen.queryByRole('menuitem', { name: /Free use/ })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: /level 3/ }));
    expect(state().used).toEqual([0, 1]);
  });

  it('uses the free casting of a species spell and disables casting without slots', () => {
    const start = {
      ...createCharacter('Nyx'),
      resources: [
        {
          id: 'r',
          key: 'species-spell-bless',
          name: 'Bless',
          max: 1,
          used: 0,
          reset: 'long' as const,
        },
      ],
    };
    mount(<Sheet row={spell({ spellId: 'bless' })} start={start} />);
    const button = screen.getByRole('button', { name: 'Cast: Bless' });
    expect(button).toHaveAttribute('title', 'Free use (1 of 1 left)');
    fireEvent.click(button);
    expect(state().free).toEqual([1]);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'No spell slots left: Bless');
  });

  it('shows no cast button for cantrips', () => {
    mount(
      <CastButton
        spell={spell({ level: 0 })}
        character={createCharacter('Bo')}
        update={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('casts the spell of an invocation without a slot', () => {
    mount(
      <Sheet
        row={spell({ name: 'Mage Armor', spellId: 'mage-armor', extra: true })}
        start={{
          ...createCharacter('Mira'),
          spellSlots: [slots(1, 2)],
          features: [
            {
              id: 'f',
              name: 'Armor of Shadows',
              notes: '',
              source: '',
              optionalFeatureId: 'armor-of-shadows',
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Cast/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'At will, no spell slot' }));
    expect(state().used).toEqual([0]);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Cast Mage Armor at will, no slot spent.',
    );
  });
});

describe('spell description on the sheet', () => {
  it('shows the description with its facts and higher level text', () => {
    spells.index = new Map([
      [
        'bless',
        {
          id: 'bless',
          name: 'Bless',
          castingTime: '1 action',
          range: '30 feet',
          components: 'V, S',
          duration: '1 minute',
          entries: ['You bless allies.'],
          entriesHigherLevel: ['One more ally.'],
        } as unknown as SpellEntry,
      ],
    ]);
    mount(<SpellDescription spellId="bless" />);
    expect(screen.getByText('You bless allies.')).toBeInTheDocument();
    expect(screen.getByText('One more ally.')).toBeInTheDocument();
    expect(screen.getByText('30 feet')).toBeInTheDocument();
  });

  it('explains a missing or loading entry', () => {
    const view = mount(<SpellDescription spellId="gone" />);
    expect(screen.getByRole('status')).toHaveTextContent('no description');
    view.unmount();
    spells.ready = false;
    mount(<SpellDescription spellId="gone" />);
    expect(screen.getByRole('status')).toHaveTextContent(/Loading/);
  });
});
