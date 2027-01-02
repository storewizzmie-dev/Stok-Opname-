import React, { type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Sparkline, type ChartTone } from './Charts';

export type MindflowTone = 'lime' | 'neg' | 'warn' | 'neutral';

function toneTextCls(tone: MindflowTone): string {
  if (tone === 'neg') return 'acct-neg';
  if (tone === 'warn') return 'acct-warn';
  if (tone === 'neutral') return 'acct-ink';
  return 'acct-lime';
}

/** Baris atas halaman: satu kalimat keterangan + tombol aksi. Judul halaman ada di bilah atas. */
export const PageBar: React.FC<{ children: ReactNode; actions?: ReactNode }> = ({
  children,
  actions,
}) => (
  <div className="pg-bar">
    <p className="pg-bar-sub">{children}</p>
    {actions && <div className="pg-bar-actions">{actions}</div>}
  </div>
);

type StatTone = MindflowTone | 'pos' | 'ok';

/** Satu kartu angka. Letakkan di dalam `.stat-strip`. */
export const StatCell: React.FC<{
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: StatTone;
  icon?: ReactNode;
  spark?: number[];
  active?: boolean;
  onClick?: () => void;
}> = ({ label, value, note, tone = 'neutral', icon, spark, active, onClick }) => {
  const valueCls =
    tone === 'pos' ? 'acct-pos' : tone === 'ok' || tone === 'lime' ? 'acct-ok' : toneTextCls(tone);
  const chartTone: ChartTone =
    tone === 'neg' ? 'neg' : tone === 'pos' ? 'pos' : tone === 'ok' || tone === 'lime' ? 'ok' : 'accent';
  const body = (
    <>
      <span className="stat-top">
        {icon && (
          <span className="stat-icon" data-tone={chartTone} aria-hidden="true">
            {icon}
          </span>
        )}
        <span className="stat-label">{label}</span>
      </span>
      <span className={`stat-value block ${valueCls}`}>{value}</span>
      {note && <span className="stat-note block">{note}</span>}
      {spark && spark.length > 1 && <Sparkline values={spark} tone={chartTone} className="stat-spark w-full" />}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} data-active={active} aria-pressed={active} className="stat-cell">
      {body}
    </button>
  ) : (
    <div className="stat-cell">{body}</div>
  );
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

/** Grafik batang sederhana; nilai ditulis di atas batang bila batangnya sedikit. */
export const LimeVerticalBarChart: React.FC<{
  data: LimeBarDatum[];
  onSelect?: (key: string) => void;
  height?: number;
  emptyText?: string;
}> = ({ data, onSelect, height = 136, emptyText = 'Belum ada data grafik.' }) => {
  if (!data.length) {
    return <div className="py-8 text-center text-[13px] acct-muted">{emptyText}</div>;
  }
  const maxAbs = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const anyActive = data.some((d) => d.active);

  return (
    <div className="bars" style={{ height }}>
      {data.map((d) => {
        const pct = Math.round((Math.abs(d.value) / maxAbs) * 100);
        const style = {
          '--bar': d.tone === 'neutral' ? 'var(--cat-other)' : d.tone === 'neg' ? 'var(--chart-neg)' : d.tone === 'warn' ? 'var(--acct-warn)' : 'linear-gradient(180deg, var(--chart-accent), var(--chart-accent-2))',
        } as React.CSSProperties;
        const body = (
          <>
            {data.length <= 6 && (
              <span className="whitespace-nowrap !text-[12px] font-semibold acct-ink">{d.displayValue}</span>
            )}
            <i style={{ height: `calc(${pct}% * 0.78)` }} />
            <span className={data.length <= 6 ? '!h-auto min-h-[28px] text-center leading-tight' : 'whitespace-nowrap'}>
              {d.label}
            </span>
          </>
        );
        const shared = {
          className: 'bar-col',
          style,
          title: `${d.label}: ${d.displayValue}`,
          'data-active': anyActive ? Boolean(d.active) : true,
        };
        return onSelect ? (
          <button key={d.key} type="button" onClick={() => onSelect(d.key)} {...shared}>
            {body}
          </button>
        ) : (
          <div key={d.key} {...shared}>
            {body}
          </div>
        );
      })}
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
