import { ArrowLeft, Printer } from 'lucide-react';
import { Link } from '@/i18n/path';
import { Button, Select } from '@/features/ui/primitives';
import { buttonClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { type Columns, type Paper, printWhenReady } from './printLayout';

export function PrintToolbar({
  backTo,
  paper,
  onPaper,
  columns,
  onColumns,
  canPrint,
}: {
  backTo?: string;
  paper: Paper;
  onPaper: (paper: Paper) => void;
  columns?: Columns;
  onColumns?: (columns: Columns) => void;
  canPrint: boolean;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-3 print:hidden">
      <div className="flex flex-wrap items-end gap-3">
        {backTo && (
          <Link to={backTo} className={buttonClass({ size: 'sm' })}>
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {t('print.back')}
          </Link>
        )}
        <label className="flex flex-col gap-1 text-sm text-ink-300">
          {t('print.paper')}
          <Select
            value={paper}
            onChange={(event) => {
              onPaper(event.target.value === 'letter' ? 'letter' : 'a4');
            }}
          >
            <option value="a4">{t('print.papers.a4')}</option>
            <option value="letter">{t('print.papers.letter')}</option>
          </Select>
        </label>
        {columns && onColumns && (
          <label className="flex flex-col gap-1 text-sm text-ink-300">
            {t('print.columns')}
            <Select
              value={String(columns)}
              onChange={(event) => onColumns(event.target.value === '1' ? 1 : 2)}
            >
              <option value="2">{t('print.twoColumns')}</option>
              <option value="1">{t('print.oneColumn')}</option>
            </Select>
          </label>
        )}
        <Button
          variant="primary"
          disabled={!canPrint}
          onClick={() => void printWhenReady()}
        >
          <Printer aria-hidden className="h-4 w-4" />
          {t('print.print')}
        </Button>
      </div>
      <p className="text-sm text-ink-300">{t('print.hint')}</p>
    </div>
  );
}
