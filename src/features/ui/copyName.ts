type Translate = (key: string, vars?: Record<string, string | number>) => string;

const COPY_MARK = /\s\((?:copy|kopia)(?: \d+)?\)$/;

export function copyName(
  name: string,
  taken: readonly string[],
  t: Translate,
  limit = Infinity,
): string {
  let base = name;
  while (COPY_MARK.test(base)) base = base.replace(COPY_MARK, '');
  const used = new Set(taken);
  for (let count = 1; ; count += 1) {
    const format = (text: string) =>
      count === 1
        ? t('common.copyName', { name: text })
        : t('common.copyNameNumber', { name: text, count });
    const full = format(base);
    const result =
      full.length > limit
        ? format(base.slice(0, Math.max(0, base.length - full.length + limit)))
        : full;
    if (!used.has(result)) return result;
  }
}
