import type { EntryNode, TableCell } from '@/data/compendium/entry';

export function tableCellRoll(cell: EntryNode): string {
  const roll = cell.roll as { exact?: number; min?: number; max?: number } | undefined;
  if (typeof roll?.exact === 'number')
    return roll.exact === 0 ? '00' : String(roll.exact);
  return typeof roll?.min === 'number' && typeof roll.max === 'number'
    ? `${roll.min === 0 ? '00' : roll.min}-${roll.max === 0 ? '00' : roll.max}`
    : '';
}

export interface HeaderCell {
  text: string;
  width?: number;
}

export function headerRows(node: EntryNode): HeaderCell[][] {
  const rows: unknown = node.colLabelRows;
  if (!node.colLabels && Array.isArray(rows))
    return (rows as TableCell[][]).map((row) =>
      row.map((cell) => {
        if (typeof cell !== 'object') return { text: String(cell) };
        const width = typeof cell.width === 'number' ? cell.width : 1;
        return {
          text: typeof cell.entry === 'string' ? cell.entry : '',
          ...(width > 1 ? { width } : {}),
        };
      }),
    );
  return node.colLabels ? [node.colLabels.map((text) => ({ text }))] : [];
}

export function quoteSource(node: EntryNode): string {
  return [node.by, node.from]
    .filter((part): part is string => typeof part === 'string' && part !== '')
    .join(', ');
}
