import { Download, Wand2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { Button, Select } from '@/features/ui/primitives';
import type { Character } from '@/features/character/model';
import { useCharacterList } from '@/features/character/store';
import { useCharacterLabels } from '@/features/character/useCharacterLabels';
import { panelClass } from '@/features/ui/styles';
import { LoadErrorNotice } from '@/features/generators/DataStatus';
import { type HomebrewImportedEntry, useHomebrewStore } from '@/features/homebrew/store';
import { useEntryLabels } from '@/features/monsters/labels';
import { type MonsterDraft, toMonsterEntry } from '@/features/monsters/model';
import { useMonsterBuilderStore } from '@/features/monsters/store';
import '@/features/print/homebrewery.css';
import { PrintStatblock } from '@/features/print/PrintStatblock';
import { confirmDialog } from '@/features/ui/confirmStore';
import { StaticReading } from '@/features/ui/staticReading';
import { repeatedResponse } from '@/features/safety/model';
import { useSafetyStore } from '@/features/safety/store';
import { decodeShare } from './codec';
import { readShared, type ShareEntry, shareName, shareSummary } from './entries';
import { importShared } from './importShared';

type State =
  { status: 'loading' | 'invalid' | 'failed' } | { status: 'ready'; entry: ShareEntry };

function CharacterSummary({ character }: { character: Character }) {
  const { t } = useT();
  const { species, className } = useCharacterLabels()(character);
  return shareSummary(
    { kind: 'character', data: { ...character, species, className } },
    t,
  );
}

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
  const [attempt, setAttempt] = useState(0);
  const labels = useEntryLabels();

  useEffect(() => {
    let active = true;
    decodeShare(hash).then(
      (payload) => {
        if (!active) return;
        const entry = payload && readShared(payload);
        setState(entry ? { status: 'ready', entry } : { status: 'invalid' });
      },
      () => active && setState({ status: 'failed' }),
    );
    return () => {
      active = false;
    };
  }, [hash, attempt]);

  const add = async (entry: ShareEntry) => {
    const earlier =
      entry.kind === 'safety'
        ? repeatedResponse(useSafetyStore.getState().responses, entry.data)
        : undefined;
    const replace =
      earlier &&
      (await confirmDialog(
        t('share.safetyReplace', {
          name: earlier.name.trim() || t('share.safetyUnnamed'),
        }),
        {
          confirmLabel: t('share.safetyReplaceConfirm'),
          cancelLabel: t('share.safetyKeepBoth'),
        },
      ));
    const result = importShared(entry, target?.id, replace ? earlier.id : undefined);
    if (result.ok) navigate(result.path);
    else setError(t(`share.errors.${result.reason}`));
  };

  const monster =
    state.status === 'ready' && state.entry.kind === 'monster' ? state.entry.data : null;
  const addMonster = (draft: MonsterDraft) => {
    const dataId = `monster-${crypto.randomUUID()}`;
    const data = toMonsterEntry(draft, dataId, labels);
    useHomebrewStore.getState().addImported(
      [
        {
          category: 'bestiary',
          data: data as unknown as HomebrewImportedEntry['data'],
        },
      ],
      locale,
    );
    const saved = useHomebrewStore
      .getState()
      .entries.find((item) => item.kind === 'imported' && item.data.id === dataId);
    if (saved) navigate(`/compendium/bestiary/${saved.id}`);
    else setError(t('monsterBuilder.saveFailed'));
  };
  const edit = async (entry: ShareEntry) => {
    const { name } = useMonsterBuilderStore.getState().draft;
    if (
      name.trim() &&
      !(await confirmDialog(t('share.monsterReplace'), {
        confirmLabel: t('share.editMonster'),
      }))
    )
      return;
    void add(entry);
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
      {state.status === 'failed' && (
        <LoadErrorNotice
          text={t('share.loadError')}
          retry={() => {
            setState({ status: 'loading' });
            setAttempt(attempt + 1);
          }}
        />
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
          <p className="text-sm text-ink-200">
            {state.entry.kind === 'character' ? (
              <CharacterSummary character={state.entry.data} />
            ) : (
              shareSummary(state.entry, t, locale)
            )}
          </p>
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
          {monster && (
            <section aria-label={t('monsterBuilder.preview')} className="hb">
              <StaticReading.Provider value>
                <div className="hb-sheet hb-preview" data-columns="1">
                  <PrintStatblock monster={toMonsterEntry(monster, 'preview', labels)} />
                </div>
              </StaticReading.Provider>
            </section>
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
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={state.entry.kind === 'loot' && !target}
              onClick={() => (monster ? addMonster(monster) : void add(state.entry))}
            >
              <Download size={16} aria-hidden="true" />{' '}
              {t(state.entry.kind === 'loot' ? 'share.addLoot' : 'share.add')}
            </Button>
            {monster && (
              <Button onClick={() => void edit(state.entry)}>
                <Wand2 size={16} aria-hidden="true" /> {t('share.editMonster')}
              </Button>
            )}
          </div>
          <p className="text-xs text-ink-400">{t('share.privacy')}</p>
        </section>
      )}
    </div>
  );
}
