import type { Combatant } from '@/features/initiative/model';
import { tokenCells, type BattleMapData, type MapToken } from './model';

export interface BoardToken extends MapToken {
  label: string;
  down: boolean;
  active: boolean;
}

export function boardTokens(
  data: BattleMapData,
  combatants: readonly Combatant[],
  turnId: string | null,
  unnamed: string,
): BoardToken[] {
  return data.tokens.map((token) => {
    const row = token.combatantId
      ? combatants.find((item) => item.id === token.combatantId)
      : undefined;
    return {
      ...token,
      label: (row?.name ?? token.name).trim() || unnamed,
      down: row?.hpCurrent === 0,
      active: Boolean(row && row.id === turnId),
      hidden: token.hidden || Boolean(row?.hidden),
    };
  });
}

export function visibleToPlayers(
  token: BoardToken,
  data: BattleMapData,
  revealed: ReadonlySet<number>,
): boolean {
  return (
    !token.hidden &&
    (!data.fog ||
      tokenCells(token, data.columns, data.rows, data.grid).some((cell) =>
        revealed.has(cell),
      ))
  );
}
