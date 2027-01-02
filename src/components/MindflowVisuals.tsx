import React, { type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export type MindflowTone = 'lime' | 'neg' | 'warn' | 'neutral';

function toneStroke(tone: MindflowTone): string {
  if (tone === 'neg') return 'var(--acct-neg)';
  if (tone === 'warn') return 'var(--acct-warn)';
  if (tone === 'neutral') return 'var(--acct-ink-muted)';
  return 'var(--acct-lime)';
}

function toneTextCls(tone: MindflowTone): string {
  if (tone === 'neg') return 'acct-neg';
  if (tone === 'warn') return 'acct-warn';
  if (tone === 'neutral') return 'acct-ink';
  return 'acct-lime';
}

/**
 * Circular Progress Ring inspired by the MindFlow reference dashboard
 * ("Today's Progress" rings: bright lime stroke on dark track, crisp tabular metric inside).
 */
export const ProgressRingMetric: React.FC<{
  percent: number;
  centerText: string;
  centerSub?: string;
  label: string;
  detail?: string;
  tone?: MindflowTone;
  size?: number;
  onClick?: () => void;
}> = ({
  percent,
  centerText,
  centerSub,
  label,
  detail,
  tone = 'lime',
  size = 86,
  onClick,
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const strokeWidth = 6.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const content = (
    <div className="flex flex-col items-center text-center gap-2">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--acct-track)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={toneStroke(tone)}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <span className={`acct-num text-[14px] sm:text-[15px] font-extrabold leading-none ${toneTextCls(tone)}`}>
            {centerText}
          </span>
          {centerSub && (
            <span className="text-[9.5px] font-semibold acct-muted mt-1 leading-none">
              {centerSub}
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <div className="text-[12px] font-bold acct-ink leading-snug">{label}</div>
        {detail && (
          <div className="text-[11px] acct-muted leading-snug mt-0.5">{detail}</div>
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="mf-metric-cell w-full cursor-pointer text-center hover:border-[var(--acct-lime-border)] transition-colors"
      >
        {content}
      </button>
    );
  }

  return <div className="mf-metric-cell w-full">{content}</div>;
};

export interface LimeBarDatum {
  key: string;
  label: string;
  value: number;
  displayValue: string;
  tone?: MindflowTone;
  active?: boolean;
  sublabel?: string;
}

/**
 * Rounded Vertical Lime Bar Chart inspired by MindFlow's "06. Analytics Screen".
 * Renders directly inline with full labels and clickable bar focus (no popups).
 */
export const LimeVerticalBarChart: React.FC<{
  data: LimeBarDatum[];
  onSelect?: (key: string) => void;
  height?: number;
  emptyText?: string;
}> = ({ data, onSelect, height = 136, emptyText = 'Belum ada data grafik.' }) => {
  if (!data.length) {
    return (
      <div className="py-8 text-center text-[12.5px] acct-muted">
        {emptyText}
      </div>
    );
  }

  const maxAbs = Math.max(
    ...data.map((d) => Math.abs(d.value)),
    1
  );

  return (
    <div className="space-y-2">
      <div
        className="grid gap-1.5 sm:gap-2 items-end pt-3 px-1"
        style={{
          gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
          height: `${height}px`,
        }}
      >
        {data.map((d) => {
          const pct = Math.max(8, Math.round((Math.abs(d.value) / maxAbs) * 100));
          const tone = d.tone ?? 'lime';
          const barBg =
            tone === 'neg'
              ? 'linear-gradient(180deg, var(--acct-neg) 0%, rgba(255, 107, 107, 0.35) 100%)'
              : tone === 'warn'
              ? 'linear-gradient(180deg, var(--acct-warn) 0%, rgba(251, 191, 36, 0.35) 100%)'
              : 'linear-gradient(180deg, var(--acct-lime-bright) 0%, rgba(126, 232, 68, 0.35) 100%)';

          const Comp = onSelect ? 'button' : 'div';
          return (
            <Comp
              key={d.key}
              {...(onSelect
                ? {
                    type: 'button' as const,
                    onClick: () => onSelect(d.key),
                  }
                : {})}
              title={`${d.label}: ${d.displayValue}`}
              className={`h-full flex flex-col items-center justify-end gap-1.5 group min-w-0 ${
                onSelect ? 'cursor-pointer' : ''
              }`}
            >
              <div className="w-full flex-1 flex items-end justify-center">
                <div
                  className={`w-full max-w-[26px] rounded-full transition-all duration-300 ${
                    d.active
                      ? 'ring-2 ring-[var(--acct-ink)] ring-offset-1 ring-offset-[var(--acct-surface)]'
                      : 'opacity-90 group-hover:opacity-100'
                  }`}
                  style={{
                    height: `${pct}%`,
                    background: barBg,
                  }}
                />
              </div>
              <span
                className={`text-[10.5px] leading-none acct-num ${
                  d.active ? 'font-bold acct-lime' : 'acct-muted'
                }`}
              >
                {d.label}
              </span>
            </Comp>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Inline Expandable Drawer — reveals deep breakdowns directly inside the page
 * rather than forcing modal popups.
 */
export const InlineExpandBox: React.FC<{
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  rightBadge?: ReactNode;
  children: ReactNode;
}> = ({ title, subtitle, open, onToggle, rightBadge, children }) => (
  <div className="acct-sheet overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer hover:bg-[var(--acct-surface-hover)] transition-colors"
    >
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-bold acct-ink leading-snug">{title}</div>
        {subtitle && (
          <div className="text-[11.5px] acct-muted mt-0.5 leading-snug">{subtitle}</div>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {rightBadge}
        <ChevronDown
          className={`w-4 h-4 acct-lime transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </div>
    </button>
    {open && (
      <div className="px-4 pb-4 pt-3 border-t border-[var(--acct-border-subtle)]">
        {children}
      </div>
    )}
  </div>
);
