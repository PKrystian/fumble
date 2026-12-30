import { diceText } from '@/features/dice/diceText';
import { parseMarkup } from '@/features/compendium/markup';
import { StaticReading } from '@/features/ui/staticReading';
import { ArrowDown, ArrowUp, Plus, Swords, Trash2 } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { NumberField, TextArea, TextField } from '@/features/character/fields';
import { Button, IconButton, Select, ToggleChip } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { AttackDialog } from './AttackDialog';
import { localSpeed } from './labels';
import { calculateCr, CR_ROWS, crRow, type Defense } from './cr';
import {
  ABILITIES,
  abilityMod,
  DEFENSES,
  draftInitiative,
  draftProficiency,
  hitPoints,
  type MonsterDraft,
  type SectionKind,
  signed,
  SIZES,
  type Size,
} from './model';
import { useMonsterBuilderStore } from './store';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={panelClass('flex flex-col gap-4 p-4')}>
      <h2 className="panel-title">{title}</h2>
      {children}
    </section>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </Select>
    </div>
  );
}

export function BasicsPanel({ draft }: { draft: MonsterDraft }) {
  const { t, locale } = useT();
  const update = useMonsterBuilderStore((state) => state.update);
  return (
    <Panel title={t('monsterBuilder.basics.title')}>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <TextField
          label={t('monsterBuilder.basics.name')}
          value={draft.name}
          onChange={(name) => update({ name: name.slice(0, 300) })}
        />
        <SelectField
          label={t('monsterBuilder.basics.size')}
          value={draft.size}
          onChange={(size) => update({ size: size as Size })}
        >
          {SIZES.map((size) => (
            <option key={size} value={size}>
              {t(`monsterBuilder.sizes.${size}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('monsterBuilder.basics.type')}
          value={draft.creatureType}
          placeholder={t('monsterBuilder.basics.typePlaceholder')}
          onChange={(creatureType) =>
            update({ creatureType: creatureType.slice(0, 300) })
          }
        />
        <TextField
          label={t('monsterBuilder.basics.alignment')}
          value={draft.alignment}
          placeholder={t('monsterBuilder.basics.alignmentPlaceholder')}
          onChange={(alignment) => update({ alignment: alignment.slice(0, 300) })}
        />
        <NumberField
          label={t('monsterBuilder.basics.ac')}
          value={draft.ac}
          min={0}
          max={40}
          onChange={(ac) => update({ ac })}
        />
        <TextField
          label={t('monsterBuilder.basics.acNote')}
          value={draft.acNote}
          placeholder={t('monsterBuilder.basics.acNotePlaceholder')}
          onChange={(acNote) => update({ acNote: acNote.slice(0, 300) })}
        />
        <NumberField
          label={t('monsterBuilder.basics.hitDice')}
          value={draft.hitDice}
          min={1}
          max={100}
          hint={t('monsterBuilder.basics.hp', {
            hp: diceText(hitPoints(draft).formula, locale),
          })}
          onChange={(hitDice) => update({ hitDice })}
        />
        <NumberField
          label={t('monsterBuilder.basics.hpExtra')}
          value={draft.hpExtra}
          min={-1000}
          max={1000}
          onChange={(hpExtra) => update({ hpExtra })}
        />
        <TextField
          label={t('monsterBuilder.basics.speed')}
          value={localSpeed(draft.speed, t)}
          onChange={(speed) => update({ speed: speed.slice(0, 300) })}
        />
        <NumberField
          label={t('monsterBuilder.basics.initiative')}
          value={draftInitiative(draft)}
          min={-20}
          max={60}
          hint={t('monsterBuilder.basics.initiativeScore', {
            score: 10 + draftInitiative(draft),
          })}
          onChange={(value) =>
            update({
              initiative: value === abilityMod(draft.abilities.dex) ? undefined : value,
            })
          }
        />
        <SelectField
          label={t('monsterBuilder.basics.cr')}
          value={draft.cr}
          onChange={(cr) => update({ cr })}
        >
          {CR_ROWS.map((row) => (
            <option key={row.cr} value={row.cr}>
              {t('monsterBuilder.basics.crOption', {
                cr: row.cr,
                xp: row.xp.toLocaleString(locale),
                pb: row.pb,
              })}
            </option>
          ))}
        </SelectField>
        <NumberField
          label={t('monsterBuilder.basics.proficiency')}
          value={draftProficiency(draft)}
          min={0}
          max={20}
          onChange={(value) =>
            update({ proficiency: value === crRow(draft.cr).pb ? undefined : value })
          }
        />
      </div>
    </Panel>
  );
}

const ABBREVIATIONS = {
  str: 'abbrStr',
  dex: 'abbrDex',
  con: 'abbrCon',
  int: 'abbrInt',
  wis: 'abbrWis',
  cha: 'abbrCha',
} as const;

export function AbilitiesPanel({ draft }: { draft: MonsterDraft }) {
  const { t } = useT();
  const setAbility = useMonsterBuilderStore((state) => state.setAbility);
  const toggleSave = useMonsterBuilderStore((state) => state.toggleSave);
  return (
    <Panel title={t('monsterBuilder.abilities.title')}>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {ABILITIES.map((ability) => (
          <NumberField
            key={ability}
            label={t(`compendium.detail.${ABBREVIATIONS[ability]}`)}
            value={draft.abilities[ability]}
            min={1}
            max={30}
            hint={signed(abilityMod(draft.abilities[ability]))}
            onChange={(score) => setAbility(ability, score)}
          />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <span className="field-label">{t('monsterBuilder.abilities.saves')}</span>
        <div className="flex flex-wrap gap-2">
          {ABILITIES.map((ability) => (
            <ToggleChip
              key={ability}
              active={draft.saves.includes(ability)}
              onClick={() => toggleSave(ability)}
            >
              {t(`compendium.detail.${ABBREVIATIONS[ability]}`)}
            </ToggleChip>
          ))}
        </div>
      </div>
    </Panel>
  );
}

const DETAIL_FIELDS = [
  'skills',
  'vulnerabilities',
  'resistances',
  'immunities',
  'conditionImmunities',
  'senses',
  'languages',
  'gear',
] as const;

export function DetailsPanel({ draft }: { draft: MonsterDraft }) {
  const { t } = useT();
  const update = useMonsterBuilderStore((state) => state.update);
  return (
    <Panel title={t('monsterBuilder.details.title')}>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        {DETAIL_FIELDS.map((field) => (
          <TextField
            key={field}
            label={t(`compendium.detail.${field}`)}
            value={draft[field] ?? ''}
            placeholder={t(`monsterBuilder.details.placeholders.${field}`)}
            onChange={(value) => update({ [field]: value.slice(0, 300) })}
          />
        ))}
      </div>
    </Panel>
  );
}

const SECTION_TITLES: Record<SectionKind, string> = {
  traits: 'monsterBuilder.sections.traits',
  actions: 'compendium.detail.actions',
  bonusActions: 'compendium.detail.bonusActions',
  reactions: 'compendium.detail.reactions',
  legendaryActions: 'compendium.detail.legendaryActions',
  mythicActions: 'compendium.detail.mythicActions',
};

export function SectionsPanel({
  draft,
  kind,
}: {
  draft: MonsterDraft;
  kind: SectionKind;
}) {
  const { t, locale } = useT();
  const store = useMonsterBuilderStore();
  const [attacking, setAttacking] = useState(false);
  const list = draft.sections[kind] ?? [];
  const label = (name: string) => name.trim() || t('monsterBuilder.sections.untitled');
  return (
    <Panel title={t(SECTION_TITLES[kind])}>
      {kind === 'legendaryActions' && (
        <NumberField
          label={t('monsterBuilder.sections.legendaryUses')}
          value={draft.legendaryUses}
          min={1}
          max={10}
          onChange={(legendaryUses) => store.update({ legendaryUses })}
        />
      )}
      {list.length === 0 && (
        <p className="text-sm text-ink-300">{t('monsterBuilder.sections.empty')}</p>
      )}
      <ol className="flex flex-col gap-4">
        {list.map((section, index) => (
          <li
            key={section.id}
            className="flex flex-col gap-2 border-t border-ink-700 pt-3 first:border-0 first:pt-0"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField
                  label={t('monsterBuilder.sections.name')}
                  value={section.name}
                  onChange={(name) =>
                    store.updateSection(kind, section.id, { name: name.slice(0, 300) })
                  }
                />
              </div>
              <IconButton
                label={t('monsterBuilder.sections.up', { name: label(section.name) })}
                variant="ghost"
                size="sm"
                disabled={index === 0}
                onClick={() => store.moveSection(kind, section.id, -1)}
              >
                <ArrowUp size={16} aria-hidden="true" />
              </IconButton>
              <IconButton
                label={t('monsterBuilder.sections.down', { name: label(section.name) })}
                variant="ghost"
                size="sm"
                disabled={index === list.length - 1}
                onClick={() => store.moveSection(kind, section.id, 1)}
              >
                <ArrowDown size={16} aria-hidden="true" />
              </IconButton>
              <IconButton
                variant="remove"
                label={t('monsterBuilder.sections.remove', { name: label(section.name) })}
                size="sm"
                onClick={() => store.removeSection(kind, section.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </div>
            <TextArea
              label={t('monsterBuilder.sections.text')}
              value={section.text}
              rows={3}
              onChange={(text) =>
                store.updateSection(kind, section.id, { text: text.slice(0, 4000) })
              }
            />
            {section.text.includes('{@') && (
              <div className="rounded-lg border border-ink-700 p-3 text-sm text-ink-200">
                <p className="mb-1 text-xs text-ink-400">
                  {t('monsterBuilder.sections.markup')}
                </p>
                <StaticReading.Provider value>
                  {section.text.split(/\n{2,}/).map((paragraph, index) => (
                    <p key={index}>{parseMarkup(paragraph, locale)}</p>
                  ))}
                </StaticReading.Provider>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={list.length >= 30}
          onClick={() => store.addSection(kind)}
        >
          <Plus size={16} aria-hidden="true" />
          {t('monsterBuilder.sections.add')}
        </Button>
        {kind === 'actions' && (
          <Button
            size="sm"
            disabled={list.length >= 30}
            onClick={() => setAttacking(true)}
          >
            <Swords size={16} aria-hidden="true" />
            {t('monsterBuilder.attack.open')}
          </Button>
        )}
      </div>
      {attacking && (
        <AttackDialog
          draft={draft}
          onClose={() => setAttacking(false)}
          onAdd={(name, text) => {
            store.addSection('actions', { name, text });
            setAttacking(false);
          }}
        />
      )}
    </Panel>
  );
}

export function CrPanel({ draft }: { draft: MonsterDraft }) {
  const { t } = useT();
  const setCalc = useMonsterBuilderStore((state) => state.setCalc);
  const update = useMonsterBuilderStore((state) => state.update);
  const { calc } = draft;
  const result = calculateCr({
    ...calc,
    expected: draft.cr,
    hp: hitPoints(draft).average,
    ac: draft.ac,
    saves: draft.saves.length,
  });
  const expected = crRow(draft.cr);
  return (
    <Panel title={t('monsterBuilder.cr.title')}>
      <p className="text-sm text-ink-300">{t('monsterBuilder.cr.method')}</p>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <NumberField
          label={t('monsterBuilder.cr.dpr')}
          value={calc.dpr}
          min={0}
          max={1000}
          hint={t('monsterBuilder.cr.dprHint')}
          onChange={(dpr) => setCalc({ dpr })}
        />
        <SelectField
          label={t('monsterBuilder.cr.offense')}
          value={calc.useSave ? 'save' : 'attack'}
          onChange={(value) => setCalc({ useSave: value === 'save' })}
        >
          <option value="attack">{t('monsterBuilder.cr.attack')}</option>
          <option value="save">{t('monsterBuilder.cr.saveDc')}</option>
        </SelectField>
        {calc.useSave ? (
          <NumberField
            label={t('monsterBuilder.cr.saveDc')}
            value={calc.saveDc}
            min={0}
            max={40}
            onChange={(saveDc) => setCalc({ saveDc })}
          />
        ) : (
          <NumberField
            label={t('monsterBuilder.cr.attack')}
            value={calc.attack}
            min={-5}
            max={30}
            onChange={(attack) => setCalc({ attack })}
          />
        )}
        <SelectField
          label={t('monsterBuilder.cr.defense')}
          value={calc.defense}
          onChange={(defense) => setCalc({ defense: defense as Defense })}
        >
          {DEFENSES.map((defense) => (
            <option key={defense} value={defense}>
              {t(`monsterBuilder.cr.defenses.${defense}`)}
            </option>
          ))}
        </SelectField>
        <NumberField
          label={t('monsterBuilder.cr.legendaryResistance')}
          value={calc.legendaryResistance}
          min={0}
          max={10}
          onChange={(legendaryResistance) => setCalc({ legendaryResistance })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <ToggleChip
          active={calc.flying}
          onClick={() => setCalc({ flying: !calc.flying })}
        >
          {t('monsterBuilder.cr.flying')}
        </ToggleChip>
        <ToggleChip
          active={calc.magicResistance}
          onClick={() => setCalc({ magicResistance: !calc.magicResistance })}
        >
          {t('monsterBuilder.cr.magicResistance')}
        </ToggleChip>
      </div>
      <dl className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <div className="rounded-lg border border-ink-700 bg-ink-950 p-3">
          <dt className="text-xs uppercase tracking-wide text-ink-400">
            {t('monsterBuilder.cr.defensive')}
          </dt>
          <dd className="text-2xl font-bold text-ink-50">{result.defensive.cr}</dd>
          <dd className="text-xs text-ink-300">
            {t('monsterBuilder.cr.defensiveDetail', {
              hp: result.effectiveHp,
              ac: result.effectiveAc,
            })}
          </dd>
        </div>
        <div className="rounded-lg border border-ink-700 bg-ink-950 p-3">
          <dt className="text-xs uppercase tracking-wide text-ink-400">
            {t('monsterBuilder.cr.offensive')}
          </dt>
          <dd className="text-2xl font-bold text-ink-50">{result.offensive.cr}</dd>
        </div>
        <div className="rounded-lg border border-arcane-500/60 bg-ink-950 p-3">
          <dt className="text-xs uppercase tracking-wide text-ink-400">
            {t('monsterBuilder.cr.final')}
          </dt>
          <dd className="text-2xl font-bold text-ink-50">{result.final.cr}</dd>
        </div>
      </dl>
      {result.final.cr !== draft.cr && (
        <Button
          className="self-start"
          variant="primary"
          onClick={() => update({ cr: result.final.cr })}
        >
          {t('monsterBuilder.cr.apply', { cr: result.final.cr })}
        </Button>
      )}
      <p className="text-sm text-ink-300">
        {t('monsterBuilder.cr.expected', {
          cr: expected.cr,
          ac: expected.ac,
          hpMin: expected.hp[0],
          hpMax: expected.hp[1],
          attack: signed(expected.attack),
          dprMin: expected.dpr[0],
          dprMax: expected.dpr[1],
          dc: expected.dc,
        })}
      </p>
    </Panel>
  );
}
