import { diceText, typedDice } from '@/features/dice/diceText';
import { Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { copyName } from '@/features/ui/copyName';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, ToggleChip } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { AttackCard } from './AttackCard';
import { CheckField, SelectField, TextField } from './Fields';
import { ImportPanel } from './ImportPanel';
import { damageCurve, setupResult } from './math';
import {
  ATTACK_KINDS,
  ATTACK_LIMIT,
  attackDefaults,
  DAMAGE_LIMIT,
  DEFENSES,
  NAME_LIMIT,
  parseDamage,
  RANGES,
  RIDER_LIMIT,
  SAVE_MODES,
  SETUP_LIMIT,
} from './model';
import { type Compared, ComparisonPanel, ResultsPanel } from './Results';
import { useDprStore } from './store';
import { ShareButton } from '@/features/share/ShareButton';

type Message = { text: string; tone: 'success' | 'error' };

export function DprPage() {
  const { t, locale } = useT();
  useSeo(t('dpr.title'), t('dpr.seoDescription'));
  const setups = useDprStore((state) => state.setups);
  const activeId = useDprStore((state) => state.active);
  const target = useDprStore((state) => state.target);
  const [message, setMessage] = useState<Message | null>(null);
  const setup = setups.find((item) => item.id === activeId)!;
  const setupName = (index: number) =>
    setups[index]!.name.trim() || t('dpr.setups.default', { n: index + 1 });
  const activeIndex = setups.indexOf(setup);
  const entries: Compared[] = useMemo(
    () =>
      setups.map((item, index) => ({
        id: item.id,
        name: item.name.trim() || t('dpr.setups.default', { n: index + 1 }),
        result: setupResult(item, target),
        curve: damageCurve(item, target),
      })),
    [setups, target, t],
  );
  const result = entries[activeIndex]!.result;
  const store = useDprStore.getState;
  const notify = (text: string, tone: Message['tone']) => setMessage({ text, tone });

  const addSetup = (copy: boolean) => {
    store().addSetup(
      copy
        ? copyName(
            setupName(activeIndex),
            setups.map((_, at) => setupName(at)),
            t,
            NAME_LIMIT,
          )
        : '',
      copy,
    );
    setMessage(null);
  };

  const removeSetup = async () => {
    const name = setupName(activeIndex);
    if (
      !(await confirmDialog(t('dpr.setups.deleteConfirm', { name }), {
        tone: 'danger',
        confirmLabel: t('common.delete'),
        initialFocus: 'cancel',
      }))
    )
      return;
    store().removeSetup(setup.id);
    notify(t('dpr.setups.deleted', { name }), 'success');
  };

  const reset = async () => {
    if (
      !(await confirmDialog(t('dpr.resetConfirm'), {
        tone: 'danger',
        confirmLabel: t('dpr.reset'),
        initialFocus: 'cancel',
      }))
    )
      return;
    store().reset();
    setMessage(null);
  };

  return (
    <div className="page-shell page-shell-wide">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8">
        <div className="min-w-0">
          <h1 className="page-title">{t('dpr.title')}</h1>
          <p className="page-description">{t('dpr.description')}</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => void reset()}>
          <RotateCcw size={16} aria-hidden="true" /> {t('dpr.reset')}
        </Button>
      </header>

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`notice ${message.tone === 'error' ? 'notice-error' : 'notice-success'} mb-6`}
        >
          {message.text}
        </p>
      )}

      <div className="grid items-start gap-6 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={panelClass('flex flex-col gap-4 p-4')}>
            <h2 className="panel-title">{t('dpr.setups.title')}</h2>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label={t('dpr.setups.title')}
            >
              {setups.map((item, index) => (
                <ToggleChip
                  key={item.id}
                  active={item.id === activeId}
                  onClick={() => store().select(item.id)}
                >
                  {setupName(index)}
                </ToggleChip>
              ))}
            </div>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
              <TextField
                label={t('dpr.setups.name')}
                value={setup.name}
                maxLength={NAME_LIMIT}
                placeholder={t('dpr.setups.default', { n: activeIndex + 1 })}
                onChange={(name) => store().updateSetup({ name })}
              />
              <CheckField
                label={t('dpr.setups.lucky')}
                checked={setup.lucky}
                onChange={(lucky) => store().updateSetup({ lucky })}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={setups.length >= SETUP_LIMIT}
                onClick={() => addSetup(false)}
              >
                <Plus size={16} aria-hidden="true" /> {t('dpr.setups.add')}
              </Button>
              <Button
                size="sm"
                disabled={setups.length >= SETUP_LIMIT}
                onClick={() => addSetup(true)}
              >
                <Copy size={16} aria-hidden="true" /> {t('dpr.setups.duplicate')}
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={setups.length <= 1}
                onClick={() => void removeSetup()}
              >
                <Trash2 size={16} aria-hidden="true" /> {t('dpr.setups.delete')}
              </Button>
              <ShareButton
                size="sm"
                entry={{ kind: 'dpr', data: { ...setup, name: setupName(activeIndex) } }}
              />
            </div>
            <p className="text-xs text-ink-400">{t('dpr.setups.help')}</p>
          </section>

          <section className={panelClass('flex flex-col gap-4 p-4')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="panel-title">{t('dpr.attacks.title')}</h2>
              <div className="flex flex-wrap gap-2">
                {ATTACK_KINDS.map((kind) => (
                  <Button
                    key={kind}
                    size="sm"
                    disabled={setup.attacks.length >= ATTACK_LIMIT}
                    onClick={() => store().addAttacks([attackDefaults(kind)])}
                  >
                    <Plus size={16} aria-hidden="true" /> {t(`dpr.kinds.${kind}`)}
                  </Button>
                ))}
              </div>
            </div>
            {setup.attacks.length === 0 ? (
              <p className="empty-state">{t('dpr.attacks.empty')}</p>
            ) : (
              setup.attacks.map((attack, index) => (
                <AttackCard
                  key={attack.id}
                  attack={attack}
                  index={index}
                  count={setup.attacks.length}
                  result={result.attacks[index]!}
                />
              ))
            )}
            {setup.attacks.length >= ATTACK_LIMIT && (
              <p className="text-sm text-ink-300">{t('dpr.attacks.limit')}</p>
            )}
          </section>

          <section className={panelClass('flex flex-col gap-4 p-4')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="panel-title">{t('dpr.riders.title')}</h2>
              <Button
                size="sm"
                disabled={setup.riders.length >= RIDER_LIMIT}
                onClick={() => store().addRider()}
              >
                <Plus size={16} aria-hidden="true" /> {t('dpr.riders.add')}
              </Button>
            </div>
            <p className="text-sm text-ink-300">{t('dpr.riders.description')}</p>
            {setup.riders.map((rider, index) => {
              const name = rider.name.trim() || t('dpr.riders.default', { n: index + 1 });
              return (
                <div
                  key={rider.id}
                  role="group"
                  aria-label={name}
                  className="grid items-start gap-3 rounded-lg border border-ink-700 p-3 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                >
                  <TextField
                    label={t('dpr.riders.name')}
                    value={rider.name}
                    maxLength={NAME_LIMIT}
                    placeholder={t('dpr.riders.default', { n: index + 1 })}
                    onChange={(value) => store().updateRider(rider.id, { name: value })}
                  />
                  <TextField
                    label={t('dpr.riders.damage')}
                    value={diceText(rider.damage, locale)}
                    maxLength={DAMAGE_LIMIT}
                    mono
                    error={
                      parseDamage(rider.damage) ? null : t('dpr.attacks.damageInvalid')
                    }
                    onChange={(damage) =>
                      store().updateRider(rider.id, { damage: typedDice(damage) })
                    }
                  />
                  <Button
                    variant="danger"
                    size="sm"
                    className="sm:mt-6"
                    aria-label={t('dpr.riders.remove', { name })}
                    onClick={() => store().removeRider(rider.id)}
                  >
                    <Trash2 size={16} aria-hidden="true" /> {t('common.delete')}
                  </Button>
                </div>
              );
            })}
          </section>

          <ImportPanel notify={notify} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className={panelClass('flex flex-col gap-3 p-4')}>
            <h2 className="panel-title">{t('dpr.target.title')}</h2>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
              <NumberField
                label={t('dpr.target.ac')}
                value={target.ac}
                min={RANGES.ac[0]}
                max={RANGES.ac[1]}
                onChange={(ac) => store().setTarget({ ac })}
              />
              <NumberField
                label={t('dpr.target.save')}
                value={target.save}
                min={RANGES.save[0]}
                max={RANGES.save[1]}
                onChange={(save) => store().setTarget({ save })}
              />
              <SelectField
                label={t('dpr.target.saveMode')}
                value={target.saveMode}
                onChange={(saveMode) =>
                  store().setTarget({ saveMode: saveMode as typeof target.saveMode })
                }
              >
                {SAVE_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {t(`dpr.modes.${mode}`)}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={t('dpr.target.defense')}
                value={target.defense}
                onChange={(defense) =>
                  store().setTarget({ defense: defense as typeof target.defense })
                }
              >
                {DEFENSES.map((defense) => (
                  <option key={defense} value={defense}>
                    {t(`dpr.defenses.${defense}`)}
                  </option>
                ))}
              </SelectField>
              <NumberField
                label={t('dpr.target.hp')}
                value={target.hp}
                min={RANGES.hp[0]}
                max={RANGES.hp[1]}
                hint={t('dpr.target.hpHint')}
                onChange={(hp) => store().setTarget({ hp })}
              />
            </div>
          </section>
          <ResultsPanel
            setup={setup}
            name={setupName(activeIndex)}
            result={result}
            target={target}
            attackName={(index) =>
              setup.attacks[index]!.name.trim() ||
              t('dpr.attacks.default', { n: index + 1 })
            }
            riderName={(index) =>
              setup.riders[index]!.name.trim() ||
              t('dpr.riders.default', { n: index + 1 })
            }
          />
          <ComparisonPanel entries={entries} active={activeId} target={target} />
        </div>
      </div>
    </div>
  );
}
