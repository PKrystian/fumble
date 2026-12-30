import { useMemo, useState } from 'react';
import { Calculator, Swords, UserRound } from 'lucide-react';
import {
  armorClass,
  effectiveMaxHp,
  isDmCharacter,
  passiveScore,
  spellDcText,
  type Character,
} from '@/features/character/model';
import { walkingSpeed } from '@/features/character/situations';
import { folderNames } from '@/features/character/organize';
import { useRelocalizedParty } from '@/features/character/relocalize';
import { useCharacterList, useCharacterStore } from '@/features/character/store';
import { useCharacterLabels } from '@/features/character/useCharacterLabels';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { characterCombatant } from '@/features/initiative/characterCombatant';
import { useInitiativeStore } from '@/features/initiative/store';
import { useLiveCharacters } from '@/features/live/hostStore';
import { Button } from '@/features/ui/primitives';
import { buttonClass, inputClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { partyGroups } from './party';

const ALL = 'all';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0">
      <dt className="field-label">{label}</dt>
      <dd className="font-display text-lg font-bold tabular-nums text-ink-50">{value}</dd>
    </div>
  );
}

function MemberCard({
  character,
  live,
  className,
}: {
  character: Character;
  live: boolean;
  className: string;
}) {
  const { t } = useT();
  const name = character.name.trim() || t('character.unnamed');
  const max = effectiveMaxHp(character.hp);
  const { current, temp } = character.hp;
  const dc = spellDcText(character);
  const down = current <= 0 && max > 0;
  const badges = [
    character.concentration &&
      t('character.sheet.effects.concentrating', { name: character.concentration }),
    ...character.conditionIds.map((id) => t(`character.sheet.conditionNames.${id}`)),
    character.exhaustion > 0 &&
      t('character.sheet.effects.exhaustion', { level: character.exhaustion }),
    character.inspiration && t('character.sheet.combat.heroicInspiration'),
  ].filter((item): item is string => Boolean(item));

  return (
    <li className={panelClass('flex min-w-0 flex-col gap-3 p-4')}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ink-700 bg-ink-950">
          {character.portrait ? (
            <img
              src={character.portrait}
              alt=""
              width={44}
              height={44}
              className="size-full object-cover"
            />
          ) : (
            <UserRound className="text-arcane-300" size={24} aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold text-ink-50">
            {live ? (
              <span className="[overflow-wrap:anywhere]">{name}</span>
            ) : (
              <Link
                to={`/character/${character.id}`}
                className="underline-offset-2 hover:underline [overflow-wrap:anywhere]"
              >
                {name}
              </Link>
            )}
            {live && (
              <span className="badge border-arcane-500 text-arcane-200">
                {t('live.badge')}
              </span>
            )}
          </h2>
          <p className="text-sm text-ink-300 [overflow-wrap:anywhere]">
            {[t('character.list.level', { level: character.level }), className]
              .filter(Boolean)
              .join(' - ')}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <p className="flex items-baseline justify-between gap-2 text-sm">
          <span className="field-label">{t('character.sheet.statusHp')}</span>
          <span className="font-semibold tabular-nums text-ink-50">
            {t('character.sheet.hp.short', { current, max })}
            {temp > 0 && (
              <span className="ml-1 text-arcane-300">
                {t('character.sheet.hp.tempShort', { temp })}
              </span>
            )}
          </span>
        </p>
        <progress
          className="progress-bar"
          value={Math.max(0, Math.min(current, max))}
          max={Math.max(1, max)}
          aria-label={t('party.hpOf', { name })}
        />
        {down && (
          <p className="text-sm font-semibold text-red-300">
            {t('party.down', {
              successes: character.deathSaves.successes,
              failures: character.deathSaves.failures,
            })}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <Stat label={t('character.sheet.statusAc')} value={armorClass(character)} />
        <Stat
          label={t('party.speed')}
          value={t('character.sheet.speedValue', { speed: walkingSpeed(character) })}
        />
        <Stat label={t('party.spellDc')} value={dc ?? '-'} />
        <Stat
          label={t('party.perception')}
          value={passiveScore(character, 'perception')}
        />
        <Stat label={t('party.insight')} value={passiveScore(character, 'insight')} />
        <Stat
          label={t('party.investigation')}
          value={passiveScore(character, 'investigation')}
        />
      </dl>
      {badges.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t('party.statusOf', { name })}>
          {badges.map((badge) => (
            <li key={badge} className="badge border-ember-500 text-ember-200">
              {badge}
            </li>
          ))}
        </ul>
      )}
      {character.languages.trim() && (
        <p className="text-xs text-ink-400 [overflow-wrap:anywhere]">
          {t('party.languages', { languages: character.languages.trim() })}
        </p>
      )}
    </li>
  );
}

export function PartyPage() {
  const { t, locale } = useT();
  useSeo(t('party.title'), t('party.description'), false);
  const navigate = useNavigate();
  const local = useCharacterList();
  const liveCharacters = useLiveCharacters();
  const labels = useCharacterLabels();
  const [folder, setFolder] = useState(ALL);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const party = useMemo(() => local.filter((item) => !isDmCharacter(item)), [local]);
  useRelocalizedParty(
    party,
    useCharacterStore((state) => state.updateCharacter),
  );
  const folders = useMemo(() => folderNames(party, locale), [party, locale]);
  const chosenFolder = folders.includes(folder) ? folder : ALL;
  const live = useMemo(
    () => liveCharacters.filter((item) => !local.some((row) => row.id === item.id)),
    [liveCharacters, local],
  );
  const members = [
    ...party.filter((item) => chosenFolder === ALL || item.folder === chosenFolder),
    ...live,
  ];
  const averageLevel = members.length
    ? Math.round(
        (members.reduce((sum, item) => sum + item.level, 0) / members.length) * 10,
      ) / 10
    : 0;
  const bestPerception = Math.max(
    0,
    ...members.map((item) => passiveScore(item, 'perception')),
  );

  const toInitiative = () => {
    const tracked = new Set(
      useInitiativeStore
        .getState()
        .combatants.map((row) => row.characterId)
        .filter(Boolean),
    );
    const fresh = members.filter((item) => !tracked.has(item.id));
    if (!fresh.length) {
      setMessage({ text: t('party.allTracked'), error: false });
      return;
    }
    const ok = useInitiativeStore
      .getState()
      .addCombatants(fresh.map((item) => characterCombatant(item, t)));
    setMessage(
      ok
        ? {
            text: t('party.added', {
              count: fresh.length,
              skipped: members.length - fresh.length,
            }),
            error: false,
          }
        : { text: t('party.addFailed'), error: true },
    );
  };

  const toEncounter = () => {
    useEncounterStore.getState().edit({ party: partyGroups(members) });
    navigate('/dm/encounter');
  };

  return (
    <div className="page-shell page-shell-wide space-y-6">
      <header>
        <h1 className="page-title">{t('party.title')}</h1>
        <p className="page-description">{t('party.description')}</p>
      </header>

      {message && (
        <div
          role={message.error ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-2 ${message.error ? 'notice notice-error' : 'notice notice-success'}`}
        >
          <span>{message.text}</span>
          {!message.error && (
            <Link to="/dm/initiative" className={buttonClass({ size: 'sm' })}>
              {t('party.openInitiative')}
            </Link>
          )}
        </div>
      )}

      {party.length === 0 && live.length === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('party.empty')}</p>
          <Link to="/character" className="underline">
            {t('character.list.title')}
          </Link>
        </div>
      ) : (
        <>
          <section
            className={panelClass('flex flex-col gap-4 p-4 sm:p-5')}
            aria-label={t('party.summary')}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              {folders.length > 0 ? (
                <label className="flex flex-col gap-1 sm:w-64">
                  <span className="field-label">{t('character.organize.folder')}</span>
                  <select
                    className={inputClass()}
                    value={chosenFolder}
                    onChange={(event) => setFolder(event.target.value)}
                  >
                    <option value={ALL}>{t('character.organize.allFolders')}</option>
                    {folders.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span />
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button
                  variant="primary"
                  disabled={!members.length}
                  onClick={toInitiative}
                >
                  <Swords size={16} aria-hidden="true" /> {t('party.toInitiative')}
                </Button>
                <Button disabled={!members.length} onClick={toEncounter}>
                  <Calculator size={16} aria-hidden="true" /> {t('party.toEncounter')}
                </Button>
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-3">
              <Stat label={t('party.members')} value={members.length} />
              <Stat
                label={t('party.averageLevel')}
                value={averageLevel.toLocaleString(locale)}
              />
              <Stat label={t('party.bestPerception')} value={bestPerception} />
            </dl>
          </section>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {members.map((character) => (
              <MemberCard
                key={character.id}
                character={character}
                live={live.includes(character)}
                className={labels(character).className}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
