import React, { useEffect, useId, useRef, useState } from 'react';

export type ChartTone = 'neg' | 'pos' | 'ok' | 'accent';
const toneVar = (t: ChartTone) => `var(--chart-${t})`;

/** Kurva halus yang tidak pernah melewati titik data (monotone cubic). */
function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  if (!n) return '';
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / dx[i]);
  }
  const t = pts.map((_, i) =>
    i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i])
  );
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(
      pts[i + 1][1] -
      t[i + 1] * h
    ).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/** Garis kecil untuk melihat arah naik-turun; angkanya selalu tertulis di dekatnya. */
export const Sparkline: React.FC<{
  values: number[];
  tone?: ChartTone;
  className?: string;
  fill?: boolean;
}> = ({ values, tone = 'accent', className = '', fill = true }) => {
  const id = useId().replace(/:/g, '');
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pts = values.map(
    (v, i) => [2 + (i / (values.length - 1)) * 92, 34 - ((v - min) / span) * 28] as [number, number]
  );
  const line = smoothPath(pts);
  const last = pts[pts.length - 1];
  return (
    <span className={`relative block ${className}`} aria-hidden="true">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="block w-full h-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={toneVar(tone)} stopOpacity="0.32" />
            <stop offset="1" stopColor={toneVar(tone)} stopOpacity="0" />
          </linearGradient>
        </defs>
        {fill && <path d={`${line}L${last[0]},40L${pts[0][0]},40Z`} fill={`url(#${id})`} />}
        <path d={line} fill="none" stroke={toneVar(tone)} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        className="spark-dot"
        style={{ left: `${last[0]}%`, top: `${(last[1] / 40) * 100}%`, background: toneVar(tone), color: toneVar(tone) }}
      />
    </span>
  );
};

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export interface ChartPoint {
  key: string;
  /** Label pendek di sumbu, mis. "12" */
  label: string;
  /** Label lengkap di tooltip, mis. "12 Des 2026" */
  title: string;
  value: number;
}

const shortRp = (v: number) => {
  const a = Math.abs(v);
  const s =
    a >= 1e6
      ? `${(a / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
      : a >= 1e3
      ? `${Math.round(a / 1e3)} rb`
      : `${Math.round(a)}`;
  return v < 0 ? `−${s}` : s;
};

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const r = v / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 3 ? 3 : r <= 4 ? 4 : r <= 5 ? 5 : r <= 8 ? 8 : 10) * p;
}

const labelEvery = (n: number, width: number) => Math.max(1, Math.ceil(n / Math.max(3, Math.floor(width / 46))));

/** Grafik area dengan garis bantu: arahkan atau ketuk untuk memilih tanggal. */
export const AreaChart: React.FC<{
  data: ChartPoint[];
  selectedKey?: string;
  onSelect: (key: string) => void;
  tone?: ChartTone;
  height?: number;
  format: (v: number) => string;
  formatAxis?: (v: number) => string;
  /** Garis mendatar, mis. rata-rata. */
  reference?: { value: number; label: string };
  ariaLabel: string;
}> = ({ data, selectedKey, onSelect, tone = 'accent', height = 232, format, formatAxis = shortRp, reference, ariaLabel }) => {
  const id = useId().replace(/:/g, '');
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const L = 46;
  const R = 12;
  const T = 14;
  const B = 26;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const iw = Math.max(1, width - L - R);
  const ih = height - T - B;
  const x = (i: number) => L + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (v: number) => T + ih - (v / max) * ih;
  const pts = data.map((d, i) => [x(i), y(d.value)] as [number, number]);
  const line = smoothPath(pts);
  const selIdx = data.findIndex((d) => d.key === selectedKey);
  const act = hover ?? selIdx;
  const every = labelEvery(data.length, iw);

  const indexAt = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || data.length < 2) return 0;
    const i = Math.round(((clientX - box.left - L) / iw) * (data.length - 1));
    return Math.min(data.length - 1, Math.max(0, i));
  };

  return (
    <div
      ref={ref}
      className="relative select-none cursor-crosshair rounded-lg"
      style={{ height, touchAction: 'pan-y' }}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={data.length - 1}
      aria-valuenow={Math.max(0, selIdx)}
      aria-valuetext={selIdx >= 0 ? `${data[selIdx].title}: ${format(data[selIdx].value)}` : undefined}
      onPointerMove={(e) => setHover(indexAt(e.clientX))}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => onSelect(data[indexAt(e.clientX)].key)}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const next = data[selIdx + step];
        if (step && next) {
          e.preventDefault();
          onSelect(next.key);
        }
      }}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block" aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={toneVar(tone)} stopOpacity="0.5" />
              <stop offset="1" stopColor={toneVar(tone)} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={width - R} y1={y(max * f)} y2={y(max * f)} stroke="var(--chart-grid)" />
              <text x={L - 8} y={y(max * f) + 4} textAnchor="end" className="chart-tick">
                {formatAxis(max * f)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            i % every === 0 ? (
              <text key={d.key} x={x(i)} y={height - 6} textAnchor="middle" className="chart-tick">
                {d.label}
              </text>
            ) : null
          )}
          {data.length > 1 && (
            <>
              <path d={`${line}L${x(data.length - 1)},${T + ih}L${L},${T + ih}Z`} fill={`url(#${id})`} />
              <path d={line} fill="none" stroke={toneVar(tone)} strokeWidth="2.25" strokeLinecap="round" />
            </>
          )}
          {reference && reference.value > 0 && (
            <>
              <line
                x1={L}
                x2={width - R}
                y1={y(reference.value)}
                y2={y(reference.value)}
                stroke="var(--acct-ink-secondary)"
                strokeWidth="1.25"
                strokeDasharray="6 5"
                opacity="0.75"
              />
              <text x={L + 6} y={y(reference.value) - 7} className="chart-ref">
                {reference.label}
              </text>
            </>
          )}
          {act >= 0 && data[act] && (
            <>
              <line x1={x(act)} x2={x(act)} y1={T} y2={T + ih} stroke={toneVar(tone)} strokeOpacity="0.55" strokeDasharray="3 4" />
              <circle cx={x(act)} cy={y(data[act].value)} r="10" fill={toneVar(tone)} opacity="0.22" />
              <circle cx={x(act)} cy={y(data[act].value)} r="5" fill="var(--chart-dot)" stroke={toneVar(tone)} strokeWidth="2.5" />
            </>
          )}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <div
          className="chart-tip"
          style={{
            left: Math.min(width - 76, Math.max(76, x(hover))),
            top: Math.max(0, y(data[hover].value) - 62),
          }}
        >
          <strong>{format(data[hover].value)}</strong>
          <span>{data[hover].title}</span>
        </div>
      )}
    </div>
  );
};

/** Batang dari nol; nilai minus turun ke bawah bila `diverging`. */
export const DayBars: React.FC<{
  data: ChartPoint[];
  selectedKey?: string;
  onSelect?: (key: string) => void;
  diverging?: boolean;
  height?: number;
  format: (v: number) => string;
  /** Tulis angka di atas batang bila cukup lebar; batang terpilih selalu diberi angka. */
  formatValue?: (v: number) => string;
  reference?: { value: number; label: string };
}> = ({ data, selectedKey, onSelect, diverging, height = 190, format, formatValue, reference }) => {
  const id = useId().replace(/:/g, '');
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const B = 22;
  const T = formatValue ? 24 : 6;
  const ih = height - B - T;
  const max = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  const hasNeg = diverging && data.some((d) => d.value < 0);
  const hasPos = !diverging || data.some((d) => d.value > 0);
  const zero = hasNeg && hasPos ? T + ih / 2 : hasNeg ? T : T + ih;
  const scale = hasNeg && hasPos ? ih / 2 / max : ih / max;
  const slot = width / Math.max(1, data.length);
  const bw = Math.min(26, Math.max(3, slot - (slot > 14 ? 6 : 2)));
  const every = labelEvery(data.length, width);

  return (
    <div ref={ref} className="relative" style={{ height }} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible" role="img" aria-label="Grafik batang per tanggal">
          <defs>
            {(['neg', 'pos', 'accent'] as ChartTone[]).map((t) => (
              <linearGradient key={t} id={`${id}${t}`} x1="0" y1={t === 'neg' && diverging ? '1' : '0'} x2="0" y2={t === 'neg' && diverging ? '0' : '1'}>
                <stop offset="0" stopColor={toneVar(t)} />
                <stop offset="1" stopColor={t === 'accent' ? 'var(--chart-accent-2)' : toneVar(t)} stopOpacity={t === 'accent' ? 0.55 : 0.4} />
              </linearGradient>
            ))}
          </defs>
          <line x1="0" x2={width} y1={zero} y2={zero} stroke="var(--chart-grid)" />
          {data.map((d, i) => {
            const h = Math.max(d.value === 0 ? 0 : 2, Math.abs(d.value) * scale);
            const t: ChartTone = !diverging ? 'accent' : d.value < 0 ? 'neg' : 'pos';
            const dim = hover !== null ? hover !== i : selectedKey ? selectedKey !== d.key : false;
            const bx = i * slot + (slot - bw) / 2;
            return (
              <g key={d.key}>
                <rect
                  x={bx}
                  y={d.value < 0 ? zero : zero - h}
                  width={bw}
                  height={h}
                  rx={Math.min(4, bw / 2)}
                  fill={`url(#${id}${t})`}
                  opacity={dim ? 0.55 : 1}
                />
                {i % every === 0 && (
                  <text x={i * slot + slot / 2} y={height - 5} textAnchor="middle" className="chart-tick">
                    {d.label}
                  </text>
                )}
                <rect
                  x={i * slot}
                  y={0}
                  width={slot}
                  height={height}
                  fill="transparent"
                  className={onSelect ? 'cursor-pointer' : ''}
                  onPointerEnter={() => setHover(i)}
                  onClick={() => (onSelect ? onSelect(d.key) : setHover(i))}
                />
              </g>
            );
          })}
          {reference && reference.value > 0 && !diverging && (
            <g pointerEvents="none">
              <line x1="0" x2={width} y1={zero - reference.value * scale} y2={zero - reference.value * scale} stroke="var(--acct-ink)" strokeWidth="1.25" strokeDasharray="6 5" opacity="0.7" />
            </g>
          )}
          {formatValue &&
            data.map((d, i) =>
              slot >= 34 || selectedKey === d.key ? (
                <text
                  key={d.key}
                  x={Math.min(width - 16, Math.max(16, i * slot + slot / 2))}
                  y={zero - Math.abs(d.value) * scale - 7}
                  textAnchor="middle"
                  pointerEvents="none"
                  className={selectedKey === d.key ? 'bar-value is-on' : 'bar-value'}
                >
                  {formatValue(d.value)}
                </text>
              ) : null
            )}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <div className="chart-tip" style={{ left: Math.min(width - 76, Math.max(76, hover * slot + slot / 2)), top: 0 }}>
          <strong>{format(data[hover].value)}</strong>
          <span>{data[hover].title}</span>
        </div>
      )}
    </div>
  );
};

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  text: string;
}

/** Donat + daftar. Warna mengikuti urutan kunci, bukan peringkat. */
export const Donut: React.FC<{
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  onSelect?: (key: string) => void;
}> = ({ slices, centerLabel, centerValue, onSelect }) => {
  const [hover, setHover] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const order = [...slices].map((s) => s.key).sort();
  const color = (key: string) => {
    const i = order.indexOf(key);
    return i < 4 ? `var(--cat-${i + 1})` : 'var(--cat-other)';
  };
  const C = 2 * Math.PI * 46;
  let acc = 0;
  return (
    <div className="donut">
      <div className="relative w-[168px] h-[168px] shrink-0 mx-auto">
        <svg viewBox="0 0 108 108" className="w-full h-full -rotate-90" aria-hidden="true">
          {slices.map((s) => {
            const len = (s.value / total) * C;
            const el = (
              <circle
                key={s.key}
                cx="54"
                cy="54"
                r="46"
                fill="none"
                stroke={color(s.key)}
                strokeWidth={hover === s.key ? 15 : 12}
                strokeDasharray={`${Math.max(0.5, len - (slices.length > 1 ? 1.5 : 0))} ${C}`}
                strokeDashoffset={-acc}
                opacity={hover && hover !== s.key ? 0.45 : 1}
                onPointerEnter={() => setHover(s.key)}
                onPointerLeave={() => setHover(null)}
              />
            );
            acc += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center pointer-events-none">
          <span className="text-[12px] acct-muted">{centerLabel}</span>
          <span className="text-[16px] font-bold acct-ink leading-tight">{centerValue}</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1">
        {slices.map((s) => {
          const inner = (
            <>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color(s.key) }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold acct-ink leading-snug break-words">{s.label}</span>
                <span className="block text-[12px] acct-muted tabular-nums">{s.text}</span>
              </span>
              <span className="text-[15px] font-bold acct-ink tabular-nums">{s.value / total < 0.01 ? '<1' : Math.round((s.value / total) * 100)}%</span>
            </>
          );
          const shared = {
            className: 'donut-row',
            onPointerEnter: () => setHover(s.key),
            onPointerLeave: () => setHover(null),
          };
          return (
            <li key={s.key}>
              {onSelect ? (
                <button type="button" onClick={() => onSelect(s.key)} {...shared}>
                  {inner}
                </button>
              ) : (
                <div {...shared}>{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
