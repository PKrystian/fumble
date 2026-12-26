import { create } from 'zustand';
import type { CampaignProfile } from '@/features/campaign/model';
import { activeProfile, useCampaignStore } from '@/features/campaign/store';
import { damageCharacter, healCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useRollStore } from '@/features/dice/rollStore';
import { receiveBundle, type LootBundle } from '@/features/treasury/model';
import {
  MAX_NOTES,
  normalizeCode,
  PROTOCOL_VERSION,
  RETRY_DELAYS_MS,
  roomPeerId,
  SEND_DELAY_MS,
} from './config';
import { createPeer, type LiveConnection, type LivePeer } from './peer';
import {
  liveCharacter,
  parseHostMessage,
  type LiveNote,
  type PlayerMessage,
} from './protocol';
import { readPlayerSession, savePlayerSession } from './resume';

export type PlayerStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type PlayerError =
  | 'invalidCode'
  | 'notFound'
  | 'full'
  | 'closed'
  | 'lost'
  | 'network'
  | 'unsupported'
  | 'version';

export interface HpChange {
  kind: 'damage' | 'healing';
  amount: number;
}

interface PlayerState {
  status: PlayerStatus;
  code: string | null;
  characterId: string | null;
  error: PlayerError | null;
  attempt: number;
  loot: LootBundle | null;
  notes: LiveNote[];
  unread: LiveNote | null;
  change: HpChange | null;
  campaign: CampaignProfile | null;
}

export const useLivePlayer = create<PlayerState>(() => ({
  status: 'idle',
  code: null,
  characterId: null,
  error: null,
  attempt: 0,
  loot: null,
  notes: [],
  unread: null,
  change: null,
  campaign: null,
}));

const set = useLivePlayer.setState;
const TRANSIENT: readonly PlayerError[] = ['lost', 'network', 'notFound'];
let peer: LivePeer | null = null;
let connection: LiveConnection | null = null;
let watchers: (() => void)[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let session = 0;
let resumable = false;

function cleanup(): void {
  clearTimeout(timer);
  clearTimeout(retry);
  watchers.forEach((stop) => stop());
  watchers = [];
  connection?.close();
  peer?.destroy();
  connection = null;
  peer = null;
}

function stop(error: PlayerError): void {
  resumable = false;
  savePlayerSession(null);
  set({ status: 'error', error, attempt: 0 });
}

function fail(error: PlayerError): void {
  session += 1;
  cleanup();
  const { attempt, code, characterId } = useLivePlayer.getState();
  if (!resumable || !TRANSIENT.includes(error) || attempt >= RETRY_DELAYS_MS.length) {
    stop(error);
    return;
  }
  set({ status: 'reconnecting', error: null, attempt: attempt + 1 });
  retry = setTimeout(() => connect(code!, characterId!), RETRY_DELAYS_MS[attempt]);
}

function post(message: PlayerMessage): void {
  if (connection!.open) connection!.send(message);
}

function character() {
  return useCharacterStore.getState().characters[useLivePlayer.getState().characterId!];
}

function sendCharacter(): void {
  const current = character();
  if (!current) {
    leaveLive();
    return;
  }
  post({ type: 'character', character: liveCharacter(current) });
}

function watch(): void {
  watchers.push(
    useCharacterStore.subscribe((state, previous) => {
      const id = useLivePlayer.getState().characterId!;
      if (state.characters[id] === previous.characters[id]) return;
      clearTimeout(timer);
      timer = setTimeout(sendCharacter, SEND_DELAY_MS);
    }),
    useRollStore.subscribe((state, previous) => {
      const known = new Set(previous.log.map((entry) => entry.id));
      const added = state.log.filter((entry) => !known.has(entry.id)).reverse();
      for (const entry of added) post({ type: 'roll', entry });
    }),
  );
}

function updateCharacter(
  patch: (current: NonNullable<ReturnType<typeof character>>) => object,
) {
  const current = character();
  if (!current) return false;
  useCharacterStore.getState().updateCharacter(current.id, patch(current));
  return true;
}

function connect(code: string, characterId: string): void {
  const current = session;
  set({ code, characterId });
  createPeer().then(
    (candidate) => {
      if (current !== session) {
        candidate.destroy();
        return;
      }
      peer = candidate;
      candidate.on('error', (error) => {
        if (current !== session) return;
        if (connection?.open && useLivePlayer.getState().status === 'connected') return;
        fail(
          error.type === 'peer-unavailable'
            ? 'notFound'
            : error.type === 'browser-incompatible'
              ? 'unsupported'
              : 'network',
        );
      });
      candidate.on('open', () => {
        if (current !== session) return;
        const link = candidate.connect(roomPeerId(code), {
          reliable: true,
          serialization: 'json',
        });
        connection = link;
        link.on('open', () => {
          if (current !== session) return;
          post({ type: 'hello', version: PROTOCOL_VERSION });
          sendCharacter();
          if (current === session) watch();
        });
        link.on('data', (data) => {
          if (current !== session) return;
          const message = parseHostMessage(data);
          if (!message) return;
          if (message.type === 'loot') {
            if (updateCharacter((sheet) => receiveBundle(sheet, message.bundle)))
              set({ loot: message.bundle });
          } else if (message.type === 'note') {
            set((state) => ({
              notes: [message.note, ...state.notes].slice(0, MAX_NOTES),
              unread: message.note,
            }));
          } else if (message.type === 'hp') {
            const amount = Math.abs(message.delta);
            if (
              updateCharacter((sheet) =>
                message.delta < 0
                  ? damageCharacter(sheet, amount)
                  : healCharacter(sheet, amount),
              )
            )
              set({ change: { kind: message.delta < 0 ? 'damage' : 'healing', amount } });
          } else if (message.type === 'conditions') {
            updateCharacter(() => ({ conditionIds: message.conditionIds }));
          } else if (message.type === 'campaign') {
            const mine = activeProfile();
            set({
              campaign:
                message.profile &&
                (mine?.id !== message.profile.id ||
                  mine.updatedAt !== message.profile.updatedAt)
                  ? message.profile
                  : null,
            });
          } else if (message.type !== 'welcome') {
            fail(message.type);
          } else if (message.version !== PROTOCOL_VERSION) {
            fail('version');
          } else {
            resumable = true;
            savePlayerSession({ code, characterId });
            set({ status: 'connected', attempt: 0 });
          }
        });
        link.on('close', () => {
          if (current === session) fail('lost');
        });
        link.on('error', () => undefined);
      });
    },
    () => {
      if (current === session) fail('unsupported');
    },
  );
}

export function dismissLiveLoot(): void {
  set({ loot: null });
}

export function dismissLiveNote(): void {
  set({ unread: null });
}

export function dismissLiveChange(): void {
  set({ change: null });
}

export function dismissLiveCampaign(): void {
  set({ campaign: null });
}

export function acceptLiveCampaign(): boolean {
  const profile = useLivePlayer.getState().campaign;
  if (!profile) return false;
  const adopted = useCampaignStore.getState().adopt(profile);
  if (adopted) set({ campaign: null });
  return adopted;
}

export function joinLive(text: string, characterId: string): void {
  session += 1;
  cleanup();
  resumable = false;
  const code = normalizeCode(text);
  if (!code) {
    set({ status: 'error', error: 'invalidCode', code: null, characterId: null });
    return;
  }
  set({
    status: 'connecting',
    error: null,
    attempt: 0,
    notes: [],
    unread: null,
    campaign: null,
  });
  connect(code, characterId);
}

export function resumeLivePlayer(): void {
  const saved = readPlayerSession();
  if (useLivePlayer.getState().status !== 'idle' || !saved) return;
  if (!useCharacterStore.getState().characters[saved.characterId]) {
    savePlayerSession(null);
    return;
  }
  session += 1;
  resumable = true;
  set({ status: 'reconnecting', error: null, attempt: 1 });
  connect(saved.code, saved.characterId);
}

export function leaveLive(): void {
  session += 1;
  cleanup();
  resumable = false;
  savePlayerSession(null);
  set({ status: 'idle', code: null, characterId: null, error: null, attempt: 0 });
}
