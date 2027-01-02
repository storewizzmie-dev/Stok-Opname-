import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Calendar,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  HelpCircle,
  Search,
  SlidersHorizontal,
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
import {
  AcctPopup,
  AcctPopupKeyValue,
  AcctPopupSection,
  AcctPopupStatGrid,
} from '../AcctPopup';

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

/* =================== SHARED DATE PICKER POPUP =================== */
function StockDatePickerPopup({
  open,
  onClose,
  allMonthDates,
  allMonths,
  activeMonth,
  viewScope,
  activeDay,
  activeDatesCount,
  dailyStats,
  onSelectDay,
  onSetScope,
  onSelectMonth,
  onOpenRangePicker,
}: {
  open: boolean;
  onClose: () => void;
  allMonthDates: string[];
  allMonths: string[];
  activeMonth: string;
  viewScope: ViewScope;
  activeDay: string;
  activeDatesCount: number;
  dailyStats: SummaryResult['dailyStats'];
  onSelectDay: (d: string) => void;
  onSetScope: (s: ViewScope) => void;
  onSelectMonth: (m: string) => void;
  onOpenRangePicker: () => void;
}) {
  const statMap = useMemo(() => {
    const m = new Map<string, SummaryResult['dailyStats'][number]>();
    for (const d of dailyStats) m.set(d.date, d);
    return m;
  }, [dailyStats]);

  return (
    <AcctPopup
      open={open}
      onClose={onClose}
      eyebrow="Periode Stock Opname"
      title="Pilih Tanggal atau Bulan"
      subtitle="Ketuk salah satu tanggal untuk melihat audit hari tersebut, atau pilih semua tanggal untuk akumulasi."
      size="md"
    >
      <div className="space-y-4">
        {allMonths.length > 1 && (
          <AcctPopupSection title="Bulan Aktif">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {allMonths.map((m) => {
                const isOn = m === activeMonth;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onSelectMonth(m);
                      onSetScope('month');
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-lg text-[12.5px] font-semibold flex items-center justify-between gap-2 border cursor-pointer transition-colors ${
                      isOn
                        ? 'acct-btn-primary border-transparent'
                        : 'acct-btn-outline'
                    }`}
                  >
                    <span className="truncate">{formatMonthId(m)}</span>
                    {isOn && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </AcctPopupSection>
        )}

        <AcctPopupSection title="Mode Ringkasan">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onSetScope('month');
                onClose();
              }}
              className={`min-h-[46px] px-3 py-2 rounded-lg text-left border cursor-pointer transition-colors ${
                viewScope === 'month' ? 'acct-btn-primary border-transparent' : 'acct-btn-outline'
              }`}
            >
              <div className="text-[12.5px] font-bold">Semua Tanggal</div>
              <div className={`text-[11px] mt-0.5 ${viewScope === 'month' ? 'opacity-85' : 'acct-muted'}`}>
                Akumulasi {allMonthDates.length} hari
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRangePicker();
              }}
              className={`min-h-[46px] px-3 py-2 rounded-lg text-left border cursor-pointer transition-colors ${
                viewScope === 'range' ? 'acct-btn-primary border-transparent' : 'acct-btn-outline'
              }`}
            >
              <div className="text-[12.5px] font-bold">Rentang Kustom</div>
              <div className={`text-[11px] mt-0.5 ${viewScope === 'range' ? 'opacity-85' : 'acct-muted'}`}>
                {viewScope === 'range' ? `${activeDatesCount} hari dipilih` : 'Pilih tgl awal–akhir'}
              </div>
            </button>
          </div>
        </AcctPopupSection>

        <AcctPopupSection title={`Tanggal Tersedia (${allMonthDates.length} hari)`}>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {allMonthDates.map((d) => {
              const active = viewScope === 'day' && d === activeDay;
              const st = statMap.get(d);
              const dayNet = st ? st.negVal + st.posVal : 0;
              const netTone = st ? tone(dayNet) : 'zero';
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onSelectDay(d);
                    onSetScope('day');
                    onClose();
                  }}
                  className={`min-h-[52px] px-2.5 py-2 rounded-lg text-left border cursor-pointer transition-colors ${
                    active ? 'acct-btn-primary border-transparent' : 'acct-btn-outline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12.5px] font-bold">{formatShortDateTab(d)}</span>
                    <span className={`text-[10.5px] ${active ? 'opacity-80' : 'acct-muted'}`}>
                      {dow(d)}
                    </span>
                  </div>
                  {st && (
                    <div
                      className={`text-[10.5px] acct-num font-semibold truncate mt-0.5 ${
                        active
                          ? 'opacity-90'
                          : netTone === 'neg'
                          ? 'acct-neg'
                          : netTone === 'pos'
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
        </AcctPopupSection>
      </div>
    </AcctPopup>
  );
}

/* =================== ITEM AUDIT DETAIL POPUP CONTENT =================== */
function StockItemDetailPopupBody({
  rec,
  isDay,
  isOverride,
  activeMonth,
  periodText,
  productHistoryRecs,
  onClearOverride,
  onSelectHistoryRec,
}: {
  rec: Rec;
  isDay: boolean;
  isOverride: boolean;
  activeMonth: string;
  periodText: string;
  productHistoryRecs: Rec[];
  onClearOverride: () => void;
  onSelectHistoryRec: (r: Rec) => void;
}) {
  const [showFormula, setShowFormula] = useState(false);
  const r = rec.row;
  const raw = rec.raw;
  const multi = !isDay && !isOverride ? rec.multiDay : undefined;
  const hasMixedUnits = Boolean(multi?.hasMixedUnits);
  const f = useMemo(() => buildSelisihFormulaBreakdown(rec.meta), [rec.meta]);
  const pack = hasMixedUnits ? '' : formatCompactContainerDiff(r[4], r[1], r[0]);
  const recTone = tone(r[6], r[4]);
  const accumLabel = periodText || formatMonthId(activeMonth);
  const displayVal = recTone === 'neg' && Math.abs(r[6]) <= 1e-4 ? '−Rp 0' : rpFull(r[6]);

  const diffHeadlineText =
    hasMixedUnits && multi
      ? multi.unitBreakdown
          .filter((u) => Math.abs(u.diffQty) > 1e-9)
          .map((u) => `${formatSignedQty(u.diffQty)} ${u.unit}`)
          .join(', ') || '0'
      : `${formatSignedQty(r[4])} ${r[1]}${pack ? ` (${pack})` : ''}`;

  const rawExcelUnitText = multi
    ? multi.rawUnitDiffs
        .map((u) => `${u.unit} (${formatSignedQty(u.diffQty)})`)
        .join(', ') || '—'
    : `${raw[1] || r[1]} (${formatSignedQty(raw[4])})`;

  const plainExplanation =
    recTone === 'neg'
      ? 'Barang fisik di gudang lebih sedikit daripada catatan sistem ESB (Defisit).'
      : recTone === 'pos'
      ? 'Barang fisik di gudang lebih banyak daripada catatan sistem ESB (Surplus).'
      : 'Barang fisik di gudang cocok tepat dengan catatan sistem ESB.';

  const noteBoxCls =
    recTone === 'neg'
      ? 'acct-note-neg'
      : recTone === 'pos'
      ? 'acct-note-pos'
      : 'acct-note-info';

  const valToneCls =
    recTone === 'neg' ? 'acct-neg' : recTone === 'pos' ? 'acct-pos' : 'acct-ink';

  return (
    <div className="space-y-4">
      {isOverride && !isDay && (
        <button
          type="button"
          onClick={onClearOverride}
          className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke akumulasi {accumLabel}</span>
        </button>
      )}

      {/* Hero Selisih Highlight */}
      <div className={`rounded-xl p-4 ${noteBoxCls}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
              {isOverride || isDay ? `Nilai Selisih · ${formatDateId(rec.date)}` : `Akumulasi Selisih · ${accumLabel}`}
            </div>
            <div className={`mt-1 acct-num text-[24px] font-extrabold leading-tight ${valToneCls}`}>
              {displayVal}
            </div>
          </div>
          {raw[15] && (
            <span className="text-[11px] font-semibold acct-sec shrink-0">
              {raw[15]}
            </span>
          )}
        </div>
        <div className={`mt-1.5 text-[12.5px] acct-num font-bold ${valToneCls}`}>
          Selisih: {diffHeadlineText}
          {!hasMixedUnits && r[5] > 0 ? ` × ${rpUnit(r[5])}/${r[1]}` : ''}
        </div>
        <p className="mt-1 text-[12px] opacity-85 leading-relaxed">{plainExplanation}</p>
      </div>

      {/* Perbandingan Sistem vs Fisik */}
      <AcctPopupSection
        title={multi ? `Perbandingan Stok (Total ${multi.daysCount} Hari)` : 'Perbandingan Stok (Sistem vs Fisik)'}
      >
        {hasMixedUnits && multi ? (
          <div className="space-y-2.5">
            {multi.unitBreakdown.map((u) => {
              const uTone = tone(0, u.diffQty);
              return (
                <div key={u.unit} className="acct-sheet-soft p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider acct-muted mb-1">
                    Satuan {u.unit}
                  </div>
                  <AcctPopupKeyValue
                    label="Catatan Sistem ESB"
                    value={`${formatQty(u.sys)} ${u.unit}`}
                    mono
                  />
                  <AcctPopupKeyValue
                    label="Hitungan Fisik Gudang"
                    value={`${formatQty(u.fis)} ${u.unit}`}
                    mono
                  />
                  <AcctPopupKeyValue
                    label="Selisih"
                    value={`${formatSignedQty(u.diffQty)} ${u.unit}`}
                    mono
                    tone={uTone === 'neg' ? 'neg' : uTone === 'pos' ? 'pos' : 'default'}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="acct-sheet-soft px-3.5 py-1">
            <AcctPopupKeyValue
              label={multi ? `Total Sistem ESB (${multi.daysCount} hr)` : 'Catatan Sistem ESB'}
              value={`${formatQty(r[2])} ${r[1]}`}
              mono
            />
            <AcctPopupKeyValue
              label={multi ? `Total Fisik Gudang (${multi.daysCount} hr)` : 'Hitungan Fisik Gudang'}
              value={`${formatQty(r[3])} ${r[1]}`}
              mono
            />
            <AcctPopupKeyValue
              label={multi ? 'Akumulasi Selisih' : 'Selisih (Fisik − Sistem)'}
              value={`${formatSignedQty(r[4])} ${r[1]}`}
              mono
              tone={recTone === 'neg' ? 'neg' : recTone === 'pos' ? 'pos' : 'default'}
            />
          </div>
        )}

        {/* Rumus Konversi Kemasan */}
        {!hasMixedUnits && (f.specText || f.conversionSteps.length > 0 || f.wasConvertedFromFile) && (
          <div className="mt-2.5 acct-sheet-soft px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="inline-flex items-center gap-2 min-w-0 acct-sec">
                <Box className="w-3.5 h-3.5 shrink-0 acct-muted" />
                <span className="truncate font-medium">
                  Kemasan: {f.specText || `${raw[1]} → ${r[1]}`}
                </span>
              </span>
              {f.conversionSteps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowFormula((v) => !v)}
                  className="text-[11.5px] font-bold acct-cobalt hover:underline shrink-0 cursor-pointer inline-flex items-center gap-1"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{showFormula ? 'Tutup rumus' : 'Lihat rumus'}</span>
                </button>
              )}
            </div>

            {showFormula && (
              <div className="mt-2.5 pt-2.5 border-t border-[var(--acct-hairline)] space-y-2 text-[11.5px]">
                {f.wasConvertedFromFile && (
                  <p className="acct-sec">
                    Di file Excel tercatat{' '}
                    <strong className="acct-num">
                      {formatSignedQty(f.originalDiffQty)} {f.originalUnit}
                    </strong>
                    , dikonversi menjadi{' '}
                    <strong className="acct-num">
                      {formatSignedQty(r[4])} {r[1]}
                    </strong>
                    .
                  </p>
                )}
                {f.conversionSteps.map((st, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 acct-num acct-ink font-semibold">
                      <span>{st.formulaText}</span>
                      <span>= {st.resultText}</span>
                    </div>
                    <p className="text-[11px] acct-muted">{st.explanationText}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </AcctPopupSection>

      {/* Rincian Akuntansi & Sumber Excel */}
      <AcctPopupSection title="Rincian Akuntansi & Sumber Excel">
        <div className="acct-sheet-soft px-3.5 py-1">
          <AcctPopupKeyValue
            label="Harga Satuan"
            value={hasMixedUnits ? 'Bervariasi per satuan' : `${rpUnit(r[5])} / ${r[1]}`}
            mono={!hasMixedUnits}
          />
          {rec.meta.wasConverted &&
            rec.meta.wasUnitPriceConverted !== false &&
            !hasMixedUnits &&
            Number(raw[5]) > 0 &&
            Math.abs(Number(raw[5]) - r[5]) > 1e-4 && (
              <AcctPopupKeyValue
                label="Harga Satuan Excel"
                value={`${rpUnit(Number(raw[5]))} / ${raw[1]}`}
                mono
              />
            )}
          <AcctPopupKeyValue label="Satuan Asli Excel" value={rawExcelUnitText} mono />
          <AcctPopupKeyValue label="Kategori" value={raw[8] || '—'} />
          <AcctPopupKeyValue label="Grup / Subkategori" value={raw[14] || raw[12] || '—'} />
          <AcctPopupKeyValue label="Keperluan" value={raw[12] || '—'} />
          <AcctPopupKeyValue label="Kode Produk" value={raw[13] || '—'} mono />
          <AcctPopupKeyValue label="No. Stock Opname" value={raw[10] || '—'} mono />
          <AcctPopupKeyValue
            label="Cabang / Lokasi"
            value={[raw[9], raw[11]].filter(Boolean).join(' · ') || '—'}
          />
        </div>
        {raw[7] && (
          <div className="mt-2 acct-sheet-soft px-3.5 py-2.5 text-[12px] acct-sec flex items-start gap-2">
            <ClipboardList className="w-3.5 h-3.5 mt-0.5 shrink-0 acct-muted" />
            <span>{raw[7]}</span>
          </div>
        )}
      </AcctPopupSection>

      {/* Riwayat Opname per Tanggal (saat mode Akumulasi) */}
      {!isDay && !isOverride && productHistoryRecs.length > 0 && (
        <AcctPopupSection title={`Riwayat per Tanggal (${productHistoryRecs.length} catatan)`}>
          <div className="acct-sheet overflow-hidden acct-divide">
            {productHistoryRecs
              .slice()
              .reverse()
              .map((hr, idx) => {
                const hrTone = tone(hr.row[6], hr.row[4]);
                const hrValCls =
                  hrTone === 'neg' ? 'acct-neg' : hrTone === 'pos' ? 'acct-pos' : 'acct-muted';
                return (
                  <button
                    key={`${hr.date}-${idx}`}
                    type="button"
                    onClick={() => onSelectHistoryRec(hr)}
                    className="acct-tap-row"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold acct-ink">
                        {formatShortDateTab(hr.date)}{' '}
                        <span className="text-[11.5px] font-normal acct-muted">({dow(hr.date)})</span>
                      </div>
                      <div className="text-[11.5px] acct-num acct-muted truncate mt-0.5">
                        Sistem {formatQty(hr.row[2])} → Fisik {formatQty(hr.row[3])} {hr.row[1]}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-[13px] acct-num font-bold ${hrValCls}`}>
                        {hrTone === 'neg' && Math.abs(hr.row[6]) <= 1e-4 ? '−Rp 0' : rpFull(hr.row[6])}
                      </div>
                      <div className={`text-[11px] acct-num font-semibold ${hrValCls}`}>
                        {formatSignedQty(hr.row[4])} {hr.row[1]}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                  </button>
                );
              })}
          </div>
        </AcctPopupSection>
      )}
    </div>
  );
}

/* =================== SHARED EXECUTIVE LEDGER WORKSPACE =================== */
function StockLedgerWorkspace({
  title,
  subtitle,
  infoKey,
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
  const [limit, setLimit] = useState(60);
  const [datePopupOpen, setDatePopupOpen] = useState(false);

  // Popup state for inspecting any item
  const [popupKey, setPopupKey] = useState<string | null>(null);
  const [overrideRec, setOverrideRec] = useState<Rec | null>(null);

  useEffect(() => {
    setLimit(60);
    setOverrideRec(null);
    setPopupKey(null);
  }, [props.activeDay, props.viewScope, props.activeMonth, props.activeRange.start, props.activeRange.end]);

  useEffect(() => {
    setFilter(defaultFilter);
    setCat('');
  }, [props.resetKey, defaultFilter]);

  // If navigated from Beranda with a preselected product name, open its popup automatically
  useEffect(() => {
    if (!externalSelectedName) return;
    const found = items.find((i) => i.name === externalSelectedName);
    if (found) {
      setPopupKey(found.key);
      setOverrideRec(null);
    }
  }, [externalSelectedName, items]);

  const activePeriodText = useMemo(() => {
    if (isDay) return formatDateId(summary.resolvedDate || props.activeDay);
    if (isRange) return formatDateRangeFullLabel(summary.rangeStart, summary.rangeEnd);
    return formatMonthId(props.activeMonth);
  }, [isDay, isRange, summary.resolvedDate, summary.rangeStart, summary.rangeEnd, props.activeDay, props.activeMonth]);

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

  const selectedItem = useMemo(
    () => (popupKey ? items.find((i) => i.key === popupKey) ?? null : null),
    [items, popupKey]
  );

  const activeRec = overrideRec ?? selectedItem?.rec ?? null;
  const activeProductName = activeRec?.row[0] ?? selectedItem?.name ?? '';

  const productHistoryRecs = useMemo(
    () =>
      (isDay
        ? allRecs.filter((r) => summary.activeDates.includes(r.date))
        : recs
      ).filter((r) => r.row[0] === activeProductName),
    [isDay, allRecs, recs, summary.activeDates, activeProductName]
  );

  const accuracy = summary.totalRowsCount
    ? Number(((summary.totalPasRowsCount / summary.totalRowsCount) * 100).toFixed(1)).toLocaleString('id-ID')
    : '0';

  const netTone = tone(summary.netTotal);

  const handleOpenItem = (it: Item) => {
    setPopupKey(it.key);
    setOverrideRec(null);
    onExternalSelect?.(it.name);
  };

  const handleCloseItem = () => {
    setPopupKey(null);
    setOverrideRec(null);
    if (externalSelectedName) {
      onExternalSelect?.('');
    }
  };

  return (
    <div data-no-countup className="acct-root space-y-4">
      {/* Compact Header & Date Selector Bar (Zero Horizontal Scroll) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="acct-h1 text-[19px] sm:text-[21px] acct-ink truncate">{title}</h1>
            {props.onOpenInfo && (
              <button
                type="button"
                onClick={() => props.onOpenInfo?.(infoKey)}
                className="w-7 h-7 rounded-lg flex items-center justify-center acct-muted hover:text-[var(--acct-ink)] transition-colors cursor-pointer shrink-0"
                title="Cara membaca laporan"
                aria-label="Cara membaca laporan"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-[12px] acct-muted truncate mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setDatePopupOpen(true)}
            className="acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-between sm:justify-center gap-2 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Calendar className="w-3.5 h-3.5 acct-cobalt shrink-0" />
              <span className="truncate">
                {isDay
                  ? formatShortDateTab(summary.resolvedDate || props.activeDay)
                  : isRange
                  ? `Rentang (${summary.activeDates.length} hr)`
                  : `Semua Tanggal (${summary.activeDates.length} hr)`}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 acct-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={props.onOpenRangePicker}
            className="acct-btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer shrink-0"
          >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>Periode</span>
          </button>
        </div>
      </div>

      {/* Executive KPI Strip (2x2 on mobile, 4-col on desktop) */}
      <section className="acct-sheet overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[var(--acct-hairline)]">
          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Selisih Bersih
            </div>
            <div
              className={`mt-1 acct-num text-[15px] sm:text-[18px] font-bold truncate ${
                netTone === 'neg' ? 'acct-neg' : netTone === 'pos' ? 'acct-pos' : 'acct-ink'
              }`}
            >
              {rpFull(summary.netTotal)}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              {activePeriodText}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Barang Kurang
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[18px] font-bold acct-neg truncate">
              {summary.totalNeg < -1e-4 ? `−${formatExactRupiah(Math.abs(summary.totalNeg))}` : 'Rp 0'}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              {counts.neg} item defisit
            </div>
          </div>

          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Barang Lebih
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[18px] font-bold acct-pos truncate">
              {summary.totalPos > 1e-4 ? `+${formatExactRupiah(Math.abs(summary.totalPos))}` : 'Rp 0'}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              {counts.pos} item surplus
            </div>
          </div>

          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Akurasi Stok
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[18px] font-bold acct-ink truncate">
              {accuracy}%
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              {counts.pas} pas dari {items.length} item
            </div>
          </div>
        </div>
      </section>

      {/* Main Ledger Card */}
      <section className="acct-sheet overflow-hidden">
        {/* Filter Controls — 100% Zero Horizontal Scroll */}
        <div className="p-3.5 sm:p-4 border-b border-[var(--acct-hairline)] space-y-2.5">
          {/* 4-way Status Segmented Control */}
          <div className="acct-seg grid grid-cols-4 w-full sm:w-auto sm:inline-grid">
            {(
              [
                ['neg', 'Kurang', counts.neg],
                ['pos', 'Lebih', counts.pos],
                ['pas', 'Pas', counts.pas],
                ['all', 'Semua', counts.all],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`acct-seg-btn justify-center ${effectiveFilter === key ? 'is-active' : ''}`}
              >
                <span>{label}</span>
                <span className="acct-num text-[11px] opacity-75">{count}</span>
              </button>
            ))}
          </div>

          {/* Search + Category + Sort */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className={`relative ${enableCategoryFilter ? 'sm:col-span-5' : 'sm:col-span-8'}`}>
              <Search className="w-3.5 h-3.5 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari nama barang, SKU, kategori..."
                className="acct-input w-full pl-8 pr-3 py-2 text-[12.5px] min-h-[38px]"
              />
            </div>

            {enableCategoryFilter && (
              <div className="sm:col-span-4">
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  aria-label="Filter kategori"
                  className="acct-select w-full px-3 py-2 text-[12.5px] font-medium min-h-[38px]"
                >
                  <option value="">Semua Kategori ({items.length})</option>
                  {cats.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={enableCategoryFilter ? 'sm:col-span-3' : 'sm:col-span-4'}>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                aria-label="Urutkan barang"
                className="acct-select w-full px-3 py-2 text-[12.5px] font-medium min-h-[38px]"
              >
                <option value="minus">Kurang Terbesar</option>
                <option value="plus">Lebih Terbesar</option>
                <option value="abs">Selisih Terbesar</option>
                <option value="name">Nama A–Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {shown.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px] acct-muted">
            Tidak ada barang yang cocok dengan filter ini.
          </div>
        ) : (
          <>
            {/* MOBILE VIEW (< md): Compact Tap Rows, ZERO Horizontal Scroll */}
            <div className="md:hidden acct-divide">
              {shown.slice(0, limit).map((it) => {
                const t = tone(it.val, it.qty);
                const valText = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rpFull(it.val);
                const valCls = t === 'neg' ? 'acct-neg' : t === 'pos' ? 'acct-pos' : 'acct-muted';
                return (
                  <button
                    key={it.key}
                    type="button"
                    onClick={() => handleOpenItem(it)}
                    className="acct-tap-row"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-bold acct-ink truncate">{it.name}</div>
                      <div className="text-[11.5px] acct-muted truncate mt-0.5">
                        {it.cat || it.code || 'Stok Opname'}
                        {it.sys !== null && it.fis !== null
                          ? ` · ${formatQty(it.sys)} → ${formatQty(it.fis)} ${it.unit}`
                          : it.daysCount
                          ? ` · ${it.daysCount} hari`
                          : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-[13px] acct-num font-bold ${valCls}`}>{valText}</div>
                      <div className={`text-[11px] acct-num font-semibold ${valCls}`}>
                        {it.qtyText}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* DESKTOP VIEW (>= md): Crisp Executive Accounting Ledger Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[var(--acct-hairline)]">
                    <th className="acct-th px-4 py-2.5 text-left">Nama Barang & SKU</th>
                    <th className="acct-th px-3 py-2.5 text-left">Kategori</th>
                    <th className="acct-th px-3 py-2.5 text-right">Sistem → Fisik</th>
                    <th className="acct-th px-3 py-2.5 text-right">Selisih Qty</th>
                    <th className="acct-th px-4 py-2.5 text-right">Nilai Selisih (Rp)</th>
                    <th className="acct-th w-8 pr-3 py-2.5" aria-label="Detail" />
                  </tr>
                </thead>
                <tbody className="acct-divide text-[13px]">
                  {shown.slice(0, limit).map((it) => {
                    const t = tone(it.val, it.qty);
                    const valText = t === 'neg' && Math.abs(it.val) <= 1e-4 ? '−Rp 0' : rpFull(it.val);
                    const valCls = t === 'neg' ? 'acct-neg' : t === 'pos' ? 'acct-pos' : 'acct-muted';
                    return (
                      <tr
                        key={it.key}
                        onClick={() => handleOpenItem(it)}
                        className="acct-row-hover cursor-pointer"
                      >
                        <td className="px-4 py-3 max-w-[280px]">
                          <div className="font-bold acct-ink truncate">{it.name}</div>
                          <div className="text-[11px] acct-num acct-muted truncate">
                            {it.code || (it.daysCount ? `${it.daysCount} hari opname` : '—')}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[12px] acct-sec max-w-[150px] truncate">
                          {it.cat || '—'}
                        </td>
                        <td className="px-3 py-3 text-right acct-num text-[12px] acct-sec whitespace-nowrap">
                          {it.sys !== null && it.fis !== null
                            ? `${formatQty(it.sys)} → ${formatQty(it.fis)} ${it.unit}`
                            : 'Multi-satuan'}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className={`acct-num font-bold text-[12.5px] ${valCls}`}>
                            {it.qtyText}
                          </div>
                          {it.packText && (
                            <div className="text-[10.5px] acct-muted">{it.packText}</div>
                          )}
                        </td>
                        <td className={`px-4 py-3 text-right acct-num font-bold whitespace-nowrap ${valCls}`}>
                          {valText}
                        </td>
                        <td className="pr-3 py-3 text-right">
                          <ChevronRight className="w-4 h-4 acct-muted inline-block" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Load More Button */}
            {shown.length > limit && (
              <div className="p-3 border-t border-[var(--acct-hairline)]">
                <button
                  type="button"
                  onClick={() => setLimit((prev) => prev + 60)}
                  className="acct-btn-outline w-full py-2.5 text-[12.5px] font-semibold cursor-pointer"
                >
                  Tampilkan {Math.min(60, shown.length - limit)} barang lagi (sisa {shown.length - limit})
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Date Selector Popup */}
      <StockDatePickerPopup
        open={datePopupOpen}
        onClose={() => setDatePopupOpen(false)}
        allMonthDates={summary.allMonthDates}
        allMonths={props.allMonths}
        activeMonth={props.activeMonth}
        viewScope={props.viewScope}
        activeDay={summary.resolvedDate || props.activeDay}
        activeDatesCount={summary.activeDates.length}
        dailyStats={summary.dailyStats}
        onSelectDay={props.onSelectDay}
        onSetScope={props.onSetScope}
        onSelectMonth={props.onSelectMonth}
        onOpenRangePicker={props.onOpenRangePicker}
      />

      {/* Item Audit Detail Popup (Bottom Sheet on Mobile, Crisp Modal on Desktop) */}
      <AcctPopup
        open={Boolean(popupKey && activeRec)}
        onClose={handleCloseItem}
        eyebrow={
          overrideRec || isDay
            ? `Audit Opname · ${activeRec ? formatDateId(activeRec.date) : ''}`
            : `Akumulasi ${activePeriodText}`
        }
        title={activeRec?.row[0] ?? selectedItem?.name ?? 'Detail Barang'}
        subtitle={
          activeRec?.raw[13]
            ? `SKU ${activeRec.raw[13]} · ${activeRec.raw[8] || selectedItem?.cat || 'Stok'}`
            : activeRec?.raw[8] || selectedItem?.cat || undefined
        }
        size="lg"
      >
        {activeRec && (
          <div className="space-y-4">
            <AcctPopupStatGrid
              items={[
                {
                  label: 'Nilai Selisih',
                  value:
                    tone(activeRec.row[6], activeRec.row[4]) === 'neg' &&
                    Math.abs(activeRec.row[6]) <= 1e-4
                      ? '−Rp 0'
                      : rpFull(activeRec.row[6]),
                  tone:
                    tone(activeRec.row[6], activeRec.row[4]) === 'neg'
                      ? 'neg'
                      : tone(activeRec.row[6], activeRec.row[4]) === 'pos'
                      ? 'pos'
                      : 'default',
                },
                {
                  label: 'Harga Satuan',
                  value:
                    !isDay && !overrideRec && activeRec.multiDay?.hasMixedUnits
                      ? 'Multi-satuan'
                      : `${rpUnit(activeRec.row[5])}/${activeRec.row[1]}`,
                },
              ]}
            />
            <StockItemDetailPopupBody
              rec={activeRec}
              isDay={isDay}
              isOverride={Boolean(overrideRec)}
              activeMonth={props.activeMonth}
              periodText={activePeriodText}
              productHistoryRecs={productHistoryRecs}
              onClearOverride={() => setOverrideRec(null)}
              onSelectHistoryRec={(hr) => setOverrideRec(hr)}
            />
          </div>
        )}
      </AcctPopup>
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
      subtitle="Bahan utama opname harian — ketuk baris barang untuk rincian exact & rumus"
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
      subtitle="Seluruh daftar barang opname — ketuk item untuk rincian harga exact & riwayat"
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
