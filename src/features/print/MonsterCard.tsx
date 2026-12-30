import { sourceLabel } from '@/features/compendium/sourceLabel';
import { type CSSProperties, type Ref, useCallback, useMemo } from 'react';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import type { MonsterEntry } from '@/data/compendium/types';
import {
  initiativeText,
  monsterAlignment,
  monsterKind,
} from '@/features/compendium/creatureMeta';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { localizeFormula } from '@/features/compendium/formula';
import { parseMarkup } from '@/features/compendium/markup';
import { useT } from '@/i18n/useT';
import { type MonsterBlock, monsterBlocks } from './monsterCards';
import type { CardPart } from './spellCards';
import { useCardParts } from './useCardParts';

function modifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function Block({ block }: { block: MonsterBlock }) {
  const { t, locale } = useT();
  if (block.kind === 'property')
    return (
      <p>
        <strong>{t(`compendium.detail.${block.label}`)}</strong>{' '}
        {parseMarkup(localizeCompendiumValue(block.value, locale, block.field)!, locale)}
      </p>
    );
  if (block.kind === 'heading')
    return <h3 className="hb-card-heading">{t(`compendium.detail.${block.title}`)}</h3>;
  if (block.kind === 'section')
    return (
      <p>
        {block.name && (
          <span className="hb-card-higher">{parseMarkup(block.name, locale)}.</span>
        )}{' '}
        {parseMarkup(block.text, locale)}
      </p>
    );
  if (typeof block.entry === 'string') return <p>{parseMarkup(block.entry, locale)}</p>;
  return (
    <div>
      <EntryRenderer entries={[block.entry]} />
    </div>
  );
}

function Card({
  monster,
  blocks,
  part,
  index,
  bodyRef,
}: {
  monster: MonsterEntry;
  blocks: MonsterBlock[];
  part: CardPart;
  index: number;
  bodyRef?: Ref<HTMLDivElement>;
}) {
  const { t, locale } = useT();
  const value = (text: string, field: string) =>
    localizeCompendiumValue(text, locale, field)!;
  const { size, type } = monsterKind(monster, locale);
  const kind = [size, type].filter(Boolean).join(' ');
  const alignment = monsterAlignment(monster, t, locale);
  const stats = [
    [t('compendium.detail.ac'), monster.ac],
    [t('compendium.detail.initiative'), initiativeText(monster.initiative, locale)],
    [t('compendium.detail.hp'), localizeFormula(monster.hp, locale)],
    [t('compendium.detail.speed'), value(monster.speed, 'speed')],
    [t('compendium.detail.cr'), value(monster.crDisplay || monster.cr, 'crDisplay')],
  ].filter(([, text]) => text);
  const abilities = [
    [t('compendium.detail.abbrStr'), monster.str],
    [t('compendium.detail.abbrDex'), monster.dex],
    [t('compendium.detail.abbrCon'), monster.con],
    [t('compendium.detail.abbrInt'), monster.int],
    [t('compendium.detail.abbrWis'), monster.wis],
    [t('compendium.detail.abbrCha'), monster.cha],
  ] as const;
  return (
    <article className="hb-card hb-monster-card" aria-label={monster.name}>
      <h2 className="hb-card-title">
        {index === 0 ? monster.name : t('monsterCards.continued', { name: monster.name })}
      </h2>
      {index === 0 && (
        <>
          <p className="hb-card-subtitle">
            {[kind, alignment].filter(Boolean).join(', ')}
          </p>
          <dl className="hb-card-stats hb-card-monster-stats">
            {stats.map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{parseMarkup(text!, locale)}</dd>
              </div>
            ))}
          </dl>
          <dl className="hb-card-abilities">
            {abilities.map(([label, score]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {score} ({modifier(score)})
                </dd>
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
        {blocks.slice(part.from, part.to).map((block, blockIndex) => (
          <Block key={part.from + blockIndex} block={block} />
        ))}
      </div>
      <footer className="hb-card-footer">
        <span>{type}</span>
        <span>{sourceLabel(monster.source, t)}</span>
      </footer>
    </article>
  );
}

export function MonsterCardSet({ monster }: { monster: MonsterEntry }) {
  const blocks = useMemo(() => monsterBlocks(monster), [monster]);
  const keep = useCallback(
    (index: number) => blocks[index]!.kind === 'heading',
    [blocks],
  );
  const { parts, active, body } = useCardParts(blocks.length, keep);
  return parts.map((part, index) => (
    <Card
      key={index}
      monster={monster}
      blocks={blocks}
      part={part}
      index={index}
      {...(index === active ? { bodyRef: body } : {})}
    />
  ));
}
