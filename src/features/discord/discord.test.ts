import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  combatEndMessage,
  COLORS,
  downMessage,
  levelUpMessage,
  liveRoomMessage,
  lootMessage,
  rollMessage,
  roundMessage,
  stableMessage,
  textMessage,
  turnMessage,
} from './messages';
import {
  DISCORD_KEY,
  defaultEvents,
  discordEnabled,
  isWebhookUrl,
  readSettings,
  useDiscordSettings,
} from './settings';
import {
  clipMessage,
  QUEUE_LIMIT,
  sendToDiscord,
  SEND_GAP_MS,
  useDiscordStatus,
} from './webhook';

const t = (key: string, vars?: Record<string, string | number>) =>
  vars ? `${key} ${Object.values(vars).join(' ')}` : key;
const URL_OK = 'https://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz';
const fetchMock = vi.fn();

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

describe('discord settings', () => {
  beforeEach(() => useDiscordSettings.getState().clear());

  it('accepts only Discord webhook URLs', () => {
    expect(isWebhookUrl(URL_OK)).toBe(true);
    expect(isWebhookUrl(` ${URL_OK.replace('discord.com', 'canary.discord.com')} `)).toBe(
      true,
    );
    expect(isWebhookUrl(URL_OK.replace('discord.com', 'discordapp.com'))).toBe(true);
    expect(
      isWebhookUrl('https://evil.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz'),
    ).toBe(false);
    expect(
      isWebhookUrl('http://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz'),
    ).toBe(false);
  });

  it('reads stored settings safely', () => {
    expect(readSettings(null)).toEqual({ url: '', name: '', events: defaultEvents() });
    expect(
      readSettings({
        url: URL_OK,
        name: 'x'.repeat(90),
        events: { rolls: false, turns: 'no' },
      }),
    ).toEqual({
      url: URL_OK,
      name: 'x'.repeat(80),
      events: { ...defaultEvents(), rolls: false },
    });
    expect(readSettings({ url: 'nope', name: 3 })).toMatchObject({ url: '', name: '' });
  });

  it('updates and persists outside backups', async () => {
    const store = useDiscordSettings.getState();
    store.setUrl('bad');
    expect(useDiscordSettings.getState().url).toBe('');
    expect(discordEnabled('rolls')).toBe(false);
    store.setUrl(` ${URL_OK} `);
    store.setName('y'.repeat(90));
    store.setEvent('rolls', false);
    expect(useDiscordSettings.getState()).toMatchObject({
      url: URL_OK,
      name: 'y'.repeat(80),
    });
    expect(discordEnabled('rolls')).toBe(false);
    expect(discordEnabled('turns')).toBe(true);
    expect(DISCORD_KEY.startsWith('fumble-')).toBe(false);
    expect(JSON.parse(localStorage.getItem(DISCORD_KEY)!).state.url).toBe(URL_OK);
    localStorage.setItem(
      DISCORD_KEY,
      JSON.stringify({ state: { url: URL_OK, name: 'Bot', events: {} }, version: 1 }),
    );
    await useDiscordSettings.persist.rehydrate();
    expect(useDiscordSettings.getState()).toMatchObject({
      name: 'Bot',
      events: defaultEvents(),
    });
  });
});

describe('discord webhook', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useDiscordSettings.getState().clear();
    useDiscordStatus.setState({ status: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('limits message sizes', () => {
    const long = 'x'.repeat(5000);
    const clipped = clipMessage({
      embeds: Array.from({ length: 11 }, () => ({
        title: long,
        description: long,
        url: 'https://example.com',
        fields: Array.from({ length: 11 }, () => ({
          name: long,
          value: long,
          inline: true,
        })),
      })).concat([{ fields: [{ name: 'a', value: '' }] }] as never),
    });
    expect(clipped.embeds).toHaveLength(10);
    const first = clipped.embeds[0]!;
    expect(first.title).toHaveLength(250);
    expect(first.description).toHaveLength(4000);
    expect(first.fields).toHaveLength(10);
    expect(first.fields![0]).toMatchObject({ inline: true });
    expect(first.fields![0]!.value).toHaveLength(1000);
    expect(
      clipMessage({ embeds: [{ fields: [{ name: 'a', value: '' }] }] }).embeds[0],
    ).toEqual({
      color: 0x38bdf8,
      fields: [{ name: 'a', value: '-' }],
    });
    expect(
      clipMessage({ embeds: [{ title: 'a', color: 1, fields: [] }] }).embeds[0],
    ).toEqual({
      color: 1,
      title: 'a',
    });
  });

  it('needs a webhook and posts without mentions', async () => {
    expect(await sendToDiscord(textMessage('a', 'b'))).toBe(false);
    useDiscordSettings.getState().setUrl(URL_OK);
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await sendToDiscord(textMessage('a', 'b'))).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${URL_OK}?wait=false`);
    expect(JSON.parse(init.body as string)).toMatchObject({
      username: 'Fumble',
      allowed_mentions: { parse: [] },
      embeds: [{ title: 'a', description: 'b' }],
    });
    expect(useDiscordStatus.getState().status).toBe('sent');
    useDiscordSettings.getState().setName('Narrator');
    expect(await sendToDiscord(textMessage('a', 'b'), URL_OK)).toBe(true);
    expect(
      JSON.parse((fetchMock.mock.calls[1]![1] as RequestInit).body as string).username,
    ).toBe('Narrator');
  });

  it('reports failures and network errors', async () => {
    useDiscordSettings.getState().setUrl(URL_OK);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await sendToDiscord(textMessage('a', 'b'))).toBe(false);
    expect(useDiscordStatus.getState().status).toBe('failed');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await sendToDiscord(textMessage('a', 'b'))).toBe(false);
  });

  it('waits and retries once when Discord limits the rate', async () => {
    vi.useFakeTimers();
    useDiscordSettings.getState().setUrl(URL_OK);
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ retry_after: 1 }), { status: 429 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('nope', { status: 429 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const first = sendToDiscord(textMessage('a', 'b'));
    await vi.advanceTimersByTimeAsync(0);
    expect(useDiscordStatus.getState().status).toBe('limited');
    await vi.advanceTimersByTimeAsync(1000);
    expect(await first).toBe(true);
    const second = sendToDiscord(textMessage('a', 'b'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(await second).toBe(false);
  });

  it('spaces posts and drops the oldest when too many wait', async () => {
    vi.useFakeTimers();
    useDiscordSettings.getState().setUrl(URL_OK);
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const posts = Array.from({ length: QUEUE_LIMIT + 2 }, () =>
      sendToDiscord(textMessage('a', 'b')),
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(SEND_GAP_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(SEND_GAP_MS * QUEUE_LIMIT);
    const results = await Promise.all(posts);
    expect(results.filter((sent) => !sent)).toHaveLength(1);
  });
});

describe('discord messages', () => {
  it('describes rolls', () => {
    const entry = {
      id: 'r',
      label: 'Stealth',
      outcome: {
        expression: '1d20+3',
        mode: 'advantage' as const,
        groups: [],
        modifier: 3,
        total: 15,
      },
    };
    expect(rollMessage(entry, t, 'en', 'Ayla').embeds[0]).toEqual({
      title: 'discord.messages.roll Ayla: Stealth 15',
      description: '1d20+3\nmod +3 = 15\ndiscord.messages.mode.advantage',
      color: COLORS.roll,
    });
    expect(
      rollMessage(
        { id: 'r', outcome: { ...entry.outcome, mode: 'normal', calculation: '12 + 3' } },
        t,
        'pl',
      ).embeds[0],
    ).toMatchObject({
      title: 'discord.messages.roll 1k20+3 15',
      description: '1k20+3\n12 + 3 = 15',
    });
  });

  it('describes combat and other events', () => {
    expect(turnMessage(row('Goblin'), row(' ', {}), 2, t).embeds[0]!.description).toBe(
      'discord.messages.roundNumber 2\ndiscord.messages.next initiative.unnamed',
    );
    expect(turnMessage(row('Goblin'), null, 1, t).embeds[0]!.description).toBe(
      'discord.messages.roundNumber 1',
    );
    expect(
      roundMessage(1, [row('A'), row('B', { initiative: null })], t).embeds[0],
    ).toMatchObject({
      title: 'discord.messages.combatStart 1',
      description: '1. A (10)\n2. B',
    });
    expect(roundMessage(3, [], t).embeds[0]!.title).toBe('discord.messages.round 3');
    expect(combatEndMessage(t).embeds[0]!.title).toBe('discord.messages.combatEnd');
    expect(downMessage('A', t).embeds[0]!.title).toBe('discord.messages.down A');
    expect(stableMessage('A', t).embeds[0]!.title).toBe('discord.messages.up A');
    expect(levelUpMessage('A', 5, t).embeds[0]!.title).toBe(
      'discord.messages.levelUp A 5',
    );
    expect(lootMessage(['A: 5 gp', 'B: Rope'], t).embeds[0]!.description).toBe(
      'A: 5 gp\nB: Rope',
    );
    expect(liveRoomMessage('ABCD23', 'https://x/live', t).embeds[0]).toMatchObject({
      title: 'discord.messages.live ABCD23',
      url: 'https://x/live',
    });
  });
});
