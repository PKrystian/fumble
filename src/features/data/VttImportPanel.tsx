import { useId, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { DDB_TEXT_LIMIT, type DdbWarning } from '@/features/character/ddbImport';
import { useCharacterStore } from '@/features/character/store';
import {
  fromVtt,
  missingNames,
  readVttJson,
  type VttFormat,
} from '@/features/character/vttImport';
import { Button } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { SUPPORTED_LOCALES } from '@/i18n/locales';
import { useT } from '@/i18n/useT';
import { loadCatalog } from './importCatalog';

type Result =
  | { kind: 'done'; id: string; name: string; format: VttFormat; warnings: DdbWarning[] }
  | { kind: 'error'; key: 'invalid' | 'tooLarge' | 'failed' };

export function VttImportPanel() {
  const { t, locale } = useT();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const run = async (raw: string) => {
    setResult(null);
    if (raw.length > DDB_TEXT_LIMIT) {
      setResult({ kind: 'error', key: 'tooLarge' });
      return;
    }
    const data = readVttJson(raw);
    if (!data) {
      setResult({ kind: 'error', key: 'invalid' });
      return;
    }
    setBusy(true);
    try {
      let contentLocale = locale;
      let catalog = await loadCatalog(locale);
      const missing = missingNames(data, catalog);
      if (missing > 0) {
        const other = SUPPORTED_LOCALES.find(({ code }) => code !== locale)!.code;
        const otherCatalog = await loadCatalog(other).catch(() => null);
        if (otherCatalog && missingNames(data, otherCatalog) < missing) {
          contentLocale = other;
          catalog = otherCatalog;
        }
      }
      const { character, warnings } = fromVtt(
        data,
        catalog,
        t('data.ddb.featSource'),
        contentLocale === 'en' ? catalog : await loadCatalog('en'),
      );
      useCharacterStore.getState().saveCharacter({ ...character, contentLocale });
      setResult({
        kind: 'done',
        id: character.id,
        name: character.name || t('character.unnamed'),
        format: data.format,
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
      <FileUp size={24} className="text-arcane-300" aria-hidden="true" />
      <h2 id={id} className="section-title">
        {t('data.vtt.title')}
      </h2>
      <p className="text-sm leading-6 text-ink-300">{t('data.vtt.body')}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-200">
        <li>{t('data.vtt.foundry')}</li>
        <li>{t('data.vtt.roll20')}</li>
      </ul>
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <label className="field-label" htmlFor={id + '-json'}>
          {t('data.vtt.json')}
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
        aria-label={t('data.vtt.file')}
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
          {t('data.vtt.import')}
        </Button>
        <Button disabled={busy} onClick={() => fileRef.current?.click()}>
          {t('data.vtt.file')}
        </Button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {busy && <p className="notice">{t('data.ddb.busy')}</p>}
        {result?.kind === 'error' && (
          <p role="alert" className="notice notice-error">
            {t(`data.vtt.errors.${result.key}`)}
          </p>
        )}
        {result?.kind === 'done' && (
          <div className="notice notice-success flex flex-col gap-2">
            <p>
              {t(`data.vtt.done.${result.format}`, { name: result.name })}{' '}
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
