import { useState } from 'react';
import type { MonsterEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';

const bestiary = getCategory('bestiary')!;

function LairText({ monsterId }: { monsterId: string }) {
  const { t } = useT();
  const { status, items } = useCategoryItems(bestiary, true, monsterId);
  if (status !== 'ready')
    return (
      <p className="text-sm text-ink-300" role="status">
        {t(status === 'loading' ? 'initiative.lairLoading' : 'initiative.lairError')}
      </p>
    );
  const monster = items.find((item) => item.id === monsterId) as MonsterEntry | undefined;
  if (!monster?.lairActions?.length)
    return <p className="text-sm text-ink-300">{t('initiative.lairMissing')}</p>;
  return (
    <div className="space-y-2 text-sm text-ink-200">
      <EntryRenderer entries={monster.lairActions} headingLevel={4} />
    </div>
  );
}

export function LairActions({
  monsterId,
  active,
}: {
  monsterId: string;
  active: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState<boolean | null>(null);
  const shown = open ?? active;
  return (
    <div className="space-y-2">
      <Button size="sm" aria-expanded={shown} onClick={() => setOpen(!shown)}>
        {t(shown ? 'initiative.lairHide' : 'initiative.lairShow')}
      </Button>
      {shown && <LairText monsterId={monsterId} />}
    </div>
  );
}
