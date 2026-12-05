import type { Bastion, BastionEventRecord } from './model';

export type Rng = () => number;

export const EVENT_TABLE: ReadonlyArray<{ min: number; max: number; key: string }> = [
  { min: 1, max: 50, key: 'all-is-well' },
  { min: 51, max: 55, key: 'attack' },
  { min: 56, max: 58, key: 'criminal-hireling' },
  { min: 59, max: 63, key: 'extraordinary-opportunity' },
  { min: 64, max: 72, key: 'friendly-visitors' },
  { min: 73, max: 76, key: 'guest' },
  { min: 77, max: 79, key: 'lost-hirelings' },
  { min: 80, max: 83, key: 'magical-discovery' },
  { min: 84, max: 91, key: 'refugees' },
  { min: 92, max: 98, key: 'request-for-aid' },
  { min: 99, max: 100, key: 'treasure' },
];

export const OPPORTUNITY_COST = 500;
export const AID_TARGET = 10;
export const ATTACK_DICE = 6;
export const WALL_DICE = 2;

export function die(sides: number, rng: Rng): number {
  return Math.floor(rng() * sides) + 1;
}

function gold(rng: Rng): number {
  return die(6, rng) * 100;
}

export function eventKey(roll: number): string {
  return EVENT_TABLE.find((row) => roll >= row.min && roll <= row.max)!.key;
}

export function aidTotal(event: BastionEventRecord): number {
  return (event.dice ?? []).reduce((sum, value) => sum + value, 0);
}

export function aidSucceeded(event: BastionEventRecord): boolean {
  return aidTotal(event) >= AID_TARGET;
}

function randomSpecial(bastion: Bastion, rng: Rng): string | undefined {
  const special = bastion.facilities.filter((facility) => facility.kind === 'special');
  return special.length ? special[Math.floor(rng() * special.length)]!.id : undefined;
}

function close(bastion: Bastion, id: string | undefined, turn: number): Bastion {
  if (!id) return bastion;
  return {
    ...bastion,
    facilities: bastion.facilities.map((facility) =>
      facility.id === id ? { ...facility, closedUntil: turn + 1 } : facility,
    ),
  };
}

export function rollEvent(
  bastion: Bastion,
  turn: number,
  rng: Rng = Math.random,
  exclude?: string,
): { event: BastionEventRecord; bastion: Bastion } {
  let roll = die(100, rng);
  while (exclude && eventKey(roll) === exclude) roll = die(100, rng);
  const key = eventKey(roll);
  const event: BastionEventRecord = { key, roll };
  switch (key) {
    case 'all-is-well':
      return { event: { ...event, detail: die(8, rng) }, bastion };
    case 'attack': {
      if (bastion.defenders === 0) {
        const facility = randomSpecial(bastion, rng);
        return {
          event: { ...event, lost: 0, ...(facility ? { facility } : {}) },
          bastion: close(bastion, facility, turn),
        };
      }
      const count = ATTACK_DICE - (bastion.walls ? WALL_DICE : 0);
      const dice = Array.from({ length: count }, () => die(6, rng));
      const lost = Math.min(
        bastion.defenders,
        dice.filter((value) => value === 1).length,
      );
      return {
        event: { ...event, dice, lost },
        bastion: { ...bastion, defenders: bastion.defenders - lost },
      };
    }
    case 'guest': {
      const detail = die(4, rng);
      if (detail === 2) return { event: { ...event, detail, gold: gold(rng) }, bastion };
      if (detail === 3)
        return {
          event: { ...event, detail, gained: 1 },
          bastion: { ...bastion, defenders: bastion.defenders + 1 },
        };
      return { event: { ...event, detail }, bastion };
    }
    case 'lost-hirelings': {
      const facility = randomSpecial(bastion, rng);
      return {
        event: { ...event, ...(facility ? { facility } : {}) },
        bastion: close(bastion, facility, turn),
      };
    }
    case 'refugees':
      return {
        event: { ...event, count: die(4, rng) + die(4, rng), gold: gold(rng) },
        bastion,
      };
    case 'criminal-hireling':
    case 'friendly-visitors':
      return { event: { ...event, gold: gold(rng) }, bastion };
    case 'request-for-aid':
      return { event: { ...event, gold: gold(rng), resolved: false }, bastion };
    case 'extraordinary-opportunity':
      return { event: { ...event, resolved: false }, bastion };
    case 'treasure':
      return { event: { ...event, detail: die(100, rng) }, bastion };
    default:
      return { event, bastion };
  }
}

export function sendAid(
  bastion: Bastion,
  event: BastionEventRecord,
  sent: number,
  rng: Rng = Math.random,
): { event: BastionEventRecord; bastion: Bastion } {
  const count = Math.min(sent, bastion.defenders);
  if (count <= 0) return { event: { ...event, sent: 0, resolved: true }, bastion };
  const dice = Array.from({ length: count }, () => die(6, rng));
  const next = { ...event, sent: count, dice, resolved: true };
  if (aidSucceeded(next)) return { event: next, bastion };
  return {
    event: { ...next, lost: 1 },
    bastion: { ...bastion, defenders: bastion.defenders - 1 },
  };
}

export function eventGold(event: BastionEventRecord): number | undefined {
  if (event.key !== 'request-for-aid' || event.gold === undefined) return event.gold;
  if (!event.resolved || !event.sent) return undefined;
  return aidSucceeded(event) ? event.gold : event.gold / 2;
}
