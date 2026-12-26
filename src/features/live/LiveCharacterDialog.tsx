import type { ReactNode } from 'react';
import { conditionSummary } from '@/features/character/conditionSummary';
import {
  abilityScore,
  ABILITY_KEYS,
  abilityModifier,
  activeEffects,
  armorClass,
  effectiveMaxHp,
  formatModifier,
  initiativeBonus,
  MAX_SPELL_LEVEL,
  passiveScore,
  proficiencyBonus,
  savingThrowBonus,
  SKILLS,
  skillBonus,
  castingSources,
  type Character,
} from '@/features/character/model';
import { walkingSpeed } from '@/features/character/situations';
import { useCharacterLabels } from '@/features/character/useCharacterLabels';
import { coinText } from '@/features/treasury/format';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="font-semibold text-ink-100">{title}</h3>
      <div className="mt-2 text-sm text-ink-200">{children}</div>
    </section>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-ink-400">{label}</dt>
          <dd className="font-semibold text-ink-50 tabular-nums [overflow-wrap:anywhere]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function List({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <p className="text-ink-400">{empty}</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function LiveCharacterDialog({
  character,
  onClose,
}: {
  character: Character;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const label = useCharacterLabels()(character);
  const name = character.name.trim() || t('character.unnamed');
  const none = t('live.details.none');
  const casting = castingSources(character);
  const slots = character.spellSlots
    .filter(
      (slot) => slot.level <= MAX_SPELL_LEVEL && slot.longRestMax + slot.shortRestMax > 0,
    )
    .map((slot) =>
      t('live.details.slot', {
        level: slot.level,
        left:
          slot.longRestMax - slot.usedLongRest + slot.shortRestMax - slot.usedShortRest,
        max: slot.longRestMax + slot.shortRestMax,
      }),
    );
  const spells = [...character.spells]
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, locale))
    .map((spell) =>
      [
        spell.name,
        spell.level === 0
          ? t('live.details.cantrip')
          : t('live.details.level', { level: spell.level }),
        spell.prepared && t('live.details.prepared'),
      ]
        .filter(Boolean)
        .join(', '),
    );
  const items = character.inventory.map((item) =>
    [
      item.quantity > 1 ? `${item.quantity} x ${item.name}` : item.name,
      item.equipped && t('live.details.equipped'),
      item.attuned && t('live.details.attuned'),
    ]
      .filter(Boolean)
      .join(', '),
  );

  return (
    <FormDialog
      title={name}
      onClose={onClose}
      actions={
        <Button data-dialog-focus onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <div className="flex items-start gap-4">
        {character.portrait && (
          <img
            src={character.portrait}
            alt={t('live.details.portrait', { name })}
            className="h-24 w-24 shrink-0 rounded-lg border border-ink-700 object-cover"
          />
        )}
        <p className="min-w-0 text-sm text-ink-300">
          {[
            t('character.list.level', { level: character.level }),
            label.className,
            label.species,
            label.background,
          ]
            .filter(Boolean)
            .join(' - ')}
        </p>
      </div>

      <Section title={t('live.details.combat')}>
        <Facts
          rows={[
            [t('live.host.ac'), armorClass(character)],
            [
              t('live.host.hp'),
              `${character.hp.current}/${effectiveMaxHp(character.hp)}${
                character.hp.temp > 0 ? ` +${character.hp.temp}` : ''
              }`,
            ],
            [t('live.details.speed'), walkingSpeed(character)],
            [t('live.details.initiative'), formatModifier(initiativeBonus(character))],
            [t('live.details.proficiency'), formatModifier(proficiencyBonus(character))],
            [
              t('live.details.inspiration'),
              t(character.inspiration ? 'live.details.yes' : 'live.details.no'),
            ],
            [
              t('live.details.deathSaves'),
              t('live.details.deathSavesValue', {
                successes: character.deathSaves.successes,
                failures: character.deathSaves.failures,
              }),
            ],
          ]}
        />
      </Section>

      <Section title={t('live.details.state')}>
        <p>{conditionSummary(character, t) || none}</p>
        {activeEffects(character).length > 0 && (
          <p className="mt-1">
            {t('live.details.effects', {
              list: activeEffects(character)
                .map((effect) => effect.name)
                .join(', '),
            })}
          </p>
        )}
        {character.concentration && (
          <p className="mt-1 text-arcane-300">
            {t('character.sheet.effects.concentrating', {
              name: character.concentration,
            })}
          </p>
        )}
      </Section>

      <Section title={t('live.details.abilities')}>
        <Facts
          rows={ABILITY_KEYS.map((key) => [
            t(`character.sheet.abilities.${key}`),
            t('live.details.abilityValue', {
              score: abilityScore(character, key),
              modifier: formatModifier(abilityModifier(abilityScore(character, key))),
              save: formatModifier(savingThrowBonus(character, key)),
            }),
          ])}
        />
      </Section>

      <Section title={t('live.details.skills')}>
        <List
          empty={none}
          items={SKILLS.map(
            (skill) =>
              `${t(`character.sheet.skillNames.${skill.id}`)} ${formatModifier(
                skillBonus(character, skill),
              )}${
                character.skillExpertise.includes(skill.id)
                  ? `, ${t('live.details.expertise')}`
                  : character.skillProficiencies.includes(skill.id)
                    ? `, ${t('live.details.proficient')}`
                    : ''
              }`,
          )}
        />
        <p className="mt-2 text-ink-300">
          {t('live.details.passives', {
            perception: passiveScore(character, 'perception'),
            insight: passiveScore(character, 'insight'),
            investigation: passiveScore(character, 'investigation'),
          })}
        </p>
      </Section>

      {(casting.length > 0 || spells.length > 0) && (
        <Section title={t('live.details.spells')}>
          {casting.map(({ name: source, dc, attack }) => (
            <p key={source}>
              {[
                casting.length > 1 ? source : '',
                t('live.details.spellStats', { dc, attack: formatModifier(attack) }),
              ]
                .filter(Boolean)
                .join(': ')}
            </p>
          ))}
          {slots.length > 0 && <p className="mt-1 text-ink-300">{slots.join(', ')}</p>}
          <div className="mt-2">
            <List items={spells} empty={none} />
          </div>
        </Section>
      )}

      <Section title={t('live.details.inventory')}>
        <p className="mb-2">{coinText(character.currency, t, locale) || none}</p>
        <List items={items} empty={none} />
      </Section>

      <Section title={t('live.details.features')}>
        <List items={character.features.map((feature) => feature.name)} empty={none} />
      </Section>

      {character.resources.length > 0 && (
        <Section title={t('live.details.resources')}>
          <List
            empty={none}
            items={character.resources.map(
              (resource) =>
                `${resource.name}: ${resource.max - resource.used}/${resource.max}`,
            )}
          />
        </Section>
      )}
    </FormDialog>
  );
}
