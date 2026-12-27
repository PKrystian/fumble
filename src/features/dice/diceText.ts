export function diceText(text: string | undefined, locale: string): string {
  if (!text) return '';
  return locale === 'pl' ? text.replace(/(\d*)d(\d+)/gi, '$1k$2') : text;
}

export function proseDice(text: string, locale: string): string {
  return locale === 'pl'
    ? text.replace(/(?<![\p{L}\d])(\d*)d(?=(?:4|6|8|10|12|20|100)(?![\p{L}\d]))/gu, '$1k')
    : text;
}

export function typedDice(text: string): string {
  return text.replace(/(\d*)k(?=\d)/gi, '$1d');
}

export function plainDice(text: string): string {
  return typedDice(text.trim());
}
