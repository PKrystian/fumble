import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useInitiativeStore } from '@/features/initiative/store';
import { RESUME_ATTEMPTS, RESUME_DELAY_MS, RETRY_DELAYS_MS } from './config';
import {
  broadcastLiveNote,
  closeRoom,
  openRoom,
  resumeLiveHost,
  useLiveHost,
} from './hostStore';
import {
  dismissLiveChange,
  joinLive,
  leaveLive,
  resumeLivePlayer,
  useLivePlayer,
} from './playerStore';
import {
  readHostSession,
  readPlayerSession,
  saveHostSession,
  savePlayerSession,
} from './resume';
import { FakeConnection, FakePeer, fakePeers, lastPeer } from './testPeer';

vi.mock('./peer', () => ({
  createPeer: vi.fn((id?: string) => Promise.resolve(new FakePeer(id))),
}));

const hero = {
  ...createCharacter('Ayla'),
  id: 'hero',
  hp: { current: 20, max: 20, temp: 5 },
};

async function flush() {
  await act(async () => undefined);
}

function row(patch: object = {}) {
  return {
    id: 'row',
    name: 'Ayla',
    initiative: 10,
    ac: 10,
    hpCurrent: 20,
    hpMax: 20,
    conditions: '',
    isPlayer: true,
    characterId: 'hero',
    ...patch,
  };
}

async function hostWithPlayer() {
  openRoom();
  await flush();
  const peer = lastPeer();
  act(() => peer.emit('open', 'id'));
  const connection = new FakeConnection('p1');
  act(() => {
    peer.emit('connection', connection);
    connection.start();
    connection.emit('data', { type: 'character', character: hero });
  });
  return { peer, connection };
}

async function playerConnected() {
  joinLive('ABCD23', 'hero');
  await flush();
  const peer = lastPeer();
  act(() => peer.emit('open', 'me'));
  const link = peer.links[0]!;
  act(() => {
    link.start();
    link.emit('data', { type: 'welcome', version: 1 });
  });
  return { peer, link };
}

describe('live session resume and DM changes', () => {
  beforeEach(() => {
    closeRoom();
    leaveLive();
    sessionStorage.clear();
    fakePeers.length = 0;
    useCharacterStore.setState({ characters: { hero }, order: ['hero'] });
    useInitiativeStore.setState({ combatants: [], round: 0, turnId: null });
  });
  afterEach(() => vi.useRealTimers());

  it('remembers sessions in this tab only while they are valid', () => {
    expect(readHostSession()).toBeNull();
    saveHostSession('abcd23');
    expect(readHostSession()).toBe('ABCD23');
    saveHostSession(null);
    expect(readHostSession()).toBeNull();
    sessionStorage.setItem('fumble.live-host', '{');
    expect(readHostSession()).toBeNull();
    sessionStorage.setItem('fumble.live-host', '"x"');
    expect(readHostSession()).toBeNull();
    sessionStorage.setItem('fumble.live-host', '{"code":5}');
    expect(readHostSession()).toBeNull();
    savePlayerSession({ code: 'ABCD23', characterId: 'hero' });
    expect(readPlayerSession()).toEqual({ code: 'ABCD23', characterId: 'hero' });
    sessionStorage.setItem('fumble.live-player', '{"code":"ABCD23","characterId":""}');
    expect(readPlayerSession()).toBeNull();
    sessionStorage.setItem('fumble.live-player', '{"code":1}');
    expect(readPlayerSession()).toBeNull();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => saveHostSession('ABCD23')).not.toThrow();
    setItem.mockRestore();
  });

  it('sends DM changes in initiative to the connected player', async () => {
    const { connection } = await hostWithPlayer();
    useInitiativeStore.setState({
      combatants: [
        row(),
        row({ id: 'npc', characterId: undefined }),
        row({ id: 'gone', characterId: 'x' }),
      ],
    });
    connection.sent.length = 0;
    act(() =>
      useInitiativeStore.setState({
        combatants: [
          row({ hpCurrent: 13, conditionIds: ['prone'] }),
          row({ id: 'npc', characterId: undefined, hpCurrent: 1 }),
          row({ id: 'gone', characterId: 'x', hpCurrent: 1 }),
          row({ id: 'new' }),
        ],
      }),
    );
    expect(connection.sent).toEqual([
      { type: 'hp', delta: -7 },
      { type: 'conditions', conditionIds: ['prone'] },
    ]);
    connection.sent.length = 0;
    act(() =>
      useInitiativeStore.setState({
        combatants: [row({ hpCurrent: 20, conditionIds: [] })],
      }),
    );
    expect(connection.sent).toEqual([]);
    act(() => useInitiativeStore.setState({ combatants: [row({ hpCurrent: null })] }));
    expect(connection.sent).toEqual([]);
  });

  it('messages every connected player', async () => {
    expect(broadcastLiveNote('Hi')).toBe(0);
    const { peer, connection } = await hostWithPlayer();
    const closed = new FakeConnection('p2');
    act(() => {
      peer.emit('connection', closed);
      closed.start();
    });
    closed.open = false;
    expect(broadcastLiveNote('  ')).toBe(0);
    expect(broadcastLiveNote('Hi all')).toBe(1);
    expect(connection.sent.at(-1)).toMatchObject({
      type: 'note',
      note: { text: 'Hi all' },
    });
  });

  it('reopens the same room after a reload', async () => {
    vi.useFakeTimers();
    resumeLiveHost();
    expect(useLiveHost.getState().status).toBe('idle');
    saveHostSession('ABCD23');
    resumeLiveHost();
    await flush();
    expect(lastPeer().id).toBe('fumble-live-abcd23');
    for (let attempt = 1; attempt < RESUME_ATTEMPTS; attempt++) {
      act(() => lastPeer().emit('error', { type: 'unavailable-id' }));
      await act(async () => vi.advanceTimersByTime(RESUME_DELAY_MS));
      expect(lastPeer().id).toBe('fumble-live-abcd23');
    }
    act(() => lastPeer().emit('error', { type: 'unavailable-id' }));
    await flush();
    expect(lastPeer().id).not.toBe('fumble-live-abcd23');
    act(() => lastPeer().emit('open', 'id'));
    expect(readHostSession()).toBe(useLiveHost.getState().code);
    act(closeRoom);
    expect(readHostSession()).toBeNull();
  });

  it('stops a pending reopen when the room is closed', async () => {
    vi.useFakeTimers();
    saveHostSession('ABCD23');
    resumeLiveHost();
    await flush();
    act(() => lastPeer().emit('error', { type: 'unavailable-id' }));
    const count = fakePeers.length;
    closeRoom();
    await act(async () => vi.advanceTimersByTime(RESUME_DELAY_MS));
    expect(fakePeers).toHaveLength(count);
  });

  it('forgets the room after an error', async () => {
    saveHostSession('ABCD23');
    resumeLiveHost();
    await flush();
    act(() => lastPeer().emit('error', { type: 'network' }));
    expect(readHostSession()).toBe('ABCD23');
    resumeLiveHost();
    await flush();
    act(() => lastPeer().emit('error', { type: 'server-error' }));
    expect(readHostSession()).toBeNull();
  });

  it('applies DM damage, healing, and conditions on the sheet', async () => {
    const { link } = await playerConnected();
    act(() => link.emit('data', { type: 'hp', delta: -7 }));
    expect(useCharacterStore.getState().characters.hero!.hp).toMatchObject({
      current: 18,
      temp: 0,
    });
    expect(useLivePlayer.getState().change).toEqual({ kind: 'damage', amount: 7 });
    act(() => link.emit('data', { type: 'hp', delta: 2 }));
    expect(useCharacterStore.getState().characters.hero!.hp.current).toBe(20);
    expect(useLivePlayer.getState().change).toEqual({ kind: 'healing', amount: 2 });
    act(dismissLiveChange);
    expect(useLivePlayer.getState().change).toBeNull();
    act(() => link.emit('data', { type: 'conditions', conditionIds: ['prone'] }));
    expect(useCharacterStore.getState().characters.hero!.conditionIds).toEqual(['prone']);
    act(() => useCharacterStore.setState({ characters: {} }));
    act(() => link.emit('data', { type: 'hp', delta: -1 }));
    expect(useLivePlayer.getState().change).toBeNull();
  });

  it('reconnects after losing the room and gives up after the last try', async () => {
    vi.useFakeTimers();
    const { link } = await playerConnected();
    expect(readPlayerSession()).toEqual({ code: 'ABCD23', characterId: 'hero' });
    act(() => link.emit('close'));
    expect(useLivePlayer.getState()).toMatchObject({
      status: 'reconnecting',
      attempt: 1,
    });
    await act(async () => vi.advanceTimersByTime(RETRY_DELAYS_MS[0]!));
    act(() => lastPeer().emit('error', { type: 'peer-unavailable' }));
    expect(useLivePlayer.getState()).toMatchObject({
      status: 'reconnecting',
      attempt: 2,
    });
    for (let index = 1; index < RETRY_DELAYS_MS.length; index++) {
      await act(async () => vi.advanceTimersByTime(RETRY_DELAYS_MS[index]!));
      act(() => lastPeer().emit('error', { type: 'network' }));
    }
    expect(useLivePlayer.getState()).toMatchObject({ status: 'error', error: 'network' });
    expect(readPlayerSession()).toBeNull();
  });

  it('reconnects and continues where it stopped', async () => {
    vi.useFakeTimers();
    const { link } = await playerConnected();
    act(() => link.emit('close'));
    await act(async () => vi.advanceTimersByTime(RETRY_DELAYS_MS[0]!));
    const peer = lastPeer();
    act(() => peer.emit('open', 'me'));
    act(() => {
      peer.links[0]!.start();
      peer.links[0]!.emit('data', { type: 'welcome', version: 1 });
    });
    expect(useLivePlayer.getState()).toMatchObject({ status: 'connected', attempt: 0 });
  });

  it('does not reconnect after the DM closes the room', async () => {
    const { link } = await playerConnected();
    act(() => link.emit('data', { type: 'closed' }));
    expect(useLivePlayer.getState()).toMatchObject({ status: 'error', error: 'closed' });
  });

  it('cancels reconnecting', async () => {
    vi.useFakeTimers();
    const { link } = await playerConnected();
    act(() => link.emit('close'));
    const count = fakePeers.length;
    act(leaveLive);
    await act(async () => vi.advanceTimersByTime(RETRY_DELAYS_MS[0]!));
    expect(fakePeers).toHaveLength(count);
    expect(readPlayerSession()).toBeNull();
  });

  it('rejoins the saved room after a reload', async () => {
    resumeLivePlayer();
    expect(useLivePlayer.getState().status).toBe('idle');
    savePlayerSession({ code: 'ABCD23', characterId: 'missing' });
    resumeLivePlayer();
    expect(readPlayerSession()).toBeNull();
    savePlayerSession({ code: 'ABCD23', characterId: 'hero' });
    resumeLivePlayer();
    expect(useLivePlayer.getState()).toMatchObject({
      status: 'reconnecting',
      code: 'ABCD23',
      characterId: 'hero',
    });
    await flush();
    const count = fakePeers.length;
    resumeLivePlayer();
    await flush();
    expect(fakePeers).toHaveLength(count);
  });
});
