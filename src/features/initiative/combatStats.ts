export function statText(value: number | null) {
  return value === null ? '' : String(value);
}

export function parseHitPoints(
  value: string,
  current: number | null,
  max: number | null,
): number | null | undefined {
  const change = /^\s*([+-])\s*(\d+)\s*$/.exec(value);
  if (!change) {
    const typed = parseCombatStat(value);
    return typeof typed === 'number' && max !== null && typed > max && typed !== current
      ? undefined
      : typed;
  }
  if (current === null) return undefined;
  const amount = Number(change[2]);
  if (change[1] === '-') return Math.max(0, current - amount);
  return max === null
    ? current + amount
    : Math.max(current, Math.min(max, current + amount));
}

export function parseCombatStat(value: string, allowNegative = false) {
  const text = value.trim();
  if (!text) return null;
  if (!/^[+-]?\d+$/.test(text)) return undefined;
  const number = Number(text);
  return Number.isSafeInteger(number) && (allowNegative || number >= 0)
    ? number
    : undefined;
}
