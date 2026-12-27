export function rollTitle(who: string | undefined, label = ''): string {
  if (!who || label === who || label.startsWith(`${who}:`)) return label || who || '';
  return [who, label].filter(Boolean).join(': ');
}
