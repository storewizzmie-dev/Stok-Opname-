import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Package,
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
import { StatCell } from '../MindflowVisuals';
import { DayBars } from '../Charts';
import { Sheet } from './Sheet';

/* ---------- helpers ---------- */
const sign = (v: number) => (v < -1e-4 ? '−' : v > 1e-4 ? '+' : '');
const rpFull = (v: number) => `${sign(v)}${formatExactRupiah(Math.abs(v))}`;
const rpUnit = (v: number) => formatExactRupiah(v, true);
const tone = (v: number, q = 0) => classifyStockState(v, q);
const DOW = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const dow = (d: string) => DOW[new Date(`${d}T00:00:00`).getDay()] ?? '';
const DOW_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const dowFull = (d: string) => DOW_FULL[new Date(`${d}T00:00:00`).getDay()] ?? '';
const toneCls = (t: ReturnType<typeof tone>) =>
  t === 'neg' ? 'acct-neg' : t === 'pos' ? 'acct-pos' : 'acct-ok';
/** "−89 Pcs" menjadi "Kurang 89 Pcs" supaya terbaca tanpa harus paham tanda minus. */
const diffWords = (t: ReturnType<typeof tone>, qtyText: string) =>
  t === 'zero' ? 'Pas' : `${t === 'neg' ? 'Kurang' : 'Lebih'} ${qtyText.replace(/^[+\-−]\s*/, '')}`;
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

function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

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

/* =================== BARIS BARANG =================== */
const STATE_ICON = { neg: ArrowDown, pos: ArrowUp, zero: Check } as const;

function StockItemRow({ item, active, onOpen }: { item: Item; active: boolean; onOpen: () => void }) {
  const t = tone(item.val, item.qty);
  const cls = toneCls(t);
  const Icon = STATE_ICON[t];
  const diffText = itemDiffText(item, t);
  const sysText = item.sys !== null ? formatQty(item.sys) : '—';
  const fisText = item.fis !== null ? formatQty(item.fis) : '—';
  return (
    <div className="stock-item" data-open={active}>
      <button type="button" aria-pressed={active} onClick={onOpen} className="stock-row">
        <span className="state-tile" data-tone={t} aria-hidden="true">
          <Icon />
        </span>
        <span className="min-w-0">
          <span className="list-name block">{item.name}</span>
          <span className="list-meta only-desk">{item.cat}</span>
          <span className="list-meta only-phone block">
            Sistem {sysText}, fisik {fisText}
          </span>
        </span>
        <span className="stock-num only-desk">{sysText}</span>
        <span className="stock-num only-desk">{fisText}</span>
        <span className={`stock-num only-desk font-semibold ${cls}`}>{diffText}</span>
        <span className="text-right">
          <span className={`list-amount block ${cls}`}>{itemValText(item, t)}</span>
          <span className={`only-phone block text-[12px] mt-0.5 font-medium ${cls}`}>{diffText}</span>
        </span>
      </button>
    </div>
  );
}

const itemDiffText = (item: Item, t: ReturnType<typeof tone>) =>
  item.rec?.multiDay?.hasMixedUnits ? item.qtyText : diffWords(t, item.qtyText);
const itemValText = (item: Item, t: ReturnType<typeof tone>) =>
  t === 'neg' && Math.abs(item.val) <= 1e-4 ? '−Rp 0' : rpFull(item.val);

function StockItemDetail({ item, isDay, historyRecs }: { item: Item; isDay: boolean; historyRecs: Rec[] }) {
  const [showAllHistory, setShowAllHistory] = useState(false);
  const { rec } = item;
  const t = tone(item.val, item.qty);
  const multiDay = rec?.multiDay;
  const mixed = Boolean(!isDay && multiDay?.hasMixedUnits);
  const formula = rec && !mixed ? buildSelisihFormulaBreakdown(rec.meta) : null;
  const history = historyRecs.slice().reverse();
  const visibleHistory = showAllHistory ? history : history.slice(0, 7);

  const facts: [string, string][] = [];
  if (rec) facts.push(['Harga satuan', mixed ? 'Beda satuan' : `${rpUnit(rec.row[5])} / ${rec.row[1]}`]);
  if (formula?.specText && formula.specText !== 'Sesuai satuan dasar') facts.push(['Isi kemasan', formula.specText]);
  if (item.packText) facts.push(['Selisih dalam kemasan', item.packText]);
  if (item.code) facts.push(['Kode barang', item.code]);
  if (item.cat) facts.push(['Kategori', [item.cat, item.sub].filter(Boolean).join(' · ')]);
  if (item.purposes.length) facts.push(['Keperluan', item.purposes.join(', ')]);
  if (item.so) facts.push(['No. dokumen', item.so]);
  if (rec?.raw[11]) facts.push(['Lokasi', rec.raw[11]]);
  if (item.info) facts.push(['Catatan', item.info]);

  return (
    <div className="acct-root space-y-4">
      <div>
        <div className={`text-[26px] font-bold tracking-tight leading-tight tabular-nums ${toneCls(t)}`}>
          {itemValText(item, t)}
        </div>
        <div className={`text-[15px] font-semibold ${toneCls(t)}`}>{itemDiffText(item, t)}</div>
      </div>

      {item.sys !== null && item.fis !== null && (
        <div className="compare">
          <div>
            <div className="text-[12px] acct-muted">Di sistem</div>
            <div className="text-[17px] font-bold acct-ink tabular-nums">{formatQty(item.sys)}</div>
            <div className="text-[12px] acct-muted">{item.unit}</div>
          </div>
          <div>
            <div className="text-[12px] acct-muted">Hitungan fisik</div>
            <div className="text-[17px] font-bold acct-ink tabular-nums">{formatQty(item.fis)}</div>
            <div className="text-[12px] acct-muted">{item.unit}</div>
          </div>
        </div>
      )}

      {!isDay && historyRecs.length > 1 && (
        <div>
          <h4 className="text-[14px] font-bold acct-ink mb-1">Nilai selisih per tanggal</h4>
          <DayBars
            diverging
            height={150}
            format={(v) => (Math.abs(v) < 0.5 ? 'Pas' : rpFull(v))}
            data={historyRecs.map((h) => ({
              key: h.date,
              label: String(Number(h.date.slice(8))),
              title: formatDateId(h.date),
              value: h.row[6],
            }))}
          />
        </div>
      )}

      <dl className="fact-grid !grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      {formula && (
        <div className="text-[14px] acct-sec leading-relaxed">
          <div>
            Cara hitung:{' '}
            <strong className="acct-ink tabular-nums">
              {formatSignedQty(formula.diffQty)} {formula.unit} × {rpUnit(formula.valUnit)} = {rpFull(formula.diffVal)}
            </strong>
          </div>
          {formula.wasConvertedFromFile && (
            <div className="list-meta">
              Dari file Excel: {formatSignedQty(formula.originalDiffQty)} {formula.originalUnit} menjadi{' '}
              {formatSignedQty(formula.diffQty)} {formula.unit}
            </div>
          )}
          {formula.conversionSteps.map((step) => (
            <div key={step.targetUnitLabel} className="list-meta">
              Setara {step.resultText} ({step.formulaText})
            </div>
          ))}
        </div>
      )}

      {mixed && multiDay && (
        <div className="text-[14px] acct-sec space-y-1">
          <div>Barang ini dicatat dengan satuan berbeda ({multiDay.rowsCount} catatan, {multiDay.daysCount} hari):</div>
          {multiDay.unitBreakdown.map((u) => (
            <div key={u.unit} className="tabular-nums">
              <strong className="acct-ink">{u.unit}</strong>: sistem {formatQty(u.sys)}, fisik {formatQty(u.fis)}, selisih{' '}
              <strong className={toneCls(tone(u.diffQty, u.diffQty))}>{formatSignedQty(u.diffQty)}</strong>
            </div>
          ))}
        </div>
      )}

      {!isDay && history.length > 0 && (
        <div>
          <h4 className="text-[14px] font-bold acct-ink">Riwayat</h4>
          <p className="list-meta mb-2">Di sistem → hitungan fisik</p>
          <div className="panel overflow-hidden">
            {visibleHistory.map((hr, idx) => {
              const ht = tone(hr.row[6], hr.row[4]);
              const pack = formatCompactContainerDiff(hr.row[4], hr.row[1], hr.row[0]);
              return (
                <div key={`${hr.date}-${idx}`} className="hist-row">
                  <span className="acct-ink font-semibold">
                    {dow(hr.date)}, {formatShortDateTab(hr.date)}
                  </span>
                  <span className="acct-muted">
                    {formatQty(hr.row[2])} → {formatQty(hr.row[3])}
                  </span>
                  <span className={`text-right font-semibold ${toneCls(ht)}`}>
                    <span className="block">
                      {ht === 'zero'
                        ? 'Pas'
                        : ht === 'neg' && Math.abs(hr.row[6]) <= 1e-4
                        ? '−Rp 0'
                        : rpFull(hr.row[6])}
                    </span>
                    {ht !== 'zero' && (
                      <span className="block text-[12px] font-medium">
                        {diffWords(ht, `${formatSignedQty(hr.row[4])} ${hr.row[1]}`)}
                        {pack ? ` (${pack})` : ''}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          {history.length > 7 && (
            <button
              type="button"
              onClick={() => setShowAllHistory((p) => !p)}
              className="mt-1 min-h-[44px] text-[14px] font-semibold acct-lime cursor-pointer"
            >
              {showAllHistory ? 'Tampilkan 7 hari terakhir' : `Tampilkan semua ${history.length} tanggal`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* =================== TATA LETAK BERSAMA: LAPORAN HARIAN & SEMUA BARANG =================== */
function StockLedgerWorkspace({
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
  subtitle: string;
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
  // Rentang yang mencakup semua tanggal di bulan itu sama saja dengan "Sebulan".
  const isFullMonth =
    props.viewScope === 'month' ||
    (isRange && summary.activeDates.length === summary.allMonthDates.length);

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

  const dayIdx = summary.allMonthDates.indexOf(summary.resolvedDate || props.activeDay);
  const stepDay = (delta: number) => {
    const next = summary.allMonthDates[dayIdx + delta];
    if (next) props.onSelectDay(next);
  };
  const wide = useMediaQuery('(min-width: 1200px)');
  const [openKey, setOpenKey] = useState<string | null>(null);
  useEffect(() => {
    if (!externalSelectedName) return;
    const hit = items.find((i) => i.name === externalSelectedName);
    if (hit) setOpenKey(hit.key);
    // Hanya saat barang dipilih dari halaman lain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSelectedName]);
  const openItem = items.find((i) => i.key === openKey) ?? null;
  const sideItem = wide ? (openItem && shown.includes(openItem) ? openItem : shown[0] ?? null) : null;
  const daySeries = summary.dailyStats.filter((d) => summary.activeDates.includes(d.date));

  const pasPct = counts.all > 0 ? Math.round((counts.pas / counts.all) * 100) : 0;

  return (
    <div data-no-countup className="acct-root space-y-4">
      {/* 1. Pilih waktu */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {isDay && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Tanggal sebelumnya"
              disabled={dayIdx <= 0}
              onClick={() => stepDay(-1)}
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0 flex-1 md:flex-initial">
            <div className="text-[16px] font-bold acct-ink leading-snug">{activePeriodText}</div>
            <div className="text-[13px] acct-muted">
              {isDay ? `${dowFull(summary.resolvedDate || props.activeDay)}, ` : `${summary.activeDates.length} hari dicek, `}
              {subtitle}
            </div>
          </div>
          {isDay && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Tanggal berikutnya"
              disabled={dayIdx < 0 || dayIdx >= summary.allMonthDates.length - 1}
              onClick={() => stepDay(1)}
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="acct-seg w-full md:w-auto !grid grid-cols-3" role="group" aria-label="Pilih waktu">
          <button
            type="button"
            data-active={isFullMonth}
            aria-pressed={isFullMonth}
            onClick={() => {
              props.onSetScope('month');
              setDatePanelOpen(false);
            }}
            className="acct-seg-btn"
          >
            Sebulan
          </button>
          <button
            type="button"
            data-active={isDay}
            aria-expanded={datePanelOpen}
            onClick={() => setDatePanelOpen((prev) => !prev)}
            className="acct-seg-btn"
          >
            Per tanggal
          </button>
          <button
            type="button"
            data-active={isRange && !isFullMonth}
            aria-pressed={isRange && !isFullMonth}
            onClick={() => {
              setDatePanelOpen(false);
              props.onOpenRangePicker();
            }}
            className="acct-seg-btn"
          >
            Rentang
          </button>
        </div>
      </div>

      {datePanelOpen && (
        <section className="panel p-4 space-y-3">
          {props.allMonths.length > 1 && (
            <label className="flex items-center gap-3 text-[14px] font-semibold acct-ink">
              Bulan
              <select
                value={props.activeMonth}
                onChange={(e) => props.onSelectMonth(e.target.value)}
                className="acct-select flex-1 sm:flex-initial"
              >
                {props.allMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthId(m)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {summary.allMonthDates.map((d) => {
              const active = isDay && d === (summary.resolvedDate || props.activeDay);
              const st = statMap.get(d);
              const net = st ? st.negVal + st.posVal : 0;
              const t = tone(net);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${dowFull(d)} ${formatDateId(d)}${st ? `, selisih ${rpFull(net)}` : ''}`}
                  onClick={() => {
                    props.onSelectDay(d);
                    props.onSetScope('day');
                    setDatePanelOpen(false);
                  }}
                  className={`min-h-[56px] px-1 py-1.5 text-center ${
                    active ? 'acct-btn-primary' : 'acct-btn-outline'
                  } cursor-pointer`}
                >
                  <span className="block text-[12px] font-medium opacity-80">{dow(d)}</span>
                  <span className="block text-[16px] font-bold leading-tight tabular-nums">{Number(d.slice(8))}</span>
                  {st && (
                    <span className={`block text-[12px] font-medium ${active ? '' : toneCls(t)}`}>
                      {t === 'neg' ? 'Kurang' : t === 'pos' ? 'Lebih' : 'Pas'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Ringkasan, sekaligus penyaring daftar */}
      <section aria-label="Saring daftar barang" className="stat-strip grid-cols-2 lg:grid-cols-4">
        <StatCell
          icon={<Package />}
          spark={daySeries.map((d) => d.negVal + d.posVal)}
          label="Semua barang"
          value={`${counts.all}`}
          note={`Selisih akhir ${rpFull(summary.netTotal)}`}
          active={effectiveFilter === 'all'}
          onClick={() => setFilter('all')}
        />
        <StatCell
          icon={<ArrowDown />}
          spark={daySeries.map((d) => Math.abs(d.negVal))}
          label="Kurang"
          value={`${counts.neg} barang`}
          note={`Total −${formatExactRupiah(Math.abs(summary.totalNeg))}`}
          tone="neg"
          active={effectiveFilter === 'neg'}
          onClick={() => setFilter('neg')}
        />
        <StatCell
          icon={<ArrowUp />}
          spark={daySeries.map((d) => d.posVal)}
          label="Lebih"
          value={`${counts.pos} barang`}
          note={`Total +${formatExactRupiah(Math.abs(summary.totalPos))}`}
          tone="pos"
          active={effectiveFilter === 'pos'}
          onClick={() => setFilter('pos')}
        />
        <StatCell
          icon={<Check />}
          spark={daySeries.map((d) => (d.totalCount ? d.pasCount / d.totalCount : 0))}
          label="Pas"
          value={`${counts.pas} barang`}
          note={`${pasPct}% dari semua barang`}
          tone="ok"
          active={effectiveFilter === 'pas'}
          onClick={() => setFilter('pas')}
        />
      </section>

      {/* 3. Daftar barang, rinciannya di samping (desktop) atau lembar bawah (HP) */}
      <div className="stock-layout">
      <section className="panel">
        <div className="p-3 sm:px-5 sm:py-4 flex flex-col md:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-[18px] h-[18px] acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                if (!e.target.value && externalSelectedName) onExternalSelect?.('');
              }}
              aria-label="Cari barang"
              placeholder="Cari nama atau kode barang"
              className="acct-input w-full pl-10 pr-3 text-[14px]"
            />
          </div>
          <div className="flex gap-2">
            {enableCategoryFilter && cats.length > 1 && (
              <select
                value={cat}
                onChange={(e) => setCat(e.target.value)}
                aria-label="Saring kategori"
                className="acct-select flex-1 min-w-0"
              >
                <option value="">Semua kategori</option>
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
              aria-label="Urutkan"
              className="acct-select flex-1 min-w-0"
            >
              <option value="minus">Kurang terbesar</option>
              <option value="plus">Lebih terbesar</option>
              <option value="abs">Selisih terbesar</option>
              <option value="name">Nama A–Z</option>
            </select>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="border-t acct-border-subtle px-4 py-12 text-center space-y-3">
            <p className="text-[14px] acct-sec">
              {q ? `Tidak ada barang yang cocok dengan "${q}".` : 'Tidak ada barang pada pilihan ini.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setQ('');
                setCat('');
                setFilter('all');
                if (externalSelectedName) onExternalSelect?.('');
              }}
              className="acct-btn-outline px-4 text-[14px] cursor-pointer"
            >
              Tampilkan semua barang
            </button>
          </div>
        ) : (
          <>
            <div className="stock-head" aria-hidden="true">
              <span />
              <span>Barang</span>
              <span>Sistem</span>
              <span>Fisik</span>
              <span>Selisih</span>
              <span>Nilai</span>
            </div>
            {shown.slice(0, limit).map((it) => (
              <StockItemRow
                key={it.key}
                item={it}
                active={it.key === (wide ? sideItem?.key : openKey)}
                onOpen={() => setOpenKey(it.key)}
              />
            ))}
            {shown.length > limit && (
              <div className="p-3 border-t acct-border-subtle">
                <button
                  type="button"
                  onClick={() => setLimit((prev) => prev + 40)}
                  className="acct-btn-outline w-full text-[14px] cursor-pointer"
                >
                  Tampilkan {Math.min(40, shown.length - limit)} barang lagi ({shown.length - limit} tersisa)
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {sideItem && (
        <aside className="panel stock-side p-5" aria-label={`Rincian ${sideItem.name}`} data-lenis-prevent>
          <h3 className="text-[18px] font-bold acct-ink leading-snug">{sideItem.name}</h3>
          <p className="list-meta mb-4">{activePeriodText}</p>
          <StockItemDetail
            key={sideItem.key}
            item={sideItem}
            isDay={isDay}
            historyRecs={historyByProduct.get(sideItem.name) ?? []}
          />
        </aside>
      )}
      </div>

      <Sheet open={!wide && Boolean(openItem)} onClose={() => setOpenKey(null)} title={openItem?.name}>
        {openItem && (
          <StockItemDetail
            key={openItem.key}
            item={openItem}
            isDay={isDay}
            historyRecs={historyByProduct.get(openItem.name) ?? []}
          />
        )}
      </Sheet>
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
      subtitle={usingFallbackAll ? 'semua barang' : 'khusus bahan utama'}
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
      subtitle="semua barang"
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
