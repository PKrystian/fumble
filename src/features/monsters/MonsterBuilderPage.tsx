import {
  BookOpen,
  FilePlus2,
  Printer,
  MonitorUp,
  Save,
  Swords,
  Wand2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type HomebrewImportedEntry, useHomebrewStore } from '@/features/homebrew/store';
import { PrintStatblock } from '@/features/print/PrintStatblock';
import '@/features/print/homebrewery.css';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { StaticReading } from '@/features/ui/staticReading';
import { buttonClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import {
  AbilitiesPanel,
  BasicsPanel,
  CrPanel,
  DetailsPanel,
  SectionsPanel,
} from './BuilderPanels';
import { useEntryLabels } from './labels';
import { SECTION_KINDS, toMonsterEntry } from './model';
import { StartFromPanel } from './StartFromPanel';
import { useMonsterBuilderStore } from './store';
import { ShareButton } from '@/features/share/ShareButton';
import { MonsterVttDialog } from '@/features/vtt/VttExportDialog';

type Message = { text: string; tone: 'success' | 'error' };

export function MonsterBuilderPage() {
  const { t, locale } = useT();
  useSeo(t('monsterBuilder.title'), t('monsterBuilder.seoDescription'));
  const [params] = useSearchParams();
  const draft = useMonsterBuilderStore((state) => state.draft);
  const labels = useEntryLabels();
  const preview = useMemo(
    () => toMonsterEntry(draft, 'preview', labels),
    [draft, labels],
  );
  const entries = useHomebrewStore((state) => state.entries);
  const saved = entries.find(
    (entry): entry is HomebrewImportedEntry =>
      entry.id === draft.homebrewId && entry.kind === 'imported',
  );
  const [starting, setStarting] = useState(params.has('from'));
  const [message, setMessage] = useState<Message | null>(null);
  const [vttOpen, setVttOpen] = useState(false);

  const startNew = async () => {
    if (
      draft.name.trim() &&
      !(await confirmDialog(t('monsterBuilder.newConfirm'), {
        tone: 'danger',
        confirmLabel: t('monsterBuilder.newMonster'),
        initialFocus: 'cancel',
      }))
    )
      return;
    useMonsterBuilderStore.getState().reset();
    setMessage(null);
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      setMessage({ text: t('monsterBuilder.nameRequired'), tone: 'error' });
      return;
    }
    const homebrew = useHomebrewStore.getState();
    if (saved) {
      const data = toMonsterEntry(draft, saved.data.id, labels);
      const ok = homebrew.updateImported(saved.id, {
        name,
        data: data as unknown as HomebrewImportedEntry['data'],
        baseLocale: locale,
      });
      setMessage(
        ok
          ? { text: t('monsterBuilder.updated', { name }), tone: 'success' }
          : { text: t('monsterBuilder.saveFailed'), tone: 'error' },
      );
      return;
    }
    const dataId = `monster-${crypto.randomUUID()}`;
    const data = toMonsterEntry(draft, dataId, labels);
    const count = homebrew.addImported(
      [{ category: 'bestiary', data: data as unknown as HomebrewImportedEntry['data'] }],
      locale,
    );
    const entry = useHomebrewStore
      .getState()
      .entries.find((item) => item.kind === 'imported' && item.data.id === dataId);
    if (!count || !entry) {
      setMessage({ text: t('monsterBuilder.saveFailed'), tone: 'error' });
      return;
    }
    useMonsterBuilderStore.getState().update({ homebrewId: entry.id });
    setMessage({ text: t('monsterBuilder.saved', { name }), tone: 'success' });
  };

  return (
    <div className="page-shell">
      <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('monsterBuilder.title')}</h1>
          <p className="page-description">{t('monsterBuilder.description')}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button
            className="w-full sm:w-auto"
            onClick={() => setStarting((value) => !value)}
          >
            <Wand2 size={16} aria-hidden="true" /> {t('monsterBuilder.start.title')}
          </Button>
          <Button className="w-full sm:w-auto" onClick={() => void startNew()}>
            <FilePlus2 size={16} aria-hidden="true" /> {t('monsterBuilder.newMonster')}
          </Button>
          <Button
            className="order-first w-full sm:order-none sm:w-auto"
            variant="primary"
            onClick={save}
          >
            <Save size={16} aria-hidden="true" />
            {saved ? t('monsterBuilder.saveChanges') : t('monsterBuilder.save')}
          </Button>
          <Button className="w-full sm:w-auto" onClick={() => setVttOpen(true)}>
            <MonitorUp size={16} aria-hidden="true" /> {t('vtt.action')}
          </Button>
          <ShareButton
            className="w-full sm:w-auto"
            entry={{ kind: 'monster', data: draft }}
          />
        </div>
      </header>
      {vttOpen && <MonsterVttDialog draft={draft} onClose={() => setVttOpen(false)} />}

      {message && (
        <div
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`notice ${message.tone === 'error' ? 'notice-error' : 'notice-success'} mb-6`}
        >
          {message.text}
        </div>
      )}

      {saved && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Link
            to={`/compendium/bestiary/${saved.id}`}
            className={buttonClass({ size: 'sm' })}
          >
            <BookOpen size={16} aria-hidden="true" /> {t('monsterBuilder.openCompendium')}
          </Link>
          <Link
            to={{ pathname: '/dm/encounter', search: `monster=${saved.id}` }}
            className={buttonClass({ size: 'sm' })}
          >
            <Swords size={16} aria-hidden="true" /> {t('monsterBuilder.encounter')}
          </Link>
          <Link
            to={`/print/bestiary/${saved.id}`}
            className={buttonClass({ size: 'sm' })}
          >
            <Printer size={16} aria-hidden="true" /> {t('monsterBuilder.print')}
          </Link>
        </div>
      )}

      {starting && (
        <div className="mb-6">
          <StartFromPanel
            onLoaded={(name) => {
              setMessage({
                text: t('monsterBuilder.start.loaded', { name }),
                tone: 'success',
              });
              setStarting(false);
            }}
          />
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          <BasicsPanel draft={draft} />
          <AbilitiesPanel draft={draft} />
          <DetailsPanel draft={draft} />
          {SECTION_KINDS.map((kind) => (
            <SectionsPanel key={kind} draft={draft} kind={kind} />
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-4">
          <CrPanel draft={draft} />
          <section aria-label={t('monsterBuilder.preview')} className="hb">
            <StaticReading.Provider value>
              <div className="hb-sheet hb-preview" data-columns="1">
                <PrintStatblock monster={preview} />
              </div>
            </StaticReading.Provider>
          </section>
        </div>
      </div>
    </div>
  );
}
