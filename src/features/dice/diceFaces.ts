import type { RollOutcome } from './engine';

export const DICE_SHOWN = 12;
export const TUMBLE_MS = 700;
export const VISIBLE_MS = 2200;
export const FACE_MS = 70;

export const SHAPES: Readonly<Record<number, string>> = {
  4: '50,6 94,90 6,90',
  8: '50,4 94,50 50,96 6,50',
  10: '50,4 92,42 50,96 8,42',
  12: '50,5 95,38 78,92 22,92 5,38',
  20: '50,3 93,27 93,73 50,97 7,73 7,27',
};

export interface AnimatedDie {
  sides: number;
  value: number;
  kept: boolean;
}

export function animatedDice(outcome: RollOutcome): {
  dice: AnimatedDie[];
  hidden: number;
} {
  const dice = outcome.groups.flatMap((group) =>
    group.rolls.map((value, index) => ({
      sides: group.sides,
      value,
      kept: group.keptIndices ? group.keptIndices.includes(index) : true,
    })),
  );
  return {
    dice: dice.slice(0, DICE_SHOWN),
    hidden: Math.max(0, dice.length - DICE_SHOWN),
  };
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}
