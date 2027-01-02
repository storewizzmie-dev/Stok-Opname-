import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import {
  buildSelisihFormulaBreakdown,
  classifyStockState,
  computeSummary,
  convertRowWithMeta,
  formatCompactContainerDiff,
  formatDateId,
  formatDateRangeFullLabel,
  formatExactRupiah,
  formatMonthId,
  formatQty,
  formatSignedQty,
  type ConvertedStockRow,
  type ProductStat,
  type StockDataset,
  type StockRow,
  type SummaryResult,
  type ViewScope,
} from '../../lib/stockOpname';
import { ProgressRingMetric } from '../MindflowVisuals';

/* ---------- helpers ---------- */
const sign = (v: number) => (v < -1e-4 ? '−' : v > 1e-4 ? '+' : '');
const rpFull = (v: number) => `${sign(v)}${formatExactRupiah(Math.abs(v))}`;
const rpUnit = (v: number) => formatExactRupiah(v, true);
const tone = (v: number, q = 0) => classifyStockState(v, q);
const DOW = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const dow = (d: string) => DOW[new Date(`${d}T00:00:00`).getDay()] ?? '';
const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatShortDateTab(d: string): string {
  const parts = d.split('-');
  if (parts.length !== 3) return d;
  const day = Number(parts[2]);
  const monthIdx = Number(parts[1]) - 1;
  return `${day} ${SHORT_MONTHS_ID[monthIdx] ?? parts[1]}`;
}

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

interface Item {
  key: string;
  name: string;
  code: string;
  cat: string;
  sub: string;
  unit: string;
  purposes: string[];
  sys: number | null;
  fis: number | null;
  qty: number;
  qtyText: string;
  packText: string;
  val: number;
  info: string;
  so: string;
  daysCount?: number;
  rec?: Rec;
}

export interface StockViewProps {
  data: StockDataset;
  summary: SummaryResult;
  allMonths: string[];
  activeMonth: string;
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

type Filt = 'neg' | 'pos' | 'pas' | 'all';
type Sort = 'minus' | 'plus' | 'abs' | 'name';

const passF = (f: Filt, v: number, q = 0) => {
  const t = tone(v, q);
  if (f === 'neg') return t === 'neg';
  if (f === 'pos') return t === 'pos';
  if (f === 'pas') return t === 'zero';
  return true;
};

const sorter = (s: Sort) => (a: Item, b: Item) =>
  s === 'minus'
    ? a.val - b.val || a.qty - b.qty
    : s === 'plus'
    ? b.val - a.val || b.qty - a.qty
    : s === 'abs'
    ? Math.abs(b.val) - Math.abs(a.val) || Math.abs(b.qty) - Math.abs(a.qty)
    : a.name.localeCompare(b.name);

function useRecords(data: StockDataset, dates: string[]) {
  return useMemo(() => {
    const out: Rec[] = [];
    for (const d of dates) {
      for (const raw of data[d] ?? []) {
        const meta = convertRowWithMeta(raw);
        out.push({ date: d, raw, meta, row: meta.row });
      }
    }
    return out;
  }, [data, dates]);
}

/* =================== HARIAN ALLOWLIST =================== */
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
      : ps.qtyByUnit[primaryUnit] ?? 0;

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
        singleUnitWasConverted ? singleRawUnitPrice : singleRawUnitPrice || unitPrice,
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
      daysCount: agg?.dateSet.size ?? ps.totalDays,
      rec: synthRec,
    };
  });
}

/* =================== INLINE COMPLETE ITEM CARD (ZERO TRUNCATION, ZERO POPUP) =================== */
function StockDetailedInlineCard({
  item,
  isDay,
  historyRecs,
  highlighted,
}: {
  item: Item;
  isDay: boolean;
  historyRecs: Rec[];
  highlighted?: boolean;
}) {
  const [historyOpen, setHistoryOpen] = useState(Boolean(highlighted));
  const rec = item.rec;
  const t = tone(item.val, item.qty);
  const valCls = t === 'neg' ? 'acct-neg' : t === 'pos' ? 'acct-pos' : 'acct-muted';
  const valText = t === 'neg' && Math.abs(item.val) <= 1e-4 ? '−Rp 0' : rpFull(item.val);
  const statusLabel =
    t === 'neg' ? 'Minus (Kurang)' : t === 'pos' ? 'Plus (Lebih)' : 'Pas (Sesuai)';

  const raw = rec?.raw;
  const row = rec?.row;
  const multiDay = rec?.multiDay;
  const hasMixedUnits = Boolean(!isDay && multiDay?.hasMixedUnits);
  const formula =
    rec && !hasMixedUnits ? buildSelisihFormulaBreakdown(rec.meta) : null;
  const unitPriceText =
    row && !hasMixedUnits ? `${rpUnit(row[5])} / ${row[1]}` : hasMixedUnits ? 'Multi-satuan' : '—';

  return (
    <article
      className={`mf-card space-y-3 transition-colors ${
        highlighted
          ? 'ring-2 ring-[var(--acct-lime)] border-[var(--acct-lime-border)]'
          : ''
      }`}
    >
      {/* Top Row: Full Un-Truncated Name + Exact Rupiah & Status */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-[15px] sm:text-[15.5px] font-bold acct-ink leading-snug break-words">
            {item.name}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] acct-muted leading-snug">
            <span className={`font-bold ${valCls}`}>{statusLabel}</span>
            {item.code && (
              <>
                <span aria-hidden="true">·</span>
                <span className="acct-num">SKU {item.code}</span>
              </>
            )}
            {item.cat && (
              <>
                <span aria-hidden="true">·</span>
                <span className="acct-sec">{item.cat}</span>
              </>
            )}
            {item.sub && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.sub}</span>
              </>
            )}
            {item.purposes.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Keperluan: {item.purposes.join(', ')}</span>
              </>
            )}
            {item.daysCount && !isDay && (
              <>
                <span aria-hidden="true">·</span>
                <span className="acct-num">{item.daysCount} hari tercatat</span>
              </>
            )}
          </div>
        </div>

        <div className="sm:text-right shrink-0">
          <div className={`acct-num text-[17px] sm:text-[18px] font-extrabold leading-tight ${valCls}`}>
            {valText}
          </div>
          <div className={`acct-num text-[12.5px] font-bold mt-0.5 ${valCls}`}>
            {item.qtyText}
            {item.packText ? (
              <span className="text-[11.5px] font-medium acct-muted ml-1">({item.packText})</span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Complete 4-Column Accounting Breakdown (Always Visible Inline) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="mf-metric-cell">
          <div className="text-[11px] acct-muted">Stok Sistem (ESB)</div>
          <div className="acct-num text-[13.5px] font-bold acct-ink mt-0.5 break-words">
            {item.sys !== null ? `${formatQty(item.sys)} ${item.unit}` : 'Multi-satuan'}
          </div>
        </div>
        <div className="mf-metric-cell">
          <div className="text-[11px] acct-muted">Stok Fisik (Hitung)</div>
          <div className="acct-num text-[13.5px] font-bold acct-ink mt-0.5 break-words">
            {item.fis !== null ? `${formatQty(item.fis)} ${item.unit}` : 'Multi-satuan'}
          </div>
        </div>
        <div className="mf-metric-cell">
          <div className="text-[11px] acct-muted">Selisih Jumlah</div>
          <div className={`acct-num text-[13.5px] font-bold mt-0.5 break-words ${valCls}`}>
            {item.qtyText}
          </div>
        </div>
        <div className="mf-metric-cell">
          <div className="text-[11px] acct-muted">Harga Satuan Exact</div>
          <div className="acct-num text-[13.5px] font-bold acct-ink mt-0.5 break-words">
            {unitPriceText}
          </div>
        </div>
      </div>

      {/* Multi-Unit Breakdown when an item appears in different units across days */}
      {hasMixedUnits && multiDay && multiDay.unitBreakdown.length > 0 && (
        <div className="acct-note-box space-y-1.5">
          <div className="text-[11.5px] font-bold acct-ink">
            Rincian Multi-Satuan ({multiDay.rowsCount} catatan pada {multiDay.daysCount} hari):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {multiDay.unitBreakdown.map((u) => (
              <div key={u.unit} className="text-[12px] acct-sec acct-num">
                Satuan <strong>{u.unit}</strong>: Sistem {formatQty(u.sys)} → Fisik {formatQty(u.fis)} (Selisih{' '}
                <strong className={u.diffQty < 0 ? 'acct-neg' : u.diffQty > 0 ? 'acct-pos' : 'acct-ink'}>
                  {formatSignedQty(u.diffQty)} {u.unit}
                </strong>
                )
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Calculation Formula & Excel Metadata Inline (No Popup!) */}
      {(formula || item.info || item.so || raw?.[11]) && (
        <div className="acct-note-box space-y-1 text-[12px] leading-relaxed">
          {formula && (
            <div className="space-y-1">
              <div className="acct-sec">
                <span className="font-bold acct-lime">Rumus Exact: </span>
                <span className="acct-num font-semibold acct-ink break-words">
                  {formatSignedQty(formula.diffQty)} {formula.unit} × {rpUnit(formula.valUnit)} ={' '}
                  {rpFull(formula.diffVal)}
                </span>
                {formula.specText && formula.specText !== 'Sesuai satuan dasar' && (
                  <span className="acct-muted"> · Kemasan: {formula.specText}</span>
                )}
              </div>
              {formula.wasConvertedFromFile && (
                <div className="text-[11.5px] acct-muted acct-num">
                  Konversi dari Excel: {formatSignedQty(formula.originalDiffQty)}{' '}
                  {formula.originalUnit} → {formatSignedQty(formula.diffQty)} {formula.unit}
                </div>
              )}
              {formula.conversionSteps.length > 0 && (
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] acct-muted">
                  {formula.conversionSteps.map((step) => (
                    <span key={step.targetUnitLabel} className="acct-num">
                      ≈ <strong className="acct-sec">{step.resultText}</strong> ({step.formulaText})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] acct-muted">
            {item.so && <span>No. Dokumen SO: <strong className="acct-num acct-sec">{item.so}</strong></span>}
            {raw?.[11] && <span>Lokasi: <strong className="acct-sec">{raw[11]}</strong></span>}
            {item.info && <span>Catatan: <strong className="acct-sec">{item.info}</strong></span>}
          </div>
        </div>
      )}

      {/* Inline Expandable Daily History (for Multi-Day / Month mode) */}
      {!isDay && historyRecs.length > 0 && (
        <div className="pt-1 border-t border-[var(--acct-border-subtle)]">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold acct-lime hover:underline cursor-pointer py-1"
          >
            {historyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>
              {historyOpen ? 'Sembunyikan' : 'Lihat'} Riwayat Harian ({historyRecs.length} tanggal)
            </span>
          </button>

          {historyOpen && (
            <div className="mt-2.5 space-y-1.5">
              {historyRecs
                .slice()
                .reverse()
                .map((hr, idx) => {
                  const hrTone = tone(hr.row[6], hr.row[4]);
                  const hrCls =
                    hrTone === 'neg' ? 'acct-neg' : hrTone === 'pos' ? 'acct-pos' : 'acct-muted';
                  const hrPack = formatCompactContainerDiff(hr.row[4], hr.row[1], hr.row[0]);
                  return (
                    <div
                      key={`${hr.date}-${idx}`}
                      className="mf-metric-cell flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold acct-ink">
                          {formatDateId(hr.date)} ({dow(hr.date)})
                        </div>
                        <div className="acct-num acct-muted break-words">
                          Sistem {formatQty(hr.row[2])} → Fisik {formatQty(hr.row[3])} {hr.row[1]} · Harga{' '}
                          {rpUnit(hr.row[5])}/{hr.row[1]}
                          {hr.raw[10] ? ` · ${hr.raw[10]}` : ''}
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0">
                        <div className={`acct-num font-bold ${hrCls}`}>
                          {hrTone === 'neg' && Math.abs(hr.row[6]) <= 1e-4 ? '−Rp 0' : rpFull(hr.row[6])}
                        </div>
                        <div className={`acct-num text-[11.5px] font-semibold ${hrCls}`}>
                          {formatSignedQty(hr.row[4])} {hr.row[1]}
                          {hrPack ? ` (${hrPack})` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/* =================== SHARED MINDFLOW FULL-DETAIL INLINE LEDGER WORKSPACE =================== */
function StockLedgerWorkspace({
  title,
  subtitle,
  props,
  summary,
  items,
  allRecs,
  recs,
  defaultFilter,
  enableCategoryFilter,
  externalSelectedName,
  onExternalSelect,
}: {
  title: string;
  subtitle: string;
  infoKey: 'harian' | 'cekBarang';
  props: StockViewProps;
  summary: SummaryResult;
  items: Item[];
  allRecs: Rec[];
  recs: Rec[];
  defaultFilter: Filt;
  enableCategoryFilter?: boolean;
  externalSelectedName?: string;
  onExternalSelect?: (name: string) => void;
}) {
  const isDay = props.viewScope === 'day';
  const isRange = props.viewScope === 'range';

  const [filter, setFilter] = useState<Filt>(defaultFilter);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('minus');
  const [cat, setCat] = useState('');
  const [limit, setLimit] = useState(40);
  const [datePanelOpen, setDatePanelOpen] = useState(false);

  useEffect(() => {
    setLimit(40);
  }, [props.activeDay, props.viewScope, props.activeMonth, props.activeRange.start, props.activeRange.end]);

  useEffect(() => {
    setFilter(defaultFilter);
    setCat('');
  }, [props.resetKey, defaultFilter]);

  useEffect(() => {
    if (!externalSelectedName) return;
    setFilter('all');
    setCat('');
    setQ(externalSelectedName);
  }, [externalSelectedName]);

  const activePeriodText = useMemo(() => {
    if (isDay) return formatDateId(summary.resolvedDate || props.activeDay);
    if (isRange) return formatDateRangeFullLabel(summary.rangeStart, summary.rangeEnd);
    return formatMonthId(props.activeMonth);
  }, [isDay, isRange, summary.resolvedDate, summary.rangeStart, summary.rangeEnd, props.activeDay, props.activeMonth]);

  const statMap = useMemo(() => {
    const m = new Map<string, SummaryResult['dailyStats'][number]>();
    for (const d of summary.dailyStats) m.set(d.date, d);
    return m;
  }, [summary.dailyStats]);

  const cats = useMemo(
    () => (enableCategoryFilter ? [...new Set(items.map((x) => x.cat || 'Lainnya'))].sort() : []),
    [enableCategoryFilter, items]
  );

  const base = useMemo(
    () => (enableCategoryFilter && cat ? items.filter((i) => (i.cat || 'Lainnya') === cat) : items),
    [enableCategoryFilter, items, cat]
  );

  const counts = useMemo(
    () => ({
      neg: base.filter((i) => passF('neg', i.val, i.qty)).length,
      pos: base.filter((i) => passF('pos', i.val, i.qty)).length,
      pas: base.filter((i) => passF('pas', i.val, i.qty)).length,
      all: base.length,
    }),
    [base]
  );

  const effectiveFilter: Filt =
    filter === 'neg' && counts.neg === 0 && counts.all > 0 ? 'all' : filter;

  const shown = useMemo(
    () =>
      base
        .filter((i) => passF(effectiveFilter, i.val, i.qty))
        .filter(
          (i) =>
            !q ||
            `${i.name} ${i.code} ${i.cat} ${i.sub}`.toLowerCase().includes(q.toLowerCase())
        )
        .sort(sorter(sort)),
    [base, effectiveFilter, q, sort]
  );

  const historyByProduct = useMemo(() => {
    const map = new Map<string, Rec[]>();
    const source = isDay ? allRecs.filter((r) => summary.activeDates.includes(r.date)) : recs;
    for (const r of source) {
      const name = r.row[0];
      const arr = map.get(name);
      if (arr) arr.push(r);
      else map.set(name, [r]);
    }
    return map;
  }, [isDay, allRecs, recs, summary.activeDates]);

  const accuracyPct = summary.totalRowsCount
    ? (summary.totalPasRowsCount / summary.totalRowsCount) * 100
    : 0;
  const negRatioPct = counts.all > 0 ? (counts.neg / counts.all) * 100 : 0;
  const posRatioPct = counts.all > 0 ? (counts.pos / counts.all) * 100 : 0;
  const netTone = tone(summary.netTotal);

  return (
    <div data-no-countup className="acct-root space-y-4">
      {/* ================= 1. HERO SUMMARY + 3 CIRCULAR PROGRESS RINGS ================= */}
      <section className="mf-hero-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="text-[12px] font-semibold acct-lime">
              Periode Aktif: {activePeriodText} ({summary.activeDates.length} hari)
            </div>
            <h1 className="acct-h1 text-[20px] sm:text-[23px] acct-ink leading-tight">{title}</h1>
            <p className="text-[12.5px] acct-muted leading-snug">{subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDatePanelOpen((prev) => !prev)}
              className="acct-btn-primary inline-flex items-center gap-2 px-3.5 py-2.5 text-[12.5px] cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>{datePanelOpen ? 'Tutup Pilih Tanggal' : 'Pilih Tanggal / Bulan'}</span>
            </button>
            <button
              type="button"
              onClick={props.onOpenRangePicker}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-2.5 text-[12.5px] cursor-pointer"
            >
              <CalendarRange className="w-4 h-4 acct-lime" />
              <span>Rentang</span>
            </button>
          </div>
        </div>

        {/* 3 Circular Progress Rings */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <ProgressRingMetric
            percent={accuracyPct}
            centerText={`${accuracyPct.toFixed(1).replace('.', ',')}%`}
            centerSub="Pas"
            label="Akurasi Opname"
            detail={`${counts.pas} dari ${counts.all} item pas`}
            tone={accuracyPct >= 80 ? 'lime' : accuracyPct >= 50 ? 'warn' : 'neg'}
            onClick={() => setFilter('pas')}
          />
          <ProgressRingMetric
            percent={negRatioPct}
            centerText={`${counts.neg}`}
            centerSub="Minus"
            label="Barang Kurang"
            detail={`−${formatExactRupiah(Math.abs(summary.totalNeg))}`}
            tone="neg"
            onClick={() => setFilter('neg')}
          />
          <ProgressRingMetric
            percent={posRatioPct}
            centerText={`${counts.pos}`}
            centerSub="Plus"
            label="Barang Lebih"
            detail={`+${formatExactRupiah(Math.abs(summary.totalPos))}`}
            tone="lime"
            onClick={() => setFilter('pos')}
          />
        </div>

        {/* Complete 3-Column Rupiah Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="mf-metric-cell">
            <div className="text-[11.5px] acct-muted">Total Selisih Minus (Kurang)</div>
            <div className="acct-num text-[17px] font-extrabold acct-neg mt-0.5 break-words">
              −{formatExactRupiah(Math.abs(summary.totalNeg))}
            </div>
          </div>
          <div className="mf-metric-cell">
            <div className="text-[11.5px] acct-muted">Total Selisih Plus (Lebih)</div>
            <div className="acct-num text-[17px] font-extrabold acct-pos mt-0.5 break-words">
              +{formatExactRupiah(Math.abs(summary.totalPos))}
            </div>
          </div>
          <div className="mf-metric-cell">
            <div className="text-[11.5px] acct-muted">Selisih Bersih (Net)</div>
            <div
              className={`acct-num text-[17px] font-extrabold mt-0.5 break-words ${
                netTone === 'neg' ? 'acct-neg' : netTone === 'pos' ? 'acct-pos' : 'acct-ink'
              }`}
            >
              {rpFull(summary.netTotal)}
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. INLINE DATE & MONTH PICKER (NO POPUP, ZERO HORIZONTAL SCROLL) ================= */}
      {datePanelOpen && (
        <section className="mf-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="acct-h2 text-[14.5px] acct-ink">Pilih Tanggal atau Cakupan Periode</h2>
              <p className="text-[12px] acct-muted">
                Ketuk tanggal untuk audit per hari, atau pilih 1 Bulan Penuh untuk akumulasi.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  props.onSetScope('month');
                  setDatePanelOpen(false);
                }}
                className={`px-3.5 py-2 rounded-xl text-[12px] font-bold cursor-pointer ${
                  props.viewScope === 'month' ? 'acct-btn-primary' : 'acct-btn-outline'
                }`}
              >
                1 Bulan Penuh ({summary.allMonthDates.length} hr)
              </button>
              <button
                type="button"
                onClick={() => {
                  setDatePanelOpen(false);
                  props.onOpenRangePicker();
                }}
                className={`px-3.5 py-2 rounded-xl text-[12px] font-bold cursor-pointer ${
                  props.viewScope === 'range' ? 'acct-btn-primary' : 'acct-btn-outline'
                }`}
              >
                Pilih Rentang Tanggal
              </button>
            </div>
          </div>

          {props.allMonths.length > 1 && (
            <div className="space-y-1.5">
              <div className="text-[11.5px] font-semibold acct-muted">Bulan Tersedia</div>
              <div className="flex flex-wrap gap-2">
                {props.allMonths.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => props.onSelectMonth(m)}
                    className={`px-3 py-1.5 rounded-xl text-[12px] font-bold cursor-pointer ${
                      m === props.activeMonth ? 'acct-btn-primary' : 'acct-btn-outline'
                    }`}
                  >
                    {formatMonthId(m)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {summary.allMonthDates.map((d) => {
              const active = props.viewScope === 'day' && d === (summary.resolvedDate || props.activeDay);
              const st = statMap.get(d);
              const dayNet = st ? st.negVal + st.posVal : 0;
              const dTone = tone(dayNet);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    props.onSelectDay(d);
                    props.onSetScope('day');
                    setDatePanelOpen(false);
                  }}
                  className={`p-2.5 rounded-xl text-left border cursor-pointer transition-colors ${
                    active ? 'acct-btn-primary border-transparent' : 'acct-btn-outline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[12.5px] font-bold">
                    <span>{formatShortDateTab(d)}</span>
                    <span className={`text-[10.5px] ${active ? 'opacity-80' : 'acct-muted'}`}>
                      {dow(d)}
                    </span>
                  </div>
                  {st && (
                    <div
                      className={`text-[11px] acct-num font-semibold mt-0.5 break-words ${
                        active
                          ? 'opacity-90'
                          : dTone === 'neg'
                          ? 'acct-neg'
                          : dTone === 'pos'
                          ? 'acct-pos'
                          : 'acct-muted'
                      }`}
                    >
                      {rpFull(dayNet)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ================= 3. SEARCH + LIME FILTER TABS + SORT ================= */}
      <section className="mf-card space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* MindFlow Lime Filter Tabs */}
          <div className="acct-seg w-full md:w-auto">
            {(
              [
                ['all', `Semua (${counts.all})`],
                ['neg', `Minus (${counts.neg})`],
                ['pos', `Plus (${counts.pos})`],
                ['pas', `Pas (${counts.pas})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                data-active={effectiveFilter === k}
                onClick={() => setFilter(k)}
                className="acct-seg-btn flex-1 md:flex-initial"
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  if (!e.target.value && externalSelectedName) onExternalSelect?.('');
                }}
                placeholder="Cari nama barang, SKU, atau kategori..."
                className="acct-input w-full h-10 pl-9 pr-3 text-[13px]"
              />
            </div>

            {enableCategoryFilter && cats.length > 1 && (
              <select
                value={cat}
                onChange={(e) => setCat(e.target.value)}
                aria-label="Filter kategori"
                className="acct-select flex-1 sm:flex-initial"
              >
                <option value="">Semua Kategori</option>
                {cats.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Urutkan barang"
              className="acct-select flex-1 sm:flex-initial"
            >
              <option value="minus">Minus Terbesar</option>
              <option value="abs">Selisih Terbesar</option>
              <option value="plus">Plus Terbesar</option>
              <option value="name">Nama A–Z</option>
            </select>
          </div>
        </div>

        <div className="text-[12px] acct-muted">
          Menampilkan <strong className="acct-ink acct-num">{Math.min(limit, shown.length)}</strong> dari{' '}
          <strong className="acct-ink acct-num">{shown.length}</strong> barang — seluruh informasi sistem, fisik, harga satuan exact, dan rumus perhitungan ditampilkan lengkap langsung di halaman.
        </div>
      </section>

      {/* ================= 4. COMPLETE UN-TRUNCATED INLINE ITEM CARDS ================= */}
      {shown.length === 0 ? (
        <section className="mf-card py-12 text-center text-[13px] acct-muted">
          Tidak ada barang yang cocok dengan pencarian atau filter ini.
        </section>
      ) : (
        <div className="space-y-3">
          {shown.slice(0, limit).map((it) => (
            <StockDetailedInlineCard
              key={it.key}
              item={it}
              isDay={isDay}
              historyRecs={historyByProduct.get(it.name) ?? []}
              highlighted={Boolean(externalSelectedName && it.name === externalSelectedName)}
            />
          ))}

          {shown.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((prev) => prev + 40)}
              className="acct-btn-outline w-full py-3 text-[13px] font-bold cursor-pointer"
            >
              Tampilkan {Math.min(40, shown.length - limit)} barang lagi (sisa {shown.length - limit} barang)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* =================== HARIAN =================== */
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

  return (
    <StockLedgerWorkspace
      title="Audit Harian"
      subtitle="Daftar lengkap bahan utama opname harian — angka exact, harga satuan, dan rumus tampil utuh"
      infoKey="harian"
      props={p}
      summary={s}
      items={items}
      allRecs={allRecs}
      recs={recs}
      defaultFilter="neg"
    />
  );
}

/* =================== ALL ITEM (CEK BARANG) =================== */
export function BarangV2(
  p: StockViewProps & { selected: string; onSelect: (n: string) => void }
) {
  const s = p.summary;
  const isDay = p.viewScope === 'day';
  const isRange = p.viewScope === 'range';
  const recs = useRecords(p.data, s.activeDates);
  const allRecs = useRecords(p.data, s.allMonthDates);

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

  return (
    <StockLedgerWorkspace
      title="Semua Barang (All Item)"
      subtitle="Seluruh barang stock opname lengkap dengan harga satuan exact, rumus, dan riwayat harian"
      infoKey="cekBarang"
      props={p}
      summary={s}
      items={items}
      allRecs={allRecs}
      recs={recs}
      defaultFilter="all"
      enableCategoryFilter
      externalSelectedName={p.selected}
      onExternalSelect={p.onSelect}
    />
  );
}
