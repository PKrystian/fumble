import { useRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useStoredInitiative } from '@/features/initiative/playerScreen';
import { Button } from '@/features/ui/primitives';
import { useFullscreen } from '@/features/ui/useFullscreen';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { boardTokens } from './boardTokens';
import { MapBoard } from './MapBoard';
import { useBattleMapStore } from './store';

export function BattleMapPlayerScreen() {
  const { t } = useT();
  useSeo(t('battleMap.players.title'), t('battleMap.players.description'), false);
  const data = useBattleMapStore();
  const stored = useStoredInitiative();
  const root = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(root);
  const initiative =
    stored.status === 'ready' ? stored.data : { combatants: [], round: 0, turnId: null };
  const unnamed = t('initiative.unnamed');
  const tokens = boardTokens(data, initiative.combatants, initiative.turnId, unnamed);
  const current = initiative.combatants.find(
    (row) => row.id === initiative.turnId && !row.hidden,
  );

  return (
    <div
      ref={root}
      className="page-shell page-shell-wide flex h-dvh max-w-none flex-col gap-4 bg-ink-950 fullscreen:p-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{t('battleMap.players.title')}</h1>
          {!fullscreen.active && (
            <p className="page-description">{t('battleMap.players.intro')}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {fullscreen.supported && (
            <Button onClick={fullscreen.toggle}>
              {fullscreen.active ? (
                <Minimize2 size={16} aria-hidden="true" />
              ) : (
                <Maximize2 size={16} aria-hidden="true" />
              )}
              {t(
                fullscreen.active
                  ? 'initiative.screen.exitFullscreen'
                  : 'initiative.screen.fullscreen',
              )}
            </Button>
          )}
          {!fullscreen.active && (
            <Link to="/dm/battle-map" className="back-link mb-0">
              {t('battleMap.players.back')}
            </Link>
          )}
        </div>
      </header>
      <p className="text-xl font-semibold text-ink-50" aria-live="polite">
        {initiative.round > 0 &&
          [
            t('battleMap.players.round', { round: initiative.round }),
            current
              ? t('battleMap.players.turn', { name: current.name.trim() || unnamed })
              : '',
          ]
            .filter(Boolean)
            .join(', ')}
      </p>
      <div className="min-h-0 flex-1">
        <MapBoard data={data} tokens={tokens} players fit label={t('battleMap.map')} />
      </div>
    </div>
  );
}
