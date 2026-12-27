import { useId } from 'react';
import { MonitorUp } from 'lucide-react';
import { Select } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import {
  MONSTER_HEALTH,
  PLAYER_HEALTH,
  saveScreenOptions,
  usePlayerScreenOptions,
  type PlayerScreenOptions,
} from './playerScreen';

export function PlayerScreenControls() {
  const { t } = useT();
  const id = useId();
  const options = usePlayerScreenOptions();
  const set = (patch: Partial<PlayerScreenOptions>) =>
    saveScreenOptions({ ...options, ...patch });

  return (
    <section className={panelClass('space-y-3 p-4')} aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="panel-title" id={`${id}-title`}>
          {t('initiative.screen.title')}
        </h2>
        <Link
          to="/dm/initiative/players"
          target="fumble-player-screen"
          className={buttonClass({ variant: 'primary' })}
        >
          <MonitorUp size={16} aria-hidden="true" />
          {t('initiative.screen.open')}
        </Link>
      </div>
      <p className="text-sm text-ink-300">{t('initiative.screen.hint')}</p>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={`${id}-players`} className="field-label">
            {t('initiative.screen.playerHealth')}
          </label>
          <Select
            id={`${id}-players`}
            value={options.playerHealth}
            onChange={(event) =>
              set({
                playerHealth: event.target.value as PlayerScreenOptions['playerHealth'],
              })
            }
          >
            {PLAYER_HEALTH.map((value) => (
              <option key={value} value={value}>
                {t(`initiative.screen.healthModes.${value}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={`${id}-monsters`} className="field-label">
            {t('initiative.screen.monsterHealth')}
          </label>
          <Select
            id={`${id}-monsters`}
            value={options.monsterHealth}
            onChange={(event) =>
              set({
                monsterHealth: event.target.value as PlayerScreenOptions['monsterHealth'],
              })
            }
          >
            {MONSTER_HEALTH.map((value) => (
              <option key={value} value={value}>
                {t(`initiative.screen.healthModes.${value}`)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm text-ink-200">
        <input
          type="checkbox"
          className="accent-arcane-500"
          checked={options.conditions}
          onChange={(event) => set({ conditions: event.target.checked })}
        />
        {t('initiative.screen.showConditions')}
      </label>
    </section>
  );
}
