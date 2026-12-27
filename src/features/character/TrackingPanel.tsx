import { useId, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { IconButton, Select, ToggleChip } from '@/features/ui/primitives';
import { sortedByLabel } from '@/i18n/sortedByLabel';
import { useT } from '@/i18n/useT';
import {
  grantedResistances,
  CONDITION_IDS,
  MAX_EXHAUSTION,
  concentrationSpells,
  setConditions,
  type ConditionId,
} from './model';
import { Panel, TextArea, TextField } from './fields';
import type { SectionProps } from './sections';

const OTHER = '__other';

function ConcentrationField({ character, update }: SectionProps) {
  const { t } = useT();
  const fieldId = useId();
  const [otherChosen, setOtherChosen] = useState(false);
  const spells = concentrationSpells(character);
  const current = character.concentration;
  const choice =
    current === ''
      ? otherChosen
        ? OTHER
        : ''
      : spells.includes(current)
        ? current
        : OTHER;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <label htmlFor={fieldId} className="field-label">
          {t('character.sheet.tracking.concentration')}
        </label>
        <Select
          id={fieldId}
          value={choice}
          onChange={(event) => {
            const value = event.target.value;
            setOtherChosen(value === OTHER);
            if (value === OTHER) update({ concentration: '' });
            else update({ concentration: value });
          }}
        >
          <option value="">{t('character.sheet.tracking.concentrationNone')}</option>
          {spells.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={OTHER}>
            {t('character.sheet.tracking.concentrationOther')}
          </option>
        </Select>
      </div>
      {choice === OTHER && (
        <TextField
          label={t('character.sheet.tracking.concentrationOtherLabel')}
          value={current}
          onChange={(concentration) => update({ concentration })}
          placeholder={t('character.sheet.tracking.concentrationPlaceholder')}
        />
      )}
      <p className="text-xs text-ink-400">
        {t('character.sheet.tracking.concentrationHint')}
      </p>
    </div>
  );
}

function ConditionsField({ character, update }: SectionProps) {
  const { t, locale } = useT();
  const [status, setStatus] = useState<string | null>(null);
  const level = character.exhaustion;

  const toggle = (id: ConditionId) => {
    const active = character.conditionIds.includes(id);
    const patch = setConditions(
      character,
      active
        ? character.conditionIds.filter((item) => item !== id)
        : [...character.conditionIds, id],
    );
    update(patch);
    setStatus(
      patch.concentration === ''
        ? t('character.sheet.tracking.endedIncapacitated', {
            name: character.concentration,
          })
        : null,
    );
  };

  const setLevel = (exhaustion: number) => {
    update({ exhaustion });
    setStatus(null);
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="field-label mb-1">
        {t('character.sheet.tracking.conditionsTitle')}
      </legend>
      <div className="flex flex-wrap gap-1">
        {sortedByLabel(
          CONDITION_IDS,
          (id) => t(`character.sheet.conditionNames.${id}`),
          locale,
        ).map((id) => (
          <ToggleChip
            key={id}
            active={character.conditionIds.includes(id)}
            onClick={() => toggle(id)}
          >
            {t(`character.sheet.conditionNames.${id}`)}
          </ToggleChip>
        ))}
      </div>
      <div
        role="group"
        aria-label={t('character.sheet.conditionNames.exhaustion')}
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="field-label w-full">
          {t('character.sheet.conditionNames.exhaustion')}
        </span>
        <IconButton
          size="sm"
          label={t('character.sheet.tracking.exhaustionDown')}
          disabled={level <= 0}
          onClick={() => setLevel(level - 1)}
        >
          <Minus size={16} aria-hidden="true" />
        </IconButton>
        <span className="min-w-24 text-center tabular-nums text-ink-50">
          {t('character.sheet.tracking.exhaustionLevel', { level, max: MAX_EXHAUSTION })}
        </span>
        <IconButton
          size="sm"
          label={t('character.sheet.tracking.exhaustionUp')}
          disabled={level >= MAX_EXHAUSTION}
          onClick={() => setLevel(level + 1)}
        >
          <Plus size={16} aria-hidden="true" />
        </IconButton>
      </div>
      {level > 0 && (
        <p className="text-xs text-ink-300">
          {level >= MAX_EXHAUSTION
            ? t('character.sheet.tracking.exhaustionDeath')
            : character.edition === '2014'
              ? t(`character.sheet.tracking.exhaustionOld.${level}`)
              : t('character.sheet.tracking.exhaustionEffect', {
                  penalty: level * 2,
                  speed: level * 5,
                })}
        </p>
      )}
      <p role="status" className="text-sm text-ink-300 empty:hidden">
        {status}
      </p>
    </fieldset>
  );
}

export function TrackingPanel({ character, update }: SectionProps) {
  const { t } = useT();
  const resistances = grantedResistances(character);
  return (
    <Panel title={t('character.sheet.panels.defensesTracking')}>
      <ConcentrationField character={character} update={update} />
      <ConditionsField character={character} update={update} />
      <TextField
        label={t('character.sheet.tracking.otherConditions')}
        value={character.conditions}
        onChange={(conditions) => update({ conditions })}
        placeholder={t('character.sheet.tracking.conditionsPlaceholder')}
      />
      {resistances.length > 0 && (
        <p className="text-sm text-ink-300">
          {t('character.sheet.tracking.grantedResistances', {
            list: resistances
              .map(
                ({ type, source }) =>
                  `${t(`character.sheet.damageTypes.${type}`)} (${source})`,
              )
              .join(', '),
          })}
        </p>
      )}
      <TextArea
        label={t('character.sheet.tracking.resistancesImmunities')}
        value={character.defenses}
        onChange={(defenses) => update({ defenses })}
        rows={3}
      />
    </Panel>
  );
}
