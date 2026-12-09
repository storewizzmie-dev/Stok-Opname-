import * as XLSX from 'xlsx';
import type { StockDataset } from './stockOpname';
import { convertRowWithMeta } from './stockOpname';

export const SAMBAL_MATAH_KEY = 'WIP - Sambal Matah';

export const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const TRACKED_PRODUCTS = [
  'Selada',
  'Kubis',
  'Wortel',
  'Strawberry',
  'Ketimun',
  'Jeruk Nipis',
  'Daun Bawang',
  'Buah Apel',
  SAMBAL_MATAH_KEY,
] as const;

export type TrackedProduct = (typeof TRACKED_PRODUCTS)[number];

export type PoReportKind =
  | 'recap'
  | 'daily'
  | 'menu_material'
  | 'material_usage';

export type PoRecapData = Record<string, Record<string, number>>;
export type PoDailySalesData = Record<string, number>;
export type PoRecipeData = Record<string, Record<string, number>>;

export interface PoMaterialUsageReport {
  q: Record<string, number>;
  from: string;
  to: string;
}

export interface PoSambalParams {
  sambalYieldKg: number;
  gramPerSereh: number;
  gramPerLimau: number;
  gramPerDaunJeruk: number;
}

export interface PoWeeklyUploadMeta {
  recapDates: string[];
  dailyDates: string[];
  uploadedAt: string;
}

export interface PoSettings extends PoSambalParams {
  stockDate: string;
  targetDate: string;
  bufferPct: number;
  manualAdjPct: number;
  enableTrend: boolean;
  latestWeekWeight: number;
  minPoByItem: Record<string, number>;
  stockInputs: Record<string, string>;
  incomingInputs: Record<string, string>;
  stockInputUnit?: 'g';
  lastWeeklyUpload: PoWeeklyUploadMeta | null;
}

export interface PoItemDefinition {
  name: string;
  sourceKey: TrackedProduct;
  factor: number;
  defaultMinPo: number;
  isDerivedFromSambal: boolean;
}

export interface PoStoreData {
  recap: PoRecapData;
  daily: PoDailySalesData;
  recipe: PoRecipeData | null;
  usage: PoMaterialUsageReport | null;
}

export interface PoFileIngestResult {
  kind: PoReportKind;
  fileName: string;
  summary: string;
  recap?: PoRecapData;
  daily?: PoDailySalesData;
  recipe?: PoRecipeData;
  usage?: PoMaterialUsageReport;
  rowCount: number;
}

export interface PoValidationMismatch {
  product: string;
  diffPct: number;
  computedKg: number;
  reportedKg: number;
}

export interface PoValidationResult {
  status: 'idle' | 'ok' | 'mismatch';
  message: string;
  mismatches: PoValidationMismatch[];
}

export interface PoPreparedAnalytics {
  usageByDate: Record<string, Record<string, number>>;
  outliers: Set<string>;
  outlierDates: string[];
  trendFactor: number;
  normalDayCount: number;
  validation: PoValidationResult;
  warnings: string[];
}

export interface PoForecastSample {
  date: string;
  dayName: string;
  usageKg: number;
  weight: number;
  isLatest: boolean;
}

export interface PoItemResult {
  name: string;
  sourceKey: TrackedProduct;
  isDerivedFromSambal: boolean;
  stockKg: number;
  incomingKg: number;
  totalAvailableTodayKg: number;
  usedBetweenKg: number;
  initialRemainingKg: number;
  targetNeedKg: number;
  rawForecastTargetKg: number;
  weightedBaseAvgKg: number;
  gapKg: number;
  poKg: number;
  minPoKg: number;
  usedMinPoOverride: boolean;
  enoughUntil: string;
  reason: string;
  lastUsageKg: number;
  avg7UsageKg: number;
  lastDate: string;
  samples: PoForecastSample[];
  sampleCount: number;
}

export interface PoCalculationOutput {
  items: PoItemResult[];
  midDates: string[];
  targetDate: string;
  stockDate: string;
  targetDayName: string;
  bufferPct: number;
  manualAdjPct: number;
  trendFactor: number;
  latestWeekWeight: number;
  outlierDates: string[];
  lastDate: string;
  totalPoKg: number;
  orderedItemCount: number;
}

export interface PoWeeklyStatusReport {
  hasData: boolean;
  source: 'weekly_upload' | 'inferred' | 'none';
  weekDates: string[];
  recapDates: string[];
  dailyDates: string[];
  firstDate: string | null;
  lastDate: string | null;
  dayCount: number;
  startsOnMonday: boolean;
  missingDates: string[];
  isComplete7Days: boolean;
  daysUntilTarget: number | null;
  isStale: boolean;
  recapDailyMismatch: boolean;
  onlyInRecap: string[];
  onlyInDaily: string[];
  missingRecipe: boolean;
}

export interface PoWeeklySummaryRow {
  date: string;
  dayName: string;
  netSales: number | null;
  isOutlier: boolean;
  isSameWeekdayAsTarget: boolean;
  usageByItem: Record<string, number>;
}

export interface PoWeeklySummary {
  rows: PoWeeklySummaryRow[];
  itemNames: string[];
  totalsByItem: Record<string, number>;
  avgPerDayByItem: Record<string, number>;
  totalNetSales: number;
  avgNetSales: number;
  sameWeekdayRow: PoWeeklySummaryRow | null;
  targetDayName: string;
}

export const PO_STORAGE_KEYS = {
  recap: 'po_recap',
  daily: 'po_daily',
  recipe: 'po_recipe',
  usage: 'po_usage',
  settings: 'po_settings',
} as const;

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getLocalTodayIso(): string {
  return toIsoDate(new Date(Date.now() - new Date().getTimezoneOffset() * 6e4));
}

export function addDaysIso(isoStr: string, days: number): string {
  return toIsoDate(new Date(new Date(`${isoStr}T12:00:00Z`).getTime() + days * 864e5));
}

export function getDayOfWeekUtc(isoStr: string): number {
  return new Date(`${isoStr}T12:00:00Z`).getUTCDay();
}

export function isDateObject(v: unknown): v is Date {
  return Object.prototype.toString.call(v) === '[object Date]';
}

export function excelDateToIsoKey(v: unknown): string {
  if (isDateObject(v)) {
    return toIsoDate(new Date(v.getTime() + 432e5));
  }
  return String(v ?? '').slice(0, 10);
}

/**
 * Parse weight input string into kilograms.
 * Accepts "5673", "5673 gr", "8690 g", "8690 gram", "8.69 kg", "8,69".
 * Unit defaults to `defaultUnit` ('kg' or 'g').
 */
export function parseWeightKg(
  raw: string | number | undefined | null,
  defaultUnit: 'kg' | 'g' = 'kg'
): number {
  if (raw === undefined || raw === null) return 0;
  const normalized = String(raw).trim().toLowerCase().replace(',', '.');
  const match = normalized.match(/^([\d.]+)\s*(kg|g|gr|gram)?$/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return 0;
  const unit = match[2] || defaultUnit;
  return unit === 'kg' ? num : num / 1000;
}

export function formatKg1(x: number): string {
  const val = Math.round(x * 10) / 10;
  return (Object.is(val, -0) ? 0 : val).toFixed(1);
}

export function formatKg1Id(x: number): string {
  return formatKg1(x).replace('.', ',');
}

function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

export function getPoItemDefinitions(params: PoSambalParams): PoItemDefinition[] {
  const y = Number(params.sambalYieldKg) || 1.7;
  const gs = (Number(params.gramPerSereh) || 0) / 1000;
  const gl = (Number(params.gramPerLimau) || 0) / 1000;
  const gd = (Number(params.gramPerDaunJeruk) || 0) / 1000;

  return [
    { name: 'Selada', sourceKey: 'Selada', factor: 1, defaultMinPo: 1, isDerivedFromSambal: false },
    { name: 'Daun Bawang', sourceKey: 'Daun Bawang', factor: 1, defaultMinPo: 1, isDerivedFromSambal: false },
    { name: 'Kubis', sourceKey: 'Kubis', factor: 1, defaultMinPo: 3, isDerivedFromSambal: false },
    { name: 'Bawang Merah', sourceKey: SAMBAL_MATAH_KEY, factor: 0.8 / y, defaultMinPo: 1, isDerivedFromSambal: true },
    { name: 'Jeruk Nipis', sourceKey: 'Jeruk Nipis', factor: 1, defaultMinPo: 0, isDerivedFromSambal: false },
    { name: 'Wortel', sourceKey: 'Wortel', factor: 1, defaultMinPo: 0, isDerivedFromSambal: false },
    { name: 'Ketimun', sourceKey: 'Ketimun', factor: 1, defaultMinPo: 0, isDerivedFromSambal: false },
    { name: 'Strawberry', sourceKey: 'Strawberry', factor: 1, defaultMinPo: 0, isDerivedFromSambal: false },
    { name: 'Buah Apel', sourceKey: 'Buah Apel', factor: 1, defaultMinPo: 0, isDerivedFromSambal: false },
    { name: 'Sereh', sourceKey: SAMBAL_MATAH_KEY, factor: (6 * gs) / y, defaultMinPo: 0, isDerivedFromSambal: true },
    { name: 'Jeruk Limau', sourceKey: SAMBAL_MATAH_KEY, factor: (5 * gl) / y, defaultMinPo: 0, isDerivedFromSambal: true },
    { name: 'Daun Jeruk', sourceKey: SAMBAL_MATAH_KEY, factor: (10 * gd) / y, defaultMinPo: 0, isDerivedFromSambal: true },
  ];
}

export function createDefaultPoSettings(): PoSettings {
  const today = getLocalTodayIso();
  const baseParams: PoSambalParams = {
    sambalYieldKg: 1.7,
    gramPerSereh: 30,
    gramPerLimau: 20,
    gramPerDaunJeruk: 0.5,
  };
  const defs = getPoItemDefinitions(baseParams);
  const minPoByItem: Record<string, number> = {};
  const stockInputs: Record<string, string> = {};
  const incomingInputs: Record<string, string> = {};
  for (const item of defs) {
    minPoByItem[item.name] = item.defaultMinPo;
    stockInputs[item.name] = '';
    incomingInputs[item.name] = '';
  }

  return {
    stockDate: addDaysIso(today, -1),
    targetDate: addDaysIso(today, 1),
    bufferPct: 15,
    manualAdjPct: 0,
    enableTrend: false,
    latestWeekWeight: 2,
    ...baseParams,
    minPoByItem,
    stockInputs,
    incomingInputs,
    stockInputUnit: 'g',
    lastWeeklyUpload: null,
  };
}

export function detectPoReportKindFromA1(a1Text: string): PoReportKind | null {
  const t = String(a1Text ?? '');
  if (t.includes('Recapitulation')) return 'recap';
  if (t.includes('Daily Sales')) return 'daily';
  if (t.includes('Menu Material')) return 'menu_material';
  if (t.includes('Material Usage')) return 'material_usage';
  return null;
}

/**
 * Pure Excel buffer parser matching index.html truth source logic.
 * Safe to invoke inside a Web Worker or main thread fallback.
 */
export function parsePoExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  onProgress?: (pct: number, stage: string) => void
): PoFileIngestResult {
  onProgress?.(15, 'Membuka workbook Excel...');
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  if (!wb.SheetNames.length) {
    throw new Error('File Excel kosong atau tidak memiliki sheet.');
  }
  onProgress?.(45, 'Membaca baris data...');
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const R = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    blankrows: false,
  });

  if (!R.length || !R[0]) {
    throw new Error('Sheet pertama tidak memiliki data.');
  }

  const titleA1 = String(R[0][0] ?? '');
  const kind = detectPoReportKindFromA1(titleA1);
  if (!kind) {
    throw new Error('Jenis laporan tidak dikenali dari sel A1.');
  }

  const findHeader = (a: string, b?: string): number =>
    R.findIndex((r) => r[0] === a && (b === undefined || r[1] === b));

  const trackedSet = new Set<string>(TRACKED_PRODUCTS);
  onProgress?.(70, 'Mengelompokkan dan menghitung data...');

  if (kind === 'recap') {
    const h = findHeader('Sales Date');
    if (h < 0) throw new Error('Header "Sales Date" tidak ditemukan.');
    const H = R[h].map((x) => String(x ?? ''));
    const cDate = H.indexOf('Sales Date');
    const cMenu = H.indexOf('Menu');
    const cCat = H.indexOf('Menu Category');
    const cQty = H.indexOf('Qty');
    if (cDate < 0 || cMenu < 0 || cCat < 0 || cQty < 0) {
      throw new Error('Kolom Sales Date / Menu / Menu Category / Qty tidak lengkap.');
    }

    const loc: PoRecapData = {};
    const totalRows = R.length - (h + 1);
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      if (!r || !r[0]) continue;
      const d = excelDateToIsoKey(r[cDate]);
      const k = `${String(r[cMenu] ?? '')}|${String(r[cCat] ?? '')}`;
      if (!loc[d]) loc[d] = {};
      loc[d][k] = (loc[d][k] || 0) + (Number(r[cQty]) || 0);
    }

    const ds = Object.keys(loc).sort();
    onProgress?.(100, 'Selesai');
    return {
      kind: 'recap',
      fileName,
      recap: loc,
      rowCount: Math.max(0, totalRows),
      summary: ds.length
        ? `Recap penjualan ${ds[0]} s/d ${ds[ds.length - 1]} (${ds.length} hari)`
        : 'Recap penjualan (0 hari)',
    };
  }

  if (kind === 'daily') {
    const h = findHeader('Sales Date');
    if (h < 0) throw new Error('Header "Sales Date" tidak ditemukan.');
    const H = R[h].map((x) => String(x ?? ''));
    const cNet = H.indexOf('Net Sales');
    if (cNet < 0) throw new Error('Kolom "Net Sales" tidak ditemukan.');

    const daily: PoDailySalesData = {};
    let n = 0;
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      if (!r || !r[0] || !isDateObject(r[0])) continue;
      daily[excelDateToIsoKey(r[0])] = Number(r[cNet]) || 0;
      n++;
    }
    onProgress?.(100, 'Selesai');
    return {
      kind: 'daily',
      fileName,
      daily,
      rowCount: n,
      summary: `Ringkasan harian (${n} hari)`,
    };
  }

  if (kind === 'menu_material') {
    const h = findHeader('Product', 'Product Code');
    if (h < 0) throw new Error('Header "Product" & "Product Code" tidak ditemukan.');
    const H = R[h].map((x) => String(x ?? ''));
    const cProd = H.indexOf('Product');
    const cMenu = H.indexOf('Menu');
    const cCat = H.indexOf('Menu Category');
    const cMenuQty = H.indexOf('Menu Qty');
    const cQty = H.indexOf('Qty');

    const acc: Record<string, Record<string, { q: number; m: number }>> = {};
    let matchedRows = 0;
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      if (!r) continue;
      const p = String(r[cProd] ?? '');
      if (!trackedSet.has(p)) continue;
      const k = `${String(r[cMenu] ?? '')}|${String(r[cCat] ?? '')}`;
      if (!acc[k]) acc[k] = {};
      if (!acc[k][p]) acc[k][p] = { q: 0, m: 0 };
      acc[k][p].q += Number(r[cQty]) || 0;
      acc[k][p].m += Number(r[cMenuQty]) || 0;
      matchedRows++;
    }

    const recipe: PoRecipeData = {};
    for (const k of Object.keys(acc)) {
      recipe[k] = {};
      for (const p of Object.keys(acc[k])) {
        if (acc[k][p].m) {
          recipe[k][p] = acc[k][p].q / acc[k][p].m;
        }
      }
    }

    onProgress?.(100, 'Selesai');
    return {
      kind: 'menu_material',
      fileName,
      recipe,
      rowCount: matchedRows,
      summary: `Resep per menu (${Object.keys(acc).length} menu)`,
    };
  }

  // kind === 'material_usage'
  const h = findHeader('Branch', 'Product');
  if (h < 0) throw new Error('Header "Branch" & "Product" tidak ditemukan.');
  const H = R[h].map((x) => String(x ?? ''));
  const cProd = H.indexOf('Product');
  const cQty = H.indexOf('Qty');

  const q: Record<string, number> = {};
  let matchedRows = 0;
  for (let i = h + 1; i < R.length; i++) {
    const r = R[i];
    if (!r) continue;
    const p = String(r[cProd] ?? '');
    if (trackedSet.has(p)) {
      q[p] = (q[p] || 0) + (Number(r[cQty]) || 0);
      matchedRows++;
    }
  }

  const periodRow = R.find((r) => r && r[0] === 'Period');
  const perMatch = String(periodRow?.[1] ?? '').match(
    /(\d\d)-(\d\d)-(\d{4})\s*-\s*(\d\d)-(\d\d)-(\d{4})/
  );
  if (!perMatch) {
    throw new Error('Baris "Period" (format dd-mm-yyyy - dd-mm-yyyy) tidak ditemukan.');
  }
  const usage: PoMaterialUsageReport = {
    q,
    from: `${perMatch[3]}-${perMatch[2]}-${perMatch[1]}`,
    to: `${perMatch[6]}-${perMatch[5]}-${perMatch[4]}`,
  };

  onProgress?.(100, 'Selesai');
  return {
    kind: 'material_usage',
    fileName,
    usage,
    rowCount: matchedRows,
    summary: `Total pemakaian bahan ${usage.from} s/d ${usage.to}`,
  };
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const t1 = new Date(`${fromIso}T12:00:00Z`).getTime();
  const t2 = new Date(`${toIso}T12:00:00Z`).getTime();
  return Math.round((t2 - t1) / 864e5);
}

/**
 * Keep at most the latest 10 weeks (70 days) of daily recap & daily sales history
 * relative to the newest date in storage.
 */
export function prunePoStoreToMaxWeeks(
  store: PoStoreData,
  maxWeeks = 10
): PoStoreData {
  const allDates = [
    ...Object.keys(store.recap),
    ...Object.keys(store.daily),
  ].sort();
  if (!allDates.length) return store;

  const maxDate = allDates[allDates.length - 1];
  const cutoffDate = addDaysIso(maxDate, -(maxWeeks * 7 - 1));

  const prunedRecap: PoRecapData = {};
  for (const d of Object.keys(store.recap)) {
    if (d >= cutoffDate) prunedRecap[d] = store.recap[d];
  }

  const prunedDaily: PoDailySalesData = {};
  for (const d of Object.keys(store.daily)) {
    if (d >= cutoffDate) prunedDaily[d] = store.daily[d];
  }

  return {
    ...store,
    recap: prunedRecap,
    daily: prunedDaily,
  };
}

/**
 * Merge newly parsed file into existing store.
 * Same-date data overwrites existing date entries instead of duplicating.
 * Automatically retains at most the latest 10 weeks.
 */
export function mergeIngestResult(
  prev: PoStoreData,
  result: PoFileIngestResult
): PoStoreData {
  let next = prev;
  if (result.kind === 'recap' && result.recap) {
    next = {
      ...prev,
      recap: { ...prev.recap, ...result.recap },
    };
  } else if (result.kind === 'daily' && result.daily) {
    next = {
      ...prev,
      daily: { ...prev.daily, ...result.daily },
    };
  } else if (result.kind === 'menu_material' && result.recipe) {
    next = {
      ...prev,
      recipe: result.recipe,
    };
  } else if (result.kind === 'material_usage' && result.usage) {
    next = {
      ...prev,
      usage: result.usage,
    };
  }
  return prunePoStoreToMaxWeeks(next, 10);
}

/**
 * Compute daily product usage, outlier days, trend factor, and Material Usage validation.
 * Ported verbatim from index.html prep().
 */
export function preparePoAnalytics(
  store: PoStoreData,
  enableTrend: boolean
): PoPreparedAnalytics {
  const usageByDate: Record<string, Record<string, number>> = {};

  if (store.recipe) {
    for (const d of Object.keys(store.recap)) {
      const u: Record<string, number> = {};
      const daySales = store.recap[d];
      for (const k of Object.keys(daySales)) {
        const r = store.recipe[k];
        if (r) {
          for (const p of Object.keys(r)) {
            u[p] = (u[p] || 0) + daySales[k] * r[p];
          }
        }
      }
      usageByDate[d] = u;
    }
  }

  const outliers = new Set<string>();
  const D = store.daily;
  const ds = Object.keys(D).sort();
  const byDow: Record<number, number[]> = {};
  for (const d of ds) {
    const dow = getDayOfWeekUtc(d);
    if (!byDow[dow]) byDow[dow] = [];
    byDow[dow].push(D[d]);
  }
  for (const d of ds) {
    const a = byDow[getDayOfWeekUtc(d)].slice().sort((x, y) => x - y);
    if (a.length >= 3 && D[d] < 0.6 * a[a.length >> 1]) {
      outliers.add(d);
    }
  }

  const dn = ds.filter((d) => !outliers.has(d));
  let trendFactor = 1;
  if (enableTrend && dn.length >= 28) {
    const recent7 = avg(dn.slice(-7).map((d) => D[d]));
    const prev21 = avg(dn.slice(-28, -7).map((d) => D[d]));
    if (prev21 > 0) {
      trendFactor = Math.min(1.1, Math.max(0.9, recent7 / prev21));
    }
  }

  const warnings: string[] = [];
  if (!store.recipe) {
    warnings.push('Upload Menu Material Usage agar resep terbaca.');
  }
  if (!Object.keys(store.recap).length) {
    warnings.push('Upload Recap By Time agar pemakaian harian terhitung.');
  }

  let validation: PoValidationResult = {
    status: 'idle',
    message: '',
    mismatches: [],
  };

  if (store.usage && store.recipe) {
    const mismatches: PoValidationMismatch[] = [];
    for (const p of TRACKED_PRODUCTS) {
      let computed = 0;
      for (const d of Object.keys(usageByDate)) {
        if (d >= store.usage.from && d <= store.usage.to) {
          computed += usageByDate[d][p] || 0;
        }
      }
      const reported = store.usage.q[p] || 0;
      if (reported && Math.abs(computed / reported - 1) > 0.005) {
        mismatches.push({
          product: p,
          diffPct: (computed / reported - 1) * 100,
          computedKg: computed,
          reportedKg: reported,
        });
      }
    }

    if (mismatches.length > 0) {
      const detail = mismatches
        .map((m) => `${m.product} ${m.diffPct.toFixed(1)}%`)
        .join(', ');
      validation = {
        status: 'mismatch',
        message: `Cek akurasi: ada selisih dengan laporan pemakaian (${detail}). Periksa rentang jam dan tanggal file.`,
        mismatches,
      };
    } else {
      validation = {
        status: 'ok',
        message:
          'Cek akurasi: hitungan resep × penjualan cocok dengan laporan pemakaian bahan.',
        mismatches: [],
      };
    }
  }

  return {
    usageByDate,
    outliers,
    outlierDates: Array.from(outliers).sort(),
    trendFactor,
    normalDayCount: dn.length,
    validation,
    warnings,
  };
}

export function clampLatestWeekWeight(weight: number): number {
  const n = Number(weight);
  if (!Number.isFinite(n)) return 2;
  return Math.min(3, Math.max(1, n));
}

/**
 * Forecast usage of a tracked product on a specific date T using weighted average
 * of up to 4 most recent non-outlier dates before T with the same weekday.
 * The newest sample gets `latestWeekWeight` (1..3, default 2); earlier samples get weight 1.
 * When `latestWeekWeight === 1`, mathematically identical to the unweighted average.
 */
export function forecastTrackedProductDetailed(
  usageByDate: Record<string, Record<string, number>>,
  outliers: Set<string>,
  trendFactor: number,
  manualAdjPct: number,
  productKey: TrackedProduct,
  dateIso: string,
  latestWeekWeight = 2
): {
  forecastKg: number;
  weightedBaseAvgKg: number;
  samples: { date: string; dayName: string; usageKg: number; weight: number; isLatest: boolean }[];
} {
  const targetDow = getDayOfWeekUtc(dateIso);
  const wLatest = clampLatestWeekWeight(latestWeekWeight);

  const matchingDates = Object.keys(usageByDate)
    .filter(
      (d) =>
        d < dateIso &&
        getDayOfWeekUtc(d) === targetDow &&
        !outliers.has(d)
    )
    .sort()
    .slice(-4);

  let weightedSum = 0;
  let totalWeight = 0;
  const samplesAsc = matchingDates.map((d, idx) => {
    const isLatest = idx === matchingDates.length - 1;
    const weight = isLatest ? wLatest : 1;
    const usageKg = usageByDate[d][productKey] || 0;
    weightedSum += usageKg * weight;
    totalWeight += weight;
    return {
      date: d,
      dayName: DAYS_ID[getDayOfWeekUtc(d)],
      usageKg,
      weight,
      isLatest,
    };
  });

  const weightedBaseAvgKg = totalWeight > 0 ? weightedSum / totalWeight : 0;
  const forecastKg = weightedBaseAvgKg * trendFactor * (1 + manualAdjPct / 100);

  return {
    forecastKg,
    weightedBaseAvgKg,
    samples: samplesAsc.reverse(), // newest first for display
  };
}

export function forecastTrackedProductKg(
  usageByDate: Record<string, Record<string, number>>,
  outliers: Set<string>,
  trendFactor: number,
  manualAdjPct: number,
  productKey: TrackedProduct,
  dateIso: string,
  latestWeekWeight = 2
): number {
  return forecastTrackedProductDetailed(
    usageByDate,
    outliers,
    trendFactor,
    manualAdjPct,
    productKey,
    dateIso,
    latestWeekWeight
  ).forecastKg;
}

/**
 * Inspect the latest 7-day weekly reference upload (or infer the latest week from stored history).
 */
export function inspectLatestWeekStatus(
  store: PoStoreData,
  lastWeeklyUpload: PoWeeklyUploadMeta | null,
  targetDate: string
): PoWeeklyStatusReport {
  const missingRecipe = !store.recipe;

  let source: 'weekly_upload' | 'inferred' | 'none' = 'none';
  let recapDates: string[] = [];
  let dailyDates: string[] = [];

  const hasExplicitUpload = Boolean(
    lastWeeklyUpload &&
      (lastWeeklyUpload.recapDates.length > 0 ||
        lastWeeklyUpload.dailyDates.length > 0)
  );

  if (hasExplicitUpload && lastWeeklyUpload) {
    source = 'weekly_upload';
    recapDates = [...new Set(lastWeeklyUpload.recapDates)].sort();
    dailyDates = [...new Set(lastWeeklyUpload.dailyDates)].sort();
  } else {
    const allRecap = Object.keys(store.recap).sort();
    const allDaily = Object.keys(store.daily).sort();
    const allUnion = [...new Set([...allRecap, ...allDaily])].sort();
    if (allUnion.length > 0) {
      source = 'inferred';
      const lastStored = allUnion[allUnion.length - 1];
      // Find the Monday of the week containing lastStored (or 6 days back if incomplete)
      const dow = getDayOfWeekUtc(lastStored);
      const offsetToMonday = dow === 0 ? 6 : dow - 1;
      const mondayOfLast = addDaysIso(lastStored, -offsetToMonday);
      const sundayOfLast = addDaysIso(mondayOfLast, 6);
      recapDates = allRecap.filter((d) => d >= mondayOfLast && d <= sundayOfLast);
      dailyDates = allDaily.filter((d) => d >= mondayOfLast && d <= sundayOfLast);
    }
  }

  const weekDates = [...new Set([...recapDates, ...dailyDates])].sort();
  if (!weekDates.length) {
    return {
      hasData: false,
      source: 'none',
      weekDates: [],
      recapDates: [],
      dailyDates: [],
      firstDate: null,
      lastDate: null,
      dayCount: 0,
      startsOnMonday: false,
      missingDates: [],
      isComplete7Days: false,
      daysUntilTarget: null,
      isStale: false,
      recapDailyMismatch: false,
      onlyInRecap: [],
      onlyInDaily: [],
      missingRecipe,
    };
  }

  const firstDate = weekDates[0];
  const lastDate = weekDates[weekDates.length - 1];
  const dayCount = weekDates.length;
  const firstDow = getDayOfWeekUtc(firstDate);
  const startsOnMonday = firstDow === 1;

  // Build expected window: if all dates fall within one Mon..Sun week, check full Mon..Sun;
  // otherwise (e.g. Wed..Tue spanning two weeks), check internal gaps between firstDate and lastDate.
  const offsetToMonday = firstDow === 0 ? 6 : firstDow - 1;
  const expectedMonday = addDaysIso(firstDate, -offsetToMonday);
  const expectedSunday = addDaysIso(expectedMonday, 6);
  const fitsOneMonSunWeek = lastDate <= expectedSunday;
  const checkStart = fitsOneMonSunWeek ? expectedMonday : firstDate;
  const checkEnd = fitsOneMonSunWeek ? expectedSunday : lastDate;

  const presentSet = new Set(weekDates);
  const missingDates: string[] = [];
  for (
    let d = checkStart;
    d <= checkEnd && missingDates.length < 31;
    d = addDaysIso(d, 1)
  ) {
    if (!presentSet.has(d)) {
      missingDates.push(d);
    }
  }

  const recapSet = new Set(recapDates);
  const dailySet = new Set(dailyDates);
  const onlyInRecap = recapDates.filter((d) => !dailySet.has(d));
  const onlyInDaily = dailyDates.filter((d) => !recapSet.has(d));
  const recapDailyMismatch =
    recapDates.length > 0 &&
    dailyDates.length > 0 &&
    (onlyInRecap.length > 0 || onlyInDaily.length > 0);

  const isComplete7Days =
    dayCount === 7 &&
    startsOnMonday &&
    missingDates.length === 0 &&
    diffDaysIso(firstDate, lastDate) === 6 &&
    !recapDailyMismatch &&
    recapDates.length === 7 &&
    dailyDates.length === 7;

  const daysUntilTarget = targetDate ? diffDaysIso(lastDate, targetDate) : null;
  const isStale = daysUntilTarget !== null && daysUntilTarget > 7;

  return {
    hasData: true,
    source,
    weekDates,
    recapDates,
    dailyDates,
    firstDate,
    lastDate,
    dayCount,
    startsOnMonday,
    missingDates,
    isComplete7Days,
    daysUntilTarget,
    isStale,
    recapDailyMismatch,
    onlyInRecap,
    onlyInDaily,
    missingRecipe,
  };
}

/**
 * Build the "Ringkasan minggu terbaru" table (7 days × 12 PO items + totals, daily avg, same-weekday highlight).
 */
export function buildWeeklySummary(
  analytics: PoPreparedAnalytics,
  store: PoStoreData,
  settings: PoSettings,
  weekDates: string[]
): PoWeeklySummary | null {
  if (!weekDates.length) return null;
  const defs = getPoItemDefinitions(settings);
  const itemNames = defs.map((d) => d.name);
  const targetDow = settings.targetDate
    ? getDayOfWeekUtc(settings.targetDate)
    : -1;
  const targetDayName = targetDow >= 0 ? DAYS_ID[targetDow] : '';

  const totalsByItem: Record<string, number> = {};
  for (const name of itemNames) totalsByItem[name] = 0;

  let totalNetSales = 0;
  let salesDaysCount = 0;

  const rows: PoWeeklySummaryRow[] = weekDates.map((d) => {
    const dow = getDayOfWeekUtc(d);
    const dayUsage = analytics.usageByDate[d] ?? {};
    const usageByItem: Record<string, number> = {};
    for (const def of defs) {
      const kg = (dayUsage[def.sourceKey] || 0) * def.factor;
      usageByItem[def.name] = kg;
      totalsByItem[def.name] += kg;
    }
    const netSales = store.daily[d] !== undefined ? store.daily[d] : null;
    if (netSales !== null) {
      totalNetSales += netSales;
      salesDaysCount++;
    }
    return {
      date: d,
      dayName: DAYS_ID[dow],
      netSales,
      isOutlier: analytics.outliers.has(d),
      isSameWeekdayAsTarget: dow === targetDow,
      usageByItem,
    };
  });

  const avgPerDayByItem: Record<string, number> = {};
  for (const name of itemNames) {
    avgPerDayByItem[name] = rows.length ? totalsByItem[name] / rows.length : 0;
  }

  const sameWeekdayRow =
    rows.find((r) => r.isSameWeekdayAsTarget) ?? null;

  return {
    rows,
    itemNames,
    totalsByItem,
    avgPerDayByItem,
    totalNetSales,
    avgNetSales: salesDaysCount > 0 ? totalNetSales / salesDaysCount : 0,
    sameWeekdayRow,
    targetDayName,
  };
}

/**
 * Run full PO calculation for all 12 items with weighted latest-week forecast & sample breakdown.
 */
export function calculatePo(
  store: PoStoreData,
  settings: PoSettings
): PoCalculationOutput | null {
  const analytics = preparePoAnalytics(store, settings.enableTrend);
  const allUsageDates = Object.keys(analytics.usageByDate).sort();
  if (!allUsageDates.length) return null;

  const { stockDate, targetDate, bufferPct, manualAdjPct } = settings;
  if (!stockDate || !targetDate) return null;

  const latestWeekWeight = clampLatestWeekWeight(settings.latestWeekWeight ?? 2);
  const bufferMult = 1 + bufferPct / 100;
  const defs = getPoItemDefinitions(settings);

  const midDates: string[] = [];
  if (stockDate < targetDate) {
    for (
      let d = addDaysIso(stockDate, 1);
      d < targetDate;
      d = addDaysIso(d, 1)
    ) {
      midDates.push(d);
      if (midDates.length > 60) break;
    }
  }

  const last7Dates = allUsageDates.slice(-7);
  const lastDate = allUsageDates[allUsageDates.length - 1];

  const items: PoItemResult[] = defs.map((it) => {
    const stockKg = parseWeightKg(settings.stockInputs[it.name], 'g');
    const incomingKg = parseWeightKg(settings.incomingInputs[it.name], 'kg');
    const totalAvailableTodayKg = stockKg + incomingKg;
    const minPoKg = 0;

    const F = (d: string): number =>
      forecastTrackedProductKg(
        analytics.usageByDate,
        analytics.outliers,
        analytics.trendFactor,
        manualAdjPct,
        it.sourceKey,
        d,
        latestWeekWeight
      ) * it.factor;

    const targetDetailed = forecastTrackedProductDetailed(
      analytics.usageByDate,
      analytics.outliers,
      analytics.trendFactor,
      manualAdjPct,
      it.sourceKey,
      targetDate,
      latestWeekWeight
    );

    const usedBetweenKg = midDates.reduce((sum, d) => sum + F(d), 0);
    const initialRemainingKg = totalAvailableTodayKg - usedBetweenKg;
    const rawForecastTargetKg = targetDetailed.forecastKg * it.factor;
    const weightedBaseAvgKg = targetDetailed.weightedBaseAvgKg * it.factor;
    const targetNeedKg = rawForecastTargetKg * bufferMult;
    const gapKg = targetNeedKg - initialRemainingKg;

    let poKg = Math.ceil(Math.max(0, gapKg) - 1e-9);
    if (poKg <= 0) poKg = 0;
    const usedMinPoOverride = false;

    const reason =
      usedBetweenKg > 0
        ? gapKg > 0
          ? `Total tersedia hari ini ${formatKg1(totalAvailableTodayKg)} kg, perkiraan terpakai hari ini ${formatKg1(usedBetweenKg)} kg → sisa besok ${formatKg1(initialRemainingKg)} kg (kurang dari target ${formatKg1(targetNeedKg)} kg).`
          : `Total tersedia hari ini ${formatKg1(totalAvailableTodayKg)} kg, perkiraan terpakai hari ini ${formatKg1(usedBetweenKg)} kg → sisa besok ${formatKg1(initialRemainingKg)} kg (sudah cukup di atas target ${formatKg1(targetNeedKg)} kg).`
        : gapKg > 0
        ? `Total tersedia hari ini ${formatKg1(totalAvailableTodayKg)} kg (kurang dari target ${formatKg1(targetNeedKg)} kg).`
        : `Total tersedia hari ini ${formatKg1(totalAvailableTodayKg)} kg (sudah cukup di atas target ${formatKg1(targetNeedKg)} kg).`;

    let remSim = initialRemainingKg + poKg;
    let simDate = targetDate;
    let enoughUntil = '7 hari lebih';
    for (let n = 0; n < 7; n++) {
      remSim -= F(simDate);
      if (remSim < 0) {
        enoughUntil = `habis ${DAYS_ID[getDayOfWeekUtc(simDate)]}`;
        break;
      }
      simDate = addDaysIso(simDate, 1);
    }

    const scaledSamples: PoForecastSample[] = targetDetailed.samples.map((s) => ({
      date: s.date,
      dayName: s.dayName,
      usageKg: s.usageKg * it.factor,
      weight: s.weight,
      isLatest: s.isLatest,
    }));

    return {
      name: it.name,
      sourceKey: it.sourceKey,
      isDerivedFromSambal: it.isDerivedFromSambal,
      stockKg,
      incomingKg,
      totalAvailableTodayKg,
      usedBetweenKg,
      initialRemainingKg,
      targetNeedKg,
      rawForecastTargetKg,
      weightedBaseAvgKg,
      gapKg,
      poKg,
      minPoKg,
      usedMinPoOverride,
      enoughUntil,
      reason,
      lastUsageKg: F(lastDate),
      avg7UsageKg: avg(last7Dates.map((x) => F(x))),
      lastDate,
      samples: scaledSamples,
      sampleCount: scaledSamples.length,
    };
  });

  const totalPoKg = items.reduce((sum, r) => sum + r.poKg, 0);
  const orderedItemCount = items.filter((r) => r.poKg > 0).length;

  return {
    items,
    midDates,
    targetDate,
    stockDate,
    targetDayName: DAYS_ID[getDayOfWeekUtc(targetDate)],
    bufferPct,
    manualAdjPct,
    trendFactor: analytics.trendFactor,
    latestWeekWeight,
    outlierDates: analytics.outlierDates,
    lastDate,
    totalPoKg,
    orderedItemCount,
  };
}

export function buildCopyPoText(calc: PoCalculationOutput): string {
  const lines = calc.items
    .filter((r) => r.poKg > 0)
    .map((r) => `${r.name} ${r.poKg} kg`);
  return `PO untuk ${calc.targetDate}\n${lines.join('\n')}`;
}

/**
 * Persistence helpers using exact localStorage keys:
 * po_recap, po_daily, po_recipe, po_usage, po_settings
 */
export function loadPoStoreFromStorage(): PoStoreData {
  const readJson = <T,>(key: string, fallback: T): T => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  return {
    recap: readJson<PoRecapData>(PO_STORAGE_KEYS.recap, {}),
    daily: readJson<PoDailySalesData>(PO_STORAGE_KEYS.daily, {}),
    recipe: readJson<PoRecipeData | null>(PO_STORAGE_KEYS.recipe, null),
    usage: readJson<PoMaterialUsageReport | null>(PO_STORAGE_KEYS.usage, null),
  };
}

export function savePoStoreToStorage(store: PoStoreData): void {
  try {
    localStorage.setItem(PO_STORAGE_KEYS.recap, JSON.stringify(store.recap));
    localStorage.setItem(PO_STORAGE_KEYS.daily, JSON.stringify(store.daily));
    if (store.recipe) {
      localStorage.setItem(PO_STORAGE_KEYS.recipe, JSON.stringify(store.recipe));
    } else {
      localStorage.removeItem(PO_STORAGE_KEYS.recipe);
    }
    if (store.usage) {
      localStorage.setItem(PO_STORAGE_KEYS.usage, JSON.stringify(store.usage));
    } else {
      localStorage.removeItem(PO_STORAGE_KEYS.usage);
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadPoSettingsFromStorage(): PoSettings {
  const defaults = createDefaultPoSettings();
  try {
    const raw = localStorage.getItem(PO_STORAGE_KEYS.settings);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PoSettings>;
    const rawStockInputs = parsed.stockInputs ?? {};
    const migratedStockInputs: Record<string, string> = {
      ...defaults.stockInputs,
    };
    if (parsed.stockInputUnit === 'g') {
      Object.assign(migratedStockInputs, rawStockInputs);
    } else {
      // Migrate legacy kg-default saved stockInputs to gram strings
      for (const [k, v] of Object.entries(rawStockInputs)) {
        const trimmed = String(v ?? '').trim();
        if (!trimmed) {
          migratedStockInputs[k] = '';
        } else {
          const kg = parseWeightKg(trimmed, 'kg');
          migratedStockInputs[k] = kg > 0 ? String(Math.round(kg * 1000)) : '';
        }
      }
    }

    return {
      ...defaults,
      ...parsed,
      stockInputUnit: 'g',
      minPoByItem: {
        ...defaults.minPoByItem,
        ...(parsed.minPoByItem ?? {}),
      },
      stockInputs: migratedStockInputs,
      incomingInputs: {
        ...defaults.incomingInputs,
        ...(parsed.incomingInputs ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function savePoSettingsToStorage(settings: PoSettings): void {
  try {
    localStorage.setItem(PO_STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function clearAllPoDataStorage(): void {
  try {
    localStorage.removeItem(PO_STORAGE_KEYS.recap);
    localStorage.removeItem(PO_STORAGE_KEYS.daily);
    localStorage.removeItem(PO_STORAGE_KEYS.recipe);
    localStorage.removeItem(PO_STORAGE_KEYS.usage);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Optional Stage 2 Helper: Match physical stock from latest Stock Opname dataset
 */
function normalizeMatchName(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ITEM_MATCH_ALIASES: Record<string, string[]> = {
  Selada: ['selada', 'lettuce'],
  'Daun Bawang': ['daun bawang', 'prei'],
  Kubis: ['kubis', 'kol'],
  'Bawang Merah': ['bawang merah', 'brambang'],
  'Jeruk Nipis': ['jeruk nipis'],
  Wortel: ['wortel'],
  Ketimun: ['ketimun', 'timun'],
  Strawberry: ['strawberry', 'stroberi'],
  'Buah Apel': ['buah apel', 'apel'],
  Sereh: ['sereh', 'serai'],
  'Jeruk Limau': ['jeruk limau', 'limau'],
  'Daun Jeruk': ['daun jeruk'],
};

function matchPoItemName(candidateName: string): string | null {
  const norm = normalizeMatchName(candidateName);
  if (!norm || norm.includes('wip') || norm.includes('sambal') || norm.includes('bubuk') || norm.includes('sirup') || norm.includes('powder') || norm.includes('sauce') || norm.includes('saus')) {
    return null;
  }
  for (const [poName, aliases] of Object.entries(ITEM_MATCH_ALIASES)) {
    for (const alias of aliases) {
      if (norm === alias || norm.startsWith(`${alias} `) || norm.endsWith(` ${alias}`)) {
        return poName;
      }
    }
  }
  return null;
}

export function extractStockFromLatestOpname(stockData: StockDataset): {
  latestDate: string | null;
  matched: Record<string, string>;
  count: number;
} {
  const dates = Object.keys(stockData).sort();
  if (!dates.length) return { latestDate: null, matched: {}, count: 0 };
  const latestDate = dates[dates.length - 1];
  const rows = stockData[latestDate] ?? [];

  const matchedKg: Record<string, number> = {};
  for (const rawRow of rows) {
    const poName = matchPoItemName(rawRow[0]);
    if (!poName) continue;
    const converted = convertRowWithMeta(rawRow).row;
    const unit = String(converted[1] ?? '').trim().toLowerCase();
    const qty = Number(converted[3]) || 0;
    let kg = qty;
    if (unit === 'gram' || unit === 'gr' || unit === 'g') {
      kg = qty / 1000;
    }
    matchedKg[poName] = (matchedKg[poName] || 0) + Math.max(0, kg);
  }

  const matched: Record<string, string> = {};
  for (const [k, v] of Object.entries(matchedKg)) {
    matched[k] = String(Math.round(v * 1000));
  }
  return { latestDate, matched, count: Object.keys(matched).length };
}

export interface SimpleKedatanganItem {
  dt: string;
  name: string;
  qty: number;
  unit: string;
}

/**
 * Optional Stage 2 Helper: Extract incoming deliveries between stockDate and targetDate from Kedatangan items
 */
export function extractIncomingFromKedatangan(
  items: SimpleKedatanganItem[],
  stockDate: string,
  targetDate: string
): {
  matched: Record<string, string>;
  count: number;
  datesCovered: string[];
} {
  const matchedKg: Record<string, number> = {};
  const datesSet = new Set<string>();

  for (const it of items) {
    if (!it.dt || it.dt <= stockDate || it.dt >= targetDate) continue;
    const poName = matchPoItemName(it.name);
    if (!poName) continue;
    const unit = String(it.unit ?? '').trim().toLowerCase();
    let kg = Number(it.qty) || 0;
    if (unit === 'gram' || unit === 'gr' || unit === 'g') {
      kg = kg / 1000;
    }
    matchedKg[poName] = (matchedKg[poName] || 0) + Math.max(0, kg);
    datesSet.add(it.dt);
  }

  const matched: Record<string, string> = {};
  for (const [k, v] of Object.entries(matchedKg)) {
    matched[k] = Number(v.toFixed(3)).toString();
  }
  return {
    matched,
    count: Object.keys(matched).length,
    datesCovered: Array.from(datesSet).sort(),
  };
}
