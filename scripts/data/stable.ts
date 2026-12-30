const TYPOGRAPHY: ReadonlyArray<readonly [RegExp, string]> = [
  [/[\u2010-\u2015\u2212]/g, '-'],
  [/[\u2018\u2019]/g, "'"],
  [/[\u201c\u201d]/g, '"'],
  [/\u2026/g, '...'],
  [/\u00d7/g, 'x'],
];

const CORRECTIONS: Record<string, ReadonlyArray<readonly [string, string]>> = {
  'recipes/underdark-forage-board': [[' 42\u00b0F', ' 425\u00b0F']],
  'recipes/fried-fingers': [['"ups panko', '"Panko']],
};

export function plainTypography(text: string): string {
  return TYPOGRAPHY.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    text,
  );
}

function collect(value: unknown, known: Map<string, string>): void {
  if (typeof value === 'string') known.set(plainTypography(value), value);
  else if (value && typeof value === 'object')
    for (const child of Object.values(value)) collect(child, known);
}

function restore(value: unknown, known: Map<string, string>): unknown {
  if (typeof value === 'string') {
    return (
      known.get(plainTypography(value)) ??
      plainTypography(value.replace(/(?<=\w)\u2014(?=\w)/g, ' - '))
    );
  }
  if (Array.isArray(value)) return value.map((child) => restore(child, known));
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, restore(child, known)]),
    );
  return value;
}

export function keepCommittedText<T extends { id: string }>(
  category: string,
  items: T[],
  committed: ReadonlyArray<{ id: string }>,
): T[] {
  const previous = new Map(committed.map((item) => [item.id, item]));
  return items.map((item) => {
    const known = new Map<string, string>();
    collect(previous.get(item.id), known);
    const kept = restore(item, known) as T;
    const fixes = CORRECTIONS[`${category}/${item.id}`];
    if (!fixes) return kept;
    return JSON.parse(
      fixes.reduce(
        (text, [wrong, right]) => text.replaceAll(wrong, right),
        JSON.stringify(kept),
      ),
    ) as T;
  });
}
