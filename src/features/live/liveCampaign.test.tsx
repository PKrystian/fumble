import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PROFILE_LIMIT, exampleId } from '@/features/campaign/model';
import { activeProfile, useCampaignStore } from '@/features/campaign/store';
import { setExtras, testProfile } from '@/features/campaign/testCampaign';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { closeRoom, openRoom } from './hostStore';
import { LiveNotices } from './LiveWidgets';
import {
  acceptLiveCampaign,
  dismissLiveCampaign,
  joinLive,
  leaveLive,
  useLivePlayer,
} from './playerStore';
import { parseHostMessage } from './protocol';
import { FakeConnection, FakePeer, fakePeers, lastPeer } from './testPeer';

vi.mock('./peer', () => ({
  createPeer: vi.fn((id?: string) => Promise.resolve(new FakePeer(id))),
}));

async function flush() {
  await act(async () => undefined);
}

const shared = testProfile({ id: 'dm', name: 'Strahd', updatedAt: 7 });

describe('campaign in a live session', () => {
  beforeEach(() => {
    closeRoom();
    leaveLive();
    fakePeers.length = 0;
    setExtras(false);
    useCharacterStore.setState({
      characters: { hero: { ...createCharacter('Ayla'), id: 'hero' } },
      order: ['hero'],
    });
  });

  it('reads campaign messages', () => {
    expect(parseHostMessage({ type: 'campaign', profile: null })).toEqual({
      type: 'campaign',
      profile: null,
    });
    expect(
      parseHostMessage({ type: 'campaign', profile: { id: exampleId('glod-smoka') } }),
    ).toMatchObject({ profile: { extras: ['glod-smoka'] } });
    expect(parseHostMessage({ type: 'campaign', profile: shared })).toMatchObject({
      profile: { name: 'Strahd' },
    });
    expect(parseHostMessage({ type: 'campaign', profile: { name: 'No id' } })).toBeNull();
    expect(
      parseHostMessage({ type: 'campaign', profile: null, pad: 'x'.repeat(400_001) }),
    ).toBeNull();
  });

  it('sends the campaign in use to players and follows changes', async () => {
    useCampaignStore.setState({ profiles: [shared], activeId: 'dm' });
    openRoom();
    await flush();
    const peer = lastPeer();
    act(() => peer.emit('open', peer.id));
    const connection = new FakeConnection('p1');
    act(() => {
      peer.emit('connection', connection);
      connection.start();
    });
    expect(connection.sent.at(-1)).toEqual({ type: 'campaign', profile: shared });
    act(() => useCampaignStore.setState({ profiles: [shared] }));
    expect(connection.sent).toHaveLength(2);
    act(() => useCampaignStore.getState().activate(null));
    expect(connection.sent.at(-1)).toEqual({ type: 'campaign', profile: null });
    closeRoom();
    act(() => useCampaignStore.getState().activate('dm'));
    expect(connection.sent.at(-1)).toEqual({ type: 'closed' });
  });

  it('offers the DM campaign to the player', async () => {
    joinLive('abcd23', 'hero');
    await flush();
    const peer = lastPeer();
    act(() => peer.emit('open', 'me'));
    const link = peer.links[0]!;
    act(() => link.start());
    render(
      <MemoryRouter>
        <LiveNotices />
      </MemoryRouter>,
    );

    act(() => link.emit('data', { type: 'campaign', profile: shared }));
    expect(screen.getByText('The DM uses the campaign Strahd.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(useLivePlayer.getState().campaign).toBeNull();

    act(() => link.emit('data', { type: 'campaign', profile: shared }));
    fireEvent.click(screen.getByRole('button', { name: 'Use it' }));
    expect(activeProfile()).toMatchObject({ id: 'dm', name: 'Strahd' });
    expect(screen.queryByText(/The DM uses/)).not.toBeInTheDocument();

    act(() => link.emit('data', { type: 'campaign', profile: shared }));
    expect(useLivePlayer.getState().campaign).toBeNull();
    act(() =>
      link.emit('data', { type: 'campaign', profile: { ...shared, updatedAt: 8 } }),
    );
    expect(useLivePlayer.getState().campaign).not.toBeNull();
    act(() => link.emit('data', { type: 'campaign', profile: null }));
    expect(useLivePlayer.getState().campaign).toBeNull();

    useCampaignStore.setState({
      profiles: Array.from({ length: PROFILE_LIMIT }, (_, index) =>
        testProfile({ id: `p${index}` }),
      ),
      activeId: null,
    });
    act(() => link.emit('data', { type: 'campaign', profile: shared }));
    expect(acceptLiveCampaign()).toBe(false);
    expect(useLivePlayer.getState().campaign).not.toBeNull();
    dismissLiveCampaign();
    expect(acceptLiveCampaign()).toBe(false);
  });
});
