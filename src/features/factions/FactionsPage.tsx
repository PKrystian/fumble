import { Dices, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ShareButton } from '@/features/share/ShareButton';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { ClockFace } from './ClockFace';
import {
  ClocksPanel,
  DetailsPanel,
  FactionNpcsPanel,
  LogPanel,
  MembersPanel,
  RelationsPanel,
  StandingPanel,
} from './FactionPanels';
import { campaignDate, COLOR_CLASSES, signed } from './format';
import { attitude, COLORS, FACTION_LIMIT } from './model';
import { type TurnResult, useFactionsStore } from './store';

type Message = { text: string; tone: 'success' | 'error' };

export function FactionsPage() {
  const { t, locale } = useT();
  useSeo(t('factions.title'), t('factions.seoDescription'));
  const factions = useFactionsStore((state) => state.factions);
  const activeId = useFactionsStore((state) => state.activeId);
  const [message, setMessage] = useState<Message | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [turn, setTurn] = useState<TurnResult[] | null>(null);
  const store = useFactionsStore.getState;
  const active = factions.find((faction) => faction.id === activeId) ?? factions[0];
  const names = new Map(
    factions.map((faction, index) => [
      faction.id,
      faction.name.trim() || t('factions.default', { n: index + 1 }),
    ]),
  );
  const clockName = (factionId: string, clockId: string) => {
    const faction = factions.find((item) => item.id === factionId)!;
    const index = faction.clocks.findIndex((clock) => clock.id === clockId);
    return (
      faction.clocks[index]!.name.trim() || t('factions.clocks.default', { n: index + 1 })
    );
  };

  const create = () => {
    store().create('', COLORS[factions.length % COLORS.length]!);
    setCreated(store().activeId);
    setMessage(null);
  };

  const remove = async () => {
    const name = names.get(active!.id)!;
    if (
      !(await confirmDialog(t('factions.deleteConfirm', { name }), {
        tone: 'danger',
        confirmLabel: t('common.delete'),
        initialFocus: 'cancel',
      }))
    )
      return;
    store().remove(active!.id);
    setMessage({ text: t('factions.deleted', { name }), tone: 'success' });
  };

  const runTurn = () => {
    const date = campaignDate(locale);
    const results = store().runTurn(
      () => Math.floor(Math.random() * 6) + 1,
      (_, clock, result) => ({
        kind: 'clock',
        date,
        text: t('factions.turn.entry', {
          name: clock.name.trim() || t('factions.clocks.untitled'),
          roll: result.roll,
          advance: result.advance,
          filled: result.filled,
          segments: result.segments,
        }),
      }),
    );
    setTurn(results);
    setMessage(
      results.length ? null : { text: t('factions.turn.nothing'), tone: 'error' },
    );
  };

  return (
    <div className="page-shell page-shell-wide">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8">
        <div className="min-w-0">
          <h1 className="page-title">{t('factions.title')}</h1>
          <p className="page-description">{t('factions.description')}</p>
        </div>
        <div className="header-actions">
          <Button
            variant="primary"
            disabled={factions.length >= FACTION_LIMIT}
            onClick={create}
          >
            <Plus size={16} aria-hidden="true" /> {t('factions.add')}
          </Button>
          <Button disabled={factions.length === 0} onClick={runTurn}>
            <Dices size={16} aria-hidden="true" /> {t('factions.turn.run')}
          </Button>
        </div>
      </header>

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`notice ${message.tone === 'error' ? 'notice-error' : 'notice-success'} mb-6`}
        >
          {message.text}
        </p>
      )}

      {turn && turn.length > 0 && (
        <section
          className={panelClass('mb-6 flex flex-col gap-2 p-4')}
          aria-labelledby="faction-turn"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="faction-turn" className="panel-title">
              {t('factions.turn.title')}
            </h2>
            <Button size="sm" onClick={() => setTurn(null)}>
              {t('common.close')}
            </Button>
          </div>
          <p className="text-xs text-ink-400">{t('factions.turn.help')}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {turn.map((result) => (
              <li key={result.clockId} className="text-ink-200">
                {t('factions.turn.result', {
                  faction: names.get(result.factionId)!,
                  name: clockName(result.factionId, result.clockId),
                  roll: result.roll,
                  advance: result.advance,
                  filled: result.filled,
                  segments: result.segments,
                })}
                {result.filled === result.segments && (
                  <strong className="ml-1 text-ember-300">
                    {t('factions.turn.done')}
                  </strong>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {factions.length === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('factions.empty')}</p>
          <Button variant="primary" onClick={create}>
            <Plus size={16} aria-hidden="true" /> {t('factions.add')}
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-6 grid-cols-1 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <nav aria-label={t('factions.list')} className={panelClass('p-2')}>
            <ul className="flex flex-col gap-1">
              {factions.map((faction) => {
                const done = faction.clocks.filter(
                  (clock) => clock.filled >= clock.segments,
                ).length;
                return (
                  <li key={faction.id}>
                    <button
                      type="button"
                      aria-current={faction.id === active!.id || undefined}
                      onClick={() => store().select(faction.id)}
                      className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left ${
                        faction.id === active!.id ? 'bg-ink-800' : 'hover:bg-ink-800/60'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-3 w-3 shrink-0 rounded-full ${COLOR_CLASSES[faction.color].dot}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink-50">
                          {names.get(faction.id)}
                        </span>
                        <span className="block text-xs text-ink-400">
                          {[
                            t(`factions.attitudes.${attitude(faction.standing)}`),
                            faction.clocks.length
                              ? t('factions.clocksSummary', {
                                  done,
                                  count: faction.clocks.length,
                                })
                              : null,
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
          </nav>

          <div key={active!.id} className="flex min-w-0 flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2
                className={`w-full min-w-0 text-2xl font-bold [overflow-wrap:anywhere] sm:w-auto sm:flex-[1_1_14rem] ${COLOR_CLASSES[active!.color].text}`}
              >
                {names.get(active!.id)}
              </h2>
              <span className="text-sm text-ink-300">
                {t('factions.standing.value', {
                  value: signed(active!.standing),
                  attitude: t(`factions.attitudes.${attitude(active!.standing)}`),
                })}
              </span>
              {active!.clocks.slice(0, 3).map((clock, index) => (
                <ClockFace
                  key={clock.id}
                  size={28}
                  segments={clock.segments}
                  filled={clock.filled}
                  label={t('factions.clocks.progress', {
                    name:
                      clock.name.trim() || t('factions.clocks.default', { n: index + 1 }),
                    filled: clock.filled,
                    segments: clock.segments,
                  })}
                />
              ))}
              <ShareButton size="sm" entry={{ kind: 'faction', data: active! }} />
              <Button size="sm" variant="danger" onClick={() => void remove()}>
                <Trash2 size={16} aria-hidden="true" /> {t('factions.delete')}
              </Button>
            </div>
            <DetailsPanel
              key={active!.id}
              faction={active!}
              focusName={created === active!.id}
            />
            <StandingPanel faction={active!} />
            <ClocksPanel faction={active!} />
            <FactionNpcsPanel faction={active!} />
            <MembersPanel faction={active!} />
            <RelationsPanel faction={active!} names={names} />
            <LogPanel faction={active!} />
          </div>
        </div>
      )}
    </div>
  );
}
