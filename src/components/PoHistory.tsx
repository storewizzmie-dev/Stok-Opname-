import React, { useMemo, useRef, useState } from 'react';
import { BarChart3, CalendarDays, ChartSpline, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DAYS_ID,
  addDaysIso,
  formatCompactDayDateId,
  formatShortDayDateId,
  getDayOfWeekUtc,
  type PoItemDefinition,
} from '../lib/poEngine';
import { AreaChart, DayBars, Sparkline, type ChartPoint } from './Charts';

interface PoHistoryProps {
  itemDefs: PoItemDefinition[];
  usageByDate: Record<string, Record<string, number>>;
  /** Tanggal terbaru lebih dulu. */
  datesDesc: string[];
  sales: Record<string, number>;
  outliers: Set<string>;
  targetDate: string;
}

const WEEK = [1, 2, 3, 4, 5, 6, 0];

type ChartView = 'garis' | 'batang' | 'kalender';
const VIEWS: { id: ChartView; label: string; icon: React.ReactNode }[] = [
  { id: 'garis', label: 'Garis', icon: <ChartSpline /> },
  { id: 'batang', label: 'Batang', icon: <BarChart3 /> },
  { id: 'kalender', label: 'Kalender', icon: <CalendarDays /> },
];
const VIEW_KEY = 'po_chart_view';

/** Bahan yang pemakaiannya di bawah 1 kg sehari ditulis dalam gram supaya tidak jadi 0,0sekian. */
const unitOf = (max: number) => (max < 1 ? 'gram' : 'kg');
const num = (v: number, unit: string) => {
  const n = unit === 'gram' ? v * 1000 : v;
  return n.toLocaleString('id-ID', { maximumFractionDigits: n >= 100 || (unit === 'gram' && n >= 10) ? 0 : 1 });
};
const juta = (v?: number) =>
  v && v > 0 ? `Rp ${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : 'Tanpa data';
const rp = (v?: number) => (v && v > 0 ? `Rp ${Math.round(v).toLocaleString('id-ID')}` : 'Tidak ada data');
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export const PoHistory: React.FC<PoHistoryProps> = ({
  itemDefs,
  usageByDate,
  datesDesc,
  sales,
  outliers,
  targetDate,
}) => {
  const [limit, setLimit] = useState(14);
  const [dow, setDow] = useState<number | null>(null);
  const [itemName, setItemName] = useState(itemDefs[0]?.name ?? '');
  const [pickedDate, setPickedDate] = useState('');
  const chartRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const [view, setView] = useState<ChartView>(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY) as ChartView;
      return VIEWS.some((x) => x.id === v) ? v : 'garis';
    } catch {
      return 'garis';
    }
  });
  const pickView = (v: ChartView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Tidak tersimpan pun tidak apa-apa
    }
  };

  // Sama dengan hitungan saran PO: pemakaian POS ditambah susut es bila ada.
  const usageOf = (def: PoItemDefinition, date: string) =>
    (usageByDate[date]?.[def.sourceKey] || 0) * def.factor * (1 + (def.shrinkagePct ?? 0) / 100);

  const dates = useMemo(
    () => datesDesc.filter((d) => dow === null || getDayOfWeekUtc(d) === dow).slice(0, limit),
    [datesDesc, dow, limit]
  );
  const asc = useMemo(() => [...dates].reverse(), [dates]);

  const columns = useMemo(
    () =>
      itemDefs.map((def) => {
        const values = asc.map((d) => usageOf(def, d));
        const max = Math.max(0, ...values);
        return { def, values, avg: mean(values), max, unit: unitOf(max) };
      }),
    // usageOf hanya bergantung pada usageByDate
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [itemDefs, asc, usageByDate]
  );

  // Tanggal yang penjualannya jauh dari biasa; tidak dipakai untuk patokan PO.
  const normalSales = useMemo(
    () => mean(datesDesc.filter((d) => !outliers.has(d)).map((d) => sales[d]).filter((v) => v > 0)),
    [datesDesc, outliers, sales]
  );
  const unusual = (d: string) =>
    !outliers.has(d) ? '' : !(sales[d] > 0) || !normalSales ? 'Tak biasa' : sales[d] < normalSales ? 'Sepi' : 'Ramai';

  const itemIdx = Math.max(0, columns.findIndex((c) => c.def.name === itemName));
  const col = columns[itemIdx];
  const activeDate = asc.includes(pickedDate) ? pickedDate : asc[asc.length - 1] ?? '';
  const activeVal = col && activeDate ? col.values[asc.indexOf(activeDate)] : 0;

  const targetDow = getDayOfWeekUtc(targetDate);
  const sameDay = useMemo(() => {
    if (!col) return [];
    return datesDesc
      .filter((d) => d < targetDate && !outliers.has(d) && getDayOfWeekUtc(d) === targetDow)
      .slice(0, 4)
      .map((d) => ({ date: d, value: usageOf(col.def, d) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [col, datesDesc, targetDate, targetDow, usageByDate, outliers]);

  const pickItem = (name: string, scroll = false) => {
    setItemName(name);
    if (scroll) chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const stepItem = (n: number) => pickItem(columns[(itemIdx + n + columns.length) % columns.length].def.name);

  const unit = col?.unit ?? 'kg';
  const amount = (v: number) => `${num(v, unit)} ${unit}`;
  const points: ChartPoint[] = [];
  const multiMonth = asc.length > 0 && asc[0].slice(0, 7) !== asc[asc.length - 1].slice(0, 7);
  if (col)
    asc.forEach((d, i) =>
      points.push({
        key: d,
        label: multiMonth ? `${Number(d.slice(8))}/${Number(d.slice(5, 7))}` : String(Number(d.slice(8))),
        title: formatShortDayDateId(d),
        value: col.values[i],
      })
    );

  const onBodyScroll = () => {
    const el = bodyRef.current;
    if (!el) return;
    if (headRef.current) headRef.current.scrollLeft = el.scrollLeft;
    const next = { start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 };
    setEdge((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  };
  const slide = (dir: 1 | -1) => {
    const el = bodyRef.current;
    const first = el?.querySelector('tbody th')?.getBoundingClientRect().width ?? 0;
    el?.scrollBy({ left: dir * (el.clientWidth - first), behavior: 'smooth' });
  };

  const maxIdx = col ? col.values.indexOf(col.max) : -1;
  const pack = (v: number) =>
    col?.def.packSizeKg
      ? `${(v / col.def.packSizeKg).toLocaleString('id-ID', { maximumFractionDigits: 1 })} pack`
      : '';

  return (
    <div className="space-y-3 lg:space-y-4">
      {/* Saringan: berlaku untuk grafik dan tabel */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="acct-seg !grid grid-cols-3" role="group" aria-label="Jumlah hari">
          {(
            [
              [7, '7 hari'],
              [14, '14 hari'],
              [9999, 'Semua'],
            ] as const
          ).map(([n, label]) => (
            <button
              key={n}
              type="button"
              data-active={limit === n}
              aria-pressed={limit === n}
              onClick={() => setLimit(n)}
              className="acct-seg-btn"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="h-scroll gap-2" role="group" aria-label="Saring nama hari">
          {[null, ...WEEK].map((d) => (
            <button
              key={String(d)}
              type="button"
              aria-pressed={dow === d}
              onClick={() => setDow(d)}
              className={`${dow === d ? 'acct-btn-primary' : 'acct-btn-outline'} shrink-0 px-3.5 text-[14px] cursor-pointer`}
            >
              {d === null ? 'Semua hari' : DAYS_ID[d]}
            </button>
          ))}
        </div>
      </div>

      {!col || asc.length === 0 ? (
        <section className="panel px-4 py-12 text-center text-[14px] acct-sec">
          Tidak ada data untuk hari yang dipilih.
        </section>
      ) : (
        <>
          {/* Grafik satu bahan */}
          <section ref={chartRef} className="panel p-4 lg:p-5 scroll-mt-20 lg:scroll-mt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="panel-title">Pemakaian {col.def.name}</h2>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
                  <span className="text-[28px] lg:text-[32px] font-bold tracking-tight leading-tight acct-ink tabular-nums">
                    {amount(activeVal)}
                  </span>
                  <span className="text-[13px] acct-sec">
                    {formatShortDayDateId(activeDate)}
                    {pack(activeVal) ? `, ${pack(activeVal)}` : ''}
                  </span>
                </div>
                <div className="text-[13px] acct-muted">Net Sales {rp(sales[activeDate])}</div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" className="icon-btn" onClick={() => stepItem(-1)} aria-label="Bahan sebelumnya">
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button type="button" className="icon-btn" onClick={() => stepItem(1)} aria-label="Bahan berikutnya">
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-3 acct-seg !grid grid-cols-3 sm:max-w-[360px]" role="group" aria-label="Tampilan grafik">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  data-active={view === v.id}
                  aria-pressed={view === v.id}
                  onClick={() => pickView(v.id)}
                  className="acct-seg-btn !px-2 [&>svg]:w-4 [&>svg]:h-4"
                >
                  {v.icon}
                  {v.label}
                </button>
              ))}
            </div>

            <div className="mt-3">
              {view === 'garis' && (
                <AreaChart
                  data={points}
                  selectedKey={activeDate}
                  onSelect={setPickedDate}
                  format={amount}
                  formatAxis={(v) => num(v, unit)}
                  reference={{ value: col.avg, label: `Rata-rata ${amount(col.avg)}` }}
                  ariaLabel={`Pemakaian ${col.def.name} per tanggal`}
                />
              )}
              {view === 'batang' && (
                <>
                  <DayBars
                    data={points}
                    height={240}
                    selectedKey={activeDate}
                    onSelect={setPickedDate}
                    format={amount}
                    formatValue={(v) => num(v, unit)}
                    reference={{ value: col.avg, label: '' }}
                  />
                  <p className="mt-1 text-[12px] acct-muted">Garis putus-putus: rata-rata {amount(col.avg)} per hari.</p>
                </>
              )}
              {view === 'kalender' && (
                <UsageCalendar
                  points={points}
                  max={col.max}
                  unit={unit}
                  selectedKey={activeDate}
                  onSelect={setPickedDate}
                />
              )}
            </div>

            <dl className="mt-3 grid grid-cols-2 lg:grid-cols-[1fr_1fr_2fr] gap-2.5">
              <div className="mf-metric-cell">
                <dt className="text-[12px] acct-muted">Rata-rata per hari</dt>
                <dd className="text-[17px] font-bold acct-ink tabular-nums">{amount(col.avg)}</dd>
                {pack(col.avg) && <dd className="text-[12px] acct-muted">{pack(col.avg)}</dd>}
              </div>
              <div className="mf-metric-cell">
                <dt className="text-[12px] acct-muted">Paling banyak</dt>
                <dd className="text-[17px] font-bold acct-ink tabular-nums">{amount(col.max)}</dd>
                <dd className="text-[12px] acct-muted">{formatCompactDayDateId(asc[maxIdx])}</dd>
              </div>
              {sameDay.length > 0 && (
                <div className="mf-metric-cell col-span-2 lg:col-span-1 !border-[var(--acct-lime-border)]">
                  <dt className="text-[12px] acct-sec">
                    Patokan PO {formatShortDayDateId(targetDate)}: rata-rata {sameDay.length} hari {DAYS_ID[targetDow]}{' '}
                    terakhir
                  </dt>
                  <dd className="text-[17px] font-bold acct-lime tabular-nums">
                    {amount(mean(sameDay.map((s) => s.value)))}
                  </dd>
                  <dd className="text-[12px] acct-muted tabular-nums">
                    {sameDay.map((s) => `${Number(s.date.slice(8))}/${Number(s.date.slice(5, 7))}: ${num(s.value, unit)}`).join('  ·  ')}
                  </dd>
                </div>
              )}
            </dl>
            {(col.def.shrinkagePct ?? 0) > 0 && (
              <p className="mt-2.5 text-[12px] acct-muted">Sudah termasuk susut es {col.def.shrinkagePct}%.</p>
            )}

            <h3 className="mt-4 mb-2 text-[14px] font-bold acct-ink">Pilih bahan</h3>
            <div className="h-scroll gap-2 lg:!grid lg:grid-cols-7">
              {columns.map((c) => {
                const on = c.def.name === col.def.name;
                return (
                  <button
                    key={c.def.name}
                    type="button"
                    aria-pressed={on}
                    data-active={on}
                    onClick={() => pickItem(c.def.name)}
                    className="item-card"
                  >
                    <span className="block text-[13px] font-semibold acct-ink truncate">{c.def.name}</span>
                    <span className="block text-[12px] acct-muted tabular-nums">{num(c.avg, c.unit)} {c.unit}/hari</span>
                    <Sparkline values={c.values} className="h-7 mt-1.5" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tabel: kepala kolom menempel di atas layar, badan digeser ke samping */}
          <section className="panel usage" aria-label="Tabel pemakaian bahan">
            <div className="panel-head !flex-nowrap">
              <div>
                <h2 className="panel-title">Tabel pemakaian per tanggal</h2>
                <p className="panel-sub">Geser, atau tekan panah untuk bahan lain.</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="icon-btn" disabled={edge.start} onClick={() => slide(-1)} aria-label="Bahan sebelumnya di tabel">
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button type="button" className="icon-btn" disabled={edge.end} onClick={() => slide(1)} aria-label="Bahan berikutnya di tabel">
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="usage-head" ref={headRef}>
              <div className="usage-corner">
                Tanggal
                <span>Net Sales</span>
              </div>
              {columns.map((c) => (
                <button
                  key={c.def.name}
                  type="button"
                  data-active={c.def.name === col.def.name}
                  onClick={() => pickItem(c.def.name, true)}
                  aria-label={`Lihat grafik ${c.def.name}`}
                >
                  {c.def.name}
                  <span>{c.unit}</span>
                </button>
              ))}
            </div>

            <div className="usage-body" ref={bodyRef} onScroll={onBodyScroll} data-lenis-prevent tabIndex={0} role="region" aria-label="Isi tabel, bisa digeser ke samping">
              <table>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">Tanggal dan Net Sales</th>
                    {columns.map((c) => (
                      <th key={c.def.name} scope="col">
                        {c.def.name} ({c.unit})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="is-avg">
                    <th scope="row">
                      Rata-rata
                      <span>{juta(mean(dates.map((d) => sales[d]).filter((v) => v > 0)))}</span>
                    </th>
                    {columns.map((c) => (
                      <td key={c.def.name}>{num(c.avg, c.unit)}</td>
                    ))}
                  </tr>
                  {dates.map((d, r) => {
                    const day = getDayOfWeekUtc(d);
                    return (
                      <tr key={d} data-weekend={day === 0 || day === 6} data-active={d === activeDate}>
                        <th scope="row">
                          {formatCompactDayDateId(d)}
                          <span>
                            {juta(sales[d])}
                            {unusual(d) && <em>{unusual(d)}</em>}
                          </span>
                        </th>
                        {columns.map((c) => {
                          const v = c.values[asc.length - 1 - r];
                          return (
                            <td
                              key={c.def.name}
                              data-high={v > c.avg}
                              onClick={() => {
                                setPickedDate(d);
                                pickItem(c.def.name);
                              }}
                            >
                              {num(v, c.unit)}
                              <i aria-hidden="true">
                                <b style={{ width: `${c.max > 0 ? (v / c.max) * 100 : 0}%` }} />
                              </i>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-4 py-3 text-[12px] acct-muted border-t acct-border-subtle">
              Angka tebal = di atas rata-rata. Garis di bawah angka makin panjang, pemakaian makin banyak.
            </p>
          </section>
        </>
      )}
    </div>
  );
};

/** Kalender Senin–Minggu: pola hari ramai terlihat dari kolomnya. */
const UsageCalendar: React.FC<{
  points: ChartPoint[];
  max: number;
  unit: string;
  selectedKey: string;
  onSelect: (key: string) => void;
}> = ({ points, max, unit, selectedKey, onSelect }) => {
  const byDate = new Map(points.map((p) => [p.key, p]));
  const offset = (d: string) => (getDayOfWeekUtc(d) + 6) % 7;
  const first = points[0].key;
  const last = points[points.length - 1].key;
  const cells: string[] = [];
  for (let d = addDaysIso(first, -offset(first)); d <= last || cells.length % 7 !== 0; d = addDaysIso(d, 1)) cells.push(d);

  return (
    <div>
      <div className="cal-grid">
        {WEEK.map((d) => (
          <div key={d} className="cal-head">
            {DAYS_ID[d].slice(0, 3)}
          </div>
        ))}
        {cells.map((d) => {
          const p = byDate.get(d);
          if (!p) return <div key={d} className="cal-cell is-empty" aria-hidden="true" />;
          return (
            <button
              key={d}
              type="button"
              className="cal-cell"
              aria-pressed={d === selectedKey}
              data-active={d === selectedKey}
              aria-label={`${p.title}: ${num(p.value, unit)} ${unit}`}
              style={{ '--heat': `${Math.round(max > 0 ? 8 + (p.value / max) ** 1.6 * 52 : 8)}%` } as React.CSSProperties}
              onClick={() => onSelect(d)}
            >
              <span>{p.label}</span>
              <strong>{num(p.value, unit)}</strong>
            </button>
          );
        })}
        {WEEK.map((d) => {
          const vals = points.filter((p) => getDayOfWeekUtc(p.key) === d).map((p) => p.value);
          return (
            <div key={`avg-${d}`} className="cal-avg">
              {vals.length ? num(mean(vals), unit) : '–'}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[12px] acct-muted">Baris bawah: rata-rata tiap nama hari, dalam {unit}.</p>
    </div>
  );
};
