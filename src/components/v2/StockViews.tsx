import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import {
  ArrowDownRight, ArrowUpRight, CalendarRange, Check, ChevronDown, ChevronRight, ClipboardList,
  Info, MapPin, PackageSearch, Search, SlidersHorizontal,
} from 'lucide-react';
import {
  buildSelisihFormulaBreakdown, computeSummary, convertRowWithMeta, formatCompactContainerDiff, formatCompactRupiah, formatDateId,
  formatDateRangeFullLabel, formatMonthId, formatQty, formatQtyMap, formatRupiah, formatSignedQty,
  type ConvertedStockRow, type ProductStat, type StockDataset, type StockRow, type SummaryResult, type ViewScope,
} from '../../lib/stockOpname';
import { Sheet } from './Sheet';

/* ---------- helpers ---------- */
const sign = (v: number) => (v < -1e-9 ? '−' : v > 1e-9 ? '+' : '');
const rp = (v: number) => `${sign(v)}${formatCompactRupiah(Math.abs(v))}`;
const rpFull = (v: number) => `${sign(v)}${formatRupiah(Math.abs(v))}`;
const tone = (v: number, q = 0) => (v < -1e-9 || q < -1e-9 ? 'neg' : v > 1e-9 || q > 1e-9 ? 'pos' : 'zero');
const dayNum = (d: string) => Number(d.slice(8));
const DOW = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const dow = (d: string) => DOW[new Date(`${d}T00:00:00`).getDay()] ?? '';
const ease = [0.2, 0.8, 0.2, 1] as const;

interface Rec { date: string; raw: StockRow; meta: ConvertedStockRow; row: StockRow }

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
        <div className={`s3-big-sm s3-t-${recTone}`}>{recTone === 'neg' && Math.abs(r[6]) <= 0.5 ? '−Rp 0' : rpFull(r[6])}</div>
        <div className={`s3-sub ${recTone === 'neg' ? 's3-t-neg font-semibold' : recTone === 'pos' ? 's3-t-pos font-semibold' : ''}`}>{formatSignedQty(r[4])} {r[1]}{pack ? ` · ${pack}` : ''} × {formatRupiah(r[5], false)}/{r[1]}</div>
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
        <Field label="Nilai per unit">{formatRupiah(raw[5], false)}</Field>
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
        <div className={`s3-big-sm s3-t-${prodTone}`}>{prodTone === 'neg' && Math.abs(ps.netVal) <= 0.5 ? '−Rp 0' : rpFull(net)}</div>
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
        <Field label="Harga terakhir">{formatRupiah(ps.lastUnitPrice, false)}</Field>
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
                    <small className={`s3-t-${rTone}`}>{rTone === 'neg' && Math.abs(r.row[6]) <= 0.5 ? '−Rp 0' : rp(r.row[6])}</small>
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
  const valText = t === 'neg' && Math.abs(it.val) <= 0.5 ? '−Rp 0' : rp(it.val);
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
  'Beras',
  'DBL - Ayam Potong Dadu',
  'DBL - Ayam WFC 1.1',
  'DBL - Cabai Rawit',
  'DBL - Sayap',
  'Fresh Milk',
  'Gelato',
  'Kecap Manis',
  'Minyak Goreng',
  'SKM Carnation @2Kg',
  'Tong Tji Super Jasmine Tea',
  'Tong Tji Jasmine Tea',
  'Telur Ayam',
  'Tepung WizzChick (Tepung Krispi)',
  'WIP - Adonan Pangsit',
  'WIP - Ayam Tabur',
  'WIP - Bola Keju',
  'WIP - Bumbu Mie',
  'WIP - Ceker',
  'WIP - Ebi Furai (New)',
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
  'Bungkus Mie / Rice Bowl',
];

function normalizeHarianItemKey(name: string): string {
  return String(name ?? '')
    .toLowerCase()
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

export function HarianV2(p: StockViewProps) {
  const isDay = p.viewScope === 'day';
  const harianScope: ViewScope = isDay ? 'day' : 'month';
  const harianData = useMemo(() => {
    const out: StockDataset = {};
    for (const [date, rows] of Object.entries(p.data)) {
      out[date] = (rows ?? []).filter((r) => isAllowedInHarian(r[0]));
    }
    return out;
  }, [p.data]);
  const s = useMemo(
    () => computeSummary(harianData, p.activeMonth, harianScope, p.activeDay, p.activeRange),
    [harianData, p.activeMonth, harianScope, p.activeDay, p.activeRange]
  );
  const dates = useMemo(() => (isDay ? [p.activeDay] : s.activeDates), [isDay, p.activeDay, s.activeDates]);
  const recs = useRecords(harianData, dates);
  const allRecs = useRecords(harianData, s.allMonthDates);
  const maxNeg = Math.max(1, ...s.dailyStats.map((d) => Math.abs(d.negVal)));

  const [filter, setFilter] = useState<Filt>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('minus');
  const [limit, setLimit] = useState(60);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [overrideRec, setOverrideRec] = useState<Rec | null>(null);
  const [showHistoryInDetail, setShowHistoryInDetail] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const detailPaneRef = useRef<HTMLElement | null>(null);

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
    setShowHistoryInDetail(false);
    setSheetOpen(false);
  }, [p.activeDay, p.viewScope, p.activeMonth]);

  useEffect(() => { setFilter('all'); }, [p.resetKey]);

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
    const aggMap = new Map<
      string,
      {
        sys: number;
        fis: number;
        diffQty: number;
        unit: string;
        rawSys: number;
        rawFis: number;
        rawDiffQty: number;
        rawUnit: string;
        latestRec: Rec | null;
        daysCount: number;
      }
    >();
    for (const r of recs) {
      const name = r.row[0];
      const cur = aggMap.get(name) ?? {
        sys: 0,
        fis: 0,
        diffQty: 0,
        unit: r.row[1],
        rawSys: 0,
        rawFis: 0,
        rawDiffQty: 0,
        rawUnit: r.raw[1] || r.row[1],
        latestRec: null,
        daysCount: 0,
      };
      cur.sys += r.row[2];
      cur.fis += r.row[3];
      cur.diffQty += r.row[4];
      cur.rawSys += Number(r.raw[2]) || 0;
      cur.rawFis += Number(r.raw[3]) || 0;
      cur.rawDiffQty += Number(r.raw[4]) || 0;
      if (!cur.unit && r.row[1]) cur.unit = r.row[1];
      if (!cur.rawUnit && r.raw[1]) cur.rawUnit = r.raw[1];
      cur.latestRec = r;
      cur.daysCount += 1;
      aggMap.set(name, cur);
    }
    return Object.values(s.productMap)
      .filter((ps) => isAllowedInHarian(ps.name))
      .map((ps) => {
        const fallbackUnit = Object.keys(ps.qtyByUnit)[0] ?? '';
        const agg = aggMap.get(ps.name);
        const unit = agg?.unit || fallbackUnit;
        const diffQty = agg ? agg.diffQty : (ps.qtyByUnit[unit] ?? 0);
        const latest = agg?.latestRec ?? null;

        // Synthesize a period Rec so clicking an item in month ("Semua") mode also displays the full RecordDetail card (Nilai Selisih, Sistem/Fisik, Rumus Konversi Pack, Metadata table)
        let synthRec: Rec | undefined;
        if (latest && agg) {
          const unitPrice = ps.lastUnitPrice || latest.row[5] || Number(latest.raw[5]) || 0;
          const rawTuple: StockRow = [
            ps.name,
            agg.rawUnit || unit,
            agg.rawSys,
            agg.rawFis,
            agg.rawDiffQty,
             Number(latest.raw[5]) || unitPrice,
            ps.netVal,
            latest.raw[7] || `Akumulasi ${agg.daysCount} hari opname pada ${formatMonthId(p.activeMonth)}`,
            ps.category || latest.raw[8] || '',
            latest.raw[9] || '',
            latest.raw[10] ? `${latest.raw[10]} (${agg.daysCount} Hari)` : `${agg.daysCount} Hari Opname`,
            ps.location || latest.raw[11] || '',
            ps.purposes.join(', ') || latest.raw[12] || '',
            ps.code || latest.raw[13] || '',
            ps.subcategory || latest.raw[14] || '',
            latest.raw[15] || 'Authorized',
          ];
          const convertedTuple: StockRow = [
            ps.name,
            unit,
            agg.sys,
            agg.fis,
            diffQty,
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
            originalUnit: agg.rawUnit || unit,
            originalDiffQty: agg.rawDiffQty,
            wasConverted: (agg.rawUnit || unit).toLowerCase() !== unit.toLowerCase(),
          };
          synthRec = {
            date: latest.date,
            raw: rawTuple,
            meta,
            row: convertedTuple,
          };
        }

        return {
          key: ps.name,
          name: ps.name,
          code: ps.code,
          cat: ps.category,
          sub: ps.subcategory,
          unit,
          purposes: ps.purposes,
          sys: agg ? agg.sys : null,
          fis: agg ? agg.fis : null,
          qty: diffQty,
          qtyText: `${formatSignedQty(diffQty)} ${unit}`.trim(),
          packText: formatCompactContainerDiff(diffQty, unit, ps.name),
          val: ps.netVal,
          info: '',
          so: latest?.raw[10] ?? '',
          rec: synthRec,
        };
      });
  }, [isDay, recs, s.productMap, p.activeMonth]);

  const counts = useMemo(() => {
    return {
      diff: items.filter((i) => passF('diff', i.val, i.qty)).length,
      neg: items.filter((i) => passF('neg', i.val, i.qty)).length,
      pos: items.filter((i) => passF('pos', i.val, i.qty)).length,
      pas: items.filter((i) => passF('pas', i.val, i.qty)).length,
      all: items.length,
    };
  }, [items]);

  const shown = items
    .filter((i) => passF(filter, i.val, i.qty))
    .filter((i) => !q || `${i.name} ${i.code} ${i.cat} ${i.sub}`.toLowerCase().includes(q.toLowerCase()))
    .sort(sorter(sort));

  const selectedItem = useMemo(
    () => shown.find((i) => i.key === selectedKey) ?? items.find((i) => i.key === selectedKey) ?? shown[0],
    [shown, items, selectedKey]
  );

  const activeRec = overrideRec ?? selectedItem?.rec ?? null;
  const activeProductName = activeRec?.row[0] ?? selectedItem?.name ?? '';
  const activeProdStat = activeProductName ? s.productMap[activeProductName] : undefined;
  const productHistoryRecs = useMemo(
    () =>
      (isDay
        ? allRecs.filter((r) => s.activeDates.includes(r.date) || r.date === p.activeDay)
        : recs
      ).filter((r) => r.row[0] === activeProductName),
    [isDay, allRecs, recs, s.activeDates, p.activeDay, activeProductName]
  );

  const handleSelectItem = (it: Item) => {
    setSelectedKey(it.key);
    setOverrideRec(null);
    setShowHistoryInDetail(false);
    if (detailPaneRef.current) {
      detailPaneRef.current.scrollTop = 0;
    }
    if (!desktop) {
      setSheetOpen(true);
    }
  };

  const harianLabel = isDay ? formatDateId(p.activeDay) : formatMonthId(p.activeMonth);
  const dataKey = `${p.activeMonth}-${harianScope}-${isDay ? p.activeDay : 'month'}`;
  const listKey = `${dataKey}-${filter}-${sort}`;

  const detailEyebrow = activeRec
    ? overrideRec || isDay
      ? formatDateId(activeRec.date)
      : `${formatMonthId(p.activeMonth)} · ${activeRec.raw[8] || selectedItem?.cat || ''}`
    : '';

  const renderDetailContent = () => {
    if (!activeRec) {
      return <div className="s3-empty">Pilih barang di daftar untuk melihat rincian.</div>;
    }
    if (showHistoryInDetail && activeProdStat) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            className="s3-more !mt-0"
            onClick={() => setShowHistoryInDetail(false)}
          >
            ← Kembali ke rincian perhitungan
          </button>
          <ProductDetail
            ps={activeProdStat}
            recs={isDay ? allRecs.filter((r) => s.activeDates.includes(r.date) || r.date === p.activeDay) : recs}
            onOpenRec={(r) => {
              setOverrideRec(r);
              setShowHistoryInDetail(false);
              if (detailPaneRef.current) detailPaneRef.current.scrollTop = 0;
            }}
          />
        </div>
      );
    }
    return (
      <div className="space-y-4">
        {overrideRec && !isDay && (
          <button
            type="button"
            className="s3-more !mt-0"
            onClick={() => setOverrideRec(null)}
          >
            ← Kembali ke akumulasi {formatMonthId(p.activeMonth)}
          </button>
        )}
        <RecordDetail rec={activeRec} />
        {!isDay && !overrideRec && productHistoryRecs.length > 0 && (
          <div>
            <div className="s3-eyebrow mb-2">Catatan per tanggal · ketuk untuk rincian tanggal</div>
            <ul className="s3-ledger">
              {productHistoryRecs.slice().reverse().map((r, i) => {
                const rTone = tone(r.row[6], r.row[4]);
                const rPack = formatCompactContainerDiff(r.row[4], r.row[1], r.row[0]);
                return (
                  <li key={r.date + i}>
                    <button
                      type="button"
                      className="s3-line"
                      onClick={() => {
                        setOverrideRec(r);
                        if (detailPaneRef.current) detailPaneRef.current.scrollTop = 0;
                      }}
                    >
                      <span className={`s3-line-edge s3-bg-${rTone}`} />
                      <span className="s3-line-date"><b>{dayNum(r.date)}</b><small>{dow(r.date)}</small></span>
                      <span className="s3-line-main">
                        <b className="s3-mono text-xs">{r.raw[10] || 'Tanpa nomor'}</b>
                        <small>Sistem {formatQty(r.row[2])} → Fisik {formatQty(r.row[3])} {r.row[1]}</small>
                      </span>
                      <span className="s3-line-val">
                        <b className={`s3-t-${rTone}`}>{formatSignedQty(r.row[4])} {r.row[1]}</b>
                        <small className={`s3-t-${rTone}`}>{rTone === 'neg' && Math.abs(r.row[6]) <= 0.5 ? '−Rp 0' : rp(r.row[6])}</small>
                        {rPack && (
                          <small className={`s3-pack ${rTone === 'neg' ? 's3-t-neg font-semibold' : rTone === 'pos' ? 's3-t-pos font-semibold' : ''}`}>
                            {rPack}
                          </small>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {activeProdStat && (
          <button
            type="button"
            className="s3-more mt-3"
            onClick={() => {
              setShowHistoryInDetail(true);
              if (detailPaneRef.current) detailPaneRef.current.scrollTop = 0;
            }}
          >
            Lihat grafik &amp; riwayat barang ini <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  return (
    <motion.div
      className="s3-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease }}
    >
      <DateTape {...p} summary={s} data={harianData} maxNeg={maxNeg} monthPickerOnly />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={dataKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease }}
        >
          <SummaryTicket
            s={s}
            label={harianLabel}
            extra={
              p.onOpenInfo && (
                <button type="button" className="s3-link" onClick={() => p.onOpenInfo?.('harian')}>
                  <Info className="w-3.5 h-3.5" /> Cara membaca halaman ini
                </button>
              )
            }
          />
        </motion.div>
      </AnimatePresence>

      <div className="s3-cols s3-cols-explorer">
        <section className="s3-card s3-list-card s3-sticky-list">
          <div className="s3-list-sticky">
            <header className="s3-list-head">
              <div>
                <div className="s3-eyebrow">{isDay ? 'Baris Excel' : 'Akumulasi per barang'}</div>
                <h3 className="s3-h3">Rincian barang</h3>
              </div>
              <span className="s3-hint">{shown.length} tampil</span>
            </header>
            <Seg
              id="harian-f"
              value={filter}
              onChange={setFilter}
              full
              options={[['neg', 'Minus', counts.neg], ['pos', 'Lebih', counts.pos], ['pas', 'Pas', counts.pas], ['all', 'Semua', counts.all]] as const}
            />
            <ItemToolbar q={q} setQ={setQ} sort={sort} setSort={setSort} placeholder="Cari nama, kode, kategori…" />
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={listKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease }}
            >
              <ul className="s3-items">
                {shown.slice(0, limit).map((it, i) => (
                  <div key={it.key} className={desktop && selectedItem?.key === it.key ? 's3-item-on' : ''}>
                    <ItemLine
                      it={it}
                      i={i}
                      swapValAndQty
                      onOpen={() => handleSelectItem(it)}
                    />
                  </div>
                ))}
              </ul>
              {!shown.length && <div className="s3-empty">Tidak ada barang untuk saringan ini.</div>}
              {shown.length > limit && (
                <button type="button" className="s3-more" onClick={() => setLimit(limit + 60)}>
                  Tampilkan {Math.min(60, shown.length - limit)} lagi
                </button>
              )}
            </motion.div>
          </AnimatePresence>
        </section>

        {desktop && (
          <section ref={detailPaneRef} className="s3-card s3-detail-pane" data-lenis-prevent>
            <AnimatePresence mode="wait">
              {activeRec ? (
                <motion.div
                  key={`${activeRec.row[0]}-${activeRec.date}-${overrideRec ? 'ov' : 'base'}-${showHistoryInDetail ? 'hist' : 'rec'}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease }}
                >
                  <div className="s3-eyebrow">{detailEyebrow}</div>
                  <h2 className="s3-sheet-title mb-4">{activeRec.row[0]}</h2>
                  {renderDetailContent()}
                </motion.div>
              ) : (
                <div className="s3-empty">Pilih barang di daftar.</div>
              )}
            </AnimatePresence>
          </section>
        )}
      </div>

      <Sheet
        open={!desktop && sheetOpen && !!activeRec}
        onClose={() => {
          setSheetOpen(false);
          setOverrideRec(null);
          setShowHistoryInDetail(false);
        }}
        eyebrow={detailEyebrow}
        title={activeRec?.row[0]}
      >
        {renderDetailContent()}
      </Sheet>
    </motion.div>
  );
}

/* =================== CEK BARANG =================== */
export function BarangV2(p: StockViewProps & { selected: string; onSelect: (n: string) => void }) {
  const s = p.summary;
  const recs = useRecords(p.data, s.activeDates);
  const maxNeg = Math.max(1, ...s.dailyStats.map((d) => Math.abs(d.negVal)));
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filt>('all');
  const [sort, setSort] = useState<Sort>('minus');
  const [cat, setCat] = useState('');
  const [limit, setLimit] = useState(60);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [openRec, setOpenRec] = useState<Rec | null>(null);
  const [desktop, setDesktop] = useState(false);
  const detailPaneRef = useRef<HTMLElement | null>(null);

  useEffect(() => { setF('all'); }, [p.resetKey]);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setDesktop(mq.matches); on();
    mq.addEventListener('change', on); return () => mq.removeEventListener('change', on);
  }, []);

  const all = Object.values(s.productMap);
  const cats = useMemo(() => [...new Set(all.map((x) => x.category || 'Lainnya'))].sort(), [all]);
  const items: Item[] = useMemo(() => {
    const aggMap = new Map<string, { sys: number; fis: number; diffQty: number; unit: string }>();
    for (const r of recs) {
      const name = r.row[0];
      const cur = aggMap.get(name) ?? { sys: 0, fis: 0, diffQty: 0, unit: r.row[1] };
      cur.sys += r.row[2];
      cur.fis += r.row[3];
      cur.diffQty += r.row[4];
      if (!cur.unit && r.row[1]) cur.unit = r.row[1];
      aggMap.set(name, cur);
    }
    return all.map((ps) => {
      const fallbackUnit = Object.keys(ps.qtyByUnit)[0] ?? '';
      const agg = aggMap.get(ps.name);
      const unit = agg?.unit || fallbackUnit;
      const diffQty = agg ? agg.diffQty : (ps.qtyByUnit[unit] ?? 0);
      return {
        key: ps.name,
        name: ps.name,
        code: ps.code,
        cat: ps.category,
        sub: ps.subcategory,
        unit,
        purposes: ps.purposes,
        sys: agg ? agg.sys : null,
        fis: agg ? agg.fis : null,
        qty: diffQty,
        qtyText: `${formatSignedQty(diffQty)} ${unit}`.trim(),
        packText: formatCompactContainerDiff(diffQty, unit, ps.name),
        val: ps.netVal,
        info: '',
        so: '',
      };
    });
  }, [all, recs]);
  const base = items.filter((i) => !cat || (i.cat || 'Lainnya') === cat);
  const counts = {
    neg: base.filter((i) => passF('neg', i.val, i.qty)).length,
    pos: base.filter((i) => passF('pos', i.val, i.qty)).length,
    pas: base.filter((i) => passF('pas', i.val, i.qty)).length,
    all: base.length,
  };
  const shown = base.filter((i) => passF(f, i.val, i.qty))
    .filter((i) => !q || `${i.name} ${i.code} ${i.cat} ${i.sub}`.toLowerCase().includes(q.toLowerCase()))
    .sort(sorter(sort));
  const sel = s.productMap[p.selected] ?? (shown[0] ? s.productMap[shown[0].name] : undefined);

  const open = (n: string) => {
    p.onSelect(n);
    setOpenRec(null);
    if (detailPaneRef.current) {
      detailPaneRef.current.scrollTop = 0;
    }
    if (!desktop) setSheetOpen(true);
  };
  const dataKey = `${p.activeMonth}-${p.viewScope}-${p.viewScope === 'day' ? p.activeDay : `${p.activeRange.start}_${p.activeRange.end}`}`;
  const listKey = `${dataKey}-${f}-${cat}-${sort}`;

  return (
    <motion.div
      className="s3-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease }}
    >
      <DateTape {...p} maxNeg={maxNeg} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.section
          key={dataKey}
          className="s3-ticket s3-ticket-row"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease }}
        >
          <div>
            <div className="s3-eyebrow"><PackageSearch className="w-3.5 h-3.5" /> Cek barang · {periodLabel(p)}</div>
            <div className="s3-big">{all.length}<span className="s3-unit"> barang</span></div>
          </div>
          <dl className="s3-stats s3-stats-3">
            <div><dt className="s3-t-neg">Minus</dt><dd className="s3-t-neg">{s.negProductCount}</dd></div>
            <div><dt>Lebih</dt><dd className="s3-t-pos">{s.posProductCount}</dd></div>
            <div><dt>Pas</dt><dd>{s.pasProductCount}</dd></div>
          </dl>
          {p.onOpenInfo && <button type="button" className="s3-link" onClick={() => p.onOpenInfo?.('cekBarang')}><Info className="w-3.5 h-3.5" /> Panduan</button>}
        </motion.section>
      </AnimatePresence>

      <div className="s3-cols s3-cols-explorer">
        <section className="s3-card s3-list-card s3-sticky-list">
          <div className="s3-list-sticky">
            <ItemToolbar q={q} setQ={setQ} sort={sort} setSort={setSort} placeholder="Cari nama, kode, kategori…" />
            <Seg id="barang-f" value={f} onChange={setF} full
              options={[['neg', 'Minus', counts.neg], ['pos', 'Lebih', counts.pos], ['pas', 'Pas', counts.pas], ['all', 'Semua', counts.all]] as const} />
            <div className="s3-chips">
              <button type="button" className={!cat ? 'is-on' : ''} onClick={() => setCat('')}>Semua kategori</button>
              {cats.map((c) => <button key={c} type="button" className={cat === c ? 'is-on' : ''} onClick={() => setCat(cat === c ? '' : c)}>{c}</button>)}
            </div>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={listKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease }}
            >
              <ul className="s3-items">
                {shown.slice(0, limit).map((it, i) => (
                  <div key={it.key} className={desktop && sel?.name === it.name ? 's3-item-on' : ''}>
                    <ItemLine it={it} i={i} swapValAndQty onOpen={() => open(it.name)} />
                  </div>
                ))}
              </ul>
              {!shown.length && <div className="s3-empty">Tidak ada barang.</div>}
              {shown.length > limit && <button type="button" className="s3-more" onClick={() => setLimit(limit + 60)}>Tampilkan {Math.min(60, shown.length - limit)} lagi</button>}
            </motion.div>
          </AnimatePresence>
        </section>

        {desktop && (
          <section ref={detailPaneRef} className="s3-card s3-detail-pane" data-lenis-prevent>
            <AnimatePresence mode="wait">
              {openRec ? (
                <motion.div key={`rec-${openRec.row[0]}-${openRec.date}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.24, ease }}>
                  <button
                    type="button"
                    className="s3-more !mt-0 mb-3"
                    onClick={() => {
                      setOpenRec(null);
                      if (detailPaneRef.current) detailPaneRef.current.scrollTop = 0;
                    }}
                  >
                    ← Kembali ke ringkasan barang
                  </button>
                  <div className="s3-eyebrow">{formatDateId(openRec.date)}</div>
                  <h2 className="s3-sheet-title mb-4">{openRec.row[0]}</h2>
                  <RecordDetail rec={openRec} />
                </motion.div>
              ) : sel ? (
                <motion.div key={sel.name} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28, ease }}>
                  <div className="s3-eyebrow">{sel.code || 'Tanpa kode'} · {sel.category}{sel.subcategory ? ` · ${sel.subcategory}` : ''}</div>
                  <h2 className="s3-sheet-title mb-4">{sel.name}</h2>
                  {sel.location && <p className="s3-sub mb-3"><MapPin className="w-3.5 h-3.5 inline" /> {sel.location}</p>}
                  <ProductDetail
                    ps={sel}
                    recs={recs}
                    onOpenRec={(r) => {
                      setOpenRec(r);
                      if (detailPaneRef.current) detailPaneRef.current.scrollTop = 0;
                    }}
                  />
                </motion.div>
              ) : <div className="s3-empty">Pilih barang di daftar.</div>}
            </AnimatePresence>
          </section>
        )}
      </div>

      <Sheet open={!desktop && sheetOpen && !!sel} onClose={() => setSheetOpen(false)} eyebrow={sel ? `${sel.code || 'Tanpa kode'} · ${sel.category}` : ''} title={sel?.name} wide>
        {sel && <ProductDetail ps={sel} recs={recs} onOpenRec={(r) => { setSheetOpen(false); setTimeout(() => setOpenRec(r), 250); }} />}
      </Sheet>
      <Sheet open={!desktop && !!openRec} onClose={() => setOpenRec(null)} eyebrow={openRec ? formatDateId(openRec.date) : ''} title={openRec?.row[0]}>
        {openRec && <RecordDetail rec={openRec} />}
      </Sheet>
    </motion.div>
  );
}
