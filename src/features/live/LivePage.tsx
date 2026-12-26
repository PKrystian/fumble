import { useId, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RadioTower, UsersRound, Copy, Trash2 } from 'lucide-react';
import { conditionSummary } from '@/features/character/conditionSummary';
import { armorClass, effectiveMaxHp, isDmCharacter } from '@/features/character/model';
import { useCharacterList } from '@/features/character/store';
import { describeRolls } from '@/features/dice/engine';
import { diceText } from '@/features/dice/diceText';
import { rollTitle } from '@/features/dice/rollTitle';
import { confirmDialog } from '@/features/ui/confirmStore';
import { FitTable } from '@/features/ui/FitTable';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { localizePath } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { CODE_LENGTH, MAX_PLAYERS, NOTE_CHARS, RETRY_DELAYS_MS } from './config';
import { LiveCharacterDialog } from './LiveCharacterDialog';
import { noteText } from './protocol';
import {
  clearLiveRolls,
  closeRoom,
  openRoom,
  broadcastLiveNote,
  removeLivePlayer,
  sendLiveNote,
  useLiveHost,
} from './hostStore';
import { joinLive, leaveLive, useLivePlayer } from './playerStore';

type CopyState = 'copied' | 'failed' | null;

function NoteDialog({
  playerId,
  name,
  onSent,
  onClose,
}: {
  playerId: string | null;
  name: string;
  onSent: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const fieldId = useId();
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (playerId ? sendLiveNote(playerId, text) : broadcastLiveNote(text) > 0) onSent();
    else setFailed(true);
  };
  return (
    <FormDialog
      draft={text}
      title={playerId ? t('live.note.title', { name }) : t('live.note.titleAll')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={noteText(text) === null}
          >
            {t('live.note.send')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor={fieldId} className="field-label">
          {t('live.note.label')}
        </label>
        <textarea
          id={fieldId}
          data-dialog-focus
          rows={4}
          maxLength={NOTE_CHARS}
          value={text}
          className={inputClass('resize-y')}
          aria-describedby={fieldId + '-help'}
          onChange={(event) => setText(event.target.value)}
        />
        <p id={fieldId + '-help'} className="text-xs text-ink-400">
          {t('live.note.help')}
        </p>
        {failed && (
          <p role="alert" className="notice notice-error">
            {t('live.note.failed')}
          </p>
        )}
      </form>
    </FormDialog>
  );
}

function HostPanel() {
  const { t, locale } = useT();
  const { status, code, error, offline, players, rolls } = useLiveHost();
  const [copied, setCopied] = useState<CopyState>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<{ id: string | null; name: string } | null>(
    null,
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const list = Object.values(players).sort((a, b) => a.joinedAt - b.joinedAt);
  const unnamed = t('character.unnamed');
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });

  const copy = () => {
    const link = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${localizePath(
      '/live',
      locale,
    )}?join=${code}`;
    navigator.clipboard.writeText(link).then(
      () => setCopied('copied'),
      () => setCopied('failed'),
    );
  };

  const close = async () => {
    if (
      list.length > 0 &&
      !(await confirmDialog(t('live.host.closeConfirm'), {
        title: t('live.host.closeTitle'),
        confirmLabel: t('live.host.close'),
        tone: 'danger',
        initialFocus: 'cancel',
      }))
    )
      return;
    setCopied(null);
    closeRoom();
  };

  return (
    <section className={panelClass('mt-8 p-5')} aria-labelledby="live-host-title">
      <RadioTower size={24} className="text-arcane-300" aria-hidden="true" />
      <h2 id="live-host-title" className="mt-3 section-title">
        {t('live.host.title')}
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-300">{t('live.host.body')}</p>

      {status !== 'open' && (
        <>
          {error && (
            <p role="alert" className="notice notice-error mt-4">
              {t(`live.host.errors.${error}`)}
            </p>
          )}
          <Button
            variant="primary"
            className="mt-5"
            disabled={status === 'opening'}
            onClick={openRoom}
          >
            {t(status === 'opening' ? 'live.host.opening' : 'live.host.open')}
          </Button>
        </>
      )}

      {status === 'open' && code && (
        <>
          <dl className="mt-5">
            <dt className="field-label">{t('live.host.code')}</dt>
            <dd className="mt-1 font-mono text-3xl font-semibold tracking-widest text-ink-50">
              {code}
            </dd>
          </dl>
          {offline && (
            <p role="status" className="notice notice-warning mt-4">
              {t('live.host.offline')}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={copy}>
              <Copy size={16} aria-hidden="true" /> {t('live.host.copyLink')}
            </Button>
            <Button variant="danger" onClick={() => void close()}>
              {t('live.host.close')}
            </Button>
          </div>
          <div className="mt-2 empty:hidden" aria-live="polite">
            {copied && (
              <p
                className={
                  copied === 'copied' ? 'notice notice-success' : 'notice notice-error'
                }
              >
                {t(copied === 'copied' ? 'live.host.copied' : 'live.host.copyFailed')}
              </p>
            )}
            {sentTo && (
              <p className="notice notice-success">
                {t('live.note.sent', { name: sentTo })}
              </p>
            )}
          </div>

          <h3 className="mt-6 font-semibold text-ink-100">
            {t('live.host.players', { count: list.length, limit: MAX_PLAYERS })}
          </h3>
          {list.length === 0 ? (
            <p className="empty-state mt-2">{t('live.host.empty')}</p>
          ) : (
            <FitTable
              tabIndex={0}
              role="region"
              aria-label={t('common.tableScroll')}
              className="mt-3"
              tableClassName="text-sm"
            >
              <thead>
                <tr>
                  <th scope="col">{t('live.host.name')}</th>
                  <th scope="col">{t('live.host.hp')}</th>
                  <th scope="col">{t('live.host.ac')}</th>
                  <th scope="col">{t('live.host.conditions')}</th>
                  <th scope="col">{t('live.host.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map(({ id, character }) => {
                  const name = character?.name.trim() || unnamed;
                  return (
                    <tr key={id}>
                      <th scope="row" className="text-left font-semibold">
                        {character ? name : t('live.host.waiting')}
                      </th>
                      <td className="tabular-nums">
                        {character
                          ? `${character.hp.current}/${effectiveMaxHp(character.hp)}${
                              character.hp.temp > 0 ? ` +${character.hp.temp}` : ''
                            }`
                          : '-'}
                      </td>
                      <td className="tabular-nums">
                        {character ? armorClass(character) : '-'}
                      </td>
                      <td>{(character && conditionSummary(character, t)) || '-'}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {character && (
                            <>
                              <Button
                                size="sm"
                                aria-label={t('live.host.details', { name })}
                                onClick={() => setDetailsId(id)}
                              >
                                {t('live.host.detailsShort')}
                              </Button>
                              <Button
                                size="sm"
                                aria-label={t('live.host.note', { name })}
                                onClick={() => {
                                  setSentTo(null);
                                  setNoteFor({ id, name });
                                }}
                              >
                                {t('live.host.noteShort')}
                              </Button>
                            </>
                          )}
                          <Button
                            variant="danger"
                            size="sm"
                            aria-label={t('live.host.remove', { name })}
                            onClick={() => removeLivePlayer(id)}
                          >
                            {t('live.host.removeShort')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </FitTable>
          )}
          {list.length > 0 && (
            <Button
              className="mt-3"
              onClick={() => {
                setSentTo(null);
                setNoteFor({ id: null, name: t('live.note.everyone') });
              }}
            >
              {t('live.host.noteAll')}
            </Button>
          )}
          <p className="mt-3 text-sm text-ink-400">{t('live.host.partyHint')}</p>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-ink-100">{t('live.host.rolls')}</h3>
            {rolls.length > 0 && (
              <Button variant="danger" size="sm" onClick={clearLiveRolls}>
                <Trash2 size={16} aria-hidden="true" /> {t('live.host.clearRolls')}
              </Button>
            )}
          </div>
          {rolls.length === 0 ? (
            <p className="empty-state mt-2">{t('live.host.noRolls')}</p>
          ) : (
            <ul className="mt-3 space-y-2" aria-live="polite">
              {rolls.map(({ id, name, entry, receivedAt }) => (
                <li key={id} className={panelClass('min-w-0 p-3 text-sm')}>
                  <p className="font-semibold text-ink-50 [overflow-wrap:anywhere]">
                    {rollTitle(name || unnamed, entry.label)}
                  </p>
                  <p className="mt-1 text-ink-300 tabular-nums [overflow-wrap:anywhere]">
                    {diceText(
                      `${entry.outcome.calculation ?? describeRolls(entry.outcome)} = ${entry.outcome.total}`,
                      locale,
                    )}
                  </p>
                  <p className="mt-1 text-xs text-ink-400">
                    {time.format(new Date(receivedAt))}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {detailsId && players[detailsId]?.character && (
            <LiveCharacterDialog
              character={players[detailsId].character}
              onClose={() => setDetailsId(null)}
            />
          )}
          {noteFor && (
            <NoteDialog
              playerId={noteFor.id}
              name={noteFor.name}
              onClose={() => setNoteFor(null)}
              onSent={() => {
                setSentTo(noteFor.name);
                setNoteFor(null);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

function PlayerPanel({
  initialCode,
  initialCharacter,
}: {
  initialCode: string;
  initialCharacter: string;
}) {
  const { t, locale } = useT();
  const characters = useCharacterList().filter((row) => !isDmCharacter(row));
  const { status, code, characterId, error, notes, attempt } = useLivePlayer();
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
  const [text, setText] = useState(initialCode);
  const [picked, setPicked] = useState(initialCharacter);
  const selected = characters.some((row) => row.id === picked)
    ? picked
    : (characters[0]?.id ?? '');
  const connectedName =
    characters.find((row) => row.id === characterId)?.name.trim() ||
    t('character.unnamed');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    joinLive(text, selected);
  };

  return (
    <section className={panelClass('mt-6 p-5')} aria-labelledby="live-player-title">
      <UsersRound size={24} className="text-arcane-300" aria-hidden="true" />
      <h2 id="live-player-title" className="mt-3 section-title">
        {t('live.player.title')}
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-300">{t('live.player.body')}</p>

      {status === 'connected' && (
        <>
          <p className="notice notice-success mt-4" role="status">
            {t('live.player.connected', { code: code!, name: connectedName })}
          </p>
          <p className="mt-3 text-sm leading-6 text-ink-300">
            {t('live.player.connectedBody')}
          </p>
          <Button className="mt-4" onClick={leaveLive}>
            {t('live.player.leave')}
          </Button>
        </>
      )}

      {status === 'reconnecting' && (
        <>
          <p className="notice notice-warning mt-4" role="status">
            {t('live.player.reconnecting', {
              code: code!,
              attempt,
              max: RETRY_DELAYS_MS.length,
            })}
          </p>
          <Button className="mt-4" onClick={leaveLive}>
            {t('live.player.cancel')}
          </Button>
        </>
      )}

      {status === 'connecting' && (
        <>
          <p className="notice mt-4" role="status">
            {t('live.player.connecting', { code: code! })}
          </p>
          <Button className="mt-4" onClick={leaveLive}>
            {t('live.player.cancel')}
          </Button>
        </>
      )}

      {(status === 'idle' || status === 'error') &&
        (characters.length === 0 ? (
          <p className="empty-state mt-4">
            {t('live.player.noCharacters')}{' '}
            <Link to="/character" className="document-link">
              {t('live.player.openCharacters')}
            </Link>
          </p>
        ) : (
          <form className="mt-4 grid gap-3 grid-cols-1 sm:grid-cols-2" onSubmit={submit}>
            <label className="block min-w-0 space-y-1">
              <span className="field-label">{t('live.player.character')}</span>
              <Select
                value={selected}
                onChange={(event) => setPicked(event.target.value)}
              >
                {characters.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name.trim() || t('character.unnamed')}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block min-w-0 space-y-1">
              <span className="field-label">{t('live.player.code')}</span>
              <TextInput
                value={text}
                maxLength={CODE_LENGTH + 3}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="font-mono uppercase tracking-widest"
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            <div className="sm:col-span-2">
              <Button variant="primary" type="submit" disabled={!text.trim()}>
                {t('live.player.join')}
              </Button>
            </div>
            {error && (
              <p role="alert" className="notice notice-error sm:col-span-2">
                {t(`live.player.errors.${error}`)}
              </p>
            )}
          </form>
        ))}

      {notes.length > 0 && (
        <div className="mt-6">
          <h3 className="font-semibold text-ink-100">{t('live.player.notes')}</h3>
          <ul className="mt-2 space-y-2">
            {notes.map((note) => (
              <li key={note.id} className={panelClass('min-w-0 p-3 text-sm')}>
                <p className="whitespace-pre-wrap text-ink-50 [overflow-wrap:anywhere]">
                  {note.text}
                </p>
                <p className="mt-1 text-xs text-ink-400">
                  {time.format(new Date(note.sentAt))}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function LivePage() {
  const { t } = useT();
  const [params] = useSearchParams();
  const join = params.get('join') ?? '';
  const character = params.get('character') ?? '';
  useSeo(t('seo.pageTitles.live'), t('seo.pageDescriptions.live'));
  return (
    <div className="page-shell page-shell-reading">
      <h1 className="page-title">{t('live.title')}</h1>
      <p className="page-description">{t('live.description')}</p>
      <p className="mt-3 text-sm leading-6 text-ink-400">{t('live.privacy')}</p>
      {join || character ? (
        <>
          <PlayerPanel initialCode={join} initialCharacter={character} />
          <HostPanel />
        </>
      ) : (
        <>
          <HostPanel />
          <PlayerPanel initialCode="" initialCharacter="" />
        </>
      )}
    </div>
  );
}
