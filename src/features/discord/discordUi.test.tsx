import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useRollStore } from '@/features/dice/rollStore';
import { useInitiativeStore } from '@/features/initiative/store';
import { useLiveHost } from '@/features/live/hostStore';
import { DiscordPage } from './DiscordPage';
import { DiscordShareButton } from './DiscordShareButton';
import { DiscordWatchers } from './DiscordWatchers';
import { textMessage } from './messages';
import { useDiscordSettings } from './settings';
import { useDiscordStatus } from './webhook';

const m = vi.hoisted(() => ({ send: vi.fn(), confirm: vi.fn() }));

vi.mock('./webhook', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./webhook')>()),
  sendToDiscord: m.send,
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

const URL_OK = 'https://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz';

function titles() {
  return m.send.mock.calls.map(([message]) => message.embeds[0].title as string);
}

function row(id: string, patch: object = {}) {
  return {
    id,
    name: id,
    initiative: 10,
    ac: 10,
    hpCurrent: 1,
    hpMax: 1,
    conditions: '',
    isPlayer: false,
    ...patch,
  };
}

describe('discord in the interface', () => {
  beforeEach(() => {
    m.send.mockReset();
    m.send.mockResolvedValue(true);
    m.confirm.mockReset();
    useDiscordSettings.getState().clear();
    useDiscordStatus.setState({ status: null });
    useRollStore.setState({ log: [] });
    useInitiativeStore.setState({ combatants: [], round: 0, turnId: null });
    useLiveHost.setState({ status: 'idle', code: null, rolls: [], players: {} });
    useCharacterStore.setState({ characters: {}, order: [] });
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });

  it('sets up, tests, and disconnects a webhook', async () => {
    m.send.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<DiscordPage />);
    expect(screen.getByRole('button', { name: 'discord.test' })).toBeDisabled();
    expect(screen.getByRole('group')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('discord.url'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'discord.save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('discord.feedback.invalid');
    fireEvent.change(screen.getByLabelText('discord.url'), { target: { value: URL_OK } });
    fireEvent.click(screen.getByRole('button', { name: 'discord.save' }));
    expect(screen.getByText('discord.feedback.saved')).toBeVisible();
    expect(useDiscordSettings.getState().url).toBe(URL_OK);

    fireEvent.change(screen.getByLabelText('discord.name'), {
      target: { value: 'Bard' },
    });
    expect(useDiscordSettings.getState().name).toBe('Bard');
    fireEvent.click(screen.getByLabelText(/discord.events.rolls.title/));
    expect(useDiscordSettings.getState().events.rolls).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'discord.test' }));
    expect(screen.getByText('discord.feedback.testing')).toBeVisible();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'discord.feedback.testFailed',
    );
    fireEvent.click(screen.getByRole('button', { name: 'discord.test' }));
    expect(await screen.findByText('discord.feedback.tested')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'discord.clear' }));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledOnce());
    expect(useDiscordSettings.getState().url).toBe(URL_OK);
    fireEvent.click(screen.getByRole('button', { name: 'discord.clear' }));
    expect(await screen.findByText('discord.feedback.cleared')).toBeVisible();
    expect(useDiscordSettings.getState().url).toBe('');
    expect(screen.getByLabelText('discord.url')).toHaveValue('');
  });

  it('warns when the last post failed', () => {
    useDiscordStatus.setState({ status: 'failed' });
    render(<DiscordPage />);
    expect(screen.getByText('discord.lastFailed')).toBeVisible();
  });

  it('sends a ready message with the share button', async () => {
    const { container, rerender } = render(
      <DiscordShareButton build={() => textMessage('a', 'b')} />,
    );
    expect(container).toBeEmptyDOMElement();
    act(() => useDiscordSettings.getState().setUrl(URL_OK));
    m.send.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    rerender(<DiscordShareButton size="sm" build={() => textMessage('a', 'b')} />);
    fireEvent.click(screen.getByRole('button', { name: 'discord.share' }));
    expect(await screen.findByText('discord.sent')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'discord.share' }));
    expect(await screen.findByText('discord.failed')).toHaveClass('text-ember-300');
  });

  it('posts game events while the tab is in front', () => {
    render(
      <MemoryRouter>
        <DiscordWatchers />
      </MemoryRouter>,
    );
    act(() => useRollStore.getState().roll('1d20', 'normal', 'Ignored'));
    expect(m.send).not.toHaveBeenCalled();

    act(() => useDiscordSettings.getState().setUrl(URL_OK));
    act(() => useRollStore.getState().roll('1d20', 'normal', 'Stealth'));
    expect(titles()[0]).toMatch(/^discord.messages.roll Stealth/);

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => useRollStore.getState().roll('1d4'));
    expect(m.send).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });

    const entry = {
      id: 'x',
      outcome: { expression: '1d6', mode: 'normal', groups: [], modifier: 0, total: 3 },
    };
    act(() =>
      useLiveHost.setState({
        rolls: [
          { id: 'l1', playerId: 'p', name: '', entry: entry as never, receivedAt: 0 },
        ],
      }),
    );
    expect(titles().at(-1)).toBe('discord.messages.roll character.unnamed 3');
    act(() => useLiveHost.setState({ status: 'open', code: 'ABCD23' }));
    expect(titles().at(-1)).toBe('discord.messages.live ABCD23');
    act(() => useLiveHost.setState({ code: 'ZZZZ22' }));
    expect(titles().at(-1)).toBe('discord.messages.live ABCD23');

    m.send.mockClear();
    act(() =>
      useInitiativeStore.setState({
        combatants: [
          row('a', { initiative: 15 }),
          row('b', { initiative: 12, hidden: true }),
          row('d', { initiative: 8, hpCurrent: 0 }),
          row('c', { initiative: 5 }),
        ],
        round: 1,
        turnId: 'a',
      }),
    );
    expect(titles()).toEqual([
      'discord.messages.combatStart 1',
      'discord.messages.turn a',
    ]);
    expect(m.send.mock.calls[1]![0].embeds[0].description).toContain(
      'discord.messages.next c',
    );
    m.send.mockClear();
    act(() => useInitiativeStore.setState({ turnId: 'b' }));
    act(() => useInitiativeStore.setState({ turnId: 'gone' }));
    expect(m.send).not.toHaveBeenCalled();
    act(() => useInitiativeStore.setState({ turnId: 'c', round: 2 }));
    expect(titles()).toEqual(['discord.messages.round 2', 'discord.messages.turn c']);
    act(() => useInitiativeStore.setState({ combatants: [row('solo')], turnId: 'solo' }));
    expect(m.send.mock.calls.at(-1)![0].embeds[0].description).toBe(
      'discord.messages.roundNumber 2',
    );
    m.send.mockClear();
    act(() => useInitiativeStore.setState({ combatants: [], turnId: null }));
    expect(titles()).toEqual(['discord.messages.combatEnd']);
    act(() => useInitiativeStore.setState({ round: 0 }));
    expect(titles()).toEqual([
      'discord.messages.combatEnd',
      'discord.messages.combatEnd',
    ]);
    m.send.mockClear();
    act(() => useInitiativeStore.setState({ combatants: [row('x')], turnId: 'x' }));
    expect(m.send).not.toHaveBeenCalled();

    const hero = {
      ...createCharacter('Ayla'),
      id: 'hero',
      hp: { current: 5, max: 10, temp: 0 },
    };
    const keeper = { ...createCharacter('Keeper'), id: 'dm', role: 'dm' as const };
    act(() => useCharacterStore.setState({ characters: { hero, dm: keeper } }));
    act(() =>
      useCharacterStore.setState({
        characters: {
          hero: { ...hero, hp: { ...hero.hp, current: 0 } },
          dm: { ...keeper, level: 9 },
          fresh: { ...createCharacter(''), id: 'fresh' },
        },
      }),
    );
    act(() =>
      useCharacterStore.setState((state) => ({
        characters: {
          ...state.characters,
          hero: {
            ...state.characters.hero!,
            name: '',
            hp: { ...hero.hp, current: 3 },
            level: 2,
          },
        },
      })),
    );
    expect(titles()).toEqual([
      'discord.messages.down Ayla',
      'discord.messages.up character.unnamed',
      'discord.messages.levelUp character.unnamed 2',
    ]);
  });
});
