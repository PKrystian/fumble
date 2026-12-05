import { X } from 'lucide-react';
import { ToggleChip } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { armorClass, effectiveMaxHp, initiativeBonus } from './model';
import { RollValue, type SectionProps } from './sections';
import { RollModeChips } from './tabs';
import { useSheetRoll } from './rolls';

function StatusControls({ character, update }: SectionProps) {
  const { t } = useT();
  return (
    <>
      <ToggleChip
        active={character.inspiration}
        onClick={() => update({ inspiration: !character.inspiration })}
      >
        {t('character.sheet.combat.heroicInspiration')}
      </ToggleChip>
      <RollModeChips />
    </>
  );
}

function ActiveEffects({ character, update }: SectionProps) {
  const { t } = useT();
  const { concentration, conditionIds, exhaustion } = character;
  const form = character.companions.find(
    (companion) => companion.id === character.activeForm && companion.kind === 'form',
  );
  if (!concentration && conditionIds.length === 0 && exhaustion === 0 && !form)
    return null;
  const link = 'rounded-full hover:text-arcane-200';
  return (
    <ul
      aria-label={t('character.sheet.effects.label')}
      className="flex flex-wrap items-center gap-1.5"
    >
      {concentration && (
        <li className="badge border-arcane-500 pr-0.5 text-arcane-200">
          <Link to="/compendium/conditions/concentration" className={link}>
            {t('character.sheet.effects.concentrating', { name: concentration })}
          </Link>
          <button
            type="button"
            className="inline-flex size-6 items-center justify-center rounded-full hover:bg-ink-800"
            aria-label={t('character.sheet.effects.end', { name: concentration })}
            title={t('character.sheet.effects.end', { name: concentration })}
            onClick={() => update({ concentration: '' })}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </li>
      )}
      {form && (
        <li className="badge border-arcane-500 pr-0.5 text-arcane-200">
          <span>
            {t('character.companions.inForm', {
              name: form.name.trim() || t('character.unnamed'),
              current: form.hpCurrent,
              max: form.hpMax,
            })}
          </span>
          <button
            type="button"
            className="inline-flex size-6 items-center justify-center rounded-full hover:bg-ink-800"
            aria-label={t('character.companions.revert')}
            title={t('character.companions.revert')}
            onClick={() => update({ activeForm: null })}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </li>
      )}
      {conditionIds.map((id) => (
        <li key={id} className="badge border-ember-500 text-ember-200">
          <Link to={`/compendium/conditions/${id}`} className={link}>
            {t(`character.sheet.conditionNames.${id}`)}
          </Link>
        </li>
      ))}
      {exhaustion > 0 && (
        <li className="badge border-ember-500 text-ember-200">
          <Link to="/compendium/conditions/exhaustion" className={link}>
            {t('character.sheet.effects.exhaustion', { level: exhaustion })}
          </Link>
        </li>
      )}
    </ul>
  );
}

export function SheetStatusBar({ character, update }: SectionProps) {
  const { t } = useT();
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const initiative = initiativeBonus(character);
  const { current, temp } = character.hp;
  const max = effectiveMaxHp(character.hp);

  return (
    <>
      <section aria-label={t('character.sheet.statusBar')} className="sheet-status-bar">
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="flex items-baseline gap-1.5">
            <dt className="field-label">{t('character.sheet.statusAc')}</dt>
            <dd className="font-display text-base font-bold tabular-nums text-ink-50">
              {armorClass(character)}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="field-label">{t('character.sheet.statusHp')}</dt>
            <dd className="font-display text-base font-bold tabular-nums text-ink-50">
              {t('character.sheet.hp.short', { current, max })}
              {temp > 0 && (
                <span className="ml-1 text-sm font-semibold text-arcane-300">
                  {t('character.sheet.hp.tempShort', { temp })}
                </span>
              )}
            </dd>
          </div>
          <div className="flex items-center gap-1">
            <dt className="field-label">{t('character.sheet.combat.initiative')}</dt>
            <dd>
              <RollValue
                label={t('character.sheet.combat.initiative')}
                bonus={initiative}
                onRoll={() =>
                  rollCheck(t('character.sheet.combat.initiative'), initiative)
                }
              />
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="field-label">{t('character.sheet.combat.walk')}</dt>
            <dd className="tabular-nums text-ink-50">
              {t('character.sheet.speedValue', { speed: character.speed.walk })}
            </dd>
          </div>
        </dl>
        <ActiveEffects character={character} update={update} />
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          <StatusControls character={character} update={update} />
        </div>
      </section>
      <div className="mb-4 flex flex-wrap items-center gap-2 lg:hidden">
        <StatusControls character={character} update={update} />
      </div>
    </>
  );
}
