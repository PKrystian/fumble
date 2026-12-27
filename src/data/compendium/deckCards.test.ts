import { describe, expect, it } from 'vitest';
import decks from '@/data/generated/decks.json';
import overlay from '@/data/generated/pl/decks.json';

type Card = { name: string; image?: string; entries?: unknown };
const polish = overlay as unknown as Record<string, { cards?: Card[] }>;

describe('translated deck cards', () => {
  it('keeps every card and its image', () => {
    for (const deck of decks.items as unknown as Array<{ id: string; cards: Card[] }>) {
      const cards = polish[deck.id]!.cards!;
      expect(cards, deck.id).toHaveLength(deck.cards.length);
      cards.forEach((card, index) => {
        expect(card.image, deck.id).toBe(deck.cards[index]!.image);
        expect(card.name.trim(), deck.id).not.toBe('');
      });
    }
  });

  it('gives cards Polish names and text', () => {
    const wonder = polish['deck-of-wonder']!.cards!;
    expect(wonder[0]).toMatchObject({ name: 'Kanclerz' });
    expect(JSON.stringify(wonder)).not.toMatch(/\bYou gain\b/);
  });

  it('leaves no longer passage of card text in English', () => {
    const passages = (value: unknown): string[] =>
      typeof value === 'string'
        ? value.length > 60 && !value.startsWith('{@')
          ? [value]
          : []
        : value && typeof value === 'object'
          ? Object.values(value).flatMap(passages)
          : [];
    for (const deck of decks.items as unknown as Array<{ id: string; cards: Card[] }>) {
      const english = new Set(passages(deck.cards.map((card) => card.entries)));
      const left = passages(polish[deck.id]!.cards!.map((card) => card.entries)).filter(
        (text) => english.has(text),
      );
      expect(left, deck.id).toEqual([]);
    }
  });
});
