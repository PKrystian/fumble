import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fumbleStorage } from '@/features/storage/safeStorage';

export const DISCORD_KEY = 'fumble.discord';
export const DISCORD_EVENTS = [
  'rolls',
  'liveRolls',
  'turns',
  'rounds',
  'down',
  'levelUp',
  'loot',
  'live',
] as const;
export type DiscordEvent = (typeof DISCORD_EVENTS)[number];
export const NAME_LIMIT = 80;
export const WEBHOOK_PATTERN =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,30}\/[\w-]{20,120}$/;

export interface DiscordSettings {
  url: string;
  name: string;
  events: Record<DiscordEvent, boolean>;
}

interface DiscordState extends DiscordSettings {
  setUrl: (url: string) => void;
  setName: (name: string) => void;
  setEvent: (event: DiscordEvent, on: boolean) => void;
  clear: () => void;
}

export function defaultEvents(): Record<DiscordEvent, boolean> {
  return {
    rolls: true,
    liveRolls: true,
    turns: true,
    rounds: true,
    down: true,
    levelUp: true,
    loot: true,
    live: true,
  };
}

export function isWebhookUrl(url: string): boolean {
  return WEBHOOK_PATTERN.test(url.trim());
}

export function readSettings(value: unknown): DiscordSettings {
  const state =
    typeof value === 'object' && value !== null
      ? (value as Partial<DiscordSettings>)
      : {};
  const events = defaultEvents();
  for (const event of DISCORD_EVENTS)
    if (typeof state.events?.[event] === 'boolean') events[event] = state.events[event];
  return {
    url: typeof state.url === 'string' && isWebhookUrl(state.url) ? state.url.trim() : '',
    name: typeof state.name === 'string' ? state.name.slice(0, NAME_LIMIT) : '',
    events,
  };
}

export const useDiscordSettings = create<DiscordState>()(
  persist(
    (set) => ({
      url: '',
      name: '',
      events: defaultEvents(),
      setUrl: (url) => set({ url: isWebhookUrl(url) ? url.trim() : '' }),
      setName: (name) => set({ name: name.slice(0, NAME_LIMIT) }),
      setEvent: (event, on) =>
        set((state) => ({ events: { ...state.events, [event]: on } })),
      clear: () => set({ url: '', name: '', events: defaultEvents() }),
    }),
    {
      name: DISCORD_KEY,
      version: 1,
      storage: fumbleStorage,
      partialize: ({ url, name, events }) => ({ url, name, events }),
      merge: (persisted, current) => ({ ...current, ...readSettings(persisted) }),
    },
  ),
);

export function discordEnabled(event: DiscordEvent): boolean {
  const { url, events } = useDiscordSettings.getState();
  return Boolean(url) && events[event];
}
