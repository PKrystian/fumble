import { markupToPlainText } from '@/features/compendium/plainText';
import { sourceLabel } from '@/features/compendium/sourceLabel';
import { type CSSProperties, type Ref, useMemo } from 'react';
import type { Entry } from '@/data/compendium/entry';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import type { SpellEntry } from '@/data/compendium/types';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { spellSchoolLabel } from '@/features/compendium/filterValues';
import { parseMarkup } from '@/features/compendium/markup';
import type { Locale } from '@/i18n/locales';
import { useT } from '@/i18n/useT';
import { type CardBlock, type CardPart, joinTables, spellBlocks } from './spellCards';
import { useCardParts } from './useCardParts';

function Block({ block, locale }: { block: CardBlock; locale: Locale }) {
  const { entry, table } = block;
  if (typeof entry === 'string') return <p>{parseMarkup(entry, locale)}</p>;
  const [first, ...rest] = entry.entries ?? [];
  if (entry.type === 'entries' && entry.name && typeof first === 'string')
    return (
      <div>
        <p>
          <span className="hb-card-higher">{parseMarkup(entry.name, locale)}.</span>{' '}
          {parseMarkup(first, locale)}
        </p>
        {rest.length > 0 && <EntryRenderer entries={rest as Entry[]} />}
      </div>
    );
  return (
    <div {...(table ? { 'data-card-table': '' } : {})}>
      <EntryRenderer entries={[entry]} />
    </div>
  );
}

function Card({
  spell,
  blocks,
  part,
  index,
  bodyRef,
}: {
  spell: SpellEntry;
  blocks: CardBlock[];
  part: CardPart;
  index: number;
  bodyRef?: Ref<HTMLDivElement>;
}) {
  const { t, locale } = useT();
  const school = spellSchoolLabel(spell.school, locale);
  const level =
    spell.level === 0
      ? t('compendium.detail.cantrip', { school })
      : t('compendium.detail.levelSchool', { level: spell.level, school });
  const value = (text: string, field: string) =>
    markupToPlainText(localizeCompendiumValue(text, locale, field) ?? text, locale);
  const stats = [
    [t('compendium.detail.castingTime'), value(spell.castingTime, 'castingTime')],
    [t('compendium.detail.range'), value(spell.range, 'range')],
    [t('compendium.detail.components'), spell.components],
    [t('compendium.detail.duration'), value(spell.duration, 'duration')],
  ];
  return (
    <article className="hb-card" aria-label={spell.name}>
      <h2 className="hb-card-title">
        {index === 0 ? spell.name : t('spellCards.continued', { name: spell.name })}
      </h2>
      {index === 0 && (
        <>
          <p className="hb-card-subtitle">
            {level}
            {spell.ritual && t('compendium.detail.ritualSuffix')}
          </p>
          <dl className="hb-card-stats">
            {stats.map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <div
        ref={bodyRef}
        className="hb-card-body"
        style={{ '--hb-card-font': `${part.size}mm` } as CSSProperties}
      >
        {joinTables(blocks.slice(part.from, part.to)).map((block, blockIndex) => (
          <Block key={part.from + blockIndex} block={block} locale={locale} />
        ))}
      </div>
      <footer className="hb-card-footer">
        <span>{spell.classes?.join(', ')}</span>
        <span>{sourceLabel(spell.source, t)}</span>
      </footer>
    </article>
  );
}

export function SpellCardSet({ spell }: { spell: SpellEntry }) {
  const blocks = useMemo(() => spellBlocks(spell), [spell]);
  const { parts, active, body } = useCardParts(blocks.length);

  return parts.map((part, index) => (
    <Card
      key={index}
      spell={spell}
      blocks={blocks}
      part={part}
      index={index}
      {...(index === active ? { bodyRef: body } : {})}
    />
  ));
}
