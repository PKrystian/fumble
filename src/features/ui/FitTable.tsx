import type { HTMLAttributes, ReactNode } from 'react';
import { useStackedTable } from './useStackedTable';

type FitTableProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  tableClassName?: string;
  labelledBy?: string | undefined;
  before?: ReactNode;
  children: ReactNode;
};

export function FitTable({
  className,
  tableClassName,
  labelledBy,
  before,
  children,
  ...props
}: FitTableProps) {
  const fit = useStackedTable();
  return (
    <div
      {...props}
      ref={fit.wrapRef}
      className={['table-scroll', className].filter(Boolean).join(' ')}
    >
      {before}
      <table
        ref={fit.tableRef}
        aria-labelledby={labelledBy}
        data-stacked={fit.stacked || undefined}
        className={['data-table', tableClassName].filter(Boolean).join(' ')}
      >
        {children}
      </table>
    </div>
  );
}
