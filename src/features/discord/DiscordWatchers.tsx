import { useEffect } from 'react';
import { isDmCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useRollStore } from '@/features/dice/rollStore';
import {
  isDefeated,
  nextUp,
  sortCombatants,
  type Combatant,
} from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { useLiveHost } from '@/features/live/hostStore';
import { localizePath } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import {
  combatEndMessage,
  downMessage,
  levelUpMessage,
  liveRoomMessage,
  rollMessage,
  roundMessage,
  stableMessage,
  turnMessage,
} from './messages';
import { discordEnabled, type DiscordEvent } from './settings';
import { sendToDiscord, type DiscordMessage } from './webhook';

function post(event: DiscordEvent, build: () => DiscordMessage): void {
  if (document.hidden || !discordEnabled(event)) return;
  void sendToDiscord(build());
}

function visibleOrder(combatants: Combatant[]): Combatant[] {
  return sortCombatants(combatants).filter((row) => !row.hidden);
}

export function DiscordWatchers() {
  const { t, locale } = useT();

  useEffect(() => {
    const stops = [
      useRollStore.subscribe((state, previous) => {
        const known = new Set(previous.log.map((entry) => entry.id));
        for (const entry of state.log.filter((row) => !known.has(row.id)).reverse())
          post('rolls', () => rollMessage(entry, t, locale));
      }),
      useLiveHost.subscribe((state, previous) => {
        const known = new Set(previous.rolls.map((roll) => roll.id));
        for (const roll of state.rolls.filter((row) => !known.has(row.id)).reverse())
          post('liveRolls', () =>
            rollMessage(roll.entry, t, locale, roll.name || t('character.unnamed')),
          );
        if (state.status === 'open' && previous.status !== 'open' && state.code) {
          const link = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${localizePath('/live', locale)}?join=${state.code}`;
          post('live', () => liveRoomMessage(state.code!, link, t));
        }
      }),
      useInitiativeStore.subscribe((state, previous) => {
        const order = visibleOrder(state.combatants);
        if (state.round > previous.round && state.round > 0)
          post('rounds', () =>
            roundMessage(
              state.round,
              order.filter((row) => !isDefeated(row)),
              t,
            ),
          );
        if (
          previous.round > 0 &&
          (state.round === 0 ||
            (state.combatants.length === 0 && previous.combatants.length))
        )
          post('rounds', () => combatEndMessage(t));
        if (state.turnId === previous.turnId || state.round === 0) return;
        const current = order.find((row) => row.id === state.turnId);
        if (!current) return;
        const next = nextUp(order, current.id) ?? null;
        post('turns', () => turnMessage(current, next, state.round, t));
      }),
      useCharacterStore.subscribe((state, previous) => {
        for (const character of Object.values(state.characters)) {
          const before = previous.characters[character.id];
          if (!before || before === character || isDmCharacter(character)) continue;
          const name = character.name.trim() || t('character.unnamed');
          if (before.hp.current > 0 && character.hp.current === 0)
            post('down', () => downMessage(name, t));
          if (before.hp.current === 0 && character.hp.current > 0)
            post('down', () => stableMessage(name, t));
          if (character.level > before.level)
            post('levelUp', () => levelUpMessage(name, character.level, t));
        }
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [t, locale]);

  return null;
}
