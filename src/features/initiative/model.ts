import {
  ABILITY_KEYS,
  CONDITION_IDS,
  type AbilityKey,
  type ConditionId,
} from '@/features/character/model';

export const INITIATIVE_KEY = 'fumble-initiative';
export const INITIATIVE_VERSION = 2;
export const INITIATIVE_MODES = ['normal', 'advantage', 'disadvantage'] as const;
export const INITIATIVE_BONUS_LIMIT = 100;
export const EFFECT_LIMIT = 20;
export const EFFECT_NAME_LIMIT = 120;
export const CHARACTER_ID_LIMIT = 200;
export const EFFECT_SAVE_LIMIT = 120;
export const EFFECT_ROUNDS_LIMIT = 10000;
export const USE_LIMIT = 20;
export const SAVE_BONUS_LIMIT = 50;
export const LAIR_INITIATIVE = 20;
export const MAX_SPACES = 4;

export type InitiativeMode = (typeof INITIATIVE_MODES)[number];

export interface CombatEffect {
  id: string;
  name: string;
  rounds: number | null;
  save: string;
}

export interface UseCounter {
  max: number;
  used: number;
}

export type SaveBonuses = Partial<Record<AbilityKey, number>>;

export interface Combatant {
  id: string;
  name: string;
  initiative: number | null;
  ac: number | null;
  hpCurrent: number | null;
  hpMax: number | null;
  conditions: string;
  isPlayer: boolean;
  hidden?: boolean;
  initiativeBonus?: number | null;
  initiativeMode?: InitiativeMode;
  conditionIds?: ConditionId[] | undefined;
  effects?: CombatEffect[] | undefined;
  concentration?: string | undefined;
  legendary?: UseCounter | undefined;
  resistance?: UseCounter | undefined;
  lair?: boolean | undefined;
  lairOf?: string | undefined;
  saves?: SaveBonuses | undefined;
  characterId?: string | undefined;
  monsterId?: string | undefined;
  size?: number | undefined;
}

export const MAX_COPIES = 20;

export function copies<T extends NewCombatant>(row: T, count: number): T[] {
  if (count <= 1) return [row];
  return Array.from({ length: Math.min(MAX_COPIES, count) }, (_, index) => ({
    ...row,
    name: `${row.name} ${index + 1}`,
  }));
}

export function isDefeated(row: Pick<Combatant, 'hpCurrent' | 'isPlayer' | 'lair'>) {
  return !row.isPlayer && !row.lair && row.hpCurrent === 0;
}

export function nextUp(
  ordered: readonly Combatant[],
  turnId: string | null,
): Combatant | undefined {
  const index = ordered.findIndex((row) => row.id === turnId);
  if (index < 0) return undefined;
  return [...ordered.slice(index + 1), ...ordered.slice(0, index)].find(
    (row) => !row.hidden && !isDefeated(row),
  );
}

export type NewCombatant = Omit<Combatant, 'id'>;

export interface InitiativeData {
  combatants: Combatant[];
  round: number;
  turnId: string | null;
}

export function emptyInitiative(): InitiativeData {
  return { combatants: [], round: 0, turnId: null };
}

export function sortCombatants(list: Combatant[]): Combatant[] {
  return [...list].sort(
    (a, b) =>
      (b.initiative ?? -Infinity) - (a.initiative ?? -Infinity) ||
      Number(Boolean(a.lair)) - Number(Boolean(b.lair)),
  );
}

export function tied(a: Combatant, b: Combatant | undefined): b is Combatant {
  return b?.initiative === a.initiative && Boolean(b.lair) === Boolean(a.lair);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stat(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

export function isInitiativeBonus(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    Math.abs(value) <= INITIATIVE_BONUS_LIMIT
  );
}

export function isInitiativeMode(value: unknown): value is InitiativeMode {
  return INITIATIVE_MODES.some((mode) => mode === value);
}

export function isConditionId(value: unknown): value is ConditionId {
  return CONDITION_IDS.some((id) => id === value);
}

export function isUseCounter(value: unknown): value is UseCounter {
  return (
    record(value) &&
    Object.keys(value).every((key) => key === 'max' || key === 'used') &&
    Number.isSafeInteger(value.max) &&
    Number.isSafeInteger(value.used) &&
    (value.max as number) >= 1 &&
    (value.max as number) <= USE_LIMIT &&
    (value.used as number) >= 0 &&
    (value.used as number) <= (value.max as number)
  );
}

export function isSpaces(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) &&
    (value as number) >= 1 &&
    (value as number) <= MAX_SPACES
  );
}

function isEffect(value: unknown): value is CombatEffect {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    Boolean(value.id.trim()) &&
    typeof value.name === 'string' &&
    Boolean(value.name.trim()) &&
    value.name.length <= EFFECT_NAME_LIMIT &&
    (value.rounds === null ||
      (Number.isSafeInteger(value.rounds) &&
        (value.rounds as number) >= 1 &&
        (value.rounds as number) <= EFFECT_ROUNDS_LIMIT)) &&
    typeof value.save === 'string' &&
    value.save.length <= EFFECT_SAVE_LIMIT
  );
}

function isSaves(value: unknown): value is SaveBonuses {
  return (
    record(value) &&
    Object.entries(value).every(
      ([key, bonus]) =>
        ABILITY_KEYS.includes(key as AbilityKey) &&
        Number.isSafeInteger(bonus) &&
        Math.abs(bonus as number) <= SAVE_BONUS_LIMIT,
    )
  );
}

export function compactCombatant<T extends NewCombatant>(row: T): T {
  const {
    initiativeBonus,
    initiativeMode,
    conditionIds,
    effects,
    concentration,
    legendary,
    resistance,
    lair,
    lairOf,
    saves,
    characterId,
    monsterId,
    size,
    ...rest
  } = row;
  return {
    ...rest,
    ...(typeof initiativeBonus === 'number' ? { initiativeBonus } : {}),
    ...(initiativeMode && initiativeMode !== 'normal' ? { initiativeMode } : {}),
    ...(conditionIds?.length ? { conditionIds } : {}),
    ...(effects?.length ? { effects } : {}),
    ...(concentration?.trim() ? { concentration } : {}),
    ...(legendary ? { legendary } : {}),
    ...(resistance ? { resistance } : {}),
    ...(lair ? { lair } : {}),
    ...(lair && lairOf ? { lairOf } : {}),
    ...(saves && Object.keys(saves).length ? { saves } : {}),
    ...(characterId ? { characterId } : {}),
    ...(monsterId ? { monsterId } : {}),
    ...(size && size > 1 ? { size } : {}),
  } as T;
}

function readCombatant(value: unknown, legacy: boolean): Combatant | null {
  if (!record(value)) return null;
  const {
    id,
    name,
    initiative,
    ac,
    hpCurrent,
    hpMax,
    conditions,
    isPlayer,
    hidden,
    initiativeBonus,
    initiativeMode,
    conditionIds,
    effects,
    concentration,
    legendary,
    resistance,
    lair,
    lairOf,
    saves,
    characterId,
    monsterId,
    size,
  } = value;
  if (
    typeof id !== 'string' ||
    !id.trim() ||
    typeof name !== 'string' ||
    !stat(initiative) ||
    !stat(ac) ||
    !stat(hpCurrent) ||
    !stat(hpMax) ||
    (legacy && (initiative === null || hpCurrent === null || hpMax === null)) ||
    typeof conditions !== 'string' ||
    typeof isPlayer !== 'boolean' ||
    (hidden !== undefined && typeof hidden !== 'boolean') ||
    (initiativeBonus !== undefined &&
      initiativeBonus !== null &&
      !isInitiativeBonus(initiativeBonus)) ||
    (initiativeMode !== undefined && !isInitiativeMode(initiativeMode)) ||
    (conditionIds !== undefined &&
      (!Array.isArray(conditionIds) ||
        !conditionIds.every(isConditionId) ||
        new Set(conditionIds).size !== conditionIds.length)) ||
    (effects !== undefined &&
      (!Array.isArray(effects) ||
        effects.length > EFFECT_LIMIT ||
        !effects.every(isEffect) ||
        new Set(effects.map((effect) => effect.id)).size !== effects.length)) ||
    (concentration !== undefined &&
      (typeof concentration !== 'string' || concentration.length > EFFECT_NAME_LIMIT)) ||
    (legendary !== undefined && !isUseCounter(legendary)) ||
    (resistance !== undefined && !isUseCounter(resistance)) ||
    (lair !== undefined && typeof lair !== 'boolean') ||
    (lairOf !== undefined &&
      (typeof lairOf !== 'string' || lairOf.length > CHARACTER_ID_LIMIT)) ||
    (saves !== undefined && !isSaves(saves)) ||
    (characterId !== undefined &&
      (typeof characterId !== 'string' || characterId.length > CHARACTER_ID_LIMIT)) ||
    (monsterId !== undefined &&
      (typeof monsterId !== 'string' || monsterId.length > CHARACTER_ID_LIMIT)) ||
    (size !== undefined && !isSpaces(size))
  )
    return null;
  return compactCombatant<Combatant>({
    id,
    name,
    initiative,
    ac,
    hpCurrent,
    hpMax,
    conditions,
    isPlayer,
    ...(hidden ? { hidden } : {}),
    initiativeBonus: isInitiativeBonus(initiativeBonus) ? initiativeBonus : null,
    initiativeMode: isInitiativeMode(initiativeMode) ? initiativeMode : 'normal',
    conditionIds: conditionIds as ConditionId[] | undefined,
    effects: effects as CombatEffect[] | undefined,
    concentration: concentration as string | undefined,
    legendary: legendary as UseCounter | undefined,
    resistance: resistance as UseCounter | undefined,
    lair: lair as boolean | undefined,
    lairOf: lairOf as string | undefined,
    saves: saves as SaveBonuses | undefined,
    characterId: characterId as string | undefined,
    monsterId: monsterId as string | undefined,
    size: size as number | undefined,
  });
}

export function concentrationDc(damage: number): number {
  return Math.min(30, Math.max(10, Math.floor(damage / 2)));
}

export function readInitiative(value: unknown): InitiativeData | null {
  if (!record(value) || !record(value.state)) return null;
  const legacy = value.version === 1;
  if (!legacy && value.version !== INITIATIVE_VERSION) return null;
  const {
    combatants: rows = legacy ? [] : undefined,
    round = legacy ? 0 : undefined,
    turnId = legacy ? null : undefined,
  } = value.state;
  if (
    !Object.keys(value.state).every((key) =>
      ['combatants', 'round', 'turnId'].includes(key),
    ) ||
    !Array.isArray(rows) ||
    typeof round !== 'number' ||
    !Number.isSafeInteger(round) ||
    round < 0 ||
    (turnId !== null && (typeof turnId !== 'string' || round === 0))
  )
    return null;
  const combatants: Combatant[] = [];
  const ids = new Set<string>();
  for (const value of rows) {
    const row = readCombatant(value, legacy);
    if (!row || ids.has(row.id)) return null;
    ids.add(row.id);
    combatants.push(row);
  }
  if (turnId !== null && !ids.has(turnId)) return null;
  if (legacy) combatants.sort((a, b) => a.name.localeCompare(b.name));
  return { combatants, round, turnId };
}

export function parseStoredInitiative(raw: string): InitiativeData | null {
  try {
    return readInitiative(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function initiativeSnapshot({ combatants, round, turnId }: InitiativeData) {
  return { state: { combatants, round, turnId }, version: INITIATIVE_VERSION };
}

export function serializeInitiative(data: InitiativeData) {
  return JSON.stringify(initiativeSnapshot(data));
}
