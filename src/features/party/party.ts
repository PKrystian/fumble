import type { Character } from '@/features/character/model';

export function partyGroups(members: readonly Pick<Character, 'level'>[]) {
  const counts = new Map<number, number>();
  for (const { level } of members) counts.set(level, (counts.get(level) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([level, count]) => ({
      id: `level-${level}`,
      count: String(count),
      level: String(level),
    }));
}
