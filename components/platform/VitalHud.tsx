'use client';

export type VitalIcon = 'heart' | 'money' | 'fatigue' | 'beer';

const ICONS: Record<VitalIcon, React.ReactNode> = {
  heart: (
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" />
  ),
  money: (
    <>
      <ellipse cx="12" cy="7.5" rx="8" ry="3.2" />
      <path d="M4 7.5v4c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-4" />
      <path d="M4 12v4c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-4" />
      <path d="M12 4.6v3.8" />
    </>
  ),
  fatigue: (
    <path d="M13.2 2 4 14h6.2L9 22l9.8-12.4h-6.3L13.2 2Z" />
  ),
  beer: (
    <>
      <path d="M6 4h9v13a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V4Z" />
      <path d="M15 7h2.5a2.5 2.5 0 0 1 0 5H15" />
      <path d="M6 8h9" />
      <path d="M9 1.5h4" />
    </>
  ),
};

export function VitalHud({
  title,
  value,
  max,
  icon = 'heart',
  glyph,
}: {
  title: string;
  value: number;
  max?: number;
  icon?: VitalIcon;
  glyph?: string;
}) {
  return (
    <span className={`core-lamp-vital is-${icon}`} title={`${title}: ${value}${max !== undefined ? ` / ${max}` : ''}`}>
      {glyph
        ? <span className="vital-glyph" aria-hidden="true">{glyph}</span>
        : <svg className={`vital-icon vital-${icon}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICONS[icon]}</svg>}
      <b>{value}</b>
    </span>
  );
}
