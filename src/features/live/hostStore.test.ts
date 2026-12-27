import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { MAX_PLAYERS, MAX_ROLLS } from './config';
import {
  clearLiveRolls,
  closeRoom,
  openRoom,
  removeLivePlayer,
  sendLiveLoot,
  sendLiveNote,
  useLiveCharacters,
  useLiveHost,
} from './hostStore';
import { createPeer } from './peer';
import { FakeConnection, FakePeer, fakePeers, lastPeer } from './testPeer';

vi.mock('./peer', () => ({
  createPeer: vi.fn((id?: string) => Promise.resolve(new FakePeer(id))),
}));

const entry = {
  id: 'roll',
  label: 'Stealth',
  outcome: { expression: '1d20+3', mode: 'normal', groups: [], modifier: 3, total: 15 },
};

async function flush() {
  await act(async () => undefined);
}

async function open() {
  openRoom();
  await flush();
  act(() => lastPeer().emit('open', lastPeer().id));
  return lastPeer();
}

function join(peer: FakePeer, id: string) {
  const connection = new FakeConnection(id);
  act(() => {
    peer.emit('connection', connection);
    connection.start();
  });
  return connection;
}

function state() {
  return useLiveHost.getState();
}

describe('live host', () => {
  beforeEach(() => {
    closeRoom();
    fakePeers.length = 0;
    vi.mocked(createPeer).mockClear();
  });

  it('opens a room with a code once', async () => {
    openRoom();
    expect(state().status).toBe('opening');
    await flush();
    openRoom();
    expect(createPeer).toHaveBeenCalledOnce();
    act(() => lastPeer().emit('open', 'id'));
    expect(state().status).toBe('open');
    expect(lastPeer().id).toBe(`fumble-live-${state().code!.toLowerCase()}`);
    openRoom();
    expect(createPeer).toHaveBeenCalledOnce();
  });

  it('accepts players, characters, and rolls', async () => {
    const peer = await open();
    const connection = join(peer, 'p1');
    expect(connection.sent).toEqual([
      { type: 'welcome', version: 1 },
      { type: 'campaign', profile: null },
    ]);
    expect(state().players.p1).toMatchObject({ character: null });

    act(() => {
      connection.emit('data', { type: 'hello', version: 1 });
      connection.emit('data', { type: 'roll', entry });
      connection.emit('data', { type: 'nonsense' });
      connection.emit('error', new Error('ignored'));
    });
    expect(state().rolls[0]).toMatchObject({ name: '', playerId: 'p1', entry });

    const character = { ...createCharacter(' Ayla '), notes: 'secret' };
    act(() => connection.emit('data', { type: 'character', character }));
    expect(state().players.p1!.character).toMatchObject({ name: ' Ayla ', notes: '' });
    act(() => connection.emit('data', { type: 'roll', entry }));
    expect(state().rolls[0]).toMatchObject({ name: 'Ayla' });
  });

  it('ignores data from connections that never opened', async () => {
    const peer = await open();
    const connection = new FakeConnection('p9');
    act(() => {
      peer.emit('connection', connection);
      connection.emit('data', { type: 'roll', entry });
      connection.emit('unused');
    });
    expect(state().rolls).toEqual([]);
  });

  it('keeps the latest rolls and clears them', async () => {
    const peer = await open();
    const connection = join(peer, 'p1');
    act(() => {
      for (let index = 0; index <= MAX_ROLLS; index++)
        connection.emit('data', { type: 'roll', entry });
    });
    expect(state().rolls).toHaveLength(MAX_ROLLS);
    act(clearLiveRolls);
    expect(state().rolls).toEqual([]);
  });

  it('turns away players when the room is full', async () => {
    const peer = await open();
    for (let index = 0; index < MAX_PLAYERS; index++) join(peer, `p${index}`);
    const late = join(peer, 'late');
    expect(late.sent).toEqual([{ type: 'full' }]);
    expect(late.closed).toBe(true);
    expect(Object.keys(state().players)).toHaveLength(MAX_PLAYERS);
  });

  it('removes players who leave or are disconnected', async () => {
    const peer = await open();
    const first = join(peer, 'p1');
    const second = join(peer, 'p1');
    act(() => first.emit('close'));
    expect(state().players.p1).toBeDefined();
    act(() => second.emit('close'));
    expect(state().players.p1).toBeUndefined();

    const third = join(peer, 'p2');
    act(() => removeLivePlayer('p2'));
    expect(third.sent.at(-1)).toEqual({ type: 'closed' });
    expect(third.closed).toBe(true);
    expect(state().players.p2).toBeUndefined();
    act(() => removeLivePlayer('missing'));
    const fourth = join(peer, 'p3');
    fourth.open = false;
    act(() => removeLivePlayer('p3'));
    expect(fourth.sent).toEqual([
      { type: 'welcome', version: 1 },
      { type: 'campaign', profile: null },
    ]);
  });

  it('lists connected characters in joining order', async () => {
    const peer = await open();
    const first = join(peer, 'p1');
    const second = join(peer, 'p2');
    join(peer, 'p3');
    act(() => {
      second.emit('data', { type: 'character', character: createCharacter('Bram') });
      first.emit('data', { type: 'character', character: createCharacter('Ayla') });
    });
    const { result } = renderHook(() => useLiveCharacters());
    expect(result.current.map((character) => character.name)).toEqual(['Ayla', 'Bram']);
  });

  it('updates linked initiative rows from player sheets', async () => {
    useInitiativeStore.setState({
      combatants: [
        {
          id: 'row',
          name: 'Ayla',
          initiative: 10,
          ac: 10,
          hpCurrent: 1,
          hpMax: 1,
          conditions: '',
          isPlayer: true,
          characterId: 'hero',
        },
      ],
      round: 0,
      turnId: null,
    });
    const peer = await open();
    const connection = join(peer, 'p1');
    const character = {
      ...createCharacter('Ayla'),
      id: 'hero',
      hp: { current: 7, max: 9, temp: 0 },
    };
    act(() => connection.emit('data', { type: 'character', character }));
    expect(useInitiativeStore.getState().combatants[0]).toMatchObject({
      hpCurrent: 7,
      hpMax: 9,
    });
  });

  it('sends loot to the player of a character', async () => {
    const bundle = {
      name: 'Ayla',
      coins: { cp: 0, sp: 0, ep: 0, gp: 5, pp: 0 },
      items: [],
    };
    expect(sendLiveLoot('hero', bundle)).toBe(false);
    const peer = await open();
    const connection = join(peer, 'p1');
    join(peer, 'p2');
    act(() =>
      connection.emit('data', {
        type: 'character',
        character: { ...createCharacter('Ayla'), id: 'hero' },
      }),
    );
    expect(sendLiveLoot('hero', bundle)).toBe(true);
    expect(connection.sent.at(-1)).toEqual({ type: 'loot', bundle });
    connection.open = false;
    expect(sendLiveLoot('hero', bundle)).toBe(false);
  });

  it('sends a private message to one player', async () => {
    expect(sendLiveNote('p1', 'Hi')).toBe(false);
    const peer = await open();
    const connection = join(peer, 'p1');
    expect(sendLiveNote('p1', '   ')).toBe(false);
    expect(sendLiveNote('p1', ' Hi ')).toBe(true);
    expect(connection.sent.at(-1)).toMatchObject({
      type: 'note',
      note: { text: 'Hi', id: expect.any(String), sentAt: expect.any(Number) },
    });
  });

  it('closes the room for everyone', async () => {
    const peer = await open();
    const connection = join(peer, 'p1');
    const waiting = new FakeConnection('p2');
    act(() => peer.emit('connection', waiting));
    act(closeRoom);
    expect(connection.sent.at(-1)).toEqual({ type: 'closed' });
    expect(peer.destroyed).toBe(true);
    expect(state()).toMatchObject({ status: 'idle', code: null, players: {} });
    act(() => {
      peer.emit('open', 'id');
      peer.emit('connection', new FakeConnection('p3'));
      peer.emit('disconnected');
      peer.emit('error', { type: 'network' });
    });
    expect(state().status).toBe('idle');
  });

  it('reconnects to the signalling server', async () => {
    const peer = await open();
    const connection = join(peer, 'p1');
    const { code } = state();
    vi.useFakeTimers();
    act(() => peer.emit('disconnected'));
    expect(state()).toMatchObject({ status: 'open', offline: true, code });
    vi.advanceTimersByTime(1000);
    expect(peer.reconnects).toBe(1);
    act(() => {
      peer.emit('error', { type: 'network' });
      peer.emit('disconnected');
    });
    vi.advanceTimersByTime(1000);
    expect(peer.reconnects).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(peer.reconnects).toBe(2);
    expect(state().players.p1).toBeDefined();
    expect(connection.closed).toBe(false);
    act(() => peer.emit('open', 'id'));
    expect(state()).toMatchObject({ status: 'open', offline: false, code });
    vi.useRealTimers();
  });

  it('tries a new code when one is taken', async () => {
    openRoom();
    await flush();
    const first = lastPeer();
    act(() => first.emit('error', { type: 'unavailable-id' }));
    expect(first.destroyed).toBe(true);
    await flush();
    act(() => lastPeer().emit('error', { type: 'unavailable-id' }));
    await flush();
    act(() => lastPeer().emit('error', { type: 'unavailable-id' }));
    expect(fakePeers).toHaveLength(3);
    expect(state()).toMatchObject({ status: 'error', error: 'server' });
  });

  it.each([
    ['network', 'network'],
    ['socket-error', 'network'],
    ['socket-closed', 'network'],
    ['browser-incompatible', 'unsupported'],
    [undefined, 'server'],
  ])('reports the %s error', async (type, error) => {
    openRoom();
    await flush();
    const peer = lastPeer();
    act(() => peer.emit('error', { type }));
    expect(state()).toMatchObject({ status: 'error', error, code: null });
    expect(peer.destroyed).toBe(true);
  });

  it('reports a browser without WebRTC support', async () => {
    vi.mocked(createPeer).mockRejectedValueOnce(new Error('missing'));
    openRoom();
    await flush();
    expect(state()).toMatchObject({ status: 'error', error: 'unsupported' });
  });

  it('ignores a peer that arrives after the room was closed', async () => {
    let resolve = (_peer: FakePeer) => undefined as void;
    vi.mocked(createPeer).mockReturnValueOnce(
      new Promise((done) => (resolve = done)) as ReturnType<typeof createPeer>,
    );
    openRoom();
    closeRoom();
    const late = new FakePeer('late');
    await act(async () => resolve(late));
    expect(late.destroyed).toBe(true);

    vi.mocked(createPeer).mockRejectedValueOnce(new Error('missing'));
    openRoom();
    closeRoom();
    await flush();
    expect(state().status).toBe('idle');
  });
});
