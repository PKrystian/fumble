import { useId, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { diceText } from '@/features/dice/diceText';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import {
  castsPreset,
  cleanEffect,
  describeEffect,
  DICE_TARGETS,
  EFFECT_PRESETS,
  modifier,
  presetConcentrates,
  presetEffect,
  removeEffect,
  ROLL_TARGETS,
  saveEffect,
  SCOPED_TARGETS,
  setEffectActive,
  type EffectPresetId,
} from './effects';
import {
  ABILITY_KEYS,
  activeEffects,
  EFFECT_BONUS_MAX,
  EFFECT_LIMIT,
  EFFECT_MODIFIER_LIMIT,
  EFFECT_NAME_MAX,
  EFFECT_ROLLS,
  EFFECT_TARGETS,
  uid,
  type ActiveEffect,
  type EffectModifier,
} from './model';
import type { SectionProps } from './sections';

function EffectEditor({
  initial,
  isNew,
  onSave,
  onCancel,
}: {
  initial: ActiveEffect;
  isNew: boolean;
  onSave: (effect: ActiveEffect) => void;
  onCancel: () => void;
}) {
  const { t, locale } = useT();
  const id = useId();
  const [draft, setDraft] = useState(() => ({
    ...initial,
    modifiers: initial.modifiers.map((entry) => ({
      ...entry,
      dice: diceText(entry.dice, locale),
    })),
  }));
  const [invalid, setInvalid] = useState(false);
  const [bonusText, setBonusText] = useState(() =>
    initial.modifiers.map((entry) => String(entry.bonus)),
  );

  const change = (index: number, patch: Partial<EffectModifier>) =>
    setDraft((current) => ({
      ...current,
      modifiers: current.modifiers.map((entry, at) =>
        at === index ? { ...entry, ...patch } : entry,
      ),
    }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanEffect({
      ...draft,
      modifiers: draft.modifiers.map((entry, index) => ({
        ...entry,
        bonus: Number(bonusText[index]?.trim() || 0),
      })),
    });
    if (!clean) {
      setInvalid(true);
      return;
    }
    onSave(clean);
  };

  return (
    <form
      onSubmit={submit}
      className={panelClass('flex flex-col gap-3 p-3')}
      aria-labelledby={id + '-title'}
      noValidate
    >
      <h3 id={id + '-title'} className="font-semibold text-ink-100">
        {t(isNew ? 'character.effects.newTitle' : 'character.effects.editTitle')}
      </h3>
      <label className="flex flex-col gap-1 text-sm">
        <span className="field-label">{t('character.effects.name')}</span>
        <TextInput
          value={draft.name}
          maxLength={EFFECT_NAME_MAX}
          data-dialog-focus
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-ink-200">
        <input
          type="checkbox"
          className="accent-arcane-500"
          checked={draft.concentration}
          onChange={(event) =>
            setDraft({ ...draft, concentration: event.target.checked })
          }
        />
        {t('character.effects.concentration')}
      </label>
      <fieldset className="flex flex-col gap-3">
        <legend className="field-label mb-1">{t('character.effects.modifiers')}</legend>
        {draft.modifiers.map((entry, index) => {
          const label = t('character.effects.modifierNumber', { number: index + 1 });
          return (
            <div
              key={index}
              role="group"
              aria-label={label}
              className="grid grid-cols-2 gap-2 rounded-lg border border-ink-700 p-2 sm:grid-cols-3"
            >
              <label className="flex min-w-0 flex-col gap-1 text-xs">
                <span className="field-label">{t('character.effects.target')}</span>
                <Select
                  value={entry.target}
                  onChange={(event) =>
                    change(index, {
                      target: event.target.value as EffectModifier['target'],
                    })
                  }
                >
                  {EFFECT_TARGETS.map((target) => (
                    <option key={target} value={target}>
                      {t(`character.effects.targets.${target}`)}
                    </option>
                  ))}
                </Select>
              </label>
              {SCOPED_TARGETS.includes(entry.target) && (
                <label className="flex min-w-0 flex-col gap-1 text-xs">
                  <span className="field-label">{t('character.effects.scope')}</span>
                  <Select
                    value={entry.scope}
                    onChange={(event) =>
                      change(index, {
                        scope: event.target.value as EffectModifier['scope'],
                      })
                    }
                  >
                    <option value="all">{t('character.effects.scopeAll')}</option>
                    {ABILITY_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {t(`character.sheet.abilities.${key}`)}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <label className="flex min-w-0 flex-col gap-1 text-xs">
                <span className="field-label">{t('character.effects.bonus')}</span>
                <TextInput
                  value={bonusText[index]!}
                  onChange={(event) =>
                    setBonusText((current) =>
                      current.map((text, at) =>
                        at === index ? event.target.value : text,
                      ),
                    )
                  }
                />
              </label>
              {DICE_TARGETS.includes(entry.target) && (
                <label className="flex min-w-0 flex-col gap-1 text-xs">
                  <span className="field-label">{t('character.effects.dice')}</span>
                  <TextInput
                    value={entry.dice}
                    placeholder={diceText('1d4', locale)}
                    onChange={(event) => change(index, { dice: event.target.value })}
                  />
                </label>
              )}
              {ROLL_TARGETS.includes(entry.target) && (
                <label className="flex min-w-0 flex-col gap-1 text-xs">
                  <span className="field-label">{t('character.effects.roll')}</span>
                  <Select
                    value={entry.roll}
                    onChange={(event) =>
                      change(index, {
                        roll: event.target.value as EffectModifier['roll'],
                      })
                    }
                  >
                    {EFFECT_ROLLS.map((roll) => (
                      <option key={roll} value={roll}>
                        {t(`character.effects.rolls.${roll}`)}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <IconButton
                variant="remove"
                size="sm"
                className="self-end"
                label={t('character.effects.removeModifier', { number: index + 1 })}
                onClick={() => {
                  setDraft((current) => ({
                    ...current,
                    modifiers: current.modifiers.filter((_, at) => at !== index),
                  }));
                  setBonusText((current) => current.filter((_, at) => at !== index));
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </div>
          );
        })}
        <Button
          size="sm"
          className="self-start"
          disabled={draft.modifiers.length >= EFFECT_MODIFIER_LIMIT}
          onClick={() => {
            setDraft((current) => ({
              ...current,
              modifiers: [...current.modifiers, modifier('attack')],
            }));
            setBonusText((current) => [...current, '0']);
          }}
        >
          <Plus size={16} aria-hidden="true" />
          {t('character.effects.addModifier')}
        </Button>
        <p className="text-xs text-ink-400">
          {t('character.effects.help', { max: EFFECT_BONUS_MAX })}
        </p>
      </fieldset>
      {invalid && (
        <p role="alert" className="notice notice-error">
          {t('character.effects.invalid')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary">
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}

export function EffectsDialog({
  character,
  update,
  onClose,
}: SectionProps & { onClose: () => void }) {
  const { t, locale } = useT();
  const selectId = useId();
  const [preset, setPreset] = useState<EffectPresetId>('rage');
  const [caster, setCaster] = useState<boolean | null>(null);
  const concentrates = presetConcentrates(preset);
  const castByOther = concentrates && (caster ?? !castsPreset(character, preset));
  const presetName = t(`character.effects.presets.${preset}`);
  const current = character.concentration.trim();
  const [editing, setEditing] = useState<ActiveEffect | null>(null);
  const working = new Set(activeEffects(character).map((effect) => effect.id));
  const full = character.effects.length >= EFFECT_LIMIT;

  return (
    <FormDialog
      title={t('character.effects.title')}
      onClose={onClose}
      actions={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <p className="text-sm leading-6 text-ink-300">{t('character.effects.body')}</p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label
          htmlFor={selectId}
          className="flex min-w-0 basis-full flex-col gap-1 text-sm sm:basis-0 sm:flex-1"
        >
          <span className="field-label">{t('character.effects.preset')}</span>
          <Select
            id={selectId}
            value={preset}
            data-dialog-focus
            onChange={(event) => {
              setPreset(event.target.value as EffectPresetId);
              setCaster(null);
            }}
          >
            {EFFECT_PRESETS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {t(`character.effects.presets.${entry.id}`)}
              </option>
            ))}
          </Select>
        </label>
        <Button
          disabled={full}
          onClick={() =>
            update(
              saveEffect(
                character,
                presetEffect(preset, character, presetName, castByOther),
              ),
            )
          }
        >
          {t('character.effects.addPreset')}
        </Button>
        <Button
          disabled={full || editing !== null}
          onClick={() =>
            setEditing({
              id: uid(),
              name: '',
              active: true,
              concentration: false,
              modifiers: [modifier('attack')],
            })
          }
        >
          <Plus size={16} aria-hidden="true" />
          {t('character.effects.newEffect')}
        </Button>
      </div>
      {concentrates && (
        <div className="mt-3 flex flex-col gap-1 text-sm">
          <label className="flex min-h-6 items-center gap-2 text-ink-200">
            <input
              type="checkbox"
              className="accent-arcane-500"
              checked={castByOther}
              onChange={(event) => setCaster(event.target.checked)}
            />
            {t('character.effects.castByOther')}
          </label>
          {!castByOther && current && current !== presetName && (
            <p role="status" className="text-xs text-ember-300">
              {t('character.effects.replaces', { name: current })}
            </p>
          )}
        </div>
      )}
      {full && (
        <p className="notice mt-3">
          {t('character.effects.limit', { max: EFFECT_LIMIT })}
        </p>
      )}

      {editing && (
        <div className="mt-4">
          <EffectEditor
            key={editing.id}
            initial={editing}
            isNew={!character.effects.some((effect) => effect.id === editing.id)}
            onCancel={() => setEditing(null)}
            onSave={(effect) => {
              update(saveEffect(character, effect));
              setEditing(null);
            }}
          />
        </div>
      )}

      {character.effects.length === 0 ? (
        <p className="empty-state mt-4">{t('character.effects.empty')}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {character.effects.map((effect) => (
            <li
              key={effect.id}
              className={panelClass('flex flex-wrap items-start gap-3 p-3')}
            >
              <label className="flex min-w-0 flex-1 items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 accent-arcane-500"
                  checked={effect.active}
                  onChange={(event) =>
                    update(setEffectActive(character, effect.id, event.target.checked))
                  }
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-semibold text-ink-50">
                    {effect.name}
                    {effect.concentration && (
                      <span className="ml-2 text-xs font-normal text-arcane-300">
                        {t('character.effects.concentrationTag')}
                      </span>
                    )}
                  </span>
                  <span className="block text-ink-300">
                    {describeEffect(effect, t, locale)}
                  </span>
                  {effect.active && !working.has(effect.id) && (
                    <span className="block text-xs text-ember-300">
                      {t('character.effects.suppressed')}
                    </span>
                  )}
                </span>
              </label>
              <div className="flex gap-1">
                <IconButton
                  size="sm"
                  variant="ghost"
                  label={t('character.effects.edit', { name: effect.name })}
                  disabled={editing !== null}
                  onClick={() => setEditing(effect)}
                >
                  <Pencil size={16} aria-hidden="true" />
                </IconButton>
                <IconButton
                  variant="remove"
                  size="sm"
                  label={t('character.effects.remove', { name: effect.name })}
                  onClick={() => update(removeEffect(character, effect.id))}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </FormDialog>
  );
}
