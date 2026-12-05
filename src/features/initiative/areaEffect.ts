export const DAMAGE_SCALES = ['normal', 'resistant', 'vulnerable', 'immune'] as const;
export type DamageScale = (typeof DAMAGE_SCALES)[number];
export const AREA_DAMAGE_LIMIT = 100_000;

export function parseDc(text: string): number | null {
  const value = text.trim();
  if (!/^\d+$/.test(value)) return null;
  const dc = Number(value);
  return dc >= 1 && dc <= 99 ? dc : null;
}

export function parseSaveBonus(text: string): number | null {
  const value = text.trim().replace(/\s+/g, '');
  if (!value) return 0;
  if (!/^[+-]?\d+$/.test(value)) return null;
  const bonus = Number(value);
  return Math.abs(bonus) <= 50 ? bonus : null;
}

export function parseFixedDamage(text: string): number | null {
  const value = text.trim();
  if (!/^\d+$/.test(value)) return null;
  const damage = Number(value);
  return damage <= AREA_DAMAGE_LIMIT ? damage : null;
}

export function targetDamage(
  total: number,
  saved: boolean,
  half: boolean,
  scale: DamageScale,
): number {
  const base = saved ? (half ? Math.floor(total / 2) : 0) : total;
  if (scale === 'immune') return 0;
  if (scale === 'resistant') return Math.floor(base / 2);
  if (scale === 'vulnerable') return base * 2;
  return base;
}
