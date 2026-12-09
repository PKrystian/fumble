import { create } from 'zustand';
import { useDiscordSettings } from './settings';

export interface DiscordField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  fields?: DiscordField[];
}

export interface DiscordMessage {
  embeds: DiscordEmbed[];
}

export type DiscordStatus = 'sent' | 'failed' | 'limited' | null;

export const useDiscordStatus = create<{ status: DiscordStatus }>(() => ({
  status: null,
}));

export const QUEUE_LIMIT = 20;
export const SEND_GAP_MS = 500;
export const DEFAULT_COLOR = 0x38bdf8;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

export function clipMessage(message: DiscordMessage): DiscordMessage {
  return {
    embeds: message.embeds.slice(0, 10).map((embed) => ({
      color: embed.color ?? DEFAULT_COLOR,
      ...(embed.title ? { title: clip(embed.title, 250) } : {}),
      ...(embed.description ? { description: clip(embed.description, 4000) } : {}),
      ...(embed.url ? { url: embed.url } : {}),
      ...(embed.fields?.length
        ? {
            fields: embed.fields.slice(0, 10).map((field) => ({
              name: clip(field.name, 250),
              value: clip(field.value || '-', 1000),
              ...(field.inline ? { inline: true } : {}),
            })),
          }
        : {}),
    })),
  };
}

interface Job {
  url: string;
  body: string;
  done: (sent: boolean) => void;
}

const queue: Job[] = [];
let running = false;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function deliver(job: Job, retried = false): Promise<boolean> {
  try {
    const response = await fetch(job.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: job.body,
    });
    if (response.ok) return true;
    if (response.status === 429 && !retried) {
      useDiscordStatus.setState({ status: 'limited' });
      const body = (await response.json().catch(() => ({}))) as { retry_after?: unknown };
      const seconds = typeof body.retry_after === 'number' ? body.retry_after : 2;
      await wait(Math.min(seconds, 30) * 1000);
      return deliver(job, true);
    }
    return false;
  } catch {
    return false;
  }
}

async function run(): Promise<void> {
  running = true;
  while (queue.length) {
    const job = queue.shift()!;
    const sent = await deliver(job);
    useDiscordStatus.setState({ status: sent ? 'sent' : 'failed' });
    job.done(sent);
    if (queue.length) await wait(SEND_GAP_MS);
  }
  running = false;
}

export function sendToDiscord(message: DiscordMessage, url?: string): Promise<boolean> {
  const { url: saved, name } = useDiscordSettings.getState();
  const target = url ?? saved;
  if (!target) return Promise.resolve(false);
  return new Promise((resolve) => {
    if (queue.length >= QUEUE_LIMIT) queue.shift()!.done(false);
    queue.push({
      url: `${target}?wait=false`,
      body: JSON.stringify({
        username: name.trim() || 'Fumble',
        allowed_mentions: { parse: [] },
        ...clipMessage(message),
      }),
      done: resolve,
    });
    if (!running) void run();
  });
}
