export function normalizeSearchText(value: string): string {
  return value
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('ł', 'l');
}

const STEM_LENGTH = 4;
const STEM_SHARE = 0.75;
const ENDING_LENGTH = 1;

function sameStem(word: string, query: string): boolean {
  if (word.startsWith(query)) return true;
  const needed = Math.max(STEM_LENGTH, Math.ceil(query.length * STEM_SHARE));
  return (
    query.length >= STEM_LENGTH &&
    word.length <= query.length + ENDING_LENGTH &&
    word.slice(0, needed) === query.slice(0, needed)
  );
}

function searchWords(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function matchedWords(text: string, term: string): number {
  const words = searchWords(text);
  const query = searchWords(term);
  const found = query.filter((part) => words.some((word) => sameStem(word, part)));
  return query.length ? found.length / query.length : 0;
}

export function includesTerm(text: string, term: string): boolean {
  return text.includes(term) || matchedWords(text, term) === 1;
}

export function withEnglishName<T extends { name: string; englishName?: string }>(
  item: T,
  englishName: string,
): T {
  if (item.name === englishName || item.englishName) return item;
  return { ...item, englishName };
}

function editDistance(a: string, b: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(
        previous[j]! + 1,
        row[j - 1]! + 1,
        previous[j - 1]! + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cost = Math.min(cost, beforePrevious[j - 2]! + 1);
      row.push(cost);
    }
    beforePrevious = previous;
    previous = row;
  }
  return previous[b.length]!;
}

export function similarNames(
  query: string,
  names: { name: string; text: string }[],
  limit = 3,
): string[] {
  const parts = searchWords(normalizeSearchText(query));
  if (!parts.some((part) => part.length > 3)) return [];
  const allowed = (part: string) => (part.length < 4 ? 0 : part.length < 7 ? 1 : 2);
  const found = names.flatMap(({ name, text }) => {
    const words = searchWords(text);
    let total = Math.abs(words.length - parts.length) / 10;
    for (const part of parts) {
      const best = Math.min(
        ...words.map((word) =>
          Math.abs(word.length - part.length) > allowed(part)
            ? Infinity
            : editDistance(word, part),
        ),
      );
      if (best > allowed(part)) return [];
      total += best;
    }
    return [{ name, total }];
  });
  found.sort((a, b) => a.total - b.total || a.name.localeCompare(b.name));
  return [...new Set(found.map(({ name }) => name))].slice(0, limit);
}
