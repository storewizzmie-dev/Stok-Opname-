import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DAYS_ID,
  formatCompactDayDateId,
  formatShortDayDateId,
  getDayOfWeekUtc,
  type PoItemDefinition,
} from '../lib/poEngine';
import { AreaChart, Sparkline } from './Charts';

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

/** Angka kg gaya Indonesia; jumlah kecil diberi desimal lebih supaya tidak jadi 0. */
const kg = (v: number) =>
  v === 0
    ? '0'
    : v.toLocaleString('id-ID', { maximumFractionDigits: v < 0.1 ? 3 : v < 1 ? 2 : 1 });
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
        return { def, values, avg: mean(values), max: Math.max(0, ...values) };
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

  const multiMonth = asc.length > 0 && asc[0].slice(0, 7) !== asc[asc.length - 1].slice(0, 7);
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
                    {kg(activeVal)} kg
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

            <div className="mt-3">
              <AreaChart
                data={asc.map((d, i) => ({
                  key: d,
                  label: multiMonth ? `${Number(d.slice(8))}/${Number(d.slice(5, 7))}` : String(Number(d.slice(8))),
                  title: formatShortDayDateId(d),
                  value: col.values[i],
                }))}
                selectedKey={activeDate}
                onSelect={setPickedDate}
                format={(v) => `${kg(v)} kg`}
                formatAxis={kg}
                reference={{ value: col.avg, label: `Rata-rata ${kg(col.avg)} kg` }}
                ariaLabel={`Pemakaian ${col.def.name} per tanggal`}
              />
            </div>

            <dl className="mt-3 grid grid-cols-2 lg:grid-cols-[1fr_1fr_2fr] gap-2.5">
              <div className="mf-metric-cell">
                <dt className="text-[12px] acct-muted">Rata-rata per hari</dt>
                <dd className="text-[17px] font-bold acct-ink tabular-nums">{kg(col.avg)} kg</dd>
                {pack(col.avg) && <dd className="text-[12px] acct-muted">{pack(col.avg)}</dd>}
              </div>
              <div className="mf-metric-cell">
                <dt className="text-[12px] acct-muted">Paling banyak</dt>
                <dd className="text-[17px] font-bold acct-ink tabular-nums">{kg(col.max)} kg</dd>
                <dd className="text-[12px] acct-muted">{formatCompactDayDateId(asc[maxIdx])}</dd>
              </div>
              {sameDay.length > 0 && (
                <div className="mf-metric-cell col-span-2 lg:col-span-1 !border-[var(--acct-lime-border)]">
                  <dt className="text-[12px] acct-sec">
                    Patokan PO {formatShortDayDateId(targetDate)}: rata-rata {sameDay.length} hari {DAYS_ID[targetDow]}{' '}
                    terakhir
                  </dt>
                  <dd className="text-[17px] font-bold acct-lime tabular-nums">
                    {kg(mean(sameDay.map((s) => s.value)))} kg
                  </dd>
                  <dd className="text-[12px] acct-muted tabular-nums">
                    {sameDay.map((s) => `${Number(s.date.slice(8))}/${Number(s.date.slice(5, 7))}: ${kg(s.value)}`).join('  ·  ')}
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
                    <span className="block text-[12px] acct-muted tabular-nums">{kg(c.avg)} kg/hari</span>
                    <Sparkline values={c.values} className="h-7 mt-1.5" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tabel geser */}
          <section className="panel overflow-hidden">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Tabel pemakaian bahan (kg)</h2>
                <p className="panel-sub">Geser ke samping untuk bahan lain. Warna makin terang, pemakaian makin banyak.</p>
              </div>
            </div>
            <div className="usage-scroll" data-lenis-prevent tabIndex={0} role="region" aria-label="Tabel pemakaian bahan, bisa digeser">
              <table className="usage-table">
                <thead>
                  <tr>
                    <th scope="col">
                      Tanggal
                      <span>Net Sales</span>
                    </th>
                    {columns.map((c) => (
                      <th key={c.def.name} scope="col" data-active={c.def.name === col.def.name}>
                        <button
                          type="button"
                          onClick={() => pickItem(c.def.name, true)}
                          aria-label={`Lihat grafik ${c.def.name}`}
                        >
                          {c.def.name}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="avg-row">
                    <th scope="row">
                      Rata-rata
                      <span>{rp(mean(dates.map((d) => sales[d]).filter((v) => v > 0)))}</span>
                    </th>
                    {columns.map((c) => (
                      <td key={c.def.name}>{kg(c.avg)}</td>
                    ))}
                  </tr>
                  {dates.map((d, r) => (
                    <tr key={d} data-active={d === activeDate}>
                      <th scope="row">
                        {formatCompactDayDateId(d)}
                        {unusual(d) && <em>{unusual(d)}</em>}
                        <span>{rp(sales[d])}</span>
                      </th>
                      {columns.map((c) => {
                        const v = c.values[asc.length - 1 - r];
                        return (
                          <td
                            key={c.def.name}
                            data-active={c.def.name === col.def.name}
                            style={{ '--heat': c.max > 0 ? `${Math.round((v / c.max) ** 2 * 62)}%` : '0%' } as React.CSSProperties}
                            onClick={() => {
                              setPickedDate(d);
                              pickItem(c.def.name);
                            }}
                          >
                            {kg(v)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
