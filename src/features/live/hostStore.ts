import { useMemo } from 'react';
import { create } from 'zustand';
import type { Character } from '@/features/character/model';
import type { RollLogEntry } from '@/features/dice/rollStore';
import type { LootBundle } from '@/features/treasury/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { activeProfile, useCampaignStore } from '@/features/campaign/store';
import { sameList, syncLiveCombatants } from './liveInitiative';
import { readHostSession, saveHostSession } from './resume';
import {
  generateCode,
  MAX_PLAYERS,
  MAX_ROLLS,
  OPEN_ATTEMPTS,
  PROTOCOL_VERSION,
  RESUME_ATTEMPTS,
  RESUME_DELAY_MS,
  RETRY_DELAYS_MS,
  roomPeerId,
} from './config';
import { createPeer, type LiveConnection, type LivePeer } from './peer';
import { noteText, parsePlayerMessage, type HostMessage } from './protocol';

export type HostStatus = 'idle' | 'opening' | 'open' | 'error';
export type HostError = 'network' | 'unsupported' | 'server';

export interface LivePlayer {
  id: string;
  character: Character | null;
  joinedAt: number;
}

export interface LiveRoll {
  id: string;
  playerId: string;
  name: string;
  entry: RollLogEntry;
  receivedAt: number;
}

interface HostState {
  status: HostStatus;
  code: string | null;
  error: HostError | null;
  offline: boolean;
  players: Record<string, LivePlayer>;
  rolls: LiveRoll[];
}

export const useLiveHost = create<HostState>(() => ({
  status: 'idle',
  code: null,
  error: null,
  offline: false,
  players: {},
  rolls: [],
}));

const set = useLiveHost.setState;
let peer: LivePeer | null = null;
const connections = new Map<string, LiveConnection>();
let session = 0;
let unwatch: (() => void) | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;
let reconnects = 0;

let unwatchCampaign: (() => void) | null = null;

function send(connection: LiveConnection, message: HostMessage): void {
  if (connection.open) connection.send(message);
}

function campaignMessage(): HostMessage {
  return { type: 'campaign', profile: activeProfile() };
}

function watchCampaign(): void {
  unwatchCampaign?.();
  unwatchCampaign = useCampaignStore.subscribe((state, previous) => {
    const profile = activeProfile(state);
    if (profile === activeProfile(previous)) return;
    for (const connection of connections.values()) send(connection, campaignMessage());
  });
}

function dropPlayer(id: string): void {
  connections.delete(id);
  set((state) => {
    const players = { ...state.players };
    delete players[id];
    return { players };
  });
}

function receive(id: string, data: unknown): void {
  const player = useLiveHost.getState().players[id];
  const message = parsePlayerMessage(data);
  if (!player || !message || message.type === 'hello') return;
  if (message.type === 'character') {
    set((state) => ({
      players: { ...state.players, [id]: { ...player, character: message.character } },
    }));
    syncLiveCombatants(message.character);
    return;
  }
  const roll: LiveRoll = {
    id: crypto.randomUUID(),
    playerId: id,
    name: player.character?.name.trim() ?? '',
    entry: message.entry,
    receivedAt: Date.now(),
  };
  set((state) => ({ rolls: [roll, ...state.rolls].slice(0, MAX_ROLLS) }));
}

function accept(connection: LiveConnection): void {
  connection.on('open', () => {
    if (connections.size >= MAX_PLAYERS) {
      send(connection, { type: 'full' });
      connection.close();
      return;
    }
    connections.set(connection.peer, connection);
    set((state) => ({
      players: {
        ...state.players,
        [connection.peer]: { id: connection.peer, character: null, joinedAt: Date.now() },
      },
    }));
    send(connection, { type: 'welcome', version: PROTOCOL_VERSION });
    send(connection, campaignMessage());
  });
  connection.on('data', (data) => receive(connection.peer, data));
  connection.on('close', () => {
    if (connections.get(connection.peer) === connection) dropPlayer(connection.peer);
  });
  connection.on('error', () => undefined);
}

function connectionFor(characterId: string) {
  const player = Object.values(useLiveHost.getState().players).find(
    (row) => row.character?.id === characterId,
  );
  const connection = player && connections.get(player.id);
  return player?.character && connection
    ? { character: player.character, connection }
    : null;
}

function watchInitiative(): void {
  unwatch?.();
  unwatch = useInitiativeStore.subscribe((state, previous) => {
    const before = new Map(previous.combatants.map((row) => [row.id, row]));
    for (const row of state.combatants) {
      const old = before.get(row.id);
      const target = old && row.characterId ? connectionFor(row.characterId) : null;
      if (!old || !target) continue;
      if (
        row.hpCurrent !== null &&
        old.hpCurrent !== null &&
        row.hpCurrent !== old.hpCurrent &&
        row.hpCurrent !== target.character.hp.current
      )
        send(target.connection, { type: 'hp', delta: row.hpCurrent - old.hpCurrent });
      const ids = row.conditionIds ?? [];
      if (
        !sameList(ids, old.conditionIds ?? []) &&
        !sameList(ids, target.character.conditionIds)
      )
        send(target.connection, { type: 'conditions', conditionIds: ids });
    }
  });
}

function shutdown(): void {
  clearTimeout(retry);
  unwatch?.();
  unwatch = null;
  unwatchCampaign?.();
  unwatchCampaign = null;
  for (const connection of connections.values()) {
    send(connection, { type: 'closed' });
    connection.close();
  }
  connections.clear();
  peer?.destroy();
  peer = null;
}

function hostError(type: string | undefined): HostError {
  if (type === 'browser-incompatible') return 'unsupported';
  return type === 'network' || type === 'socket-error' || type === 'socket-closed'
    ? 'network'
    : 'server';
}

function isOpen(): boolean {
  return useLiveHost.getState().status === 'open';
}

function start(code: string, attempt: number, current: number, keep: boolean): void {
  createPeer(roomPeerId(code)).then(
    (candidate) => {
      if (current !== session) {
        candidate.destroy();
        return;
      }
      peer = candidate;
      candidate.on('open', () => {
        if (peer !== candidate) return;
        saveHostSession(code);
        watchInitiative();
        watchCampaign();
        reconnects = 0;
        clearTimeout(retry);
        set({ status: 'open', code, offline: false });
      });
      candidate.on('connection', (connection) => {
        if (peer === candidate) accept(connection);
      });
      candidate.on('disconnected', () => {
        if (peer !== candidate || candidate.destroyed || !isOpen()) return;
        const delay = RETRY_DELAYS_MS[Math.min(reconnects, RETRY_DELAYS_MS.length - 1)];
        reconnects += 1;
        set({ offline: true });
        clearTimeout(retry);
        retry = setTimeout(() => candidate.reconnect(), delay);
      });
      candidate.on('error', (error) => {
        if (peer !== candidate || isOpen()) return;
        if (error.type === 'unavailable-id') {
          peer = null;
          candidate.destroy();
          if (keep && attempt + 1 < RESUME_ATTEMPTS) {
            retry = setTimeout(
              () => start(code, attempt + 1, current, true),
              RESUME_DELAY_MS,
            );
            return;
          }
          if (keep || attempt + 1 < OPEN_ATTEMPTS) {
            start(generateCode(), keep ? 0 : attempt + 1, current, false);
            return;
          }
        }
        shutdown();
        const reason = hostError(error.type);
        if (!keep || reason !== 'network') saveHostSession(null);
        set({ status: 'error', error: reason, code: null, players: {} });
      });
    },
    () => {
      if (current === session) set({ status: 'error', error: 'unsupported' });
    },
  );
}

function open(code: string | null): void {
  const { status } = useLiveHost.getState();
  if (status === 'opening' || status === 'open') return;
  const current = ++session;
  reconnects = 0;
  set({
    status: 'opening',
    error: null,
    offline: false,
    code: null,
    players: {},
    rolls: [],
  });
  start(code ?? generateCode(), 0, current, code !== null);
}

export function openRoom(): void {
  open(null);
}

export function resumeLiveHost(): void {
  const code = readHostSession();
  if (code) open(code);
}

export function closeRoom(): void {
  session += 1;
  shutdown();
  saveHostSession(null);
  set({
    status: 'idle',
    error: null,
    offline: false,
    code: null,
    players: {},
    rolls: [],
  });
}

export function removeLivePlayer(id: string): void {
  const connection = connections.get(id);
  if (connection) {
    send(connection, { type: 'closed' });
    connection.close();
  }
  dropPlayer(id);
}

export function sendLiveLoot(characterId: string, bundle: LootBundle): boolean {
  const target = connectionFor(characterId);
  if (!target?.connection.open) return false;
  send(target.connection, { type: 'loot', bundle });
  return true;
}

export function sendLiveNote(playerId: string, text: string): boolean {
  const connection = connections.get(playerId);
  const note = noteText(text);
  if (!note || !connection?.open) return false;
  send(connection, {
    type: 'note',
    note: { id: crypto.randomUUID(), text: note, sentAt: Date.now() },
  });
  return true;
}

export function broadcastLiveNote(text: string): number {
  const note = noteText(text);
  if (!note) return 0;
  const open = [...connections.values()].filter((connection) => connection.open);
  const message: HostMessage = {
    type: 'note',
    note: { id: crypto.randomUUID(), text: note, sentAt: Date.now() },
  };
  for (const connection of open) send(connection, message);
  return open.length;
}

export function clearLiveRolls(): void {
  set({ rolls: [] });
}

export function useLiveCharacters(): Character[] {
  const players = useLiveHost((state) => state.players);
  return useMemo(
    () =>
      Object.values(players)
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .flatMap((player) => (player.character ? [player.character] : [])),
    [players],
  );
}
