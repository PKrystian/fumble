import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { CharacterPicker } from '@/features/initiative/InitiativePickers';
import { emptyTreasury } from '@/features/treasury/model';
import { useTreasuryStore } from '@/features/treasury/store';
import { TreasuryPage } from '@/features/treasury/TreasuryPage';
import { useLiveHost } from './hostStore';
import { LivePage } from './LivePage';
import { LiveNotices, LiveSheetButton } from './LiveWidgets';
import { leaveLive, useLivePlayer } from './playerStore';

const m = vi.hoisted(() => ({ send: vi.fn(), confirm: vi.fn() }));

vi.mock('./hostStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./hostStore')>()),
  sendLiveLoot: m.send,
}));
vi.mock('@/features/ui/confirmStore', () => ({ confirmDialog: m.confirm }));
vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/i18n/useT', () => ({
  useT: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

const local = { ...createCharacter('Local'), id: 'local' };
const remote = { ...createCharacter('Remote'), id: 'remote' };
const other = { ...createCharacter('Other'), id: 'other' };
const coins = { cp: 0, sp: 0, ep: 0, gp: 9, pp: 0 };

function renderIn(element: React.ReactNode, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);
}

describe('live session tools', () => {
  beforeEach(() => {
    leaveLive();
    m.send.mockReset();
    m.confirm.mockReset();
    useCharacterStore.setState({ characters: { local }, order: ['local'] });
    useLiveHost.setState({ players: {} });
  });

  it('links the sheet to the live session', () => {
    const { unmount } = renderIn(<LiveSheetButton characterId="local" />);
    expect(screen.getByRole('link', { name: 'live.sheet.join' })).toHaveAttribute(
      'href',
      '/live/?character=local',
    );
    unmount();
    useLivePlayer.setState({ status: 'connected', code: 'ABCD23', characterId: 'local' });
    const view = renderIn(<LiveSheetButton characterId="local" />);
    expect(
      screen.getByRole('link', { name: 'live.sheet.connected ABCD23' }),
    ).toHaveAttribute('href', '/live/');
    view.unmount();
    useLivePlayer.setState({ status: 'reconnecting' });
    const again = renderIn(<LiveSheetButton characterId="local" />);
    expect(
      screen.getByRole('link', { name: 'live.sheet.connected ABCD23' }),
    ).toBeVisible();
    again.unmount();
    useLivePlayer.setState({ status: 'connecting' });
    const next = renderIn(<LiveSheetButton characterId="other" />);
    expect(screen.getByRole('link', { name: 'live.sheet.join' })).toBeVisible();
    next.unmount();
    renderIn(<LiveSheetButton characterId="local" />);
    expect(
      screen.getByRole('link', { name: 'live.sheet.connected ABCD23' }),
    ).toBeVisible();
  });

  it('announces loot from the DM', () => {
    const { container } = renderIn(<LiveNotices />);
    expect(container).toBeEmptyDOMElement();
    act(() =>
      useLivePlayer.setState({
        characterId: 'local',
        loot: { name: 'Local', coins, items: [] },
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('live.loot.received Local 9');
    fireEvent.click(screen.getByRole('link', { name: 'live.loot.open' }));
    expect(useLivePlayer.getState().loot).toBeNull();
    act(() =>
      useLivePlayer.setState({
        characterId: 'gone',
        loot: { name: 'X', coins, items: [] },
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('character.unnamed');
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    expect(useLivePlayer.getState().loot).toBeNull();
    act(() =>
      useLivePlayer.setState({
        characterId: null,
        loot: { name: 'X', coins, items: [] },
      }),
    );
    expect(screen.queryByRole('link')).toBeNull();
    act(() =>
      useLivePlayer.setState({
        loot: null,
        characterId: 'local',
        change: { kind: 'damage', amount: 4 },
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('live.hp.damage Local 4');
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    expect(useLivePlayer.getState().change).toBeNull();
    act(() =>
      useLivePlayer.setState({
        characterId: 'gone',
        change: { kind: 'healing', amount: 2 },
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'live.hp.healing character.unnamed 2',
    );
  });

  it('preselects the character from the sheet link', () => {
    useCharacterStore.setState({
      characters: { local, other },
      order: ['local', 'other'],
    });
    renderIn(<LivePage />, '/live?character=other');
    expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent(
      'live.player.title',
    );
    expect(screen.getByRole('combobox')).toHaveValue('other');
  });

  it('links initiative rows to the added character', () => {
    const onAdd = vi.fn(() => true);
    renderIn(
      <CharacterPicker
        onAddParty={() => true}
        tracked={new Set()}
        onAdd={onAdd}
        onClose={() => undefined}
        blocked={false}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Local/ }));
    fireEvent.click(screen.getByRole('button', { name: 'initiative.rollInitiative' }));
    fireEvent.click(screen.getByRole('button', { name: 'initiative.add' }));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ characterId: 'local' }),
      1,
    );
  });

  it('hands out loot to connected players through the session', async () => {
    useLiveHost.setState({
      players: {
        p1: { id: 'p1', joinedAt: 1, character: remote },
        p2: { id: 'p2', joinedAt: 2, character: other },
      },
    });
    useTreasuryStore.setState({ ...emptyTreasury(), coins: { ...coins, gp: 30 } });
    m.confirm.mockResolvedValue(true);
    m.send.mockImplementation((id: string) => id === 'remote');
    renderIn(<TreasuryPage />);
    expect(screen.getByLabelText('Remote (live.badge)')).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'treasury.distribute' }));
    await waitFor(() => expect(m.send).toHaveBeenCalledTimes(2));
    expect(m.confirm.mock.calls[0]![0]).toContain('Remote (live.badge)');
    expect(m.send).toHaveBeenCalledWith('remote', {
      name: 'Remote',
      coins: { ...coins, gp: 10 },
      items: [],
    });
    expect(useCharacterStore.getState().characters.local!.currency.gp).toBe(10);
    expect(
      screen.getByText(
        'treasury.distributed 3 treasury.sentLive 1 treasury.liveFailed 1',
      ),
    ).toBeVisible();
  });

  it('reports loot handed out only to local characters', async () => {
    useTreasuryStore.setState({ ...emptyTreasury(), coins });
    m.confirm.mockResolvedValue(true);
    renderIn(<TreasuryPage />);
    fireEvent.click(screen.getByRole('button', { name: 'treasury.distribute' }));
    expect(await screen.findByText('treasury.distributed 1')).toBeVisible();
    expect(m.send).not.toHaveBeenCalled();
  });
});
