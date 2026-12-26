import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { MonsterEntry } from '@/data/compendium/types';
import { useT } from '@/i18n/useT';
import { Link } from '@/i18n/path';
import { Button } from '@/features/ui/primitives';
import { CombatantForm } from './CombatantForm';
import { InitiativeDialog } from './InitiativeDialog';
import {
  hasLairVariant,
  lairCombatant,
  monsterCombat,
  monsterCombatant,
} from './monsterCombatant';
import { copies } from './model';
import { useInitiativeStore } from './store';

export function BestiaryInitiativeAction({
  monster,
  onAdded,
}: {
  monster: MonsterEntry;
  onAdded: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" /> {t('initiative.addMonster')}
      </Button>
      {open && (
        <BestiaryInitiativeDialog
          monster={monster}
          onClose={() => setOpen(false)}
          onAdded={onAdded}
        />
      )}
    </>
  );
}

export function BestiaryInitiativeDialog({
  monster,
  onClose,
  onAdded,
}: {
  monster: MonsterEntry;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t } = useT();
  const [error, setError] = useState(false);
  const [inLair, setInLair] = useState(false);
  const combat = monsterCombat(monster);
  const row = monsterCombatant(monster, inLair);
  return (
    <InitiativeDialog
      title={t('initiative.previewCreature', { name: row.name })}
      onClose={onClose}
    >
      <p className="text-sm text-ink-300">{t('initiative.creatureCopy')}</p>
      {hasLairVariant(combat) && (
        <label className="flex min-h-10 items-start gap-2 py-2 text-sm text-ink-100">
          <input
            type="checkbox"
            className="mt-0.5 accent-arcane-500"
            checked={inLair}
            onChange={(event) => setInLair(event.target.checked)}
          />
          <span>
            {t('initiative.inLair')}
            <span className="block text-xs text-ink-400">
              {t(
                combat.lairActions ? 'initiative.inLairActions' : 'initiative.inLairHint',
              )}
            </span>
          </span>
        </label>
      )}
      <CombatantForm
        key={String(inLair)}
        initial={row}
        mode="preview"
        onCancel={onClose}
        onSubmit={(data, count) => {
          const added = useInitiativeStore
            .getState()
            .addCombatants([
              ...copies(data, count),
              ...(inLair && combat.lairActions
                ? [
                    lairCombatant(
                      t('initiative.lairName', { name: data.name }),
                      monster.id,
                    ),
                  ]
                : []),
            ]);
          if (added) {
            onClose();
            onAdded();
          } else setError(true);
          return added;
        }}
      />
      {error && (
        <p className="notice notice-error" role="alert">
          {t('initiative.addBlocked')}{' '}
          <Link to="/dm/initiative" className="back-link">
            {t('initiative.title')}
          </Link>
        </p>
      )}
    </InitiativeDialog>
  );
}
