import { Download } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { Button, Select } from '@/features/ui/primitives';
import { useCharacterList } from '@/features/character/store';
import { panelClass } from '@/features/ui/styles';
import { decodeShare } from './codec';
import { readShared, type ShareEntry, shareName, shareSummary } from './entries';
import { importShared } from './importShared';

type State =
  { status: 'loading' } | { status: 'invalid' } | { status: 'ready'; entry: ShareEntry };

export function SharePage() {
  const { t, locale } = useT();
  useSeo(t('share.title'), t('share.description'), false);
  const characters = useCharacterList();
  const pickerId = useId();
  const [characterId, setCharacterId] = useState('');
  const target =
    characters.find((character) => character.id === characterId) ??
    [...characters].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void decodeShare(hash).then((payload) => {
      if (!active) return;
      const entry = payload && readShared(payload);
      setState(entry ? { status: 'ready', entry } : { status: 'invalid' });
    });
    return () => {
      active = false;
    };
  }, [hash]);

  const add = (entry: ShareEntry) => {
    const result = importShared(entry, target?.id);
    if (result.ok) navigate(result.path);
    else setError(t(`share.errors.${result.reason}`));
  };

  return (
    <div className="page-shell">
      <header className="mb-6 sm:mb-8">
        <h1 className="page-title">{t('share.title')}</h1>
        <p className="page-description">{t('share.description')}</p>
      </header>
      {state.status === 'loading' && (
        <p role="status" className="text-sm text-ink-300">
          {t('share.loading')}
        </p>
      )}
      {state.status === 'invalid' && (
        <div role="alert" className="notice notice-error flex flex-col gap-2">
          <p>{t('share.invalid')}</p>
          <Link to="/" className="underline">
            {t('share.home')}
          </Link>
        </div>
      )}
      {state.status === 'ready' && (
        <section
          className={panelClass('flex flex-col gap-3 p-4')}
          aria-labelledby="share-name"
        >
          <p className="text-sm font-semibold uppercase text-ink-300">
            {t(`share.kinds.${state.entry.kind}`)}
          </p>
          <h2 id="share-name" className="text-2xl font-bold text-ink-50">
            {shareName(state.entry) || t('share.untitled')}
          </h2>
          <p className="text-sm text-ink-200">{shareSummary(state.entry, t, locale)}</p>
          {state.entry.kind === 'loot' &&
            (target ? (
              <div className="flex max-w-xs flex-col gap-1 text-sm">
                <label htmlFor={pickerId} className="field-label">
                  {t('share.lootCharacter')}
                </label>
                <Select
                  id={pickerId}
                  value={target.id}
                  onChange={(event) => setCharacterId(event.target.value)}
                >
                  {characters.map((character) => (
                    <option key={character.id} value={character.id}>
                      {character.name.trim() || t('character.unnamed')}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <p className="notice text-sm">
                {t('share.lootNoCharacter')}{' '}
                <Link to="/character/new" className="underline">
                  {t('share.lootCreate')}
                </Link>
              </p>
            ))}
          {state.entry.kind === 'monster' && (
            <p className="notice notice-warning text-sm">{t('share.monsterReplace')}</p>
          )}
          {state.entry.kind === 'campaign' && (
            <p className="notice text-sm">{t('share.campaignActivate')}</p>
          )}
          {state.entry.kind === 'schedule' && (
            <p className="notice text-sm">{t('share.scheduleMerge')}</p>
          )}
          {state.entry.kind === 'encounter' && (
            <p className="notice notice-warning text-sm">{t('share.encounterReplace')}</p>
          )}
          {error && (
            <p role="alert" className="notice notice-error text-sm">
              {error}
            </p>
          )}
          <Button
            className="self-start"
            disabled={state.entry.kind === 'loot' && !target}
            onClick={() => add(state.entry)}
          >
            <Download size={16} aria-hidden="true" />{' '}
            {t(state.entry.kind === 'loot' ? 'share.addLoot' : 'share.add')}
          </Button>
          <p className="text-xs text-ink-400">{t('share.privacy')}</p>
        </section>
      )}
    </div>
  );
}
