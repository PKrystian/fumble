import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { PartyWidget } from '@/features/dmscreen/widgets';
import { CharacterPicker } from '@/features/initiative/InitiativePickers';
import { useLiveHost } from './hostStore';

vi.mock('@/i18n/useT', () => ({
  useT: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

const local = { ...createCharacter('Local'), id: 'local' };
const remote = { ...createCharacter('Remote'), id: 'remote' };

function live(...characters: (typeof local)[]) {
  useLiveHost.setState({
    players: Object.fromEntries(
      characters.map((character, index) => [
        `p${index}`,
        { id: `p${index}`, joinedAt: index, character },
      ]),
    ),
  });
}

describe('live characters in DM tools', () => {
  beforeEach(() => {
    useCharacterStore.setState({ characters: {}, order: [] });
    live();
  });

  it('adds connected characters to the Party panel without duplicates', () => {
    live({ ...remote, name: '' });
    const { unmount } = render(
      <MemoryRouter>
        <PartyWidget />
      </MemoryRouter>,
    );
    expect(screen.getByRole('listitem')).toHaveTextContent('character.unnamedlive.badge');
    unmount();

    useCharacterStore.setState({ characters: { local }, order: ['local'] });
    live(remote, local);
    render(
      <MemoryRouter>
        <PartyWidget />
      </MemoryRouter>,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Local' })).toBeVisible();
    expect(rows[1]).toHaveTextContent('Remotelive.badge');
  });

  it('offers connected characters in Initiative', () => {
    useCharacterStore.setState({ characters: { local }, order: ['local'] });
    live(remote, local);
    render(
      <MemoryRouter>
        <CharacterPicker
          onAddParty={() => true}
          tracked={new Set()}
          onAdd={() => true}
          onClose={() => undefined}
          blocked={false}
        />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Remote/ })).toHaveTextContent(
      'initiative.partyRole, live.badge',
    );
    expect(screen.getByRole('button', { name: /^Local/ })).not.toHaveTextContent(
      'live.badge',
    );
    fireEvent.click(screen.getByRole('button', { name: /Remote/ }));
    expect(screen.getByText('initiative.characterCopy')).toBeVisible();
  });
});
