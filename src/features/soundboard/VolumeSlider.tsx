import { useT } from '@/i18n/useT';

export function VolumeSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useT();
  const percent = Math.round(value * 100);
  return (
    <label className="flex max-w-full flex-wrap items-center gap-2 text-sm text-ink-300">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={t('soundboard.volumeValue', { value: percent })}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        className="w-32 accent-arcane-500"
      />
      <span className="w-10 text-right tabular-nums" aria-hidden="true">
        {percent}%
      </span>
    </label>
  );
}
