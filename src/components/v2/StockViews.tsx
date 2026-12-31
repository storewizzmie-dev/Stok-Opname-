import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import {
  ArrowDownRight, ArrowLeft, ArrowUpRight, Box, CalendarRange, Check, ChevronDown, ChevronRight, ClipboardList,
  HelpCircle, Info, MapPin, PackageSearch, PanelLeftOpen, Search, SlidersHorizontal, X,
} from 'lucide-react';
import {
  buildSelisihFormulaBreakdown, classifyStockState, computeSummary, convertRowWithMeta, formatCompactContainerDiff, formatDateId,
  formatDateRangeFullLabel, formatExactRupiah, formatMonthId, formatQty, formatQtyMap, formatSignedQty,
  type ConvertedStockRow, type ProductStat, type StockDataset, type StockRow, type SummaryResult, type ViewScope,
} from '../../lib/stockOpname';
import { Sheet } from './Sheet';

/* ---------- helpers ---------- */
const sign = (v: number) => (v < -1e-4 ? '−' : v > 1e-4 ? '+' : '');
const rp = (v: number) => `${sign(v)}${formatExactRupiah(Math.abs(v))}`;
const rpFull = (v: number) => `${sign(v)}${formatExactRupiah(Math.abs(v))}`;
const rpUnit = (v: number) => formatExactRupiah(v, true);
const tone = (v: number, q = 0) => classifyStockState(v, q);
const dayNum = (d: string) => Number(d.slice(8));
const DOW = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const dow = (d: string) => DOW[new Date(`${d}T00:00:00`).getDay()] ?? '';
const ease = [0.2, 0.8, 0.2, 1] as const;

interface UnitAggregate {
  unit: string;
  sys: number;
  fis: number;
  diffQty: number;
}

interface MultiDayRecMeta {
  daysCount: number;
  rowsCount: number;
  unitBreakdown: UnitAggregate[];
  rawUnitDiffs: { unit: string; diffQty: number }[];
  hasMixedUnits: boolean;
}

interface Rec {
  date: string;
  raw: StockRow;
  meta: ConvertedStockRow;
  row: StockRow;
  multiDay?: MultiDayRecMeta;
}

function useCountUp(value: number, ms = 700) {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const isWhole = Math.abs(value - Math.round(value)) < 1e-4 && Math.abs(a - Math.round(a)) < 1e-4;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      if (k >= 1) {
        setV(value);
        from.current = value;
        return;
      }
      const e = 1 - Math.pow(1 - k, 3);
      const next = a + (value - a) * e;
      setV(isWhole ? Math.round(next) : next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return v;
}

function useRecords(data: StockDataset, dates: string[]) {
  return useMemo(() => {
    const out: Rec[] = [];
    for (const d of dates) for (const raw of data[d] ?? []) {
      const meta = convertRowWithMeta(raw);
      out.push({ date: d, raw, meta, row: meta.row });
    }
    return out;
  }, [data, dates]);
}

export interface StockViewProps {
  summary: SummaryResult;
  data: StockDataset;
  activeMonth: string;
  allMonths: string[];
  viewScope: ViewScope;
  activeDay: string;
  activeRange: { start: string; end: string };
  onSetScope: (s: ViewScope) => void;
  onSelectDay: (d: string) => void;
  onSelectMonth: (m: string) => void;
  onOpenRangePicker: () => void;
  onOpenInfo?: (k: 'harian' | 'cekBarang') => void;
  resetKey?: number;
}

function periodLabel(p: StockViewProps) {
  if (p.viewScope === 'day') return formatDateId(p.activeDay);
  if (p.viewScope === 'range') return formatDateRangeFullLabel(p.activeRange.start, p.activeRange.end);
  return formatMonthId(p.activeMonth);
}

/* ---------- small UI atoms ---------- */
function Seg<T extends string>({ id, value, options, onChange, full }: {
  id: string; value: T; options: readonly (readonly [T, string, number?])[]; onChange: (v: T) => void; full?: boolean;
}) {
  return (
    <LayoutGroup id={id}>
      <div className={`s3-seg ${full ? 'w-full' : ''}`}>
        {options.map(([k, l, n]) => (
          <button key={k} type="button" onClick={() => onChange(k)} className={`${full ? 'flex-1' : ''} ${value === k ? 'is-on' : ''} ${k === 'neg' ? 's3-t-neg' : ''}`}>
            {value === k && <motion.span layoutId="pill" className="s3-seg-pill" transition={{ type: 'spring', damping: 30, stiffness: 400 }} />}
            <span className={`relative ${k === 'neg' ? 's3-t-neg' : ''}`}>{l}{n !== undefined && <em className={k === 'neg' ? 's3-t-neg' : ''}>{n}</em>}</span>
          </button>
        ))}
      </div>
    </LayoutGroup>
  );
}

function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="s3-field">
      <dt>{label}</dt>
      <dd className={mono ? 's3-mono' : ''}>{children || '—'}</dd>
    </div>
  );
}

/* ---------- Date tape (period selector) ---------- */
function DateTape(p: StockViewProps & { maxNeg: number; monthPickerOnly?: boolean }) {
  const s = p.summary;
  const ref = useRef<HTMLDivElement>(null);
  const [monthOpen, setMonthOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('.is-on');
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [p.activeDay, p.viewScope]);

  useEffect(() => {
    if (!monthOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMonthOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [monthOpen]);

  const inRange = new Set(s.activeDates);
  const monthOptions = p.allMonths.length > 0 ? p.allMonths : [p.activeMonth];

  return (
    <div className="s3-tape-wrap">
      <div className="s3-tape-top">
        {p.monthPickerOnly ? (
          <div className="relative flex-1 min-w-0" ref={dropdownRef}>
            <button
              type="button"
              className="s3-period w-full"
              onClick={() => setMonthOpen((prev) => !prev)}
              aria-label="Pilih bulan"
            >
              <CalendarRange className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">{formatMonthId(p.activeMonth)}</span>
              <ChevronDown className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${monthOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {monthOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className="surface-3d absolute left-0 right-0 top-full mt-1.5 z-40 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#13224A] shadow-2xl py-1.5 max-h-64 overflow-y-auto"
                >
                  {monthOptions.map((m) => {
                    const active = m === p.activeMonth;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          p.onSelectMonth(m);
                          p.onSetScope('month');
                          setMonthOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-sm font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white'
                            : 'text-[#0F172A] dark:text-white hover:bg-[#EFF6FF] dark:hover:bg-[#1C3066]'
                        }`}
                      >
                        <span className="truncate">{formatMonthId(m)}</span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <>
            <button type="button" className="s3-period" onClick={p.onOpenRangePicker}>
              <CalendarRange className="w-4 h-4" />
              <span className="truncate">{periodLabel(p)}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>
            {p.allMonths.length > 1 && (
              <select className="s3-select" value={p.activeMonth} onChange={(e) => p.onSelectMonth(e.target.value)} aria-label="Pilih bulan">
                {p.allMonths.map((m) => <option key={m} value={m}>{formatMonthId(m)}</option>)}
              </select>
            )}
          </>
        )}
      </div>
      <div className="s3-tape" ref={ref}>
        <button
          type="button"
          className={`s3-tape-all ${p.viewScope !== 'day' ? 'is-on' : ''}`}
          onClick={() => p.onSetScope(p.monthPickerOnly ? 'month' : 'range')}
        >
          <b>Semua</b><small>{s.activeDates.length || s.allMonthDates.length} hari</small>
        </button>
        {s.allMonthDates.map((d) => {
          const st = s.dailyStats.find((x) => x.date === d);
          const h = st ? Math.max(6, (Math.abs(st.negVal) / p.maxNeg) * 100) : 0;
          const on = p.viewScope === 'day' && d === p.activeDay;
          return (
            <button key={d} type="button" className={`s3-tape-day ${on ? 'is-on' : ''} ${p.viewScope !== 'day' && inRange.has(d) ? 'is-range' : ''}`}
              onClick={() => { p.onSelectDay(d); p.onSetScope('day'); }}>
              <small>{dow(d)}</small>
              <b>{dayNum(d)}</b>
              <span className="s3-tape-meter"><i style={{ height: `${h}%` }} /></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Summary ticket ---------- */
function SummaryTicket({ s, label, extra }: { s: SummaryResult; label: string; extra?: ReactNode }) {
  const net = useCountUp(s.netTotal);
  const accuracy = s.totalRowsCount
    ? Number(((s.totalPasRowsCount / s.totalRowsCount) * 100).toFixed(2)).toLocaleString('id-ID')
    : '0';
  const tot = Math.abs(s.totalNeg) + s.totalPos || 1;
  const negPct = (Math.abs(s.totalNeg) / tot) * 100;
  return (
    <motion.section className="s3-ticket" initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.55, ease }}>
      <div className="s3-ticket-top">
        <div className="s3-eyebrow">Selisih bersih · {label}</div>
        <div className={`s3-big s3-t-${tone(s.netTotal)}`}>{rpFull(net)}</div>
        {(s.branchName || s.locationName) && (
          <div className="s3-sub">{[s.branchName, s.locationName].filter(Boolean).join(' · ')}</div>
        )}
      </div>
      <div className="s3-split">
        <motion.i className="s3-bg-neg" initial={{ width: 0 }} animate={{ width: `${negPct}%` }} transition={{ duration: 0.8, ease }} />
        <motion.i className="s3-bg-pos" initial={{ width: 0 }} animate={{ width: `${100 - negPct}%` }} transition={{ duration: 0.8, ease }} />
      </div>
      <div className="s3-split-legend">
        <span className="s3-t-neg"><ArrowDownRight className="w-3.5 h-3.5 s3-t-neg" /> Minus <b className="s3-t-neg">{rp(s.totalNeg)}</b> <small className="s3-t-neg">{s.negProductCount} barang</small></span>
        <span className="text-right"><ArrowUpRight className="w-3.5 h-3.5 s3-t-pos" /> Lebih <b className="s3-t-pos">{rp(s.totalPos)}</b> <small>{s.posProductCount} barang</small></span>
      </div>
      <div className="s3-perf" />
      <dl className="s3-stats">
        <div><dt>Hari</dt><dd>{s.activeDates.length}</dd></div>
        <div><dt>Baris Excel</dt><dd>{s.totalRowsCount.toLocaleString('id-ID')}</dd></div>
        <div><dt>Akurasi</dt><dd>{accuracy}%</dd></div>
        <div><dt>Barang pas</dt><dd>{s.pasProductCount}</dd></div>
      </dl>
      {extra}
    </motion.section>
  );
}

/* ---------- Row detail (one Excel line) ---------- */
function RecordDetail({ rec }: { rec: Rec }) {
  const r = rec.row;
  const raw = rec.raw;
  const f = useMemo(() => buildSelisihFormulaBreakdown(rec.meta), [rec.meta]);
  const pack = formatCompactContainerDiff(r[4], r[1], r[0]);
  const pct = r[2] ? Math.min(100, (r[3] / Math.max(r[2], r[3], 1)) * 100) : 0;
  const pctSys = r[2] ? Math.min(100, (r[2] / Math.max(r[2], r[3], 1)) * 100) : 0;
  const recTone = tone(r[6], r[4]);
  return (
    <div className="space-y-4">
      <div className={`s3-detail-hero s3-edge-${recTone}`}>
        <div className="s3-eyebrow">Nilai selisih</div>
        <div className={`s3-big-sm s3-t-${recTone}`}>{recTone === 'neg' && Math.abs(r[6]) <= 1e-4 ? '−Rp 0' : rpFull(r[6])}</div>
        <div className={`s3-sub ${recTone === 'neg' ? 's3-t-neg font-semibold' : recTone === 'pos' ? 's3-t-pos font-semibold' : ''}`}>{formatSignedQty(r[4])} {r[1]}{pack ? ` · ${pack}` : ''} × {rpUnit(r[5])}/{r[1]}</div>
      </div>

      <div className="s3-compare">
        <div><span>Sistem</span><b>{formatQty(r[2])} <small>{r[1]}</small></b><i><motion.em initial={{ width: 0 }} animate={{ width: `${pctSys}%` }} transition={{ duration: 0.6, ease }} /></i></div>
        <div><span>Fisik</span><b>{formatQty(r[3])} <small>{r[1]}</small></b><i><motion.em className={`s3-bg-${recTone}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, delay: 0.1, ease }} /></i></div>
      </div>

      {(f.conversionSteps.length > 0 || f.wasConvertedFromFile) && (
        <div className="s3-formula">
          <div className="s3-eyebrow"><SlidersHorizontal className="w-3.5 h-3.5" /> Rumus konversi pack</div>
          <p className="s3-sub">Kemasan: {f.specText}</p>
          {f.wasConvertedFromFile && (
            <p className="s3-formula-line">Di Excel tercatat <b>{formatSignedQty(f.originalDiffQty)} {f.originalUnit}</b>, dikonversi ke <b>{formatSignedQty(r[4])} {r[1]}</b>.</p>
          )}
          {f.conversionSteps.map((st, i) => (
            <div key={i} className="s3-formula-step">
              <code>{st.formulaText}</code><b>= {st.resultText}</b>
              <small>{st.explanationText}</small>
            </div>
          ))}
        </div>
      )}

      <dl className="s3-fields">
        <Field label="No. Stock Opname" mono>{raw[10]}</Field>
        <Field label="Tanggal">{formatDateId(rec.date)}</Field>
        <Field label="Kode produk" mono>{raw[13]}</Field>
        <Field label="Status">{raw[15] && <span className="s3-pill">{raw[15]}</span>}</Field>
        <Field label="Kategori">{raw[8]}</Field>
        <Field label="Subkategori">{raw[14]}</Field>
        <Field label="Keperluan">{raw[12]}</Field>
        <Field label="Satuan Excel">{raw[1]}</Field>
        <Field label="Nilai per unit">{rpUnit(raw[5])}{raw[1] ? ` / ${raw[1]}` : ''}</Field>
        <Field label="Selisih Excel"><span className={raw[4] < -1e-9 ? 's3-t-neg font-bold' : raw[4] > 1e-9 ? 's3-t-pos font-bold' : ''}>{formatSignedQty(raw[4])} {raw[1]}</span></Field>
        <Field label="Cabang">{raw[9]}</Field>
        <Field label="Lokasi">{raw[11]}</Field>
      </dl>
      {raw[7] && <div className="s3-note"><ClipboardList className="w-4 h-4" /> {raw[7]}</div>}
    </div>
  );
}

/* ---------- Product detail ---------- */
function ProductDetail({ ps, recs, onOpenRec }: { ps: ProductStat; recs: Rec[]; onOpenRec: (r: Rec) => void }) {
  const mine = useMemo(() => recs.filter((r) => r.row[0] === ps.name), [recs, ps.name]);
  const max = Math.max(1, ...mine.map((r) => Math.abs(r.row[6])));
  const net = useCountUp(ps.netVal);
  const totalQty = Object.values(ps.qtyByUnit).reduce((a, b) => a + b, 0);
  const prodTone = tone(ps.netVal, totalQty);
  return (
    <div className="space-y-4">
      <div className={`s3-detail-hero s3-edge-${prodTone}`}>
        <div className="s3-eyebrow">Akumulasi selisih</div>
        <div className={`s3-big-sm s3-t-${prodTone}`}>{prodTone === 'neg' && Math.abs(ps.netVal) <= 1e-4 ? '−Rp 0' : rpFull(net)}</div>
        <div className={`s3-sub ${prodTone === 'neg' ? 's3-t-neg font-semibold' : prodTone === 'pos' ? 's3-t-pos font-semibold' : ''}`}>{formatQtyMap(ps.qtyByUnit, ps.name, true) || '0'}</div>
      </div>
      <div className="s3-tri">
        <div><b className="s3-t-neg">{ps.negDays}</b><span className="s3-t-neg">hari minus</span><small className="s3-t-neg">{rp(ps.negVal)}</small></div>
        <div><b className="s3-t-pos">{ps.posDays}</b><span>hari lebih</span><small>{rp(ps.posVal)}</small></div>
        <div><b>{ps.pasDays}</b><span>hari pas</span><small>dari {ps.totalDays}</small></div>
      </div>

      <div className="s3-subcard">
        <div className="s3-card-head"><span className="s3-card-title">Grafik per tanggal</span><span className="s3-hint">{mine.length} catatan</span></div>
        <div className="s3-spark">
          {mine.map((r, i) => (
            <button type="button" key={r.date + i} onClick={() => onOpenRec(r)} title={`${formatDateId(r.date)} · ${rp(r.row[6])}`}>
              <span className="up"><motion.i initial={{ height: 0 }} animate={{ height: `${(Math.max(0, r.row[6]) / max) * 100}%` }} transition={{ duration: 0.5, delay: i * 0.02, ease }} /></span>
              <span className="dn"><motion.i initial={{ height: 0 }} animate={{ height: `${(Math.max(0, -r.row[6]) / max) * 100}%` }} transition={{ duration: 0.5, delay: i * 0.02, ease }} /></span>
              <small>{dayNum(r.date)}</small>
            </button>
          ))}
        </div>
      </div>

      <dl className="s3-fields">
        <Field label="Kode produk" mono>{ps.code}</Field>
        <Field label="Kategori">{ps.category}</Field>
        <Field label="Subkategori">{ps.subcategory}</Field>
        <Field label="Harga terakhir">{rpUnit(ps.lastUnitPrice)}</Field>
        <Field label="Keperluan">{ps.purposes.join(', ')}</Field>
        <Field label="Lokasi">{ps.location}</Field>
      </dl>

      <div>
        <div className="s3-eyebrow mb-2">Catatan per tanggal · ketuk untuk rincian</div>
        <ul className="s3-ledger">
          {mine.slice().reverse().map((r, i) => {
            const rTone = tone(r.row[6], r.row[4]);
            const rPack = formatCompactContainerDiff(r.row[4], r.row[1], r.row[0]);
            return (
              <motion.li key={r.date + i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
                <button type="button" className="s3-line" onClick={() => onOpenRec(r)}>
                  <span className={`s3-line-edge s3-bg-${rTone}`} />
                  <span className="s3-line-date"><b>{dayNum(r.date)}</b><small>{dow(r.date)}</small></span>
                  <span className="s3-line-main">
                    <b className="s3-mono text-xs">{r.raw[10] || 'Tanpa nomor'}</b>
                    <small>Sistem {formatQty(r.row[2])} → Fisik {formatQty(r.row[3])} {r.row[1]}</small>
                  </span>
                  <span className="s3-line-val">
                    <b className={`s3-t-${rTone}`}>{formatSignedQty(r.row[4])} {r.row[1]}</b>
                    <small className={`s3-t-${rTone}`}>{rTone === 'neg' && Math.abs(r.row[6]) <= 1e-4 ? '−Rp 0' : rp(r.row[6])}</small>
                    {rPack && (
                      <small className={`s3-pack ${rTone === 'neg' ? 's3-t-neg font-semibold' : rTone === 'pos' ? 's3-t-pos font-semibold' : ''}`}>
                        {rPack}
                      </small>
                    )}
                  </span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Ledger list item ---------- */
interface Item { key: string; name: string; code: string; cat: string; sub: string; unit: string; purposes: string[];
  sys: number | null; fis: number | null; qty: number; qtyText: string; packText: string; negDays?: number; posDays?: number; val: number; info: string; so: string; rec?: Rec }

function ItemLine({ it, i, onOpen, swapValAndQty }: { it: Item; i: number; onOpen?: () => void; swapValAndQty?: boolean }) {
  const t = tone(it.val, it.qty);
  const valText = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rp(it.val);
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: Math.min(i, 14) * 0.025, ease }}>
      <button type="button" className={`s3-item ${!onOpen ? '!cursor-default' : ''}`} onClick={onOpen}>
        <span className={`s3-line-edge s3-bg-${t}`} />
        <span className="s3-item-main">
          <b>{it.name}</b>
          <small>
            {it.code && <span className="s3-mono">{it.code}</span>}
            {it.sub || it.cat ? <span>{it.sub || it.cat}</span> : null}
            {it.purposes[0] && <span>{it.purposes[0]}</span>}
          </small>
          {it.sys !== null && it.fis !== null && (
            <span className="s3-item-flow">
              <em>{formatQty(it.sys)}</em><ChevronRight className="w-3 h-3" /><em>{formatQty(it.fis)}</em> <small>{it.unit}</small>
            </span>
          )}
        </span>
        <span className="s3-item-val">
          {swapValAndQty ? (
            <>
              <b className={`s3-t-${t}`}>{it.qtyText}</b>
              <small className={`s3-t-${t}`}>{valText}</small>
            </>
          ) : (
            <>
              <b className={`s3-t-${t}`}>{valText}</b>
              <small className={`s3-t-${t}`}>{it.qtyText}</small>
            </>
          )}
          {it.negDays !== undefined && it.posDays !== undefined ? (
            <small className="s3-pack">
              <span className={it.negDays > 0 || t === 'neg' ? 's3-t-neg font-semibold' : ''}>{it.negDays}× minus</span>
              {' · '}
              <span className={it.posDays > 0 ? 's3-t-pos font-semibold' : ''}>{it.posDays}× lebih</span>
            </small>
          ) : (
            it.packText && (
              <small className={`s3-pack ${t === 'neg' ? 's3-t-neg font-semibold' : t === 'pos' ? 's3-t-pos font-semibold' : ''}`}>
                {it.packText}
              </small>
            )
          )}
        </span>
      </button>
    </motion.li>
  );
}

type Filt = 'diff' | 'neg' | 'pos' | 'pas' | 'all';
type Sort = 'minus' | 'plus' | 'abs' | 'name';
const passF = (f: Filt, v: number, q = 0) => {
  const t = tone(v, q);
  return f === 'neg' ? t === 'neg' : f === 'pos' ? t === 'pos' : f === 'pas' ? t === 'zero' : f === 'diff' ? t !== 'zero' : true;
};
const sorter = (s: Sort) => (a: Item, b: Item) => (s === 'minus' ? (a.val - b.val || a.qty - b.qty) : s === 'plus' ? (b.val - a.val || b.qty - a.qty) : s === 'abs' ? (Math.abs(b.val) - Math.abs(a.val) || Math.abs(b.qty) - Math.abs(a.qty)) : a.name.localeCompare(b.name));

function ItemToolbar({ q, setQ, sort, setSort, placeholder }: { q: string; setQ: (v: string) => void; sort: Sort; setSort: (s: Sort) => void; placeholder: string }) {
  return (
    <div className="s3-toolbar">
      <label className="s3-search"><Search className="w-4 h-4" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} /></label>
      <select className="s3-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Urutkan">
        <option value="minus">Minus terbesar</option>
        <option value="plus">Lebih terbesar</option>
        <option value="abs">Selisih terbesar</option>
        <option value="name">Nama A–Z</option>
      </select>
    </div>
  );
}

/* =================== HARIAN =================== */
const HARIAN_ALLOWED_RAW_NAMES = [
  'Air Mineral Botol',
  'Air Mineral',
  'Beras',
  'DBL - Ayam Potong Dadu',
  'DBL - Ayam WFC 1.1',
  'DBL - Ayam WFC',
  'DBL - Cabai Rawit',
  'DBL - Cabe Rawit',
  'DBL - Sayap',
  'Fresh Milk',
  'Gelato',
  'Kecap Manis',
  'Minyak Goreng',
  'SKM Carnation @2Kg',
  'SKM Carnation 2Kg',
  'SKM Carnation',
  'Tong Tji Super Jasmine Tea',
  'Tong Tji Jasmine Tea',
  'Telur Ayam',
  'Tepung WizzChick (Tepung Krispi)',
  'Tepung WizzChick',
  'WIP - Adonan Pangsit',
  'WIP - Ayam Tabur',
  'WIP - Bola Keju',
  'WIP - Bumbu Mie',
  'WIP - Ceker',
  'WIP - Ebi Furai (New)',
  'WIP - Ebi Furai',
  'WIP - Kulit Pangsit',
  'WIP - Kulit Udang Rambutan',
  'WIP - Lumpia Ayam',
  'WIP - Lumpia Udang',
  'WIP - Mie',
  'WIP - Pao Ayam',
  'WIP - Sambal Horeg',
  'WIP - Siomay',
  'WIP - Udang Keju',
  'WIP - Udang Rambutan',
  'Bungkus Dimsum / Sushi',
  'Bungkus Dimsum',
  'Bungkus Mie / Rice Bowl',
  'Bungkus Mie',
];

function normalizeHarianItemKey(name: string): string {
  return String(name ?? '')
    .toLowerCase()
    .replace(/\bwizzmie\b/gi, '')
    .replace(/\s*[-–—]\s*/g, ' - ')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s*\(\s*/g, ' (')
    .replace(/\s*\)\s*/g, ') ')
    .replace(/\s*@\s*/g, ' @')
    .replace(/\s*\/\s*/g, '/')
    .replace(/(\d)\s+(oz|ml|kg|gr|gram|l)\b/gi, '$1$2')
    .replace(/papper/g, 'paper')
    .replace(/\s+/g, ' ')
    .trim();
}

const HARIAN_ALLOWED_SET = new Set(
  HARIAN_ALLOWED_RAW_NAMES.flatMap((n) => [
    n.toLowerCase().trim(),
    normalizeHarianItemKey(n),
  ])
);

function isAllowedInHarian(productName: string): boolean {
  if (!productName) return false;
  const lower = productName.toLowerCase().trim();
  if (HARIAN_ALLOWED_SET.has(lower)) return true;
  return HARIAN_ALLOWED_SET.has(normalizeHarianItemKey(productName));
}

function buildAggregatedProductItems(
  recs: Rec[],
  productMap: Record<string, ProductStat>,
  activePeriodText: string,
  filterFn?: (ps: ProductStat) => boolean
): Item[] {
  const aggMap = new Map<
    string,
    {
      units: Map<string, UnitAggregate>;
      rawUnits: Map<string, { unit: string; diffQty: number }>;
      rawUnitPrices: Map<string, number>;
      dateSet: Set<string>;
      rowsCount: number;
      latestRec: Rec | null;
      anyUnitPriceConverted: boolean;
    }
  >();

  for (const r of recs) {
    const name = r.row[0];
    let cur = aggMap.get(name);
    if (!cur) {
      cur = {
        units: new Map(),
        rawUnits: new Map(),
        rawUnitPrices: new Map(),
        dateSet: new Set(),
        rowsCount: 0,
        latestRec: null,
        anyUnitPriceConverted: false,
      };
      aggMap.set(name, cur);
    }

    const convUnitRaw = (r.row[1] || 'Unit').trim() || 'Unit';
    const convUnitKey = convUnitRaw.toLowerCase();
    const uEntry = cur.units.get(convUnitKey) ?? {
      unit: convUnitRaw,
      sys: 0,
      fis: 0,
      diffQty: 0,
    };
    uEntry.sys += r.row[2];
    uEntry.fis += r.row[3];
    uEntry.diffQty += r.row[4];
    cur.units.set(convUnitKey, uEntry);

    const rawUnitLabel = (r.raw[1] || convUnitRaw).trim() || convUnitRaw;
    const rawUnitKey = rawUnitLabel.toLowerCase();
    const rawEntry = cur.rawUnits.get(rawUnitKey) ?? {
      unit: rawUnitLabel,
      diffQty: 0,
    };
    rawEntry.diffQty += Number(r.raw[4]) || 0;
    cur.rawUnits.set(rawUnitKey, rawEntry);

    if (Number(r.raw[5]) > 0) {
      cur.rawUnitPrices.set(rawUnitKey, Number(r.raw[5]));
    }
    if (r.meta.wasUnitPriceConverted) {
      cur.anyUnitPriceConverted = true;
    }

    cur.dateSet.add(r.date);
    cur.rowsCount += 1;
    cur.latestRec = r;
  }

  const productList = Object.values(productMap);
  const filteredProducts = filterFn ? productList.filter(filterFn) : productList;

  return filteredProducts.map((ps) => {
    const agg = aggMap.get(ps.name);
    const unitBreakdown = agg ? Array.from(agg.units.values()) : [];
    const rawUnitDiffs = agg ? Array.from(agg.rawUnits.values()) : [];
    const hasMixedUnits = unitBreakdown.length > 1;
    const primaryUnit =
      unitBreakdown[0]?.unit ?? Object.keys(ps.qtyByUnit)[0] ?? '';
    const singleAgg = !hasMixedUnits ? unitBreakdown[0] ?? null : null;
    const latest = agg?.latestRec ?? null;

    const diffQty = singleAgg
      ? singleAgg.diffQty
      : hasMixedUnits
      ? unitBreakdown.some((u) => u.diffQty < -1e-9) &&
        !unitBreakdown.some((u) => u.diffQty > 1e-9)
        ? -1
        : unitBreakdown.some((u) => u.diffQty > 1e-9) &&
          !unitBreakdown.some((u) => u.diffQty < -1e-9)
        ? 1
        : 0
      : (ps.qtyByUnit[primaryUnit] ?? 0);

    const qtyText = hasMixedUnits
      ? unitBreakdown
          .filter((u) => Math.abs(u.diffQty) > 1e-9)
          .map((u) => `${formatSignedQty(u.diffQty)} ${u.unit}`)
          .join(', ') || '0'
      : `${formatSignedQty(diffQty)} ${primaryUnit}`.trim();

    const packText = hasMixedUnits
      ? ''
      : formatCompactContainerDiff(diffQty, primaryUnit, ps.name);

    let synthRec: Rec | undefined;
    if (latest && agg) {
      const unitPrice =
        ps.lastUnitPrice || latest.row[5] || Number(latest.raw[5]) || 0;
      const singleRaw = rawUnitDiffs.length === 1 ? rawUnitDiffs[0] : null;
      const singleUnitWasConverted =
        !hasMixedUnits &&
        Boolean(singleRaw) &&
        Boolean(singleAgg) &&
        singleRaw!.unit.toLowerCase() !== singleAgg!.unit.toLowerCase();
      const singleRawUnitPrice = singleRaw
        ? agg.rawUnitPrices.get(singleRaw.unit.toLowerCase()) ?? 0
        : Number(latest.raw[5]) || 0;

      const rawTuple: StockRow = [
        ps.name,
        singleRaw ? singleRaw.unit : rawUnitDiffs.map((u) => u.unit).join(' / ') || primaryUnit,
        singleAgg ? singleAgg.sys : 0,
        singleAgg ? singleAgg.fis : 0,
        singleRaw ? singleRaw.diffQty : 0,
        singleUnitWasConverted ? singleRawUnitPrice : (singleRawUnitPrice || unitPrice),
        ps.netVal,
        latest.raw[7] ||
          `Akumulasi ${agg.dateSet.size} hari opname pada ${activePeriodText}`,
        ps.category || latest.raw[8] || '',
        latest.raw[9] || '',
        latest.raw[10]
          ? `${latest.raw[10]} (${agg.dateSet.size} Hari)`
          : `${agg.dateSet.size} Hari Opname`,
        ps.location || latest.raw[11] || '',
        ps.purposes.join(', ') || latest.raw[12] || '',
        ps.code || latest.raw[13] || '',
        ps.subcategory || latest.raw[14] || '',
        latest.raw[15] || '',
      ];
      const convertedTuple: StockRow = [
        ps.name,
        primaryUnit,
        singleAgg ? singleAgg.sys : 0,
        singleAgg ? singleAgg.fis : 0,
        singleAgg ? singleAgg.diffQty : diffQty,
        unitPrice,
        ps.netVal,
        rawTuple[7],
        rawTuple[8],
        rawTuple[9],
        rawTuple[10],
        rawTuple[11],
        rawTuple[12],
        rawTuple[13],
        rawTuple[14],
        rawTuple[15],
      ];
      const meta: ConvertedStockRow = {
        ...latest.meta,
        row: convertedTuple,
        originalUnit: singleRaw ? singleRaw.unit : primaryUnit,
        originalDiffQty: singleRaw ? singleRaw.diffQty : diffQty,
        wasConverted: singleUnitWasConverted,
        wasUnitPriceConverted:
          singleUnitWasConverted &&
          agg.anyUnitPriceConverted &&
          singleRawUnitPrice > 0 &&
          Math.abs(singleRawUnitPrice - unitPrice) > 1e-4,
      };
      synthRec = {
        date: latest.date,
        raw: rawTuple,
        meta,
        row: convertedTuple,
        multiDay: {
          daysCount: agg.dateSet.size,
          rowsCount: agg.rowsCount,
          unitBreakdown,
          rawUnitDiffs,
          hasMixedUnits,
        },
      };
    }

    return {
      key: ps.name,
      name: ps.name,
      code: ps.code,
      cat: ps.category,
      sub: ps.subcategory,
      unit: primaryUnit,
      purposes: ps.purposes,
      sys: singleAgg ? singleAgg.sys : null,
      fis: singleAgg ? singleAgg.fis : null,
      qty: diffQty,
      qtyText,
      packText,
      val: ps.netVal,
      info: '',
      so: latest?.raw[10] ?? '',
      rec: synthRec,
    };
  });
}

const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatShortDateTab(d: string): string {
  const parts = d.split('-');
  if (parts.length !== 3) return d;
  const day = Number(parts[2]);
  const monthIdx = Number(parts[1]) - 1;
  return `${day} ${SHORT_MONTHS_ID[monthIdx] ?? parts[1]}`;
}

function getItemInitials(name: string): string {
  const cleaned = name
    .replace(/^(wip|dbl)\s*[-–—]\s*/i, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0]?.slice(0, 2) || 'ST').toUpperCase();
}

function HarianCatatanPerTanggalCard({
  productName,
  activeMonth,
  periodText,
  productHistoryRecs,
  selectedOverrideRec,
  onClearOverride,
  onSelectHistoryRec,
  onCloseSplit,
  isFloatingMiddle = false,
}: {
  productName: string;
  activeMonth: string;
  periodText?: string;
  productHistoryRecs: Rec[];
  selectedOverrideRec: Rec | null;
  onClearOverride: () => void;
  onSelectHistoryRec: (r: Rec) => void;
  onCloseSplit?: () => void;
  isFloatingMiddle?: boolean;
}) {
  const accumLabel = periodText || formatMonthId(activeMonth);
  const dateCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const hr of productHistoryRecs) {
      map.set(hr.date, (map.get(hr.date) ?? 0) + 1);
    }
    return map;
  }, [productHistoryRecs]);
  const uniqueDaysCount = dateCounts.size;
  return (
    <section className="stokku-panel p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-extrabold text-[14.5px] text-[#211F1C] dark:text-[#F8F5EF]">
              Catatan per tanggal
            </h3>
            <span className="text-[11px] font-semibold text-[#7A746B] dark:text-[#9E9890] shrink-0">
              {uniqueDaysCount} hari{productHistoryRecs.length > uniqueDaysCount ? ` · ${productHistoryRecs.length} baris` : ''}
            </span>
          </div>
          {isFloatingMiddle && productName && (
            <p className="text-[11.5px] font-medium text-[#7A746B] dark:text-[#9E9890] truncate mt-0.5">
              {productName} · klik tanggal untuk cek detail di kanan
            </p>
          )}
        </div>
        {onCloseSplit && (
          <button
            type="button"
            onClick={onCloseSplit}
            title="Kembali ke tampilan 2 kolom"
            aria-label="Kembali ke tampilan 2 kolom"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7A746B] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#F1EDE5] dark:hover:bg-[#2A2521] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick switch back to Monthly Accumulation when floating in 3-col mode */}
      {isFloatingMiddle && (
        <button
          type="button"
          onClick={onClearOverride}
          className={`mt-3 w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-[12px] font-bold transition-colors cursor-pointer ${
            selectedOverrideRec === null
              ? 'bg-[#FFF5F2] border-[#F4CFC6] text-[#B4301E] dark:bg-[#2E1816] dark:border-[#4A2521] dark:text-[#FCA5A5]'
              : 'bg-[#FAF8F4] border-[#EAE4DB] text-[#5C564E] hover:text-[#211F1C] dark:bg-[#221E1B] dark:border-[#322D28] dark:text-[#C5BFB6] dark:hover:text-white'
          }`}
        >
          <span className="truncate">Akumulasi {accumLabel}</span>
          <span className="text-[10.5px] font-semibold opacity-80 shrink-0">
            {selectedOverrideRec === null ? 'Sedang dilihat' : 'Lihat total'}
          </span>
        </button>
      )}

      <div className="mt-3 divide-y divide-[#F0EBE2] dark:divide-[#292420]">
        {productHistoryRecs.slice().reverse().map((hr, idx) => {
          const hrTone = tone(hr.row[6], hr.row[4]);
          const hrPack = formatCompactContainerDiff(hr.row[4], hr.row[1], hr.row[0]);
          const isDateActive = selectedOverrideRec === hr;
          const hasMultiOnDate = (dateCounts.get(hr.date) ?? 0) > 1;
          const hrValCls =
            hrTone === 'neg'
              ? 'text-[#B4301E] dark:text-[#F87171]'
              : hrTone === 'pos'
              ? 'text-[#28794F] dark:text-[#4ADE80]'
              : 'text-[#6D675F] dark:text-[#A8A29E]';
          return (
            <button
              key={`${hr.date}-${idx}`}
              type="button"
              onClick={() => onSelectHistoryRec(hr)}
              className={`w-full py-2.5 flex items-center justify-between gap-2.5 text-left -mx-2 px-2.5 rounded-lg transition-colors cursor-pointer group ${
                isDateActive
                  ? 'bg-[#FFF5F2] dark:bg-[#2E1A18]'
                  : 'hover:bg-[#FAF7F2] dark:hover:bg-[#24201C]'
              }`}
            >
              <div className="min-w-0">
                <div
                  className={`text-[12.5px] font-bold transition-colors ${
                    isDateActive
                      ? 'text-[#C93622] dark:text-[#FCA5A5]'
                      : 'text-[#211F1C] dark:text-[#F8F5EF] group-hover:text-[#C93622] dark:group-hover:text-white'
                  }`}
                >
                  {formatShortDateTab(hr.date)}
                  <span className="ml-1.5 text-[11px] font-medium text-[#7A746B] dark:text-[#9E9890]">
                    ({dow(hr.date)})
                  </span>
                  {hasMultiOnDate && hr.raw[10] && (
                    <span className="ml-1.5 text-[10px] font-mono font-semibold text-[#7A746B] dark:text-[#9E9890]">
                      · {hr.raw[10]}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#7A746B] dark:text-[#9E9890] truncate">
                  Sistem {formatQty(hr.row[2])} → Fisik {formatQty(hr.row[3])} {hr.row[1]}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-[12.5px] font-mono tabular-nums font-extrabold ${hrValCls}`}>
                  {hrTone === 'neg' && Math.abs(hr.row[6]) <= 1e-4 ? '−Rp 0' : rpFull(hr.row[6])}
                </div>
                <div className={`text-[11px] font-mono tabular-nums font-semibold ${hrValCls}`}>
                  {formatSignedQty(hr.row[4])} {hr.row[1]}
                </div>
                {isFloatingMiddle && hrPack && (
                  <div className="text-[10px] font-medium text-[#7A746B] dark:text-[#9E9890]">
                    {hrPack}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function HarianDetailCards({
  rec,
  isDay,
  isOverride,
  activeMonth,
  periodText,
  productHistoryRecs,
  hideHistoryCard = false,
  onClearOverride,
  onSelectHistoryRec,
}: {
  rec: Rec;
  isDay: boolean;
  isOverride: boolean;
  activeMonth: string;
  periodText?: string;
  productHistoryRecs: Rec[];
  hideHistoryCard?: boolean;
  onClearOverride: () => void;
  onSelectHistoryRec: (r: Rec) => void;
}) {
  const [showFormulaSteps, setShowFormulaSteps] = useState(false);
  const r = rec.row;
  const raw = rec.raw;
  const multi = !isDay && !isOverride ? rec.multiDay : undefined;
  const hasMixedUnits = Boolean(multi?.hasMixedUnits);
  const f = useMemo(() => buildSelisihFormulaBreakdown(rec.meta), [rec.meta]);
  const pack = hasMixedUnits ? '' : formatCompactContainerDiff(r[4], r[1], r[0]);
  const recTone = tone(r[6], r[4]);
  const initials = getItemInitials(r[0]);
  const statusText = (raw[15] || '').trim();
  const accumLabel = periodText || formatMonthId(activeMonth);
  const dateSub = isOverride || isDay ? formatDateId(rec.date) : `Akumulasi ${accumLabel}`;
  const skuSub = raw[13] ? `${raw[13]} · ${dateSub}` : dateSub;
  const displayVal = recTone === 'neg' && Math.abs(r[6]) <= 1e-4 ? '−Rp 0' : rpFull(r[6]);
  const diffHeadlineText = hasMixedUnits && multi
    ? multi.unitBreakdown
        .filter((u) => Math.abs(u.diffQty) > 1e-9)
        .map((u) => `${formatSignedQty(u.diffQty)} ${u.unit}`)
        .join(', ') || '0'
    : `${formatSignedQty(r[4])} ${r[1]}${pack ? ` · ${pack}` : ''}`;
  const rawExcelUnitText = multi
    ? multi.rawUnitDiffs
        .map((u) => `${u.unit} (${formatSignedQty(u.diffQty)})`)
        .join(', ') || '—'
    : `${raw[1] || r[1]} (${formatSignedQty(raw[4])})`;

  const avatarToneCls =
    recTone === 'neg'
      ? 'bg-[#FCECE9] text-[#B4301E] dark:bg-[#3A1C19] dark:text-[#FCA5A5]'
      : recTone === 'pos'
      ? 'bg-[#E6F5EC] text-[#28794F] dark:bg-[#153122] dark:text-[#86EFAC]'
      : 'bg-[#F1EDE5] text-[#5C564E] dark:bg-[#2A2521] dark:text-[#D6D0C7]';

  const heroBoxCls =
    recTone === 'neg'
      ? 'bg-[#FFF1EE] border-[#F8DCD6] dark:bg-[#2E1816] dark:border-[#4A2521]'
      : recTone === 'pos'
      ? 'bg-[#ECF9F1] border-[#CDECD9] dark:bg-[#132B1F] dark:border-[#1E4732]'
      : 'bg-[#F6F3EC] border-[#E7E1D6] dark:bg-[#25211D] dark:border-[#35302B]';

  const valToneCls =
    recTone === 'neg'
      ? 'text-[#B4301E] dark:text-[#F87171]'
      : recTone === 'pos'
      ? 'text-[#28794F] dark:text-[#4ADE80]'
      : 'text-[#211F1C] dark:text-[#F8F5EF]';

  const subToneCls =
    recTone === 'neg'
      ? 'text-[#9A3426] dark:text-[#FCA5A5]'
      : recTone === 'pos'
      ? 'text-[#236945] dark:text-[#86EFAC]'
      : 'text-[#6D675F] dark:text-[#A8A29E]';

  return (
    <div className="space-y-4">
      {isOverride && !isDay && (
        <button
          type="button"
          onClick={onClearOverride}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D675F] dark:text-[#B5AFA6] hover:text-[#C93622] dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke akumulasi {accumLabel}</span>
        </button>
      )}

      {/* CARD 1: ITEM HEADER + NILAI SELISIH HIGHLIGHT */}
      <section className="stokku-panel p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${avatarToneCls}`}>
              {initials}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-[15.5px] leading-snug text-[#211F1C] dark:text-[#F8F5EF] break-words">
                {r[0]}
              </h2>
              <p className="text-[11.5px] text-[#7A746B] dark:text-[#9E9890] mt-0.5 truncate">
                {skuSub}
              </p>
            </div>
          </div>
          {statusText && (
            <span className="px-2.5 py-1 rounded-lg bg-[#E6F6EC] dark:bg-[#163324] text-[#1F7A4C] dark:text-[#4ADE80] text-[11px] font-bold shrink-0">
              {statusText}
            </span>
          )}
        </div>

        <div className={`mt-4 rounded-xl border p-4 ${heroBoxCls}`}>
          <div className="text-[11.5px] font-semibold text-[#7A746B] dark:text-[#B5AFA6]">
            Nilai selisih
          </div>
          <div className={`mt-1 font-mono tabular-nums text-[24px] sm:text-[26px] font-extrabold leading-tight tracking-tight ${valToneCls}`}>
            {displayVal}
          </div>
          <p className={`mt-1.5 text-[12px] font-medium leading-relaxed ${subToneCls}`}>
            {diffHeadlineText} dari catatan sistem
          </p>
        </div>
      </section>

      {/* CARD 2: STOK BREAKDOWN + KONVERSI KEMASAN */}
      <section className="stokku-panel p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-extrabold text-[14.5px] text-[#211F1C] dark:text-[#F8F5EF]">
            Stok
          </h3>
          {multi && (
            <span className="text-[11px] font-semibold text-[#7A746B] dark:text-[#9E9890]">
              Total {multi.daysCount} hari
            </span>
          )}
        </div>

        {hasMixedUnits && multi ? (
          <div className="mt-3.5 space-y-3">
            {multi.unitBreakdown.map((u) => {
              const uTone = tone(0, u.diffQty);
              const uCls =
                uTone === 'neg'
                  ? 'text-[#B4301E] dark:text-[#F87171]'
                  : uTone === 'pos'
                  ? 'text-[#28794F] dark:text-[#4ADE80]'
                  : 'text-[#211F1C] dark:text-[#F8F5EF]';
              return (
                <div
                  key={u.unit}
                  className="rounded-xl border border-[#EAE4DB] dark:border-[#2C2723] bg-[#FAF8F4] dark:bg-[#211D1A] p-3 space-y-1.5 text-[12.5px]"
                >
                  <div className="text-[11px] font-extrabold text-[#7A746B] dark:text-[#A8A29E]">
                    Satuan {u.unit}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#7A746B] dark:text-[#A8A29E] font-medium">Total sistem</span>
                    <span className="font-mono tabular-nums font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                      {formatQty(u.sys)} {u.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#7A746B] dark:text-[#A8A29E] font-medium">Total fisik</span>
                    <span className="font-mono tabular-nums font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                      {formatQty(u.fis)} {u.unit}
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-[#EAE4DB] dark:border-[#2C2723] flex items-center justify-between gap-3">
                    <span className="font-bold text-[#211F1C] dark:text-[#F8F5EF]">Selisih</span>
                    <span className={`font-mono tabular-nums font-extrabold ${uCls}`}>
                      {formatSignedQty(u.diffQty)} {u.unit}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-3.5 space-y-2.5 text-[13.5px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[#7A746B] dark:text-[#A8A29E] font-medium">
                {multi ? `Total sistem (${multi.daysCount} hr)` : 'Sistem'}
              </span>
              <span className="font-mono tabular-nums font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                {formatQty(r[2])} {r[1]}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[#7A746B] dark:text-[#A8A29E] font-medium">
                {multi ? `Total fisik (${multi.daysCount} hr)` : 'Fisik'}
              </span>
              <span className="font-mono tabular-nums font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                {formatQty(r[3])} {r[1]}
              </span>
            </div>
            <div className="pt-2.5 border-t border-[#EAE4DB] dark:border-[#2C2723] flex items-center justify-between gap-3">
              <span className="font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                {multi ? 'Akumulasi selisih' : 'Selisih'}
              </span>
              <span className={`font-mono tabular-nums font-extrabold ${valToneCls}`}>
                {formatSignedQty(r[4])} {r[1]}
              </span>
            </div>
          </div>
        )}

        {!hasMixedUnits && (f.specText || f.conversionSteps.length > 0 || f.wasConvertedFromFile) && (
          <div className="mt-4 rounded-xl bg-[#F5F2EB] dark:bg-[#24201C] border border-[#EAE4DB] dark:border-[#322D28] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px] text-[#5C564E] dark:text-[#D0C9C0]">
              <span className="inline-flex items-center gap-2 min-w-0">
                <Box className="w-3.5 h-3.5 text-[#7A746B] shrink-0" />
                <span className="truncate font-medium">
                  Konversi kemasan: {f.specText || `${raw[1]} → ${r[1]}`}
                </span>
              </span>
              {f.conversionSteps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowFormulaSteps((v) => !v)}
                  className="text-[11px] font-bold text-[#C93622] dark:text-[#FCA5A5] hover:underline shrink-0 cursor-pointer"
                >
                  {showFormulaSteps ? 'Tutup' : 'Rumus'}
                </button>
              )}
            </div>

            {showFormulaSteps && (
              <div className="mt-2.5 pt-2.5 border-t border-[#E4DDD2] dark:border-[#342F2A] space-y-2 text-[11.5px]">
                {f.wasConvertedFromFile && (
                  <p className="text-[#5C564E] dark:text-[#C5BFB6]">
                    Di Excel tercatat <strong className="font-mono">{formatSignedQty(f.originalDiffQty)} {f.originalUnit}</strong>, dikonversi ke <strong className="font-mono">{formatSignedQty(r[4])} {r[1]}</strong>.
                  </p>
                )}
                {f.conversionSteps.map((st, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[#211F1C] dark:text-[#F8F5EF]">
                      <span>{st.formulaText}</span>
                      <strong>= {st.resultText}</strong>
                    </div>
                    <p className="text-[11px] text-[#7A746B] dark:text-[#9E9890]">{st.explanationText}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* CARD 3: INFO BARANG */}
      <section className="stokku-panel p-5">
        <h3 className="font-display font-extrabold text-[14.5px] text-[#211F1C] dark:text-[#F8F5EF]">
          Info barang
        </h3>

        <dl className="mt-3 divide-y divide-[#F0EBE2] dark:divide-[#292420] text-[13px]">
          {[
            { label: 'Grup produk', value: raw[14] || raw[12] || '—' },
            { label: 'Kategori', value: raw[8] || '—' },
            { label: 'Keperluan', value: raw[12] || '—' },
            {
              label: 'Harga satuan',
              value: hasMixedUnits
                ? 'Bervariasi per satuan'
                : `${rpUnit(r[5])} / ${r[1]}`,
              num: !hasMixedUnits,
            },
            ...(rec.meta.wasConverted &&
            rec.meta.wasUnitPriceConverted !== false &&
            !hasMixedUnits &&
            Number(raw[5]) > 0 &&
            Math.abs(Number(raw[5]) - r[5]) > 1e-4
              ? [
                  {
                    label: 'Harga satuan Excel',
                    value: `${rpUnit(Number(raw[5]))} / ${raw[1]}`,
                    num: true,
                  },
                ]
              : []),
            { label: 'No. Stock Opname', value: raw[10] || '—', num: true },
            { label: 'Satuan Excel', value: rawExcelUnitText, num: true },
            { label: 'Cabang / Lokasi', value: [raw[9], raw[11]].filter(Boolean).join(' · ') || '—' },
          ].map((row) => (
            <div key={row.label} className="py-2.5 flex items-baseline justify-between gap-3">
              <dt className="text-[#7A746B] dark:text-[#A8A29E] font-medium shrink-0">
                {row.label}
              </dt>
              <dd
                className={`text-right font-bold text-[#211F1C] dark:text-[#F8F5EF] break-words min-w-0 ${
                  row.num ? 'font-mono tabular-nums' : ''
                }`}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>

        {raw[7] && (
          <div className="mt-3 rounded-xl bg-[#FAF7F2] dark:bg-[#231F1C] border border-[#EAE4DB] dark:border-[#2F2A25] px-3 py-2.5 text-[12px] text-[#5C564E] dark:text-[#C5BFB6] flex items-start gap-2">
            <ClipboardList className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#7A746B]" />
            <span>{raw[7]}</span>
          </div>
        )}
      </section>

      {/* CARD 4 (IN 2-COL OR MOBILE MODE): CATATAN PER TANGGAL */}
      {!hideHistoryCard && !isDay && !isOverride && productHistoryRecs.length > 0 && (
        <HarianCatatanPerTanggalCard
          productName={r[0]}
          activeMonth={activeMonth}
          periodText={accumLabel}
          productHistoryRecs={productHistoryRecs}
          selectedOverrideRec={null}
          onClearOverride={onClearOverride}
          onSelectHistoryRec={onSelectHistoryRec}
        />
      )}
    </div>
  );
}

export function HarianV2(p: StockViewProps) {
  const isDay = p.viewScope === 'day';
  const isRange = p.viewScope === 'range';
  const { harianData, usingFallbackAll } = useMemo(() => {
    const filteredOut: StockDataset = {};
    let activeMonthMatches = 0;
    for (const [date, rows] of Object.entries(p.data)) {
      const matched = (rows ?? []).filter((r) => isAllowedInHarian(r[0]));
      if (matched.length > 0) {
        filteredOut[date] = matched;
        if (date.startsWith(p.activeMonth)) activeMonthMatches += matched.length;
      }
    }
    if (activeMonthMatches === 0) {
      return { harianData: p.data, usingFallbackAll: true };
    }
    return { harianData: filteredOut, usingFallbackAll: false };
  }, [p.data, p.activeMonth]);

  const s = useMemo(
    () => computeSummary(harianData, p.activeMonth, p.viewScope, p.activeDay, p.activeRange),
    [harianData, p.activeMonth, p.viewScope, p.activeDay, p.activeRange]
  );
  const recs = useRecords(harianData, s.activeDates);
  const allRecs = useRecords(harianData, s.allMonthDates);

  const [filter, setFilter] = useState<Filt>('neg');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('minus');
  const [limit, setLimit] = useState(60);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [overrideRec, setOverrideRec] = useState<Rec | null>(null);
  const [pcFocusSplit, setPcFocusSplit] = useState(false);
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );
  const detailPaneRef = useRef<HTMLDivElement | null>(null);
  const dateStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    setLimit(60);
    setOverrideRec(null);
    setSheetOpen(false);
    setPcFocusSplit(false);
  }, [p.activeDay, p.viewScope, p.activeMonth, p.activeRange.start, p.activeRange.end]);

  useEffect(() => {
    setFilter('neg');
    setPcFocusSplit(false);
  }, [p.resetKey]);

  const activePeriodText = useMemo(() => {
    if (isDay) return formatDateId(s.resolvedDate || p.activeDay);
    if (isRange) return formatDateRangeFullLabel(s.rangeStart, s.rangeEnd);
    return formatMonthId(p.activeMonth);
  }, [isDay, isRange, s.resolvedDate, s.rangeStart, s.rangeEnd, p.activeDay, p.activeMonth]);

  const items: Item[] = useMemo(() => {
    if (isDay) {
      return recs.map((r, i) => ({
        key: `${r.row[0]}-${i}`,
        name: r.row[0],
        code: r.raw[13] ?? '',
        cat: r.raw[8] ?? '',
        sub: r.raw[14] ?? '',
        unit: r.row[1],
        purposes: r.raw[12] ? [r.raw[12]] : [],
        sys: r.row[2],
        fis: r.row[3],
        qty: r.row[4],
        qtyText: `${formatSignedQty(r.row[4])} ${r.row[1]}`,
        packText: formatCompactContainerDiff(r.row[4], r.row[1], r.row[0]),
        val: r.row[6],
        info: r.raw[7] ?? '',
        so: r.raw[10] ?? '',
        rec: r,
      }));
    }
    return buildAggregatedProductItems(
      recs,
      s.productMap,
      activePeriodText,
      usingFallbackAll ? undefined : (ps) => isAllowedInHarian(ps.name)
    );
  }, [isDay, recs, s.productMap, activePeriodText, usingFallbackAll]);

  const counts = useMemo(() => {
    return {
      diff: items.filter((i) => passF('diff', i.val, i.qty)).length,
      neg: items.filter((i) => passF('neg', i.val, i.qty)).length,
      pos: items.filter((i) => passF('pos', i.val, i.qty)).length,
      pas: items.filter((i) => passF('pas', i.val, i.qty)).length,
      all: items.length,
    };
  }, [items]);

  // If the currently selected tab is 'neg' but has 0 items while items exist, gracefully show 'all'
  const effectiveFilter: Filt =
    filter === 'neg' && counts.neg === 0 && counts.all > 0 ? 'all' : filter;

  const shown = items
    .filter((i) => passF(effectiveFilter, i.val, i.qty))
    .filter((i) => !q || `${i.name} ${i.code} ${i.cat} ${i.sub}`.toLowerCase().includes(q.toLowerCase()))
    .sort(sorter(sort));

  const selectedItem = useMemo(
    () => shown.find((i) => i.key === selectedKey) ?? items.find((i) => i.key === selectedKey) ?? shown[0],
    [shown, items, selectedKey]
  );

  const activeRec = overrideRec ?? selectedItem?.rec ?? null;
  const activeProductName = activeRec?.row[0] ?? selectedItem?.name ?? '';
  const productHistoryRecs = useMemo(
    () =>
      (isDay
        ? allRecs.filter((r) => s.activeDates.includes(r.date))
        : recs
      ).filter((r) => r.row[0] === activeProductName),
    [isDay, allRecs, recs, s.activeDates, activeProductName]
  );

  const isThreeColPc =
    desktop && !isDay && pcFocusSplit && Boolean(activeRec) && productHistoryRecs.length > 0;

  const handleSelectItem = (it: Item) => {
    setSelectedKey(it.key);
    setOverrideRec(null);
    if (detailPaneRef.current) {
      detailPaneRef.current.scrollTop = 0;
    }
    if (desktop && !isDay) {
      setPcFocusSplit(true);
    }
    if (!desktop) {
      setSheetOpen(true);
    }
  };

  const accuracy = s.totalRowsCount
    ? Number(((s.totalPasRowsCount / s.totalRowsCount) * 100).toFixed(2)).toLocaleString('id-ID')
    : '0';
  const diffRowsCount = Math.max(0, s.totalRowsCount - s.totalPasRowsCount);
  const netToneCls =
    s.netTotal < -1e-4
      ? 'text-[#B4301E] dark:text-[#F87171]'
      : s.netTotal > 1e-4
      ? 'text-[#28794F] dark:text-[#4ADE80]'
      : 'text-[#211F1C] dark:text-[#F8F5EF]';

  const detailEyebrow = activeRec
    ? overrideRec || isDay
      ? formatDateId(activeRec.date)
      : `${activePeriodText} · ${activeRec.raw[8] || selectedItem?.cat || ''}`
    : '';

  const renderRightInspector = (hideHistoryCard = false) => {
    if (!activeRec) {
      return (
        <div className="stokku-panel p-8 text-center text-xs text-[#7A746B] dark:text-[#9E9890]">
          Pilih barang di sebelah kiri untuk melihat rincian stoknya.
        </div>
      );
    }
    return (
      <HarianDetailCards
        rec={activeRec}
        isDay={isDay}
        isOverride={Boolean(overrideRec)}
        activeMonth={p.activeMonth}
        periodText={activePeriodText}
        productHistoryRecs={productHistoryRecs}
        hideHistoryCard={hideHistoryCard}
        onClearOverride={() => setOverrideRec(null)}
        onSelectHistoryRec={(r) => setOverrideRec(r)}
      />
    );
  };

  return (
    <div data-no-countup className="space-y-4">
      {/* Mobile-only compact header bar (PC uses existing sticky Stokku topbar) */}
      <div className="flex lg:hidden items-center justify-between gap-2.5 pt-0.5">
        <div className="min-w-0">
          <h1 className="font-display font-extrabold text-xl tracking-tight text-[#211F1C] dark:text-[#F8F5EF]">
            Harian
          </h1>
          <p className="text-xs text-[#77736D] dark:text-[#A8A29E] truncate">
            {activePeriodText}
          </p>
        </div>
        <button
          type="button"
          onClick={p.onOpenRangePicker}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#211E1B] dark:bg-[#C93622] text-white text-xs font-semibold shadow-xs cursor-pointer shrink-0 active:scale-95 transition-transform"
        >
          <CalendarRange className="w-3.5 h-3.5" />
          <span>Ubah Tanggal</span>
        </button>
      </div>

      {/* ================= ROW 1: HORIZONTAL DATE TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          ref={dateStripRef}
          className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full scrollbar-none"
        >
          <button
            type="button"
            onClick={() => p.onSetScope('month')}
            className={`px-3.5 py-1.5 rounded-[10px] text-[12.5px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              !isDay
                ? 'bg-[#FFFEFA] dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] border border-[#DDD5C9] dark:border-[#3A342F] shadow-[0_1px_3px_rgba(33,30,27,0.06)]'
                : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/70 dark:hover:bg-[#24201C]/60 border border-transparent'
            }`}
          >
            {isRange ? `Rentang (${s.activeDates.length} hari)` : 'Semua tanggal'}
          </button>

          {s.allMonthDates.map((d) => {
            const active = isDay && d === (s.resolvedDate || p.activeDay);
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  p.onSelectDay(d);
                  p.onSetScope('day');
                }}
                className={`px-3 py-1.5 rounded-[10px] text-[12.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FFFEFA] dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] font-bold border border-[#DDD5C9] dark:border-[#3A342F] shadow-[0_1px_3px_rgba(33,30,27,0.06)]'
                    : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/70 dark:hover:bg-[#24201C]/60 border border-transparent'
                }`}
              >
                {formatShortDateTab(d)}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {p.allMonths.length > 1 && (
            <select
              value={p.activeMonth}
              onChange={(e) => {
                p.onSelectMonth(e.target.value);
                p.onSetScope('month');
              }}
              aria-label="Pilih bulan"
              className="px-3 py-1.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] outline-none cursor-pointer"
            >
              {p.allMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthId(m)}
                </option>
              ))}
            </select>
          )}
          {p.onOpenInfo && (
            <button
              type="button"
              onClick={() => p.onOpenInfo?.('harian')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/60 dark:hover:bg-[#24201C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Cara baca</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= ROW 2: 5-COLUMN UNIFIED KPI STRIP CARD ================= */}
      <section className="stokku-panel overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE4DB] dark:divide-[#2C2723]">
          {/* Col 1: Selisih bersih */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Selisih bersih
            </div>
            <div className={`mt-2 font-mono tabular-nums text-[15px] sm:text-[16px] xl:text-[17.5px] 2xl:text-[19px] font-extrabold leading-snug tracking-tight whitespace-nowrap ${netToneCls}`}>
              {rpFull(s.netTotal)}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              Minus + lebih
            </div>
          </div>

          {/* Col 2: Total minus */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Total minus
            </div>
            <div className="mt-2 font-mono tabular-nums text-[15px] sm:text-[16px] xl:text-[17.5px] 2xl:text-[19px] font-extrabold leading-snug tracking-tight text-[#B4301E] dark:text-[#F87171] whitespace-nowrap">
              {s.totalNeg < -1e-4 ? `−${formatExactRupiah(Math.abs(s.totalNeg))}` : 'Rp 0'}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              Fisik kurang dari sistem
            </div>
          </div>

          {/* Col 3: Total lebih */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Total lebih
            </div>
            <div className="mt-2 font-mono tabular-nums text-[15px] sm:text-[16px] xl:text-[17.5px] 2xl:text-[19px] font-extrabold leading-snug tracking-tight text-[#28794F] dark:text-[#4ADE80] whitespace-nowrap">
              {s.totalPos > 1e-4 ? `+${formatExactRupiah(Math.abs(s.totalPos))}` : 'Rp 0'}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              Fisik lebih dari sistem
            </div>
          </div>

          {/* Col 4: Akurasi stok */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Akurasi stok
            </div>
            <div className="mt-2 font-mono tabular-nums text-[17px] xl:text-[19px] 2xl:text-[21px] font-extrabold leading-snug tracking-tight text-[#211F1C] dark:text-[#F8F5EF] whitespace-nowrap">
              {accuracy}%
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              {diffRowsCount.toLocaleString('id-ID')} catatan punya selisih
            </div>
          </div>

          {/* Col 5: Barang dicek */}
          <div className="p-4 sm:p-5 min-w-0 col-span-2 sm:col-span-1">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Barang dicek
            </div>
            <div className="mt-2 font-mono tabular-nums text-[17px] xl:text-[19px] 2xl:text-[21px] font-extrabold leading-snug tracking-tight text-[#211F1C] dark:text-[#F8F5EF] whitespace-nowrap">
              {items.length}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              {s.activeDates.length} hari · {counts.pas} barang pas
            </div>
          </div>
        </div>
      </section>

      {/* ================= ROW 3: MASTER-DETAIL WORKSPACE (2-COL NORMAL / 3-COL PC FOCUS IN SEMUA TANGGAL) ================= */}
      <div className="flex flex-col lg:flex-row items-start gap-4 xl:gap-5">
        {/* COL 1 (LEFT): ITEM LIST — SHRINKS LEFT IN 3-COL PC FOCUS MODE */}
        <section
          className={`stokku-panel overflow-hidden w-full min-w-0 ${
            isThreeColPc
              ? 'lg:w-[215px] xl:w-[258px] 2xl:w-[276px] lg:shrink-0'
              : 'lg:flex-1'
          }`}
        >
          {/* Status Filter Tabs (Minus / Lebih / Pas / Semua) */}
          <div className={`${isThreeColPc ? 'px-3 pt-3 pb-2.5' : 'px-4 sm:px-5 pt-4 pb-3'} border-b border-[#EAE4DB] dark:border-[#2C2723] space-y-2.5`}>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              {isThreeColPc ? (
                <>
                  <span className="text-[12px] font-extrabold text-[#211F1C] dark:text-[#F8F5EF]">
                    Daftar barang
                  </span>
                  <button
                    type="button"
                    onClick={() => setPcFocusSplit(false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F1EDE5] dark:bg-[#2A2521] text-[11px] font-bold text-[#3C3833] dark:text-[#E7E2DA] hover:text-[#C93622] dark:hover:text-white transition-colors cursor-pointer"
                    title="Kembalikan daftar ke lebar penuh"
                  >
                    <PanelLeftOpen className="w-3 h-3" />
                    <span>Perlebar</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['neg', 'Minus', counts.neg],
                        ['pos', 'Lebih', counts.pos],
                        ['pas', 'Pas', counts.pas],
                        ['all', 'Semua', counts.all],
                      ] as const
                    ).map(([key, label, count]) => {
                      const isActive = effectiveFilter === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFilter(key)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] transition-all cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-[#F0ECE4] dark:bg-[#2B2622] text-[#211F1C] dark:text-[#F8F5EF] font-extrabold'
                              : 'text-[#6D675F] dark:text-[#A8A29E] font-semibold hover:text-[#211F1C] dark:hover:text-white hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                          }`}
                        >
                          <span>{label}</span>
                          <span className="font-mono tabular-nums text-[11.5px] opacity-75">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <span className="text-[11.5px] font-medium text-[#7A746B] dark:text-[#9E9890]">
                    {shown.length} barang
                  </span>
                </>
              )}
            </div>

            {/* Compact Filter Pills in 3-Col Shrunk Mode */}
            {isThreeColPc && (
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['neg', 'Minus', counts.neg],
                    ['pos', 'Lebih', counts.pos],
                    ['pas', 'Pas', counts.pas],
                    ['all', 'Semua', counts.all],
                  ] as const
                ).map(([key, label, count]) => {
                  const isActive = effectiveFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#F0ECE4] dark:bg-[#2B2622] text-[#211F1C] dark:text-[#F8F5EF] font-extrabold'
                          : 'text-[#6D675F] dark:text-[#A8A29E] font-semibold hover:text-[#211F1C] dark:hover:text-white'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-75">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search + Sort Toolbar */}
            <div className={`flex ${isThreeColPc ? 'flex-col' : 'flex-col sm:flex-row'} items-stretch sm:items-center gap-2`}>
              <label className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] border border-[#E5DFD5] dark:border-[#322D28] bg-[#FAF8F4] dark:bg-[#1A1715] focus-within:border-[#C93622]/60 transition-colors">
                <Search className="w-3.5 h-3.5 text-[#8A837A] shrink-0" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={isThreeColPc ? 'Cari barang...' : 'Cari nama barang, kode SKU, atau kategori...'}
                  className="w-full bg-transparent outline-none text-[12px] text-[#211F1C] dark:text-[#F8F5EF] placeholder:text-[#948E85]"
                />
              </label>

              {!isThreeColPc && (
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  aria-label="Urutkan barang"
                  className="px-3 py-1.5 rounded-[9px] border border-[#E5DFD5] dark:border-[#322D28] bg-[#FAF8F4] dark:bg-[#1A1715] text-[12px] font-semibold text-[#211F1C] dark:text-[#F8F5EF] outline-none cursor-pointer shrink-0"
                >
                  <option value="minus">Minus terbesar</option>
                  <option value="plus">Lebih terbesar</option>
                  <option value="abs">Selisih terbesar</option>
                  <option value="name">Nama A–Z</option>
                </select>
              )}
            </div>
          </div>

          {/* Table Column Headers (Hidden in compact shrunk list mode for cleaner density) */}
          {!isThreeColPc && (
            <div className="grid grid-cols-[minmax(0,1fr)_98px_114px] sm:grid-cols-[minmax(0,1.35fr)_104px_124px_142px] items-center gap-3 px-4 sm:px-5 py-2.5 border-b border-[#EFEAE1] dark:border-[#292420] bg-[#FCFBF8] dark:bg-[#191614] text-[11px] font-semibold text-[#7A746B] dark:text-[#9E9890]">
              <span>Barang</span>
              <span className="hidden sm:block">Kategori</span>
              <span className="text-right">Stok / Selisih</span>
              <span className="text-right">Nilai</span>
            </div>
          )}

          {/* Item Rows */}
          {shown.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#7A746B] dark:text-[#9E9890]">
              Tidak ada barang untuk saringan ini.
            </div>
          ) : (
            <div className="divide-y divide-[#F0EBE2] dark:divide-[#28231F]">
              {shown.slice(0, limit).map((it) => {
                const t = tone(it.val, it.qty);
                const isSelected = desktop && selectedItem?.key === it.key;
                const valText = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rpFull(it.val);
                const valCompact = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rpFull(it.val);
                const initials = getItemInitials(it.name);

                const avatarCls =
                  t === 'neg'
                    ? 'bg-[#FCECE9] text-[#B4301E] dark:bg-[#3A1C19] dark:text-[#FCA5A5]'
                    : t === 'pos'
                    ? 'bg-[#E6F5EC] text-[#28794F] dark:bg-[#153122] dark:text-[#86EFAC]'
                    : 'bg-[#F1EDE5] text-[#5C564E] dark:bg-[#2A2521] dark:text-[#D6D0C7]';

                const valCls =
                  t === 'neg'
                    ? 'text-[#B4301E] dark:text-[#F87171]'
                    : t === 'pos'
                    ? 'text-[#28794F] dark:text-[#4ADE80]'
                    : 'text-[#6D675F] dark:text-[#A8A29E]';

                if (isThreeColPc) {
                  return (
                    <button
                      key={it.key}
                      type="button"
                      onClick={() => handleSelectItem(it)}
                      className={`w-full text-left flex items-center gap-2.5 px-3 py-2.5 transition-colors cursor-pointer group ${
                        isSelected
                          ? 'bg-[#FFF5F2] dark:bg-[#2E1A18]'
                          : 'hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10.5px] font-extrabold shrink-0 ${avatarCls}`}
                      >
                        {initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-[12px] font-bold truncate transition-colors ${
                            isSelected
                              ? 'text-[#C93622] dark:text-[#FCA5A5]'
                              : 'text-[#211F1C] dark:text-[#F8F5EF] group-hover:text-[#C93622] dark:group-hover:text-white'
                          }`}
                        >
                          {it.name}
                        </div>
                        <div className="flex items-center justify-between gap-1.5 mt-0.5">
                          <span className={`text-[10.5px] font-mono tabular-nums font-bold truncate ${valCls}`}>
                            {valCompact}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[#7A746B] dark:text-[#9E9890] truncate">
                            {it.qtyText}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                }

                return (
                  <button
                    key={it.key}
                    type="button"
                    onClick={() => handleSelectItem(it)}
                    className={`w-full text-left grid grid-cols-[minmax(0,1fr)_98px_114px] sm:grid-cols-[minmax(0,1.35fr)_104px_124px_142px] items-center gap-3 px-4 sm:px-5 py-3.5 transition-colors cursor-pointer group ${
                      isSelected
                        ? 'bg-[#FFF5F2] dark:bg-[#2A1B18]'
                        : 'hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                    }`}
                  >
                    {/* Col 1: Monogram Avatar + Name + SKU */}
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center text-[11.5px] font-extrabold shrink-0 ${avatarCls}`}
                      >
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] sm:text-[13.5px] font-bold text-[#211F1C] dark:text-[#F8F5EF] truncate group-hover:text-[#C93622] dark:group-hover:text-white transition-colors">
                          {it.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#7A746B] dark:text-[#9E9890] truncate mt-0.5">
                          {it.code || it.cat || '—'}
                          <span className="sm:hidden">{it.cat ? ` · ${it.cat}` : ''}</span>
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Kategori (desktop/tablet) */}
                    <div className="hidden sm:block min-w-0">
                      <span className="inline-block max-w-full truncate px-2 py-0.5 rounded-md bg-[#F3EFE7] dark:bg-[#28231F] text-[11px] font-semibold text-[#5C564E] dark:text-[#C5BFB6]">
                        {it.cat || '—'}
                      </span>
                    </div>

                    {/* Col 3: Stok Sistem + Selisih Qty */}
                    <div className="text-right min-w-0">
                      <div className="text-[12.5px] font-mono tabular-nums font-bold text-[#211F1C] dark:text-[#F8F5EF] truncate">
                        {it.sys !== null ? `${formatQty(it.sys)} ${it.unit}` : 'Multi-satuan'}
                      </div>
                      <div className={`text-[11px] font-mono tabular-nums font-semibold truncate mt-0.5 ${valCls}`}>
                        {it.qtyText}
                      </div>
                    </div>

                    {/* Col 4: Nilai Rupiah + Pack */}
                    <div className="text-right min-w-0">
                      <div className={`text-[12.5px] sm:text-[13px] font-mono tabular-nums font-extrabold whitespace-nowrap ${valCls}`}>
                        {valText}
                      </div>
                      {it.packText && (
                        <div className="text-[10.5px] font-medium text-[#7A746B] dark:text-[#9E9890] truncate mt-0.5">
                          {it.packText}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {shown.length > limit && (
            <div className="p-3 border-t border-[#EAE4DB] dark:border-[#2C2723] bg-[#FCFBF8] dark:bg-[#191614]">
              <button
                type="button"
                onClick={() => setLimit(limit + 60)}
                className="w-full py-2 rounded-lg text-xs font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:bg-[#F0ECE4] dark:hover:bg-[#26221F] transition-colors cursor-pointer"
              >
                Tampilkan {Math.min(60, shown.length - limit)} lagi
              </button>
            </div>
          )}
        </section>

        {/* COL 2 (MIDDLE — LIGHTWEIGHT GPU-ONLY UPWARD GLIDE ON PC SEMUA TANGGAL, STAYS STATIC ON SCROLL) */}
        {isThreeColPc && activeRec && (
          <motion.div
            key="harian-catatan-mid"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className="flex-1 min-w-0 w-full"
          >
            <HarianCatatanPerTanggalCard
              productName={activeProductName}
              activeMonth={p.activeMonth}
              periodText={activePeriodText}
              productHistoryRecs={productHistoryRecs}
              selectedOverrideRec={overrideRec}
              onClearOverride={() => setOverrideRec(null)}
              onSelectHistoryRec={(hr) => setOverrideRec(hr)}
              onCloseSplit={() => setPcFocusSplit(false)}
              isFloatingMiddle
            />
          </motion.div>
        )}

        {/* COL 3 (RIGHT): FIXED-WIDTH DETAIL STACK — STAYS ROCK-SOLID WITH ZERO FLICKER */}
        {desktop && (
          <div
            ref={detailPaneRef}
            className="lg:w-[325px] xl:w-[385px] 2xl:w-[410px] shrink-0 lg:sticky lg:top-[84px] min-w-0"
          >
            {renderRightInspector(isThreeColPc)}
          </div>
        )}
      </div>

      {/* MOBILE / TABLET DETAIL SHEET (< 1024px) */}
      <Sheet
        open={!desktop && sheetOpen && !!activeRec}
        onClose={() => {
          setSheetOpen(false);
          setOverrideRec(null);
        }}
        eyebrow={detailEyebrow}
        title={activeRec?.row[0]}
      >
        {renderRightInspector(false)}
      </Sheet>
    </div>
  );
}

/* =================== ALL ITEM (CEK BARANG) =================== */
export function BarangV2(p: StockViewProps & { selected: string; onSelect: (n: string) => void }) {
  const s = p.summary;
  const isDay = p.viewScope === 'day';
  const isRange = p.viewScope === 'range';
  const recs = useRecords(p.data, s.activeDates);
  const allRecs = useRecords(p.data, s.allMonthDates);

  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filt>('all');
  const [sort, setSort] = useState<Sort>('minus');
  const [cat, setCat] = useState('');
  const [limit, setLimit] = useState(60);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [overrideRec, setOverrideRec] = useState<Rec | null>(null);
  const [pcFocusSplit, setPcFocusSplit] = useState(false);
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );
  const detailPaneRef = useRef<HTMLDivElement | null>(null);
  const dateStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    setLimit(60);
    setOverrideRec(null);
    setSheetOpen(false);
    setPcFocusSplit(false);
  }, [p.activeDay, p.viewScope, p.activeMonth, p.activeRange.start, p.activeRange.end]);

  useEffect(() => {
    setFilter('all');
    setCat('');
    setPcFocusSplit(false);
  }, [p.resetKey]);

  const activePeriodText = useMemo(() => {
    if (isDay) return formatDateId(s.resolvedDate || p.activeDay);
    if (isRange) return formatDateRangeFullLabel(s.rangeStart, s.rangeEnd);
    return formatMonthId(p.activeMonth);
  }, [isDay, isRange, s.resolvedDate, s.rangeStart, s.rangeEnd, p.activeDay, p.activeMonth]);

  const items: Item[] = useMemo(() => {
    if (isDay) {
      return recs.map((r, i) => ({
        key: `${r.row[0]}-${i}`,
        name: r.row[0],
        code: r.raw[13] ?? '',
        cat: r.raw[8] ?? '',
        sub: r.raw[14] ?? '',
        unit: r.row[1],
        purposes: r.raw[12] ? [r.raw[12]] : [],
        sys: r.row[2],
        fis: r.row[3],
        qty: r.row[4],
        qtyText: `${formatSignedQty(r.row[4])} ${r.row[1]}`,
        packText: formatCompactContainerDiff(r.row[4], r.row[1], r.row[0]),
        val: r.row[6],
        info: r.raw[7] ?? '',
        so: r.raw[10] ?? '',
        rec: r,
      }));
    }

    return buildAggregatedProductItems(recs, s.productMap, activePeriodText);
  }, [isDay, recs, s.productMap, activePeriodText]);

  const allItemsPasCount = useMemo(
    () => items.filter((i) => passF('pas', i.val, i.qty)).length,
    [items]
  );

  const cats = useMemo(() => [...new Set(items.map((x) => x.cat || 'Lainnya'))].sort(), [items]);
  const base = useMemo(
    () => items.filter((i) => !cat || (i.cat || 'Lainnya') === cat),
    [items, cat]
  );

  const counts = useMemo(() => {
    return {
      diff: base.filter((i) => passF('diff', i.val, i.qty)).length,
      neg: base.filter((i) => passF('neg', i.val, i.qty)).length,
      pos: base.filter((i) => passF('pos', i.val, i.qty)).length,
      pas: base.filter((i) => passF('pas', i.val, i.qty)).length,
      all: base.length,
    };
  }, [base]);

  const shown = base
    .filter((i) => passF(filter, i.val, i.qty))
    .filter((i) => !q || `${i.name} ${i.code} ${i.cat} ${i.sub}`.toLowerCase().includes(q.toLowerCase()))
    .sort(sorter(sort));

  const selectedItem = useMemo(() => {
    if (isDay && selectedKey) {
      const byKey = shown.find((i) => i.key === selectedKey) ?? items.find((i) => i.key === selectedKey);
      if (byKey) return byKey;
    }
    if (p.selected) {
      const byName = shown.find((i) => i.name === p.selected) ?? items.find((i) => i.name === p.selected);
      if (byName) return byName;
    }
    return shown[0];
  }, [isDay, selectedKey, p.selected, shown, items]);

  const activeRec = overrideRec ?? selectedItem?.rec ?? null;
  const activeProductName = activeRec?.row[0] ?? selectedItem?.name ?? '';
  const productHistoryRecs = useMemo(
    () =>
      (isDay
        ? allRecs.filter((r) => s.activeDates.includes(r.date))
        : recs
      ).filter((r) => r.row[0] === activeProductName),
    [isDay, allRecs, recs, s.activeDates, activeProductName]
  );

  const isThreeColPc =
    desktop && !isDay && pcFocusSplit && Boolean(activeRec) && productHistoryRecs.length > 0;

  const handleSelectItem = (it: Item) => {
    setSelectedKey(it.key);
    p.onSelect(it.name);
    setOverrideRec(null);
    if (detailPaneRef.current) {
      detailPaneRef.current.scrollTop = 0;
    }
    if (desktop && !isDay) {
      setPcFocusSplit(true);
    }
    if (!desktop) {
      setSheetOpen(true);
    }
  };

  const accuracy = s.totalRowsCount
    ? Number(((s.totalPasRowsCount / s.totalRowsCount) * 100).toFixed(2)).toLocaleString('id-ID')
    : '0';
  const diffRowsCount = Math.max(0, s.totalRowsCount - s.totalPasRowsCount);
  const netToneCls =
    s.netTotal < -1e-4
      ? 'text-[#B4301E] dark:text-[#F87171]'
      : s.netTotal > 1e-4
      ? 'text-[#28794F] dark:text-[#4ADE80]'
      : 'text-[#211F1C] dark:text-[#F8F5EF]';

  const detailEyebrow = activeRec
    ? overrideRec || isDay
      ? formatDateId(activeRec.date)
      : `${activePeriodText} · ${activeRec.raw[8] || selectedItem?.cat || ''}`
    : '';

  const renderRightInspector = (hideHistoryCard = false) => {
    if (!activeRec) {
      return (
        <div className="stokku-panel p-8 text-center text-xs text-[#7A746B] dark:text-[#9E9890]">
          Pilih barang di sebelah kiri untuk melihat rincian stoknya.
        </div>
      );
    }
    return (
      <HarianDetailCards
        rec={activeRec}
        isDay={isDay}
        isOverride={Boolean(overrideRec)}
        activeMonth={p.activeMonth}
        periodText={activePeriodText}
        productHistoryRecs={productHistoryRecs}
        hideHistoryCard={hideHistoryCard}
        onClearOverride={() => setOverrideRec(null)}
        onSelectHistoryRec={(r) => setOverrideRec(r)}
      />
    );
  };

  return (
    <div data-no-countup className="space-y-4">
      {/* Mobile-only compact header bar (PC uses existing sticky Stokku topbar) */}
      <div className="flex lg:hidden items-center justify-between gap-2.5 pt-0.5">
        <div className="min-w-0">
          <h1 className="font-display font-extrabold text-xl tracking-tight text-[#211F1C] dark:text-[#F8F5EF]">
            All Item
          </h1>
          <p className="text-xs text-[#77736D] dark:text-[#A8A29E] truncate">
            {activePeriodText}
          </p>
        </div>
        <button
          type="button"
          onClick={p.onOpenRangePicker}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#211E1B] dark:bg-[#C93622] text-white text-xs font-semibold shadow-xs cursor-pointer shrink-0 active:scale-95 transition-transform"
        >
          <CalendarRange className="w-3.5 h-3.5" />
          <span>Ubah Tanggal</span>
        </button>
      </div>

      {/* ================= ROW 1: HORIZONTAL DATE TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          ref={dateStripRef}
          className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full scrollbar-none"
        >
          <button
            type="button"
            onClick={() => p.onSetScope('month')}
            className={`px-3.5 py-1.5 rounded-[10px] text-[12.5px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              !isDay
                ? 'bg-[#FFFEFA] dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] border border-[#DDD5C9] dark:border-[#3A342F] shadow-[0_1px_3px_rgba(33,30,27,0.06)]'
                : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/70 dark:hover:bg-[#24201C]/60 border border-transparent'
            }`}
          >
            {isRange ? `Rentang (${s.activeDates.length} hari)` : 'Semua tanggal'}
          </button>

          {s.allMonthDates.map((d) => {
            const active = isDay && d === (s.resolvedDate || p.activeDay);
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  p.onSelectDay(d);
                  p.onSetScope('day');
                }}
                className={`px-3 py-1.5 rounded-[10px] text-[12.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FFFEFA] dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] font-bold border border-[#DDD5C9] dark:border-[#3A342F] shadow-[0_1px_3px_rgba(33,30,27,0.06)]'
                    : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/70 dark:hover:bg-[#24201C]/60 border border-transparent'
                }`}
              >
                {formatShortDateTab(d)}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {p.allMonths.length > 1 && (
            <select
              value={p.activeMonth}
              onChange={(e) => {
                p.onSelectMonth(e.target.value);
                p.onSetScope('month');
              }}
              aria-label="Pilih bulan"
              className="px-3 py-1.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] outline-none cursor-pointer"
            >
              {p.allMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthId(m)}
                </option>
              ))}
            </select>
          )}
          {p.onOpenInfo && (
            <button
              type="button"
              onClick={() => p.onOpenInfo?.('cekBarang')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/60 dark:hover:bg-[#24201C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Cara baca</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= ROW 2: 5-COLUMN UNIFIED KPI STRIP CARD ================= */}
      <section className="stokku-panel overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE4DB] dark:divide-[#2C2723]">
          {/* Col 1: Selisih bersih */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Selisih bersih
            </div>
            <div className={`mt-2 font-mono tabular-nums text-[15px] sm:text-[16px] xl:text-[17.5px] 2xl:text-[19px] font-extrabold leading-snug tracking-tight whitespace-nowrap ${netToneCls}`}>
              {rpFull(s.netTotal)}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              Minus + lebih
            </div>
          </div>

          {/* Col 2: Total minus */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Total minus
            </div>
            <div className="mt-2 font-mono tabular-nums text-[15px] sm:text-[16px] xl:text-[17.5px] 2xl:text-[19px] font-extrabold leading-snug tracking-tight text-[#B4301E] dark:text-[#F87171] whitespace-nowrap">
              {s.totalNeg < -1e-4 ? `−${formatExactRupiah(Math.abs(s.totalNeg))}` : 'Rp 0'}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              Fisik kurang dari sistem
            </div>
          </div>

          {/* Col 3: Total lebih */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Total lebih
            </div>
            <div className="mt-2 font-mono tabular-nums text-[15px] sm:text-[16px] xl:text-[17.5px] 2xl:text-[19px] font-extrabold leading-snug tracking-tight text-[#28794F] dark:text-[#4ADE80] whitespace-nowrap">
              {s.totalPos > 1e-4 ? `+${formatExactRupiah(Math.abs(s.totalPos))}` : 'Rp 0'}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              Fisik lebih dari sistem
            </div>
          </div>

          {/* Col 4: Akurasi stok */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Akurasi stok
            </div>
            <div className="mt-2 font-mono tabular-nums text-[17px] xl:text-[19px] 2xl:text-[21px] font-extrabold leading-snug tracking-tight text-[#211F1C] dark:text-[#F8F5EF] whitespace-nowrap">
              {accuracy}%
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              {diffRowsCount.toLocaleString('id-ID')} catatan punya selisih
            </div>
          </div>

          {/* Col 5: Total barang */}
          <div className="p-4 sm:p-5 min-w-0 col-span-2 sm:col-span-1">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Total barang
            </div>
            <div className="mt-2 font-mono tabular-nums text-[17px] xl:text-[19px] 2xl:text-[21px] font-extrabold leading-snug tracking-tight text-[#211F1C] dark:text-[#F8F5EF] whitespace-nowrap">
              {items.length}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
              {s.activeDates.length} hari · {allItemsPasCount} barang pas
            </div>
          </div>
        </div>
      </section>

      {/* ================= ROW 3: MASTER-DETAIL WORKSPACE (2-COL NORMAL / 3-COL PC FOCUS IN SEMUA TANGGAL) ================= */}
      <div className="flex flex-col lg:flex-row items-start gap-4 xl:gap-5">
        {/* COL 1 (LEFT): ITEM LIST — SHRINKS LEFT IN 3-COL PC FOCUS MODE */}
        <section
          className={`stokku-panel overflow-hidden w-full min-w-0 ${
            isThreeColPc
              ? 'lg:w-[215px] xl:w-[258px] 2xl:w-[276px] lg:shrink-0'
              : 'lg:flex-1'
          }`}
        >
          {/* Status Filter Tabs (Minus / Lebih / Pas / Semua) */}
          <div className={`${isThreeColPc ? 'px-3 pt-3 pb-2.5' : 'px-4 sm:px-5 pt-4 pb-3'} border-b border-[#EAE4DB] dark:border-[#2C2723] space-y-2.5`}>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              {isThreeColPc ? (
                <>
                  <span className="text-[12px] font-extrabold text-[#211F1C] dark:text-[#F8F5EF]">
                    Daftar barang
                  </span>
                  <button
                    type="button"
                    onClick={() => setPcFocusSplit(false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F1EDE5] dark:bg-[#2A2521] text-[11px] font-bold text-[#3C3833] dark:text-[#E7E2DA] hover:text-[#C93622] dark:hover:text-white transition-colors cursor-pointer"
                    title="Kembalikan daftar ke lebar penuh"
                  >
                    <PanelLeftOpen className="w-3 h-3" />
                    <span>Perlebar</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['neg', 'Minus', counts.neg],
                        ['pos', 'Lebih', counts.pos],
                        ['pas', 'Pas', counts.pas],
                        ['all', 'Semua', counts.all],
                      ] as const
                    ).map(([key, label, count]) => {
                      const isActive = filter === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFilter(key)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] transition-all cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-[#F0ECE4] dark:bg-[#2B2622] text-[#211F1C] dark:text-[#F8F5EF] font-extrabold'
                              : 'text-[#6D675F] dark:text-[#A8A29E] font-semibold hover:text-[#211F1C] dark:hover:text-white hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                          }`}
                        >
                          <span>{label}</span>
                          <span className="font-mono tabular-nums text-[11.5px] opacity-75">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <span className="text-[11.5px] font-medium text-[#7A746B] dark:text-[#9E9890]">
                    {shown.length} barang
                  </span>
                </>
              )}
            </div>

            {/* Compact Filter Tabs in 3-Col Shrunk Mode */}
            {isThreeColPc && (
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['neg', 'Minus', counts.neg],
                    ['pos', 'Lebih', counts.pos],
                    ['pas', 'Pas', counts.pas],
                    ['all', 'Semua', counts.all],
                  ] as const
                ).map(([key, label, count]) => {
                  const isActive = filter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#F0ECE4] dark:bg-[#2B2622] text-[#211F1C] dark:text-[#F8F5EF] font-extrabold'
                          : 'text-[#6D675F] dark:text-[#A8A29E] font-semibold hover:text-[#211F1C] dark:hover:text-white'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-75">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search + Category + Sort Toolbar */}
            <div className={`flex ${isThreeColPc ? 'flex-col' : 'flex-col sm:flex-row'} items-stretch sm:items-center gap-2`}>
              <label className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] border border-[#E5DFD5] dark:border-[#322D28] bg-[#FAF8F4] dark:bg-[#1A1715] focus-within:border-[#C93622]/60 transition-colors min-w-0">
                <Search className="w-3.5 h-3.5 text-[#8A837A] shrink-0" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={isThreeColPc ? 'Cari barang...' : 'Cari nama barang, kode SKU, atau kategori...'}
                  className="w-full bg-transparent outline-none text-[12px] text-[#211F1C] dark:text-[#F8F5EF] placeholder:text-[#948E85] min-w-0"
                />
              </label>

              {cats.length > 1 && (
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  aria-label="Filter kategori"
                  className={`px-2.5 py-1.5 rounded-[9px] border border-[#E5DFD5] dark:border-[#322D28] bg-[#FAF8F4] dark:bg-[#1A1715] text-[12px] font-semibold text-[#211F1C] dark:text-[#F8F5EF] outline-none cursor-pointer ${
                    isThreeColPc ? 'w-full' : 'sm:max-w-[160px] shrink-0'
                  }`}
                >
                  <option value="">Semua kategori</option>
                  {cats.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}

              {!isThreeColPc && (
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  aria-label="Urutkan barang"
                  className="px-3 py-1.5 rounded-[9px] border border-[#E5DFD5] dark:border-[#322D28] bg-[#FAF8F4] dark:bg-[#1A1715] text-[12px] font-semibold text-[#211F1C] dark:text-[#F8F5EF] outline-none cursor-pointer shrink-0"
                >
                  <option value="minus">Minus terbesar</option>
                  <option value="plus">Lebih terbesar</option>
                  <option value="abs">Selisih terbesar</option>
                  <option value="name">Nama A–Z</option>
                </select>
              )}
            </div>
          </div>

          {/* Table Column Headers (Hidden in compact shrunk list mode for cleaner density) */}
          {!isThreeColPc && (
            <div className="grid grid-cols-[minmax(0,1fr)_98px_114px] sm:grid-cols-[minmax(0,1.35fr)_104px_124px_142px] items-center gap-3 px-4 sm:px-5 py-2.5 border-b border-[#EFEAE1] dark:border-[#292420] bg-[#FCFBF8] dark:bg-[#191614] text-[11px] font-semibold text-[#7A746B] dark:text-[#9E9890]">
              <span>Barang</span>
              <span className="hidden sm:block">Kategori</span>
              <span className="text-right">Stok / Selisih</span>
              <span className="text-right">Nilai</span>
            </div>
          )}

          {/* Item Rows */}
          {shown.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#7A746B] dark:text-[#9E9890]">
              Tidak ada barang untuk saringan ini.
            </div>
          ) : (
            <div className="divide-y divide-[#F0EBE2] dark:divide-[#28231F]">
              {shown.slice(0, limit).map((it) => {
                const t = tone(it.val, it.qty);
                const isSelected = desktop && selectedItem?.key === it.key;
                const valText = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rpFull(it.val);
                const valCompact = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rpFull(it.val);
                const initials = getItemInitials(it.name);

                const avatarCls =
                  t === 'neg'
                    ? 'bg-[#FCECE9] text-[#B4301E] dark:bg-[#3A1C19] dark:text-[#FCA5A5]'
                    : t === 'pos'
                    ? 'bg-[#E6F5EC] text-[#28794F] dark:bg-[#153122] dark:text-[#86EFAC]'
                    : 'bg-[#F1EDE5] text-[#5C564E] dark:bg-[#2A2521] dark:text-[#D6D0C7]';

                const valCls =
                  t === 'neg'
                    ? 'text-[#B4301E] dark:text-[#F87171]'
                    : t === 'pos'
                    ? 'text-[#28794F] dark:text-[#4ADE80]'
                    : 'text-[#6D675F] dark:text-[#A8A29E]';

                if (isThreeColPc) {
                  return (
                    <button
                      key={it.key}
                      type="button"
                      onClick={() => handleSelectItem(it)}
                      className={`w-full text-left flex items-center gap-2.5 px-3 py-2.5 transition-colors cursor-pointer group ${
                        isSelected
                          ? 'bg-[#FFF5F2] dark:bg-[#2E1A18]'
                          : 'hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10.5px] font-extrabold shrink-0 ${avatarCls}`}
                      >
                        {initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-[12px] font-bold truncate transition-colors ${
                            isSelected
                              ? 'text-[#C93622] dark:text-[#FCA5A5]'
                              : 'text-[#211F1C] dark:text-[#F8F5EF] group-hover:text-[#C93622] dark:group-hover:text-white'
                          }`}
                        >
                          {it.name}
                        </div>
                        <div className="flex items-center justify-between gap-1.5 mt-0.5">
                          <span className={`text-[10.5px] font-mono tabular-nums font-bold truncate ${valCls}`}>
                            {valCompact}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[#7A746B] dark:text-[#9E9890] truncate">
                            {it.qtyText}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                }

                return (
                  <button
                    key={it.key}
                    type="button"
                    onClick={() => handleSelectItem(it)}
                    className={`w-full text-left grid grid-cols-[minmax(0,1fr)_98px_114px] sm:grid-cols-[minmax(0,1.35fr)_104px_124px_142px] items-center gap-3 px-4 sm:px-5 py-3.5 transition-colors cursor-pointer group ${
                      isSelected
                        ? 'bg-[#FFF5F2] dark:bg-[#2A1B18]'
                        : 'hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                    }`}
                  >
                    {/* Col 1: Monogram Avatar + Name + SKU */}
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center text-[11.5px] font-extrabold shrink-0 ${avatarCls}`}
                      >
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] sm:text-[13.5px] font-bold text-[#211F1C] dark:text-[#F8F5EF] truncate group-hover:text-[#C93622] dark:group-hover:text-white transition-colors">
                          {it.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#7A746B] dark:text-[#9E9890] truncate mt-0.5">
                          {it.code || it.cat || '—'}
                          <span className="sm:hidden">{it.cat ? ` · ${it.cat}` : ''}</span>
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Kategori (desktop/tablet) */}
                    <div className="hidden sm:block min-w-0">
                      <span className="inline-block max-w-full truncate px-2 py-0.5 rounded-md bg-[#F3EFE7] dark:bg-[#28231F] text-[11px] font-semibold text-[#5C564E] dark:text-[#C5BFB6]">
                        {it.cat || '—'}
                      </span>
                    </div>

                    {/* Col 3: Stok Sistem + Selisih Qty */}
                    <div className="text-right min-w-0">
                      <div className="text-[12.5px] font-mono tabular-nums font-bold text-[#211F1C] dark:text-[#F8F5EF] truncate">
                        {it.sys !== null ? `${formatQty(it.sys)} ${it.unit}` : 'Multi-satuan'}
                      </div>
                      <div className={`text-[11px] font-mono tabular-nums font-semibold truncate mt-0.5 ${valCls}`}>
                        {it.qtyText}
                      </div>
                    </div>

                    {/* Col 4: Nilai Rupiah + Pack */}
                    <div className="text-right min-w-0">
                      <div className={`text-[12.5px] sm:text-[13px] font-mono tabular-nums font-extrabold whitespace-nowrap ${valCls}`}>
                        {valText}
                      </div>
                      {it.packText && (
                        <div className="text-[10.5px] font-medium text-[#7A746B] dark:text-[#9E9890] truncate mt-0.5">
                          {it.packText}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {shown.length > limit && (
            <div className="p-3 border-t border-[#EAE4DB] dark:border-[#2C2723] bg-[#FCFBF8] dark:bg-[#191614]">
              <button
                type="button"
                onClick={() => setLimit(limit + 60)}
                className="w-full py-2 rounded-lg text-xs font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:bg-[#F0ECE4] dark:hover:bg-[#26221F] transition-colors cursor-pointer"
              >
                Tampilkan {Math.min(60, shown.length - limit)} lagi
              </button>
            </div>
          )}
        </section>

        {/* COL 2 (MIDDLE — LIGHTWEIGHT GPU-ONLY UPWARD GLIDE ON PC SEMUA TANGGAL, STAYS STATIC ON SCROLL) */}
        {isThreeColPc && activeRec && (
          <motion.div
            key="barang-catatan-mid"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className="flex-1 min-w-0 w-full"
          >
            <HarianCatatanPerTanggalCard
              productName={activeProductName}
              activeMonth={p.activeMonth}
              periodText={activePeriodText}
              productHistoryRecs={productHistoryRecs}
              selectedOverrideRec={overrideRec}
              onClearOverride={() => setOverrideRec(null)}
              onSelectHistoryRec={(hr) => setOverrideRec(hr)}
              onCloseSplit={() => setPcFocusSplit(false)}
              isFloatingMiddle
            />
          </motion.div>
        )}

        {/* COL 3 (RIGHT): FIXED-WIDTH DETAIL STACK — STAYS ROCK-SOLID WITH ZERO FLICKER */}
        {desktop && (
          <div
            ref={detailPaneRef}
            className="lg:w-[325px] xl:w-[385px] 2xl:w-[410px] shrink-0 lg:sticky lg:top-[84px] min-w-0"
          >
            {renderRightInspector(isThreeColPc)}
          </div>
        )}
      </div>

      {/* MOBILE / TABLET DETAIL SHEET (< 1024px) */}
      <Sheet
        open={!desktop && sheetOpen && !!activeRec}
        onClose={() => {
          setSheetOpen(false);
          setOverrideRec(null);
        }}
        eyebrow={detailEyebrow}
        title={activeRec?.row[0]}
      >
        {renderRightInspector(false)}
      </Sheet>
    </div>
  );
}
