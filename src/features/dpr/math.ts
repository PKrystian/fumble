import {
  AC_RANGE,
  type Defense,
  type DieRule,
  type DprAttack,
  type DprSetup,
  type DprTarget,
  type ParsedDamage,
  parseDamage,
  type RollMode,
} from './model';

export const DEFENSE_FACTOR: Record<Defense, number> = {
  normal: 1,
  resistant: 0.5,
  vulnerable: 2,
};

export function dieAverage(sides: number, rule: DieRule): number {
  let total = 0;
  for (let face = 1; face <= sides; face += 1) {
    if (rule === 'gwf') total += Math.max(face, 3);
    else if (rule === 'adept') total += Math.max(face, 2);
    else if (rule === 'gwf2014' && face <= 2) total += (sides + 1) / 2;
    else total += face;
  }
  return total / sides;
}

export function damageAverage(damage: ParsedDamage, rule: DieRule) {
  const dice = damage.terms.reduce(
    (sum, term) =>
      sum +
      term.sign *
        term.count *
        (term.sign > 0 ? dieAverage(term.sides, rule) : (term.sides + 1) / 2),
    0,
  );
  return { dice, total: dice + damage.flat };
}

export function d20(mode: RollMode, lucky = false): number[] {
  let running = 0;
  const cdf = Array.from({ length: 20 }, (_, index) => {
    running += lucky ? (index === 0 ? 1 / 400 : 1 / 20 + 1 / 400) : 1 / 20;
    const single = Math.min(1, running);
    if (mode === 'advantage') return single ** 2;
    if (mode === 'elven') return single ** 3;
    if (mode === 'disadvantage') return 1 - (1 - single) ** 2;
    return single;
  });
  return cdf.map((value, index) => value - (index ? cdf[index - 1]! : 0));
}

export function attackChances(
  bonus: number,
  ac: number,
  critMin: number,
  mode: RollMode,
  lucky = false,
) {
  const result = { hit: 0, crit: 0, miss: 0 };
  d20(mode, lucky).forEach((chance, index) => {
    const face = index + 1;
    if (face >= critMin) result.crit += chance;
    else if (face > 1 && face + bonus >= ac) result.hit += chance;
    else result.miss += chance;
  });
  return result;
}

export function saveFailChance(dc: number, save: number, mode: RollMode): number {
  return d20(mode).reduce(
    (sum, chance, index) => (index + 1 + save < dc ? sum + chance : sum),
    0,
  );
}

export interface AttackResult {
  id: string;
  valid: boolean;
  chance: number;
  crit: number;
  miss: number;
  normal: number;
  critical: number;
  total: number;
}

export interface RiderResult {
  id: string;
  valid: boolean;
  total: number;
}

export interface SetupResult {
  attacks: AttackResult[];
  riders: RiderResult[];
  total: number;
  anyHit: number | null;
  rounds: number | null;
}

function attackResult(
  attack: DprAttack,
  target: DprTarget,
  lucky: boolean,
): AttackResult {
  const damage = parseDamage(attack.damage);
  const extra = parseDamage(attack.critExtra, true);
  const empty = { id: attack.id, chance: 0, crit: 0, miss: 1, normal: 0, critical: 0 };
  if (!damage || !extra) return { ...empty, valid: false, total: 0 };
  const factor = DEFENSE_FACTOR[target.defense];
  const average = damageAverage(damage, attack.rule);
  const normal = Math.max(0, average.total) * factor;
  if (attack.kind === 'auto')
    return {
      ...empty,
      valid: true,
      chance: 1,
      miss: 0,
      normal,
      total: normal * attack.targets * attack.count,
    };
  if (attack.kind === 'save') {
    const fail = saveFailChance(attack.dc, target.save, target.saveMode);
    const each = fail * normal + (1 - fail) * (attack.half ? normal / 2 : 0);
    return {
      ...empty,
      valid: true,
      chance: fail,
      normal,
      total: each * attack.targets * attack.count,
    };
  }
  const chances = attackChances(
    attack.bonus,
    target.ac,
    attack.critMin,
    attack.mode,
    lucky,
  );
  const critical =
    Math.max(0, average.total + average.dice + damageAverage(extra, attack.rule).total) *
    factor;
  const each =
    chances.hit * normal + chances.crit * critical + chances.miss * attack.miss * factor;
  return {
    id: attack.id,
    valid: true,
    chance: chances.hit + chances.crit,
    crit: chances.crit,
    miss: chances.miss,
    normal,
    critical,
    total: each * attack.count,
  };
}

export function setupResult(setup: DprSetup, target: DprTarget): SetupResult {
  const results = setup.attacks.map((attack) =>
    attackResult(attack, target, setup.lucky),
  );
  const rolls = setup.attacks.flatMap((attack, index) =>
    attack.kind === 'attack' && results[index]!.valid
      ? Array.from({ length: attack.count }, () => results[index]!)
      : [],
  );
  const factor = DEFENSE_FACTOR[target.defense];
  const riders = setup.riders.map((rider) => {
    const damage = parseDamage(rider.damage);
    if (!damage) return { id: rider.id, valid: false, total: 0 };
    const average = damageAverage(damage, 'none');
    const normal = Math.max(0, average.total) * factor;
    const critical = Math.max(0, average.total + average.dice) * factor;
    let none = 1;
    let total = 0;
    for (const roll of rolls) {
      total += none * (roll.chance - roll.crit) * normal + none * roll.crit * critical;
      none *= roll.miss;
    }
    return { id: rider.id, valid: true, total };
  });
  const total =
    results.reduce((sum, result) => sum + result.total, 0) +
    riders.reduce((sum, rider) => sum + rider.total, 0);
  return {
    attacks: results,
    riders,
    total,
    anyHit: rolls.length ? 1 - rolls.reduce((none, roll) => none * roll.miss, 1) : null,
    rounds: target.hp > 0 && total > 0 ? target.hp / total : null,
  };
}

export function damageCurve(setup: DprSetup, target: DprTarget): number[] {
  return AC_RANGE.map((ac) => setupResult(setup, { ...target, ac }).total);
}

export function formatNumber(value: number, locale: string): string {
  return value.toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export function formatPercent(value: number, locale: string): string {
  return value.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 });
}
