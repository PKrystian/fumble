export interface LiveConnection {
  readonly peer: string;
  readonly open: boolean;
  on(event: 'open' | 'close', listener: () => void): unknown;
  on(event: 'data', listener: (data: unknown) => void): unknown;
  on(event: 'error', listener: (error: unknown) => void): unknown;
  send(data: unknown): unknown;
  close(): void;
}

export interface LivePeer {
  on(event: 'open', listener: (id: string) => void): unknown;
  on(event: 'connection', listener: (connection: LiveConnection) => void): unknown;
  on(event: 'error', listener: (error: { type?: string }) => void): unknown;
  on(event: 'disconnected', listener: () => void): unknown;
  connect(
    id: string,
    options: { reliable: boolean; serialization: 'json' },
  ): LiveConnection;
  reconnect(): void;
  destroy(): void;
  readonly destroyed: boolean;
}

export async function createPeer(id?: string): Promise<LivePeer> {
  const { Peer } = await import('peerjs');
  return (id
    ? new Peer(id, { debug: 0 })
    : new Peer({ debug: 0 })) as unknown as LivePeer;
}
