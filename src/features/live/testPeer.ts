type Listener = (...args: unknown[]) => unknown;

class Emitter {
  private listeners = new Map<string, Listener[]>();

  on(event: string, listener: (...args: never[]) => unknown): this {
    this.listeners.set(event, [
      ...(this.listeners.get(event) ?? []),
      listener as Listener,
    ]);
    return this;
  }

  emit(event: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(event) ?? []) listener(...args);
  }
}

export class FakeConnection extends Emitter {
  open = false;
  closed = false;
  sent: unknown[] = [];
  readonly peer: string;

  constructor(peer: string) {
    super();
    this.peer = peer;
  }

  send(data: unknown): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.open = false;
  }

  start(): void {
    this.open = true;
    this.emit('open');
  }
}

export const fakePeers: FakePeer[] = [];

export class FakePeer extends Emitter {
  destroyed = false;
  reconnects = 0;
  readonly id: string | undefined;
  readonly links: FakeConnection[] = [];

  constructor(id?: string) {
    super();
    this.id = id;
    fakePeers.push(this);
  }

  connect(id: string): FakeConnection {
    const link = new FakeConnection(id);
    this.links.push(link);
    return link;
  }

  reconnect(): void {
    this.reconnects += 1;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

export function lastPeer(): FakePeer {
  return fakePeers.at(-1)!;
}
