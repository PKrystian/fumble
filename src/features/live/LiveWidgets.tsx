import { useEffect } from 'react';
import {
  Gift,
  HeartPulse,
  Map as MapIcon,
  MessageSquare,
  RadioTower,
} from 'lucide-react';
import { profileName } from '@/features/campaign/labels';
import { useCharacterStore } from '@/features/character/store';
import { bundleText } from '@/features/treasury/format';
import { Button } from '@/features/ui/primitives';
import { buttonClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { resumeLiveHost } from './hostStore';
import {
  acceptLiveCampaign,
  dismissLiveCampaign,
  dismissLiveChange,
  dismissLiveLoot,
  dismissLiveNote,
  resumeLivePlayer,
  useLivePlayer,
} from './playerStore';

const STACK =
  'fixed bottom-4 left-4 right-4 z-[80] flex flex-col gap-2 md:left-auto md:w-full md:max-w-md print:hidden';
const TOAST =
  'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-arcane-500/60 bg-ink-900 p-3 text-sm text-ink-100 shadow-xl';

export function LiveSheetButton({ characterId }: { characterId: string }) {
  const { t } = useT();
  const status = useLivePlayer((state) => state.status);
  const code = useLivePlayer((state) => state.code);
  const linked =
    useLivePlayer((state) => state.characterId) === characterId &&
    (status === 'connected' || status === 'connecting' || status === 'reconnecting');
  return (
    <Link
      to={linked ? '/live' : `/live?character=${encodeURIComponent(characterId)}`}
      className={buttonClass({ className: 'w-full sm:w-auto' })}
    >
      <RadioTower size={16} aria-hidden="true" />
      {linked ? t('live.sheet.connected', { code: code! }) : t('live.sheet.join')}
    </Link>
  );
}

export function LiveNotices() {
  const { t, locale } = useT();
  const loot = useLivePlayer((state) => state.loot);
  const unread = useLivePlayer((state) => state.unread);
  const change = useLivePlayer((state) => state.change);
  const campaign = useLivePlayer((state) => state.campaign);
  const characterId = useLivePlayer((state) => state.characterId);
  const name = useCharacterStore((state) =>
    characterId ? state.characters[characterId]?.name.trim() : undefined,
  );
  useEffect(() => {
    resumeLiveHost();
    resumeLivePlayer();
  }, []);
  if (!loot && !unread && !change && !campaign) return null;
  return (
    <div className={STACK}>
      {campaign && (
        <div role="status" className={TOAST}>
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <MapIcon
              size={16}
              className="mt-0.5 shrink-0 text-arcane-300"
              aria-hidden="true"
            />
            <span className="[overflow-wrap:anywhere]">
              {t('campaigns.live.offer', { name: profileName(campaign, t) })}
            </span>
          </span>
          <span className="flex shrink-0 gap-2">
            <Button size="sm" variant="primary" onClick={() => acceptLiveCampaign()}>
              {t('campaigns.live.use')}
            </Button>
            <Button size="sm" onClick={dismissLiveCampaign}>
              {t('campaigns.live.dismiss')}
            </Button>
          </span>
        </div>
      )}
      {change && (
        <div role="status" className={TOAST}>
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <HeartPulse
              size={16}
              className="mt-0.5 shrink-0 text-arcane-300"
              aria-hidden="true"
            />
            <span>
              {t(`live.hp.${change.kind}`, {
                name: name || t('character.unnamed'),
                amount: change.amount,
              })}
            </span>
          </span>
          <Button size="sm" onClick={dismissLiveChange}>
            {t('common.close')}
          </Button>
        </div>
      )}
      {unread && (
        <div role="status" className={TOAST}>
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <MessageSquare
              size={16}
              className="mt-0.5 shrink-0 text-arcane-300"
              aria-hidden="true"
            />
            <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              <span className="block font-semibold text-ink-50">
                {t('live.note.received')}
              </span>
              {unread.text}
            </span>
          </span>
          <Button size="sm" onClick={dismissLiveNote}>
            {t('common.close')}
          </Button>
        </div>
      )}
      {loot && (
        <div role="status" className={TOAST}>
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <Gift
              size={16}
              className="mt-0.5 shrink-0 text-arcane-300"
              aria-hidden="true"
            />
            <span className="[overflow-wrap:anywhere]">
              {t('live.loot.received', {
                name: name || t('character.unnamed'),
                loot: bundleText(loot, t, locale),
              })}{' '}
              {characterId && (
                <Link
                  to={`/character/${characterId}`}
                  className="font-medium text-ink-50 underline"
                  onClick={dismissLiveLoot}
                >
                  {t('live.loot.open')}
                </Link>
              )}
            </span>
          </span>
          <Button size="sm" onClick={dismissLiveLoot}>
            {t('common.close')}
          </Button>
        </div>
      )}
    </div>
  );
}
