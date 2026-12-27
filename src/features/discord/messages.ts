import { diceText } from '@/features/dice/diceText';
import { describeRolls } from '@/features/dice/engine';
import type { RollLogEntry } from '@/features/dice/rollStore';
import { rollTitle } from '@/features/dice/rollTitle';
import type { Combatant } from '@/features/initiative/model';
import type { DiscordMessage } from './webhook';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export const COLORS = {
  roll: 0x38bdf8,
  combat: 0xf97316,
  down: 0xef4444,
  level: 0xa855f7,
  loot: 0xeab308,
  live: 0x14b8a6,
  note: 0x94a3b8,
};

export function rollMessage(
  entry: RollLogEntry,
  t: Translate,
  locale: string,
  who?: string,
): DiscordMessage {
  const { outcome } = entry;
  const expression = diceText(outcome.expression, locale);
  const label = rollTitle(who, entry.label);
  const details = [
    diceText(
      `${outcome.calculation ?? describeRolls(outcome)} = ${outcome.total}`,
      locale,
    ),
    outcome.mode !== 'normal' ? t(`discord.messages.mode.${outcome.mode}`) : '',
  ].filter(Boolean);
  return {
    embeds: [
      {
        title: t('discord.messages.roll', {
          label: label || expression,
          total: outcome.total,
        }),
        description: `${expression}\n${details.join('\n')}`,
        color: COLORS.roll,
      },
    ],
  };
}

function combatantName(row: Combatant, t: Translate): string {
  return row.name.trim() || t('initiative.unnamed');
}

export function turnMessage(
  current: Combatant,
  next: Combatant | null,
  round: number,
  t: Translate,
): DiscordMessage {
  return {
    embeds: [
      {
        title: t('discord.messages.turn', { name: combatantName(current, t) }),
        description: [
          t('discord.messages.roundNumber', { round }),
          next ? t('discord.messages.next', { name: combatantName(next, t) }) : '',
        ]
          .filter(Boolean)
          .join('\n'),
        color: COLORS.combat,
      },
    ],
  };
}

export function roundMessage(
  round: number,
  order: Combatant[],
  t: Translate,
): DiscordMessage {
  return {
    embeds: [
      {
        title: t(
          round === 1 ? 'discord.messages.combatStart' : 'discord.messages.round',
          {
            round,
          },
        ),
        description: order
          .map(
            (row, index) =>
              `${index + 1}. ${combatantName(row, t)}${
                row.initiative === null ? '' : ` (${row.initiative})`
              }`,
          )
          .join('\n'),
        color: COLORS.combat,
      },
    ],
  };
}

export function combatEndMessage(t: Translate): DiscordMessage {
  return { embeds: [{ title: t('discord.messages.combatEnd'), color: COLORS.combat }] };
}

export function downMessage(name: string, t: Translate): DiscordMessage {
  return {
    embeds: [{ title: t('discord.messages.down', { name }), color: COLORS.down }],
  };
}

export function stableMessage(name: string, t: Translate): DiscordMessage {
  return { embeds: [{ title: t('discord.messages.up', { name }), color: COLORS.roll }] };
}

export function levelUpMessage(
  name: string,
  level: number,
  t: Translate,
): DiscordMessage {
  return {
    embeds: [
      { title: t('discord.messages.levelUp', { name, level }), color: COLORS.level },
    ],
  };
}

export function lootMessage(lines: string[], t: Translate): DiscordMessage {
  return {
    embeds: [
      {
        title: t('discord.messages.loot'),
        description: lines.join('\n'),
        color: COLORS.loot,
      },
    ],
  };
}

export function liveRoomMessage(
  code: string,
  link: string,
  t: Translate,
): DiscordMessage {
  return {
    embeds: [
      {
        title: t('discord.messages.live', { code }),
        description: t('discord.messages.liveBody', { link }),
        url: link,
        color: COLORS.live,
      },
    ],
  };
}

export function textMessage(title: string, text: string): DiscordMessage {
  return { embeds: [{ title, description: text, color: COLORS.note }] };
}
