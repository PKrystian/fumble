import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';
import { IconButton, TextInput } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { Link } from '@/i18n/path';
import { parseHitPoints, statText } from './combatStats';
import { ConditionControls, CounterControls, EffectControls } from './CombatantExtras';
import { LairActions } from './LairActions';
import { EFFECT_NAME_LIMIT, isDefeated, type Combatant } from './model';
import { useInitiativeStore } from './store';

export function CombatantRow({
  row,
  active,
  blocked,
  compact,
  moveUp,
  moveDown,
  rowRef,
  onEdit,
  onRemove,
  onMove,
}: {
  row: Combatant;
  active: boolean;
  blocked: boolean;
  compact: boolean;
  moveUp: boolean;
  moveDown: boolean;
  rowRef: (element: HTMLHeadingElement | null) => void;
  onEdit: () => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const { t } = useT();
  const id = useId();
  const name = row.name.trim() || t('initiative.unnamed');
  const updateCombatant = useInitiativeStore((state) => state.updateCombatant);
  const [hpDraft, setHpDraft] = useState<string | null>(null);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? (active || !compact);
  const defeated = isDefeated(row);
  const readHp = (value: string) => parseHitPoints(value, row.hpCurrent, row.hpMax);
  const invalid = hpDraft !== null && readHp(hpDraft) === undefined;
  const summary = [
    ...(row.conditionIds ?? []).map((id) => t(`character.sheet.conditionNames.${id}`)),
    ...(row.effects ?? []).map((effect) => effect.name),
    ...(row.concentration?.trim()
      ? [t('initiative.concentratingOn', { name: row.concentration.trim() })]
      : []),
    ...(row.conditions.trim() ? [row.conditions.trim()] : []),
  ].join(', ');
  const commitHp = (value: string) => {
    if (!value.trim() || value === statText(row.hpCurrent)) {
      setHpDraft(null);
      return;
    }
    const hp = readHp(value);
    if (hp !== undefined && updateCombatant(row.id, { hpCurrent: hp })) setHpDraft(null);
  };

  return (
    <li
      aria-current={active ? 'step' : undefined}
      className={panelClass(
        `min-w-0 space-y-3 p-3 aria-[current=step]:border-arcane-400 aria-[current=step]:bg-arcane-950 ${defeated ? 'opacity-70' : ''}`,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 grow basis-full items-start gap-1 sm:basis-44">
          <IconButton
            size="sm"
            variant="ghost"
            label={t('initiative.rowDetails', { name })}
            aria-expanded={open}
            onClick={() => setToggled(!open)}
          >
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={open ? '' : '-rotate-90'}
            />
          </IconButton>
          <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
            <h3
              ref={rowRef}
              tabIndex={-1}
              className="scroll-mt-52 text-base font-semibold text-ink-50"
            >
              {row.monsterId ? (
                <Link
                  to={`/compendium/bestiary/${row.monsterId}`}
                  className="underline decoration-ink-600 underline-offset-4 hover:decoration-arcane-300"
                  title={t('initiative.openStatblock', { name })}
                >
                  {name}
                </Link>
              ) : (
                name
              )}
            </h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-200">
              <span className="tabular-nums">
                {t('initiative.init')} {row.initiative ?? t('initiative.unknown')}
              </span>
              {!row.lair && (
                <span className="tabular-nums">
                  {t('initiative.ac')} {row.ac ?? t('initiative.unknown')}
                </span>
              )}
              {row.lair ? (
                <span className="badge">{t('initiative.lairBadge')}</span>
              ) : (
                <span>{t(row.isPlayer ? 'initiative.pc' : 'initiative.npc')}</span>
              )}
              {row.initiativeMode && row.initiativeMode !== 'normal' && (
                <span className="badge">
                  {t('initiative.modes.' + row.initiativeMode)}
                </span>
              )}
              {active && (
                <span className="font-semibold text-arcane-200">
                  {t('initiative.active')}
                </span>
              )}
              {row.hidden && <span className="badge">{t('initiative.hiddenBadge')}</span>}
              {defeated && (
                <span className="badge border-red-500 text-red-200">
                  {t('initiative.defeated')}
                </span>
              )}
            </div>
            {!open && summary && (
              <p className="line-clamp-2 text-sm text-ink-300">{summary}</p>
            )}
          </div>
        </div>
        {!row.lair && (
          <div className="w-36 min-w-0 space-y-1 sm:w-44">
            <div className="flex items-center gap-2">
              <label className="field-label" htmlFor={id + '-hp'}>
                {t('initiative.hp')}
              </label>
              <TextInput
                id={id + '-hp'}
                size="sm"
                value={hpDraft ?? statText(row.hpCurrent)}
                placeholder={t('initiative.unknown')}
                title={t('initiative.hpHint')}
                disabled={blocked}
                aria-label={t('initiative.combatantHp', { name })}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? id + '-hp-error' : undefined}
                onChange={(event) => setHpDraft(event.target.value)}
                onBlur={(event) => commitHp(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitHp(event.currentTarget.value);
                  if (event.key === 'Escape') setHpDraft(null);
                }}
              />
              {row.hpMax !== null && (
                <span className="shrink-0 text-sm text-ink-300 tabular-nums">
                  / {row.hpMax}
                </span>
              )}
            </div>
            {invalid && (
              <p className="text-sm text-red-300" id={id + '-hp-error'}>
                {row.hpMax === null
                  ? t('initiative.invalidHp')
                  : t('initiative.invalidHpMax', { max: row.hpMax })}
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1 sm:w-44 sm:justify-end">
          {moveUp && (
            <IconButton
              variant="ghost"
              size="sm"
              label={t('initiative.moveUp', { name })}
              disabled={blocked}
              onClick={() => onMove(-1)}
            >
              <ChevronUp size={16} aria-hidden="true" />
            </IconButton>
          )}
          {moveDown && (
            <IconButton
              variant="ghost"
              size="sm"
              label={t('initiative.moveDown', { name })}
              disabled={blocked}
              onClick={() => onMove(1)}
            >
              <ChevronDown size={16} aria-hidden="true" />
            </IconButton>
          )}
          <IconButton
            variant="ghost"
            size="sm"
            label={t(row.hidden ? 'initiative.reveal' : 'initiative.hide', { name })}
            disabled={blocked}
            onClick={() => updateCombatant(row.id, { hidden: !row.hidden })}
          >
            {row.hidden ? (
              <EyeOff size={16} aria-hidden="true" />
            ) : (
              <Eye size={16} aria-hidden="true" />
            )}
          </IconButton>
          <IconButton
            variant="ghost"
            size="sm"
            label={t('initiative.editCombatant', { name })}
            disabled={blocked}
            onClick={onEdit}
          >
            <Pencil size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            variant="remove"
            size="sm"
            label={t('initiative.removeCombatant', { name })}
            disabled={blocked}
            onClick={onRemove}
          >
            <Trash2 size={16} aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      {open && (
        <>
          {row.lair ? (
            <>
              <p className="text-sm text-ink-300">{t('initiative.lairHint')}</p>
              {row.lairOf && <LairActions monsterId={row.lairOf} active={active} />}
            </>
          ) : (
            <>
              <ConditionControls row={row} name={name} blocked={blocked} />
              <div className="grid items-start gap-3 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <EffectControls row={row} name={name} blocked={blocked} />
                <div className="min-w-0 space-y-1">
                  <label className="field-label block" htmlFor={id + '-concentration'}>
                    {t('initiative.concentration')}
                  </label>
                  <TextInput
                    id={id + '-concentration'}
                    size="sm"
                    value={row.concentration ?? ''}
                    maxLength={EFFECT_NAME_LIMIT}
                    disabled={blocked}
                    aria-label={t('initiative.concentrationFor', { name })}
                    placeholder={t('initiative.concentrationPlaceholder')}
                    onChange={(event) =>
                      updateCombatant(row.id, { concentration: event.target.value })
                    }
                  />
                </div>
              </div>
              <CounterControls row={row} name={name} blocked={blocked} />
            </>
          )}
          <label className="block min-w-0 space-y-1">
            <span className="field-label">{t('initiative.notes')}</span>
            <textarea
              rows={1}
              value={row.conditions}
              disabled={blocked}
              aria-label={t('initiative.combatantNotes', { name })}
              placeholder={t('initiative.notesPlaceholder')}
              className={inputClass('block field-sizing-content max-h-40 resize-y', 'sm')}
              onChange={(event) =>
                updateCombatant(row.id, { conditions: event.target.value })
              }
            />
          </label>
        </>
      )}
    </li>
  );
}
