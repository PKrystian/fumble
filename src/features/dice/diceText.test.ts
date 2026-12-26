import { describe, expect, it } from 'vitest';
import { diceText, plainDice, proseDice, typedDice } from './diceText';

describe('dice notation', () => {
  it('writes dice with k in Polish and reads both letters', () => {
    expect(diceText('2d6 + 1d4', 'pl')).toBe('2k6 + 1k4');
    expect(diceText('2d6', 'en')).toBe('2d6');
    expect(diceText(undefined, 'pl')).toBe('');
    expect(plainDice(' 1k6+1 ')).toBe('1d6+1');
    expect(plainDice('-1K4')).toBe('-1d4');
    expect(typedDice('2k6 + ')).toBe('2d6 + ');
  });

  it('changes only real dice inside Polish prose', () => {
    expect(proseDice('Rzuć d20 albo 2d6.', 'pl')).toBe('Rzuć k20 albo 2k6.');
    expect(proseDice('Pieśń Odpoczynku (d6)', 'pl')).toBe('Pieśń Odpoczynku (k6)');
    expect(proseDice('Pokój d7, kod ad20', 'pl')).toBe('Pokój d7, kod ad20');
    expect(proseDice('Roll d20', 'en')).toBe('Roll d20');
  });
});
