export function ClockFace({
  segments,
  filled,
  label,
  size = 56,
}: {
  segments: number;
  filled: number;
  label: string;
  size?: number;
}) {
  const radius = 26;
  const point = (index: number) => {
    const angle = (index / segments) * Math.PI * 2 - Math.PI / 2;
    return `${30 + radius * Math.cos(angle)} ${30 + radius * Math.sin(angle)}`;
  };
  return (
    <svg
      viewBox="0 0 60 60"
      width={size}
      height={size}
      role="img"
      aria-label={label}
      className="shrink-0"
    >
      {Array.from({ length: segments }, (_, index) => (
        <path
          key={index}
          d={`M30 30 L${point(index)} A${radius} ${radius} 0 0 1 ${point(index + 1)} Z`}
          className={
            index < filled
              ? 'fill-arcane-400 stroke-ink-950'
              : 'fill-ink-800 stroke-ink-600'
          }
          strokeWidth={1.5}
        />
      ))}
    </svg>
  );
}
