export const MAX_CLIP_SECONDS = 12 * 60 * 60;

export function parseClipTime(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  const parts = value.split(':');
  if (
    parts.length > 3 ||
    !/^\d{1,5}$/.test(parts[0]!) ||
    parts.slice(1).some((part) => !/^[0-5]?\d$/.test(part))
  )
    return null;
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0);
  return seconds <= MAX_CLIP_SECONDS ? seconds : null;
}

export function formatClipTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
}

export function linkStart(input: string): number | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const value = url.searchParams.get('t') ?? url.searchParams.get('start');
  if (value === null) return null;
  if (/^\d+s?$/.test(value))
    return Math.min(Number.parseInt(value, 10), MAX_CLIP_SECONDS);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match || !value) return null;
  const [, hours = '0', minutes = '0', seconds = '0'] = match;
  return Math.min(
    Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds),
    MAX_CLIP_SECONDS,
  );
}
