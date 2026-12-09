import { useEffect, useMemo, useRef, useState } from 'react';
import { useDiceAnimationStore } from './animationStore';
import { rollParsed, validateExpression } from './engine';
import { useRollStore, type RollLogEntry } from './rollStore';
import {
  FACE_MS,
  SHAPES,
  TUMBLE_MS,
  VISIBLE_MS,
  animatedDice,
  prefersReducedMotion,
  type AnimatedDie,
} from './diceFaces';

function tone(die: AnimatedDie): string {
  if (!die.kept) return 'stroke-ink-500 text-ink-400 opacity-50';
  if (die.sides === 20 && die.value === 20) return 'stroke-arcane-300 text-arcane-200';
  if (die.sides === 20 && die.value === 1) return 'stroke-red-400 text-red-300';
  return 'stroke-ink-300 text-ink-50';
}

function DieShape({ die, face }: { die: AnimatedDie; face: number }) {
  const points = SHAPES[die.sides];
  return (
    <span className={`dice-die relative block size-16 sm:size-20 ${tone(die)}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full fill-ink-900">
        {die.sides === 6 ? (
          <rect x="8" y="8" width="84" height="84" rx="14" strokeWidth="4" />
        ) : points ? (
          <polygon points={points} strokeWidth="4" strokeLinejoin="round" />
        ) : (
          <circle cx="50" cy="50" r="44" strokeWidth="4" />
        )}
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-display text-xl font-bold tabular-nums ${die.sides === 4 ? 'pt-4' : ''}`}
      >
        {face}
      </span>
    </span>
  );
}

function Tumble({ entry }: { entry: RollLogEntry }) {
  const { dice, hidden } = useMemo(() => animatedDice(entry.outcome), [entry.outcome]);
  const [faces, setFaces] = useState<number[] | null>(() =>
    dice.map((die) => 1 + Math.floor(Math.random() * die.sides)),
  );

  useEffect(() => {
    const spin = window.setInterval(
      () => setFaces(dice.map((die) => 1 + Math.floor(Math.random() * die.sides))),
      FACE_MS,
    );
    const stop = window.setTimeout(() => {
      window.clearInterval(spin);
      setFaces(null);
    }, TUMBLE_MS);
    return () => {
      window.clearInterval(spin);
      window.clearTimeout(stop);
    };
  }, [dice]);

  return (
    <div
      aria-hidden="true"
      data-testid="dice-animation"
      className="dice-overlay pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-6"
    >
      <div className="flex max-w-xl flex-wrap justify-center gap-3">
        {dice.map((die, index) => (
          <span
            key={index}
            style={{ animationDelay: `${index * 40}ms` }}
            className="dice-roll"
          >
            <DieShape die={die} face={faces?.[index] ?? die.value} />
          </span>
        ))}
        {hidden > 0 && (
          <span className="self-center font-display text-lg font-bold text-ink-200">
            +{hidden}
          </span>
        )}
      </div>
      {faces === null && (
        <strong className="dice-total rounded-xl border border-arcane-500 bg-ink-950 px-4 py-1 font-display text-3xl tabular-nums text-ink-50">
          {entry.outcome.total}
        </strong>
      )}
    </div>
  );
}

export function DicePreview({ onDone }: { onDone: () => void }) {
  const entry = useMemo<RollLogEntry>(
    () => ({
      id: `preview-${Date.now()}`,
      outcome: rollParsed(validateExpression('1d20+1d8+1d6').parsed!, 'normal'),
    }),
    [],
  );
  useEffect(() => {
    const timer = window.setTimeout(onDone, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return <Tumble entry={entry} />;
}

export function DiceAnimation() {
  const enabled = useDiceAnimationStore((state) => state.enabled);
  const latest = useRollStore((state) => state.log[0]);
  const seen = useRef(latest?.id);
  const [shown, setShown] = useState<RollLogEntry | null>(null);

  useEffect(() => {
    if (!latest || latest.id === seen.current) return;
    seen.current = latest.id;
    if (enabled && latest.outcome.groups.length > 0 && !prefersReducedMotion())
      setShown(latest);
  }, [latest, enabled]);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(null), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  return shown ? <Tumble key={shown.id} entry={shown} /> : null;
}
