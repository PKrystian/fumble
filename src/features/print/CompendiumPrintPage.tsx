import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { CompendiumEntryBase, MonsterEntry } from '@/data/compendium/types';
import { type CompendiumCategory, getCategory } from '@/features/compendium/categories';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { PrivateArtwork } from '@/features/homebrew/artworkPolicy';
import { FumbleDetail } from '@/features/homebrew/FumbleDetail';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { HomebrewDetail } from '@/features/homebrew/HomebrewDetail';
import { isHomebrew } from '@/features/homebrew/store';
import { NotFoundPage } from '@/features/NotFoundPage';
import { StaticReading } from '@/features/ui/staticReading';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import './homebrewery.css';
import {
  type Columns,
  defaultPaper,
  documentPageCss,
  type Paper,
  paperStyle,
  prepareDocument,
  printMode,
} from './printLayout';
import { PrintStatblock } from './PrintStatblock';
import { PrintToolbar } from './PrintToolbar';

function Content({
  category,
  item,
  statblock,
}: {
  category: CompendiumCategory;
  item: CompendiumEntryBase;
  statblock: boolean;
}) {
  if (statblock) return <PrintStatblock monster={item as MonsterEntry} />;
  if (isFumbleHomebrew(item)) return <FumbleDetail item={item} />;
  if (isHomebrew(item) && item._manual) return <HomebrewDetail item={item} />;
  return category.renderDetail(item);
}

function CompendiumPrint({
  category,
  id,
  subclass,
}: {
  category: CompendiumCategory;
  id: string;
  subclass: string | undefined;
}) {
  const { t, locale } = useT();
  const [retry, setRetry] = useState(0);
  const { status, items } = useCategoryItems(category, true, id, subclass, retry);
  const selected = items.find((item) => item.id === id);
  const [paper, setPaper] = useState<Paper>(defaultPaper(locale));
  const [columns, setColumns] = useState<Columns>(2);
  const sheet = useRef<HTMLDivElement>(null);
  const homebrew = selected ? isHomebrew(selected) : false;
  const fumble = selected ? isFumbleHomebrew(selected) : false;
  const mode = printMode(
    category.id,
    category.id === 'bestiary' &&
      !fumble &&
      !(selected && isHomebrew(selected) && selected._manual),
  );
  const categoryName = t(`compendium.categories.${category.id}`);
  useSeo(selected ? selected.name : categoryName, undefined, false);

  useEffect(() => {
    const root = sheet.current;
    if (!root) return;
    const apply = () => prepareDocument(root, mode === 'document');
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [mode, selected]);

  const backTo = `/compendium/${category.id}/${id}${subclass ? `/${subclass}` : ''}`;
  const missing = status === 'ready' && !selected;
  return (
    <div className="hb-print-root flex flex-col gap-4 p-4 sm:p-6">
      <PrintToolbar
        backTo={backTo}
        paper={paper}
        onPaper={setPaper}
        columns={columns}
        onColumns={setColumns}
        canPrint={Boolean(selected)}
      />
      {!selected && <h1 className="sr-only">{categoryName}</h1>}
      <DataStatusNotice status={status} retry={() => setRetry((value) => value + 1)} />
      {missing && (
        <p role="alert" className="notice notice-error">
          {t('print.missing')}
        </p>
      )}
      {selected && (
        <StaticReading.Provider value>
          <PrivateArtwork.Provider value={homebrew && !fumble}>
            <style>{documentPageCss(paper, categoryName)}</style>
            <div className="hb overflow-x-auto py-2 print:overflow-visible print:p-0">
              <div
                ref={sheet}
                className="hb-sheet"
                data-mode={mode}
                data-columns={columns}
                style={paperStyle(paper)}
              >
                {(mode === 'document' || mode === 'statblock') && (
                  <h1 className={mode === 'document' ? 'hb-title' : 'sr-only'}>
                    {selected.name}
                  </h1>
                )}
                <Content
                  category={category}
                  item={selected}
                  statblock={mode === 'statblock'}
                />
                {selected.lore && selected.lore.length > 0 && (
                  <>
                    <h2>{t('compendium.lore')}</h2>
                    <EntryRenderer entries={selected.lore} headingLevel={3} />
                  </>
                )}
              </div>
            </div>
          </PrivateArtwork.Provider>
        </StaticReading.Provider>
      )}
    </div>
  );
}

export function CompendiumPrintPage() {
  const { category: categoryId = '', id = '', subclass } = useParams();
  const category = getCategory(categoryId);
  if (!category) return <NotFoundPage />;
  return (
    <CompendiumPrint
      key={`${categoryId}/${id}/${subclass ?? ''}`}
      category={category}
      id={id}
      subclass={subclass}
    />
  );
}
