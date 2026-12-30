import { useLayoutEffect, useRef, useState } from 'react';
import {
  activePart,
  type CardPart,
  FONT_MAX,
  FONT_STEP,
  measure,
  nextParts,
  smallestFont,
} from './spellCards';

export function useCardParts(total: number, keepWithNext?: (index: number) => boolean) {
  const [parts, setParts] = useState<CardPart[]>([{ from: 0, size: FONT_MAX }]);
  const body = useRef<HTMLDivElement>(null);
  const active = activePart(parts);

  useLayoutEffect(() => {
    if (active === -1) return;
    const element = body.current!;
    let size = parts[active]!.size;
    let result = measure(element);
    const smallest = smallestFont(parts[active]!, active, total);
    while (result.overflow && size - FONT_STEP >= smallest - 0.001) {
      size = Math.round((size - FONT_STEP) * 10) / 10;
      element.style.setProperty('--hb-card-font', `${size}mm`);
      result = measure(element);
    }
    const from = parts[active]!.from;
    let fitting = result.fitting;
    while (result.overflow && fitting > 1 && keepWithNext?.(from + fitting - 1))
      fitting--;
    const fitted = parts.map((part, index) =>
      index === active ? { ...part, size } : part,
    );
    setParts(nextParts(fitted, result.overflow, fitting, total)!);
  }, [parts, active, total, keepWithNext]);

  return { parts, active, body };
}
