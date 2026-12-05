import { useId, useRef, useState } from 'react';
import { ExternalLink, UserRoundPlus } from 'lucide-react';
import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import {
  DDB_TEXT_LIMIT,
  ddbCharacterId,
  ddbJsonUrl,
  fromDdb,
  readDdbJson,
  type DdbCatalog,
  type DdbWarning,
} from '@/features/character/ddbImport';
import { useCharacterStore } from '@/features/character/store';
import { getCategory } from '@/features/compendium/categories';
import { Button, TextInput } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';

async function loadCatalog(): Promise<DdbCatalog> {
  const load = <T,>(id: string) => getCategory(id)!.load() as Promise<T[]>;
  const [classes, species, backgrounds, feats, items, spells] = await Promise.all([
    load<ClassEntry>('classes'),
    load<SpeciesEntry>('species'),
    load<BackgroundEntry>('backgrounds'),
    load<FeatEntry>('feats'),
    load<ItemEntry>('items'),
    load<SpellEntry>('spells'),
  ]);
  return { classes, species, backgrounds, feats, items, spells };
}

type Result =
  | { kind: 'done'; id: string; name: string; warnings: DdbWarning[] }
  | { kind: 'error'; key: 'invalid' | 'tooLarge' | 'failed' };

export function DdbImportPanel() {
  const { t } = useT();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const characterId = ddbCharacterId(url);

  const run = async (raw: string) => {
    setResult(null);
    if (raw.length > DDB_TEXT_LIMIT) {
      setResult({ kind: 'error', key: 'tooLarge' });
      return;
    }
    const data = readDdbJson(raw);
    if (!data) {
      setResult({ kind: 'error', key: 'invalid' });
      return;
    }
    setBusy(true);
    try {
      const { character, warnings } = fromDdb(data, await loadCatalog(), {
        personality: t('data.ddb.notes.personality'),
        ideals: t('data.ddb.notes.ideals'),
        bonds: t('data.ddb.notes.bonds'),
        flaws: t('data.ddb.notes.flaws'),
        backstory: t('data.ddb.notes.backstory'),
        allies: t('data.ddb.notes.allies'),
        other: t('data.ddb.notes.other'),
        feat: t('data.ddb.featSource'),
      });
      useCharacterStore.getState().saveCharacter(character);
      setResult({
        kind: 'done',
        id: character.id,
        name: character.name || t('character.unnamed'),
        warnings,
      });
      setText('');
    } catch {
      setResult({ kind: 'error', key: 'failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={panelClass('mt-6 flex flex-col gap-3 p-5')} aria-labelledby={id}>
      <UserRoundPlus size={24} className="text-arcane-300" aria-hidden="true" />
      <h2 id={id} className="section-title">
        {t('data.ddb.title')}
      </h2>
      <p className="text-sm leading-6 text-ink-300">{t('data.ddb.body')}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-200">
        <li>{t('data.ddb.stepPublic')}</li>
        <li>{t('data.ddb.stepLink')}</li>
        <li>{t('data.ddb.stepCopy')}</li>
      </ol>
      <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-xl">
        <span className="field-label">{t('data.ddb.url')}</span>
        <TextInput
          value={url}
          placeholder="https://www.dndbeyond.com/characters/12345678"
          onChange={(event) => setUrl(event.target.value)}
        />
      </label>
      {url.trim() &&
        (characterId ? (
          <a
            href={ddbJsonUrl(characterId)}
            target="_blank"
            rel="noreferrer noopener"
            className="back-link inline-flex items-center gap-1 self-start text-sm"
          >
            {t('data.ddb.openJson')}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : (
          <p className="text-sm text-ink-300">{t('data.ddb.badUrl')}</p>
        ))}
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <label className="field-label" htmlFor={id + '-json'}>
          {t('data.ddb.json')}
        </label>
        <textarea
          id={id + '-json'}
          rows={5}
          value={text}
          spellCheck={false}
          className={inputClass('resize-y font-mono text-xs')}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json,.txt"
        hidden
        aria-label={t('data.ddb.file')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void file.text().then(run);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={busy || !text.trim()}
          onClick={() => void run(text)}
        >
          {t('data.ddb.import')}
        </Button>
        <Button disabled={busy} onClick={() => fileRef.current?.click()}>
          {t('data.ddb.file')}
        </Button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {busy && <p className="notice">{t('data.ddb.busy')}</p>}
        {result?.kind === 'error' && (
          <p role="alert" className="notice notice-error">
            {t(`data.ddb.errors.${result.key}`)}
          </p>
        )}
        {result?.kind === 'done' && (
          <div className="notice notice-success flex flex-col gap-2">
            <p>
              {t('data.ddb.done', { name: result.name })}{' '}
              <Link to={`/character/${result.id}`} className="underline">
                {t('data.ddb.open')}
              </Link>
            </p>
            {result.warnings.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {result.warnings.map((warning) => (
                  <li key={warning}>{t(`data.ddb.warnings.${warning}`)}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
