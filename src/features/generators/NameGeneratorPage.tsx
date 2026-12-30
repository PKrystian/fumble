import { useId, useState } from 'react';
import { Check, Copy, Dices, UserPlus } from 'lucide-react';
import { Panel } from '@/features/character/fields';
import { Button, IconButton, Select } from '@/features/ui/primitives';
import { useNpcsStore } from '@/features/npcs/store';
import { Link } from '@/i18n/path';
import { sortedByLabel } from '@/i18n/sortedByLabel';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { DataStatusNotice } from './DataStatus';
import { loadNameSets, NAME_COUNTS, rollNames, type NameSet } from './names';
import { useLocalizedData } from './useLocalizedData';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function NameGenerator({ sets }: { sets: NameSet[] }) {
  const { t, locale } = useT();
  const setId = useId();
  const tableId = useId();
  const surnameId = useId();
  const countId = useId();
  const [chosen, setChosen] = useState('');
  const [species, setSpecies] = useState('');
  const [tableIndex, setTableIndex] = useState(0);
  const [surnameIndex, setSurnameIndex] = useState<number | null>(null);
  const [count, setCount] = useState<number>(10);
  const [names, setNames] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const set = sets.find((item) => item.id === chosen) ?? sets[0]!;
  const table = set.tables[tableIndex]!;
  const surname =
    surnameIndex === null
      ? set.surname >= 0 && set.surname !== tableIndex
        ? set.tables[set.surname]!
        : null
      : surnameIndex < 0
        ? null
        : set.tables[surnameIndex]!;

  const copy = async (text: string, key: string) => {
    const done = await copyText(text);
    setFailed(!done);
    if (done) setCopied(key);
  };

  return (
    <div className="flex flex-col gap-6">
      <Panel title={t('names.options')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={setId} className="field-label">
              {t('names.set')}
            </label>
            <Select
              id={setId}
              value={set.id}
              onChange={(event) => {
                setChosen(event.target.value);
                setTableIndex(0);
                setSurnameIndex(null);
              }}
            >
              {sets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={tableId} className="field-label">
              {t('names.table')}
            </label>
            <Select
              id={tableId}
              value={String(tableIndex)}
              onChange={(event) => setTableIndex(Number(event.target.value))}
            >
              {sortedByLabel(
                set.tables.map((item, index) => ({ item, index })),
                ({ item }) => item.option,
                locale,
              ).map(({ item, index }) => (
                <option key={item.option} value={String(index)}>
                  {item.option}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={surnameId} className="field-label">
              {t('names.surname')}
            </label>
            <Select
              id={surnameId}
              value={surname ? String(set.tables.indexOf(surname)) : '-1'}
              onChange={(event) => setSurnameIndex(Number(event.target.value))}
            >
              <option value="-1">{t('names.noSurname')}</option>
              {set.surnames.map((index) => (
                <option key={index} value={String(index)}>
                  {set.tables[index]!.option}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={countId} className="field-label">
              {t('names.count')}
            </label>
            <Select
              id={countId}
              value={String(count)}
              onChange={(event) => setCount(Number(event.target.value))}
            >
              {NAME_COUNTS.map((value) => (
                <option key={value} value={String(value)}>
                  {value}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={() => {
              setNames(rollNames(table, surname, count));
              setSpecies(set.name);
              setCopied(null);
            }}
          >
            <Dices size={16} aria-hidden="true" />
            {t('names.generate')}
          </Button>
          <Link to={`/compendium/names/${set.id}`} className="document-link">
            {t('names.tables')}
          </Link>
        </div>
      </Panel>

      <Panel
        title={t('names.results')}
        action={
          names.length > 1 ? (
            <Button size="sm" onClick={() => copy(names.join('\n'), '*')}>
              {copied === '*' ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {t(copied === '*' ? 'generators.copied' : 'names.copyAll')}
            </Button>
          ) : undefined
        }
      >
        {names.length === 0 ? (
          <p className="text-sm text-ink-400">{t('names.empty')}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {names.map((name, index) => {
              const key = `${index}`;
              return (
                <li
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 font-medium text-ink-50">{name}</span>
                  <IconButton
                    label={t('names.saveNpc', { name })}
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const id = useNpcsStore.getState().add({ name, species });
                      setSaved(id ? { id, name } : null);
                    }}
                  >
                    <UserPlus size={16} aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={t(copied === key ? 'generators.copied' : 'names.copy', {
                      name,
                    })}
                    variant="ghost"
                    size="sm"
                    onClick={() => copy(name, key)}
                  >
                    {copied === key ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <Copy size={16} aria-hidden="true" />
                    )}
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
        {failed && (
          <p role="alert" className="notice notice-error mt-3">
            {t('common.clipboardError')}
          </p>
        )}
        <p className="sr-only" role="status">
          {copied ? t('generators.copied') : ''}
        </p>
        {saved && (
          <p className="notice notice-success text-sm">
            {t('names.savedNpc', { name: saved.name })}{' '}
            <Link to={`/npcs?npc=${saved.id}`} className="underline">
              {t('names.openNpc')}
            </Link>
          </p>
        )}
      </Panel>
    </div>
  );
}

export function NameGeneratorPage() {
  const { t } = useT();
  useSeo(t('seo.pageTitles.names'), t('seo.pageDescriptions.names'));
  const { status, data, retry } = useLocalizedData(loadNameSets);

  return (
    <div className="page-shell">
      <header className="mb-6">
        <h1 className="page-title">{t('names.title')}</h1>
        <p className="page-description">{t('names.description')}</p>
      </header>
      <DataStatusNotice status={status} retry={retry} />
      {data && <NameGenerator sets={data} />}
    </div>
  );
}
