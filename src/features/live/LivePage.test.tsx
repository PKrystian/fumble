import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { closeRoom, useLiveHost } from './hostStore';
import { LivePage } from './LivePage';
import { leaveLive, useLivePlayer } from './playerStore';
import { FakePeer, fakePeers, lastPeer } from './testPeer';

const confirm = vi.hoisted(() => vi.fn());

vi.mock('./peer', () => ({
  createPeer: vi.fn((id?: string) => Promise.resolve(new FakePeer(id))),
}));
vi.mock('@/features/ui/confirmStore', () => ({ confirmDialog: confirm }));
vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/i18n/useT', () => ({
  useT: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

const ayla = { ...createCharacter('Ayla'), id: 'ayla' };
const bram = { ...createCharacter('Bram'), id: 'bram' };
const keeper = { ...createCharacter('Keeper'), id: 'keeper', role: 'dm' as const };
const entry = {
  id: 'roll',
  label: 'Stealth',
  outcome: {
    expression: '1d20+3',
    mode: 'normal' as const,
    groups: [],
    modifier: 3,
    total: 15,
  },
};

function renderPage(path = '/live') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LivePage />
    </MemoryRouter>,
  );
}

function button(name: string | RegExp) {
  return screen.getByRole('button', { name });
}

describe('live page', () => {
  beforeEach(() => {
    closeRoom();
    leaveLive();
    fakePeers.length = 0;
    confirm.mockReset();
    useCharacterStore.setState({
      characters: { ayla, bram, keeper },
      order: ['ayla', 'bram', 'keeper'],
    });
  });

  it('opens a room and copies the player link', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('denied'));
    Object.assign(navigator, { clipboard: { writeText } });
    renderPage();
    expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent(
      'live.host.title',
    );
    fireEvent.click(button('live.host.open'));
    expect(button('live.host.opening')).toBeDisabled();
    await act(async () => undefined);
    act(() => lastPeer().emit('open', 'id'));
    const code = useLiveHost.getState().code!;
    expect(screen.getByText(code)).toBeVisible();
    expect(screen.getByText('live.host.empty')).toBeVisible();
    expect(screen.getByText('live.host.noRolls')).toBeVisible();
    fireEvent.click(button('live.host.copyLink'));
    expect(await screen.findByText('live.host.copied')).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/live/?join=${code}`,
    );
    fireEvent.click(button('live.host.copyLink'));
    expect(await screen.findByText('live.host.copyFailed')).toBeVisible();
    fireEvent.click(button('live.host.close'));
    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(useLiveHost.getState().status).toBe('idle'));
  });

  it('shows connected players and their rolls', async () => {
    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    useLiveHost.setState({
      status: 'open',
      code: 'ABCD23',
      players: {
        p1: {
          id: 'p1',
          joinedAt: 2,
          character: {
            ...ayla,
            hp: { ...ayla.hp, current: 5, temp: 3 },
            exhaustion: 2,
          },
        },
        p2: { id: 'p2', joinedAt: 1, character: { ...bram, name: ' ' } },
        p3: { id: 'p3', joinedAt: 3, character: null },
      },
      rolls: [
        { id: 'r1', playerId: 'p1', name: 'Ayla', entry, receivedAt: 0 },
        {
          id: 'r2',
          playerId: 'p2',
          name: '',
          entry: {
            ...entry,
            label: undefined,
            outcome: { ...entry.outcome, calculation: '12 + 3' },
          },
          receivedAt: 0,
        } as never,
      ],
    });
    renderPage();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      'character.unnamed',
      'Ayla',
      'live.host.waiting',
    ]);
    expect(rows[1]).toHaveTextContent(/5\/\d+ \+3/);
    expect(rows[1]).toHaveTextContent('character.sheet.effects.exhaustion');
    expect(rows[2]).toHaveTextContent('---');
    expect(screen.getByText('Ayla: Stealth')).toBeVisible();
    expect(screen.getByText('mod +3 = 15')).toBeVisible();
    expect(screen.getByText('12 + 3 = 15')).toBeVisible();

    fireEvent.click(button('live.host.remove Ayla'));
    expect(useLiveHost.getState().players.p1).toBeUndefined();
    fireEvent.click(button('live.host.clearRolls'));
    expect(screen.getByText('live.host.noRolls')).toBeVisible();

    fireEvent.click(button('live.host.close'));
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(useLiveHost.getState().status).toBe('open');
    fireEvent.click(button('live.host.close'));
    await waitFor(() => expect(useLiveHost.getState().status).toBe('idle'));
  });

  it('shows a host error', () => {
    useLiveHost.setState({ status: 'error', error: 'network' });
    renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent('live.host.errors.network');
  });

  it('joins with the chosen party character and leaves', async () => {
    renderPage();
    const options = within(screen.getByRole('combobox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Ayla', 'Bram']);
    expect(button('live.player.join')).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bram' } });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abc' } });
    fireEvent.click(button('live.player.join'));
    expect(screen.getByRole('alert')).toHaveTextContent('live.player.errors.invalidCode');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abcd23' } });
    fireEvent.click(button('live.player.join'));
    expect(screen.getByText('live.player.connecting ABCD23')).toBeVisible();
    expect(useLivePlayer.getState().characterId).toBe('bram');
    fireEvent.click(button('live.player.cancel'));
    expect(useLivePlayer.getState().status).toBe('idle');

    act(() =>
      useLivePlayer.setState({
        status: 'connected',
        code: 'ABCD23',
        characterId: 'bram',
      }),
    );
    expect(screen.getByText('live.player.connected ABCD23 Bram')).toBeVisible();
    fireEvent.click(button('live.player.leave'));
    expect(useLivePlayer.getState().status).toBe('idle');
  });

  it('names a connected character that is no longer listed', () => {
    useLivePlayer.setState({ status: 'connected', code: 'ABCD23', characterId: 'gone' });
    renderPage();
    expect(
      screen.getByText('live.player.connected ABCD23 character.unnamed'),
    ).toBeVisible();
  });

  it('shows unnamed characters and asks for a character when there are none', () => {
    useCharacterStore.setState({
      characters: { bram: { ...bram, name: '' } },
      order: ['bram'],
    });
    const { unmount } = renderPage();
    expect(screen.getByRole('option')).toHaveTextContent('character.unnamed');
    unmount();
    useCharacterStore.setState({ characters: { keeper }, order: ['keeper'] });
    renderPage();
    expect(screen.getByText('live.player.noCharacters')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'live.player.openCharacters' }),
    ).toBeVisible();
  });

  it('puts the join form first for a player link', () => {
    renderPage('/live?join=ABCD23');
    expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent(
      'live.player.title',
    );
    expect(screen.getByRole('textbox')).toHaveValue('ABCD23');
  });
});
