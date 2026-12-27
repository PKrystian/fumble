import { useState } from 'react';
import { Dices, Undo2 } from 'lucide-react';
import type { Character } from '@/features/character/model';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { ApplyScoresDialog } from './ApplyScoresDialog';
import { completeScores, type Scores } from './model';
import { useStatgenStore } from './store';

export function StatgenImport({
  character,
  apply,
}: {
  character: Character;
  apply: (scores: Scores) => void;
}) {
  const { t } = useT();
  const data = useStatgenStore();
  const [open, setOpen] = useState(false);
  const [previous, setPrevious] = useState<Scores | null>(null);
  const scores = completeScores(data);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={() => setOpen(true)}>
        <Dices size={16} aria-hidden="true" />
        {t('statgen.import.open')}
      </Button>
      <div role="status" className="text-sm">
        {previous && (
          <span className="flex flex-wrap items-center gap-2 text-ink-300">
            {t('statgen.import.done')}
            <Button
              size="sm"
              onClick={() => {
                apply(previous);
                setPrevious(null);
              }}
            >
              <Undo2 size={16} aria-hidden="true" /> {t('statgen.import.undo')}
            </Button>
          </span>
        )}
      </div>
      {open &&
        (scores ? (
          <ApplyScoresDialog
            scores={scores}
            fixed={{ character, apply }}
            onApplied={(_, before) => {
              setOpen(false);
              setPrevious(before);
            }}
            onClose={() => setOpen(false)}
          />
        ) : (
          <FormDialog
            title={t('statgen.apply.title')}
            onClose={() => setOpen(false)}
            actions={
              <Button data-dialog-focus onClick={() => setOpen(false)}>
                {t('common.close')}
              </Button>
            }
          >
            <p className="text-sm text-ink-300">
              {t('statgen.import.incomplete')}{' '}
              <Link to="/stat-generator" className="document-link">
                {t('statgen.import.openTool')}
              </Link>
            </p>
          </FormDialog>
        ))}
    </div>
  );
}
