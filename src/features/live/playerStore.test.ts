import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useRollStore } from '@/features/dice/rollStore';
import { SEND_DELAY_MS } from './config';
import { createPeer } from './peer';
import {
  dismissLiveLoot,
  dismissLiveNote,
  joinLive,
  leaveLive,
  useLivePlayer,
} from './playerStore';
import { MAX_NOTES } from './config';
import { FakePeer, fakePeers, lastPeer } from './testPeer';

vi.mock('./peer', () => ({
  createPeer: vi.fn((id?: string) => Promise.resolve(new FakePeer(id))),
}));

const hero = { ...createCharacter('Ayla'), id: 'hero', notes: 'secret' };

async function flush() {
  await act(async () => undefined);
}

async function connect(code = 'abcd23') {
  joinLive(code, hero.id);
  await flush();
  const peer = lastPeer();
  act(() => peer.emit('open', 'me'));
  const link = peer.links[0]!;
  act(() => link.start());
  return { peer, link };
}

function state() {
  return useLivePlayer.getState();
}

describe('live player', () => {
  beforeEach(() => {
    leaveLive();
    fakePeers.length = 0;
    vi.mocked(createPeer).mockClear();
    useCharacterStore.setState({ characters: { hero }, order: ['hero'] });
    useRollStore.setState({ log: [] });
  });
  afterEach(() => vi.useRealTimers());

  it('rejects an invalid code without connecting', () => {
    joinLive('abc', hero.id);
    expect(state()).toMatchObject({ status: 'error', error: 'invalidCode' });
    expect(createPeer).not.toHaveBeenCalled();
  });

  it('joins the room and sends the character without private fields', async () => {
    const { peer, link } = await connect(' abcd-23 ');
    expect(peer.links[0]!.peer).toBe('fumble-live-abcd23');
    expect(state()).toMatchObject({ status: 'connecting', code: 'ABCD23' });
    expect(link.sent[0]).toEqual({ type: 'hello', version: 1 });
    expect(link.sent[1]).toMatchObject({
      type: 'character',
      character: { id: 'hero', notes: '' },
    });
    act(() => {
      link.emit('data', { type: 'nonsense' });
      link.emit('data', { type: 'welcome', version: 1 });
      link.emit('error', new Error('ignored'));
    });
    expect(state().status).toBe('connected');
  });

  it('sends sheet changes after a short pause and new rolls at once', async () => {
    vi.useFakeTimers();
    const { link } = await connect();
    act(() => {
      useCharacterStore.setState({ characters: { hero, other: createCharacter() } });
      useCharacterStore.setState({
        characters: { hero: { ...hero, hp: { ...hero.hp, current: 3 } } },
      });
    });
    expect(link.sent).toHaveLength(2);
    act(() => vi.advanceTimersByTime(SEND_DELAY_MS));
    expect(link.sent.at(-1)).toMatchObject({
      type: 'character',
      character: { hp: { current: 3 } },
    });
    act(() => {
      useRollStore.getState().roll('1d20', 'normal', 'Stealth');
      useRollStore.getState().roll('1d4');
    });
    expect(link.sent.slice(-2)).toMatchObject([
      { type: 'roll', entry: { label: 'Stealth' } },
      { type: 'roll', entry: { outcome: { expression: '1d4' } } },
    ]);
    act(() => useRollStore.getState().clearLog());
    expect(link.sent).toHaveLength(5);
  });

  it('leaves when the character is deleted', async () => {
    vi.useFakeTimers();
    const { peer } = await connect();
    act(() => useCharacterStore.setState({ characters: {} }));
    act(() => vi.advanceTimersByTime(SEND_DELAY_MS));
    expect(state().status).toBe('idle');
    expect(peer.destroyed).toBe(true);
  });

  it('stays idle when the character is missing on connect', async () => {
    useCharacterStore.setState({ characters: {} });
    const { link } = await connect();
    expect(state().status).toBe('idle');
    expect(link.sent).toEqual([{ type: 'hello', version: 1 }]);
  });

  it.each([
    [{ type: 'full' }, 'full'],
    [{ type: 'closed' }, 'closed'],
    [{ type: 'welcome', version: 2 }, 'version'],
  ])('reports a host message %o', async (message, error) => {
    const { peer, link } = await connect();
    act(() => link.emit('data', message));
    expect(state()).toMatchObject({ status: 'error', error });
    expect(peer.destroyed).toBe(true);
    expect(link.closed).toBe(true);
    act(() => {
      link.emit('close');
      link.emit('data', { type: 'welcome', version: 1 });
      link.emit('open');
    });
    expect(state().error).toBe(error);
  });

  it('does not send through a closing connection', async () => {
    const { link } = await connect();
    link.open = false;
    act(() => useRollStore.getState().roll('1d20'));
    expect(link.sent).toHaveLength(2);
  });

  it('adds loot from the DM to the character', async () => {
    const { link } = await connect();
    const bundle = {
      name: 'Ayla',
      coins: { cp: 0, sp: 0, ep: 0, gp: 7, pp: 0 },
      items: [],
    };
    act(() => link.emit('data', { type: 'loot', bundle }));
    expect(useCharacterStore.getState().characters.hero!.currency.gp).toBe(
      hero.currency.gp + 7,
    );
    expect(state()).toMatchObject({ loot: bundle, status: 'connecting' });
    act(dismissLiveLoot);
    expect(state().loot).toBeNull();
    act(() => useCharacterStore.setState({ characters: {} }));
    act(() => link.emit('data', { type: 'loot', bundle }));
    expect(state().loot).toBeNull();
  });

  it('keeps private messages from the DM', async () => {
    const { link } = await connect();
    act(() => {
      for (let index = 0; index <= MAX_NOTES; index++)
        link.emit('data', {
          type: 'note',
          note: { id: `n${index}`, text: `Note ${index}`, sentAt: index },
        });
    });
    expect(state().notes).toHaveLength(MAX_NOTES);
    expect(state().unread).toMatchObject({ text: `Note ${MAX_NOTES}` });
    act(dismissLiveNote);
    expect(state().unread).toBeNull();
    expect(state().notes).toHaveLength(MAX_NOTES);
    joinLive('ABCD23', hero.id);
    expect(state().notes).toEqual([]);
  });

  it('stays connected when only the signalling server is lost', async () => {
    const { peer, link } = await connect();
    act(() => link.emit('data', { type: 'welcome', version: 1 }));
    act(() => peer.emit('error', { type: 'network' }));
    expect(state()).toMatchObject({ status: 'connected', error: null });
  });

  it('reports a lost connection', async () => {
    const { link } = await connect();
    act(() => link.emit('close'));
    expect(state()).toMatchObject({ status: 'error', error: 'lost' });
  });

  it.each([
    ['peer-unavailable', 'notFound'],
    ['browser-incompatible', 'unsupported'],
    ['network', 'network'],
  ])('reports the %s error', async (type, error) => {
    joinLive('ABCD23', hero.id);
    await flush();
    const peer = lastPeer();
    act(() => peer.emit('error', { type }));
    expect(state()).toMatchObject({ status: 'error', error });
    act(() => {
      peer.emit('error', { type: 'network' });
      peer.emit('open', 'me');
    });
    expect(state().error).toBe(error);
    expect(peer.links).toHaveLength(0);
  });

  it('reports a browser without WebRTC support', async () => {
    vi.mocked(createPeer).mockRejectedValueOnce(new Error('missing'));
    joinLive('ABCD23', hero.id);
    await flush();
    expect(state()).toMatchObject({ status: 'error', error: 'unsupported' });
  });

  it('ignores a peer that arrives after leaving', async () => {
    let resolve = (_peer: FakePeer) => undefined as void;
    vi.mocked(createPeer).mockReturnValueOnce(
      new Promise((done) => (resolve = done)) as ReturnType<typeof createPeer>,
    );
    joinLive('ABCD23', hero.id);
    leaveLive();
    const late = new FakePeer();
    await act(async () => resolve(late));
    expect(late.destroyed).toBe(true);

    vi.mocked(createPeer).mockRejectedValueOnce(new Error('missing'));
    joinLive('ABCD23', hero.id);
    leaveLive();
    await flush();
    expect(state().status).toBe('idle');
  });

  it('leaves and stops sending', async () => {
    const { peer, link } = await connect();
    act(leaveLive);
    expect(state()).toMatchObject({ status: 'idle', code: null, characterId: null });
    expect(peer.destroyed).toBe(true);
    act(() => useRollStore.getState().roll('1d20'));
    expect(link.sent).toHaveLength(2);
  });
});
