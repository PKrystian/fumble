import { describe, expect, it, vi } from 'vitest';
import { createPeer } from './peer';

const Peer = vi.hoisted(() =>
  vi.fn(function Peer(this: { args: unknown[] }, ...args: unknown[]) {
    this.args = args;
  }),
);

vi.mock('peerjs', () => ({ Peer }));

describe('live peer', () => {
  it('creates a named or random peer without debug output', async () => {
    expect(await createPeer('room')).toMatchObject({ args: ['room', { debug: 0 }] });
    expect(await createPeer()).toMatchObject({ args: [{ debug: 0 }] });
  });
});
