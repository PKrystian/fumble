import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SelectField } from '@/features/dpr/Fields';
import { COLOR_CLASSES } from '@/features/factions/format';
import { useFactionsStore } from '@/features/factions/store';
import { ShareButton } from '@/features/share/ShareButton';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, SearchField } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { matchesNpc, NPC_LIMIT, STATUSES } from './model';
import {
  DetailsPanel,
  LinksPanel,
  MeetingsPanel,
  PortrayalPanel,
  StatblockPanel,
} from './NpcPanels';
import { useNpcsStore } from './store';

export function NpcsPage() {
  const { t, locale } = useT();
  useSeo(t('npcs.title'), t('npcs.seoDescription'));
  const npcs = useNpcsStore((state) => state.npcs);
  const activeId = useNpcsStore((state) => state.activeId);
  const factions = useFactionsStore((state) => state.factions);
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const [faction, setFaction] = useState('all');
  const [status, setStatus] = useState('all');
  const [message, setMessage] = useState<string | null>(null);
  const store = useNpcsStore.getState;

  useEffect(() => {
    const id = params.get('npc');
    if (id) useNpcsStore.getState().select(id);
  }, [params]);

  const names = new Map(
    npcs.map((npc, index) => [
      npc.id,
      npc.name.trim() || t('npcs.default', { n: index + 1 }),
    ]),
  );
  const factionOf = (id: string) => factions.find((item) => item.id === id);
  const shown = npcs.filter(
    (npc) =>
      matchesNpc(npc, query) &&
      (faction === 'all' ||
        (faction === 'none' ? !factionOf(npc.factionId) : npc.factionId === faction)) &&
      (status === 'all' || npc.status === status),
  );
  const active = npcs.find((npc) => npc.id === activeId) ?? npcs[0];

  const remove = async () => {
    const name = names.get(active!.id)!;
    if (
      !(await confirmDialog(t('npcs.deleteConfirm', { name }), {
        tone: 'danger',
        confirmLabel: t('common.delete'),
        initialFocus: 'cancel',
      }))
    )
      return;
    store().remove(active!.id);
    setMessage(t('npcs.deleted', { name }));
  };

  return (
    <div className="page-shell page-shell-wide">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8">
        <div className="min-w-0">
          <h1 className="page-title">{t('npcs.title')}</h1>
          <p className="page-description">{t('npcs.description')}</p>
        </div>
        <Button
          variant="primary"
          className="w-full sm:w-auto"
          disabled={npcs.length >= NPC_LIMIT}
          onClick={() => {
            store().add();
            setMessage(null);
          }}
        >
          <Plus size={16} aria-hidden="true" /> {t('npcs.add')}
        </Button>
      </header>
      {message && (
        <p role="status" className="notice notice-success mb-6">
          {message}
        </p>
      )}
      {npcs.length === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('npcs.empty')}</p>
          <Button variant="primary" onClick={() => store().add()}>
            <Plus size={16} aria-hidden="true" /> {t('npcs.add')}
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-6 grid-cols-1 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <div className={panelClass('flex flex-col gap-3 p-3')}>
            <SearchField
              label={t('npcs.search')}
              placeholder={t('npcs.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery('')}
              clearLabel={t('common.clearSearch')}
            />
            <div className="grid grid-cols-2 gap-2">
              <SelectField
                label={t('npcs.details.faction')}
                value={faction}
                onChange={setFaction}
              >
                <option value="all">{t('npcs.filters.all')}</option>
                <option value="none">{t('npcs.details.noFaction')}</option>
                {factions.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    {item.name.trim() || t('factions.default', { n: index + 1 })}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={t('npcs.details.status')}
                value={status}
                onChange={setStatus}
              >
                <option value="all">{t('npcs.filters.all')}</option>
                {STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {t(`npcs.statuses.${item}`)}
                  </option>
                ))}
              </SelectField>
            </div>
            <nav aria-label={t('npcs.list')}>
              {shown.length === 0 ? (
                <p className="px-2 py-3 text-sm text-ink-300">{t('npcs.noMatch')}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {shown.map((npc) => {
                    const group = factionOf(npc.factionId);
                    return (
                      <li key={npc.id}>
                        <button
                          type="button"
                          aria-current={npc.id === active!.id || undefined}
                          onClick={() => store().select(npc.id)}
                          className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left ${
                            npc.id === active!.id ? 'bg-ink-800' : 'hover:bg-ink-800/60'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-3 w-3 shrink-0 rounded-full ${
                              group ? COLOR_CLASSES[group.color].dot : 'bg-ink-700'
                            }`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-ink-50">
                              {names.get(npc.id)}
                            </span>
                            <span className="block truncate text-xs text-ink-400">
                              {[
                                npc.role,
                                npc.location,
                                npc.status === 'alive'
                                  ? null
                                  : t(`npcs.statuses.${npc.status}`),
                              ]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </nav>
          </div>

          <div key={active!.id} className="flex min-w-0 flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="w-full min-w-0 text-2xl font-bold text-ink-50 [overflow-wrap:anywhere] sm:w-auto sm:flex-1">
                {names.get(active!.id)}
              </h2>
              <span className="text-sm text-ink-300">
                {[
                  t(`npcs.statuses.${active!.status}`),
                  t('npcs.details.attitudeLine', {
                    attitude: t(
                      `npcs.details.attitudes.${active!.attitude}`,
                    ).toLocaleLowerCase(locale),
                  }),
                  factionOf(active!.factionId)?.name,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
              <ShareButton size="sm" entry={{ kind: 'npc', data: active! }} />
              <Button size="sm" variant="danger" onClick={() => void remove()}>
                <Trash2 size={16} aria-hidden="true" /> {t('npcs.delete')}
              </Button>
            </div>
            <DetailsPanel npc={active!} />
            <PortrayalPanel npc={active!} />
            <StatblockPanel npc={active!} />
            <LinksPanel npc={active!} names={names} />
            <MeetingsPanel npc={active!} />
          </div>
        </div>
      )}
    </div>
  );
}
