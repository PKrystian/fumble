import { markupToPlainText } from '@/features/compendium/plainText';
import { ChevronDown, Undo2, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import type { SpellEntry } from '@/data/compendium/types';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import { EntryLanguage, ownTextLanguage } from '@/features/compendium/entryLanguage';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { useSpellIndex } from './compendiumSync';
import {
  setSpellSlot,
  slotPools,
  type Character,
  type KnownSpell,
  type Resource,
  type SlotPool,
} from './model';
import { isClassFreeCast } from './classResources';
import { castsAtWill } from './optionGains';
import type { SectionProps } from './sections';

const FEAT_WITH_SPELLS =
  /^feat-(magic-initiate|fey-touched|shadow-touched|aberrant-dragonmark)/;

type CastOption =
  | { id: string; kind: 'free'; resource: Resource }
  | { id: string; kind: 'slot'; pool: SlotPool }
  | { id: string; kind: 'ritual' }
  | { id: string; kind: 'atWill' };

function freeUse(character: Character, spell: KnownSpell): Resource | undefined {
  return character.resources.find(
    (resource) =>
      resource.used < resource.max &&
      (isClassFreeCast(resource, spell) ||
        resource.key === `species-spell-${spell.spellId}` ||
        (spell.extra && resource.key === `feat-spell-${spell.spellId}`) ||
        (spell.extra &&
          resource.name === spell.source &&
          FEAT_WITH_SPELLS.test(resource.key ?? ''))),
  );
}

function castOptions(
  character: Character,
  spell: KnownSpell,
  ritual: boolean,
): CastOption[] {
  const resource = freeUse(character, spell);
  return [
    ...(spell.extra && castsAtWill(character, spell)
      ? [{ id: 'at-will', kind: 'atWill' as const }]
      : []),
    ...(resource ? [{ id: 'free', kind: 'free' as const, resource }] : []),
    ...slotPools(character)
      .filter((pool) => pool.level >= spell.level && pool.used < pool.max)
      .sort((a, b) => a.level - b.level || Number(b.pact) - Number(a.pact))
      .map((pool) => ({
        id: `${pool.kind}-${pool.level}`,
        kind: 'slot' as const,
        pool,
      })),
    ...(ritual ? [{ id: 'ritual', kind: 'ritual' as const }] : []),
  ];
}

function spend(character: Character, option: CastOption): Partial<Character> {
  if (option.kind === 'ritual' || option.kind === 'atWill') return {};
  if (option.kind === 'free')
    return {
      resources: character.resources.map((resource) =>
        resource === option.resource
          ? { ...resource, used: resource.used + 1 }
          : resource,
      ),
    };
  const { pool } = option;
  const used = pool.used + 1;
  return {
    spellSlots: setSpellSlot(
      character.spellSlots,
      pool.level,
      pool.kind === 'long' ? { usedLongRest: used } : { usedShortRest: used },
    ),
  };
}

const castState = ({ spellSlots, resources, concentration }: Partial<Character>) =>
  JSON.stringify([spellSlots, resources, concentration ?? '']);

export function CastButton({
  spell,
  ritual = false,
  character,
  update,
}: SectionProps & { spell: KnownSpell; ritual?: boolean | undefined }) {
  const { t } = useT();
  const [done, setDone] = useState<{
    message: string;
    before: Partial<Character>;
    after: string;
  } | null>(null);
  if (spell.level < 1) return null;
  const options = castOptions(character, spell, ritual);
  const name = spell.name;

  const doneMessage = (option: CastOption) => {
    if (option.kind === 'ritual')
      return t('character.sheet.spellsTab.castRitualDone', { name });
    if (option.kind === 'atWill')
      return t('character.sheet.spellsTab.castAtWillDone', { name });
    return option.kind === 'free'
      ? t('character.sheet.spellsTab.castFreeDone', { name })
      : t('character.sheet.spellsTab.castDone', { name, level: option.pool.level });
  };

  const cast = (option: CastOption) => {
    const patch: Partial<Character> = {
      ...spend(character, option),
      ...(spell.concentration ? { concentration: name } : {}),
    };
    const { spellSlots, resources, concentration } = character;
    const ended = concentration?.trim();
    setDone({
      message: [
        doneMessage(option),
        ...(spell.prepared || spell.auto || spell.extra
          ? []
          : [t('character.sheet.spellsTab.castUnprepared')]),
        ...(spell.concentration && ended && ended !== name
          ? [t('character.sheet.spellsTab.castEnded', { name: ended })]
          : []),
      ].join(' '),
      before: { spellSlots, resources, concentration: concentration ?? '' },
      after: castState({ ...character, ...patch }),
    });
    update(patch);
  };

  const label = (option: CastOption) => {
    if (option.kind === 'ritual') return t('character.sheet.spellsTab.castRitual');
    if (option.kind === 'atWill') return t('character.sheet.spellsTab.castAtWill');
    return option.kind === 'free'
      ? t('character.sheet.spellsTab.castFree', {
          left: option.resource.max - option.resource.used,
          max: option.resource.max,
        })
      : t(
          option.pool.pact
            ? 'character.sheet.spellsTab.castPactOption'
            : 'character.sheet.spellsTab.castOption',
          {
            level: option.pool.level,
            left: option.pool.max - option.pool.used,
            max: option.pool.max,
          },
        );
  };
  const content = (
    <>
      <WandSparkles size={14} aria-hidden="true" />
      {t('character.sheet.spellsTab.cast')}
      <span className="sr-only">: {name}</span>
    </>
  );

  return (
    <>
      {options.length > 1 ? (
        <ActionMenu
          label={t('character.sheet.spellsTab.castHow', { name })}
          size="sm"
          items={options.map((option) => ({
            id: option.id,
            label: label(option),
            onSelect: () => cast(option),
          }))}
        >
          {content}
          <ChevronDown size={14} aria-hidden="true" />
        </ActionMenu>
      ) : (
        <Button
          size="sm"
          disabled={!options[0]}
          title={
            options[0]
              ? label(options[0])
              : t('character.sheet.spellsTab.castNone', { name })
          }
          onClick={() => cast(options[0]!)}
        >
          {content}
        </Button>
      )}
      <div role="status" className="order-last basis-full empty:hidden">
        {done && done.after === castState(character) && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-200">
            <span className="min-w-0 [overflow-wrap:anywhere]">{done.message}</span>
            <Button
              size="sm"
              onClick={() => {
                update(done.before);
                setDone(null);
              }}
            >
              <Undo2 size={16} aria-hidden="true" />
              {t('character.sheet.rows.undo')}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function SpellFacts({ spell }: { spell: SpellEntry }) {
  const { t, locale } = useT();
  const facts = [
    ['castingTime', spell.castingTime, 'castingTime'],
    ['range', spell.range, 'range'],
    ['components', spell.components, 'components'],
    ['duration', spell.duration, 'duration'],
  ] as const;
  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm grid-cols-1 sm:grid-cols-2">
      {facts.map(([key, value, field]) => (
        <div key={key} className="min-w-0">
          <dt className="field-label">{t(`compendium.detail.${key}`)}</dt>
          <dd className="text-ink-200 [overflow-wrap:anywhere]">
            {markupToPlainText(
              localizeCompendiumValue(value, locale, field) ?? value,
              locale,
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SpellDescription({ spellId }: { spellId: string }) {
  const { t } = useT();
  const { index, ready } = useSpellIndex();
  const entry = index.get(spellId);
  if (!entry)
    return (
      <p role="status" className="text-sm text-ink-400">
        {t(ready ? 'character.sheet.spellsTab.noDescription' : 'common.loading')}
      </p>
    );
  return <SpellDetails spell={entry} />;
}

export function SpellDetails({ spell }: { spell: SpellEntry }) {
  return (
    <div className="flex flex-col gap-3">
      <SpellFacts spell={spell} />
      <EntryLanguage.Provider value={ownTextLanguage(spell)}>
        <div className="flex flex-col gap-2 text-sm">
          <EntryRenderer entries={spell.entries} />
          {spell.entriesHigherLevel && (
            <EntryRenderer entries={spell.entriesHigherLevel} />
          )}
        </div>
      </EntryLanguage.Provider>
    </div>
  );
}
