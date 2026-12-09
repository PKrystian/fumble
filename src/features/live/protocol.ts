import {
  CONDITION_IDS,
  type Character,
  type ConditionId,
} from '@/features/character/model';
import { readCharacter } from '@/features/character/characterData';
import type { RollLogEntry } from '@/features/dice/rollStore';
import { isRollLogEntry } from '@/features/dice/validation';
import { readSentProfile, type CampaignProfile } from '@/features/campaign/model';
import { isLootBundle, type LootBundle } from '@/features/treasury/model';
import {
  HP_CHANGE_MAX,
  MAX_MESSAGE_CHARS,
  NOTE_CHARS,
  PORTRAIT_CHARS,
  PROTOCOL_VERSION,
} from './config';

export interface LiveNote {
  id: string;
  text: string;
  sentAt: number;
}

export type PlayerMessage =
  | { type: 'hello'; version: number }
  | { type: 'character'; character: Character }
  | { type: 'roll'; entry: RollLogEntry };

export type HostMessage =
  | { type: 'welcome'; version: number }
  | { type: 'full' }
  | { type: 'closed' }
  | { type: 'loot'; bundle: LootBundle }
  | { type: 'note'; note: LiveNote }
  | { type: 'hp'; delta: number }
  | { type: 'conditions'; conditionIds: ConditionId[] }
  | { type: 'campaign'; profile: CampaignProfile | null };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function small(value: unknown): boolean {
  try {
    return JSON.stringify(value).length <= MAX_MESSAGE_CHARS;
  } catch {
    return false;
  }
}

export function liveCharacter(character: Character): Character {
  const portrait =
    character.portrait.startsWith('data:image/') &&
    character.portrait.length <= PORTRAIT_CHARS
      ? character.portrait
      : '';
  return { ...character, portrait, notes: '', downtime: [] };
}

export function noteText(text: string): string | null {
  const trimmed = text.trim();
  return trimmed && trimmed.length <= NOTE_CHARS ? trimmed : null;
}

function isNote(value: unknown): value is LiveNote {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    value.id.length <= 100 &&
    typeof value.text === 'string' &&
    noteText(value.text) === value.text &&
    typeof value.sentAt === 'number' &&
    Number.isFinite(value.sentAt)
  );
}

export function parsePlayerMessage(value: unknown): PlayerMessage | null {
  if (!record(value) || !small(value)) return null;
  if (value.type === 'hello')
    return value.version === PROTOCOL_VERSION
      ? { type: 'hello', version: PROTOCOL_VERSION }
      : null;
  if (value.type === 'character') {
    const character = readCharacter(value.character);
    return character ? { type: 'character', character: liveCharacter(character) } : null;
  }
  if (value.type === 'roll' && isRollLogEntry(value.entry))
    return { type: 'roll', entry: value.entry };
  return null;
}

export function parseHostMessage(value: unknown): HostMessage | null {
  if (!record(value)) return null;
  if (value.type === 'welcome' && typeof value.version === 'number')
    return { type: 'welcome', version: value.version };
  if (value.type === 'full' || value.type === 'closed') return { type: value.type };
  if (value.type === 'loot' && small(value) && isLootBundle(value.bundle))
    return { type: 'loot', bundle: value.bundle };
  if (value.type === 'note' && isNote(value.note))
    return { type: 'note', note: value.note };
  if (
    value.type === 'hp' &&
    Number.isSafeInteger(value.delta) &&
    value.delta !== 0 &&
    Math.abs(value.delta as number) <= HP_CHANGE_MAX
  )
    return { type: 'hp', delta: value.delta as number };
  if (
    value.type === 'conditions' &&
    Array.isArray(value.conditionIds) &&
    value.conditionIds.every((id) => CONDITION_IDS.includes(id as ConditionId)) &&
    new Set(value.conditionIds).size === value.conditionIds.length
  )
    return { type: 'conditions', conditionIds: value.conditionIds as ConditionId[] };
  if (value.type === 'campaign' && small(value)) {
    if (value.profile === null) return { type: 'campaign', profile: null };
    const profile = readSentProfile(value.profile);
    if (profile) return { type: 'campaign', profile };
  }
  return null;
}
