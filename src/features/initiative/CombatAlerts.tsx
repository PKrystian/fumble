import { X } from 'lucide-react';
import { Button, IconButton } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { concentrationDc, type Combatant } from './model';
import { useInitiativeStore, type CombatAlert } from './store';

export function CombatAlerts({
  combatants,
  blocked,
}: {
  combatants: Combatant[];
  blocked: boolean;
}) {
  const { t } = useT();
  const alerts = useInitiativeStore((state) => state.alerts);
  const dismissAlert = useInitiativeStore((state) => state.dismissAlert);
  const removeEffect = useInitiativeStore((state) => state.removeEffect);
  const updateCombatant = useInitiativeStore((state) => state.updateCombatant);
  const rows = alerts.flatMap((alert) => {
    const row = combatants.find((item) => item.id === alert.combatantId);
    return row ? [{ alert, name: row.name.trim() || t('initiative.unnamed') }] : [];
  });
  const message = (alert: CombatAlert, name: string) =>
    alert.kind === 'expired'
      ? t('initiative.alertExpired', { effect: alert.effect, name })
      : alert.kind === 'save'
        ? t('initiative.alertSave', { effect: alert.effect, name, save: alert.save })
        : alert.kind === 'dropped'
          ? t('initiative.alertDropped', { name, spell: alert.spell })
          : t('initiative.alertConcentration', {
              name,
              damage: alert.damage,
              spell: alert.spell,
              dc: concentrationDc(alert.damage),
            });

  return (
    <section
      aria-label={t('initiative.reminders')}
      aria-live="polite"
      className={rows.length ? panelClass('space-y-2 p-3') : 'sr-only'}
    >
      {rows.length > 0 && (
        <>
          <h2 className="text-sm font-semibold text-ink-50">
            {t('initiative.reminders')}
          </h2>
          <ul className="space-y-2">
            {rows.map(({ alert, name }) => (
              <li
                key={alert.id}
                className="flex flex-wrap items-center gap-2 border-t border-ink-800 pt-2 first:border-t-0 first:pt-0"
              >
                <p className="min-w-0 flex-1 text-sm text-ink-100 [overflow-wrap:anywhere]">
                  {message(alert, name)}
                </p>
                {alert.kind === 'save' && (
                  <>
                    <Button
                      size="sm"
                      disabled={blocked}
                      onClick={() => removeEffect(alert.combatantId, alert.effectId)}
                    >
                      {t('initiative.alertSaveSuccess', { effect: alert.effect })}
                    </Button>
                    <Button size="sm" onClick={() => dismissAlert(alert.id)}>
                      {t('initiative.alertSaveFail')}
                    </Button>
                  </>
                )}
                {alert.kind === 'concentration' && (
                  <>
                    <Button size="sm" onClick={() => dismissAlert(alert.id)}>
                      {t('initiative.keptConcentration')}
                    </Button>
                    <Button
                      size="sm"
                      disabled={blocked}
                      onClick={() => {
                        updateCombatant(alert.combatantId, { concentration: undefined });
                        dismissAlert(alert.id);
                      }}
                    >
                      {t('initiative.lostConcentration')}
                    </Button>
                  </>
                )}
                {(alert.kind === 'expired' || alert.kind === 'dropped') && (
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label={t('initiative.dismiss')}
                    onClick={() => dismissAlert(alert.id)}
                  >
                    <X size={16} aria-hidden="true" />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
