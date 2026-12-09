import { useCallback, useState } from 'react';
import { Dices } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useDiceAnimationStore } from './animationStore';
import { DicePreview } from './DiceAnimation';
import { prefersReducedMotion } from './diceFaces';

export function DiceSettings() {
  const { t } = useT();
  const enabled = useDiceAnimationStore((state) => state.enabled);
  const [preview, setPreview] = useState(false);
  const reduced = prefersReducedMotion();
  const done = useCallback(() => setPreview(false), []);
  return (
    <section className={panelClass('space-y-3 p-5')} aria-labelledby="settings-dice">
      <h2 id="settings-dice" className="section-title">
        {t('diceAnimation.title')}
      </h2>
      <p className="text-sm text-ink-300">{t('diceAnimation.description')}</p>
      <label className="flex items-center gap-2 text-sm text-ink-100">
        <input
          type="checkbox"
          className="accent-arcane-500"
          checked={enabled}
          onChange={(event) =>
            useDiceAnimationStore.getState().setEnabled(event.target.checked)
          }
        />
        {t('diceAnimation.enable')}
      </label>
      {reduced ? (
        <p className="notice">{t('diceAnimation.reducedMotion')}</p>
      ) : (
        <Button size="sm" disabled={preview} onClick={() => setPreview(true)}>
          <Dices size={16} aria-hidden="true" />
          {t('diceAnimation.preview')}
        </Button>
      )}
      {preview && <DicePreview onDone={done} />}
    </section>
  );
}
