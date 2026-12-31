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
  'Es Tube',
  'Es Serut',
] as const;

export type TrackedProduct = (typeof TRACKED_PRODUCTS)[number];

const TRACKED_PRODUCT_LOOKUP: Record<string, TrackedProduct> = {
  selada: 'Selada',
  kubis: 'Kubis',
  wortel: 'Wortel',
  strawberry: 'Strawberry',
  ketimun: 'Ketimun',
  'jeruk nipis': 'Jeruk Nipis',
  'daun bawang': 'Daun Bawang',
  'buah apel': 'Buah Apel',
  'wip - sambal matah': SAMBAL_MATAH_KEY,
  'es tube': 'Es Tube',
  'ice tube': 'Es Tube',
  'es serut': 'Es Serut',
  'ice serut': 'Es Serut',
};

export function canonicalizeTrackedProduct(rawName: unknown): TrackedProduct | null {
  const norm = String(rawName ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!norm) return null;
  return TRACKED_PRODUCT_LOOKUP[norm] ?? null;
}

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
  esTubeShrinkagePct: number;
  esSerutShrinkagePct: number;
  roundIceToPack: boolean;
  minPoByItem: Record<string, number>;
  stockInputs: Record<string, string>;
  incomingInputs: Record<string, string>;
  incomingByDate?: Record<string, Record<string, string>>;
  stockInputUnit?: 'g';
  lastWeeklyUpload: PoWeeklyUploadMeta | null;
}

export interface PoItemDefinition {
  name: string;
  sourceKey: TrackedProduct;
  factor: number;
  defaultMinPo: number;
  isDerivedFromSambal: boolean;
  packSizeKg?: number;
  shrinkagePct?: number;
}

export interface IceShrinkageEstimate {
  product: 'Es Tube' | 'Es Serut';
  overlapDays: number;
  firstDate: string | null;
  lastDate: string | null;
  totalPosKg: number;
  netDiffKg: number;
  netLossKg: number;
  totalActualKg: number;
  avgDailyPosKg: number;
  avgDailyActualKg: number;
  recommendedPct: number;
}

export interface PoProductMeta {
  name: string;
  category: string;
  unit: string;
  code: string;
}

export type OtherMaterialGroupId =
  | 'fresh'
  | 'packaging'
  | 'dry'
  | 'wip'
  | 'meat_dbl'
  | 'other';

export interface PoOtherMaterialMenuContributor {
  menuKey: string;
  menuName: string;
  menuCategory: string;
  totalMenuQty: number;
  totalMaterialQty: number;
  qtyPerPortion: number;
}

export interface PoOtherMaterialDailyEntry {
  date: string;
  dayName: string;
  qty: number;
}

export interface PoOtherMaterialSummary {
  name: string;
  category: string;
  groupId: OtherMaterialGroupId;
  unit: string;
  code: string;
  usageByDate: Record<string, number>;
  dailyEntries: PoOtherMaterialDailyEntry[];
  totalQty: number;
  avgPeriodQty: number;
  avg7Qty: number;
  lastDate: string;
  lastQty: number;
  maxDay: { date: string; qty: number } | null;
  minDay: { date: string; qty: number } | null;
  topMenus: PoOtherMaterialMenuContributor[];
}

export interface PoOtherMaterialAnalytics {
  allDates: string[];
  rangeDates: string[];
  latest7Dates: string[];
  items: PoOtherMaterialSummary[];
  hasRecap: boolean;
  hasAllRecipe: boolean;
  totalAllProductsCount: number;
  excludedPoCount: number;
}

export interface PoStoreData {
  recap: PoRecapData;
  daily: PoDailySalesData;
  recipe: PoRecipeData | null;
  usage: PoMaterialUsageReport | null;
  allRecipe?: PoRecipeData | null;
  allProductMeta?: Record<string, PoProductMeta> | null;
  knownPackages?: string[] | null;
  recipeUpdatedAt?: string | null;
}

export interface PoFileIngestResult {
  kind: PoReportKind;
  fileName: string;
  summary: string;
  recap?: PoRecapData;
  daily?: PoDailySalesData;
  recipe?: PoRecipeData;
  allRecipe?: PoRecipeData;
  allProductMeta?: Record<string, PoProductMeta>;
  knownPackages?: string[];
  usage?: PoMaterialUsageReport;
  rowCount: number;
}

export interface PoValidationMismatch {
  product: string;
  diffPct: number;
  computedKg: number;
  reportedKg: number;
}

export interface PoRecipeAnomaly {
  menu: string;
  product: string;
  highCategory: string;
  highKgPerPortion: number;
  lowCategory: string;
  lowKgPerPortion: number;
  ratioMultiple: number;
  estimatedExcessKg: number;
}

export interface PoUnmatchedMenu {
  key: string;
  menuName: string;
  menuCategory: string;
  totalSold: number;
  recent7Sold: number;
  lastDate: string;
}

export interface PoValidationResult {
  status: 'idle' | 'ok' | 'mismatch' | 'expired';
  message: string;
  mismatches: PoValidationMismatch[];
  missingUsageDates?: string[];
}

export interface PoPreparedAnalytics {
  usageByDate: Record<string, Record<string, number>>;
  outliers: Set<string>;
  outlierDates: string[];
  trendFactor: number;
  normalDayCount: number;
  validation: PoValidationResult;
  warnings: string[];
  recipeAnomalies: PoRecipeAnomaly[];
  fallbackMatchedMenus: string[];
  unmatchedMenus: PoUnmatchedMenu[];
  trackedRecipeMenuCount: number;
}

export interface PoForecastSample {
  date: string;
  dayName: string;
  usageKg: number;
  posUsageKg?: number;
  weight: number;
  isLatest: boolean;
}

export interface PoItemResult {
  name: string;
  sourceKey: TrackedProduct;
  isDerivedFromSambal: boolean;
  packSizeKg?: number;
  shrinkagePct: number;
  stockKg: number;
  incomingKg: number;
  incomingByMidDate: Record<string, number>;
  totalAvailableTodayKg: number;
  usedBetweenKg: number;
  actualMidDateCount: number;
  forecastMidDateCount: number;
  stockoutDates: string[];
  initialRemainingKg: number;
  targetNeedKg: number;
  rawForecastTargetKg: number;
  posRawForecastTargetKg: number;
  weightedBaseAvgKg: number;
  gapKg: number;
  poKg: number;
  poPacks: number;
  roundedToPack: boolean;
  minPoKg: number;
  usedMinPoOverride: boolean;
  usedFallbackSamples: boolean;
  enoughUntil: string;
  reason: string;
  lastUsageKg: number;
  posLastUsageKg: number;
  avg7UsageKg: number;
  posAvg7UsageKg: number;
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
  posUsageByItem: Record<string, number>;
}

export interface PoWeeklySummary {
  rows: PoWeeklySummaryRow[];
  itemNames: string[];
  shrinkageByItem: Record<string, number>;
  totalsByItem: Record<string, number>;
  posTotalsByItem: Record<string, number>;
  avgPerDayByItem: Record<string, number>;
  posAvgPerDayByItem: Record<string, number>;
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
  allRecipe: 'po_all_recipe',
  allProductMeta: 'po_all_meta',
  knownPackages: 'po_known_packages',
  recipeUpdatedAt: 'po_recipe_updated_at',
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

const POS_MONTH_NAMES: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, aug: 8, agustus: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, november: 11,
  des: 12, dec: 12, desember: 12, december: 12,
};

export function isDateObject(v: unknown): v is Date {
  return Object.prototype.toString.call(v) === '[object Date]';
}

export function parseIsoDateCell(v: unknown, isDate1904 = false): string | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 20000 && v < 100000) {
    const parsed = XLSX.SSF.parse_date_code(v, { date1904: isDate1904 });
    if (
      parsed &&
      parsed.y >= 1990 &&
      parsed.m >= 1 &&
      parsed.m <= 12 &&
      parsed.d >= 1 &&
      parsed.d <= 31
    ) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(
        parsed.d
      ).padStart(2, '0')}`;
    }
  }
  if (isDateObject(v)) {
    if (Number.isNaN(v.getTime())) return null;
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(v.getDate()).padStart(2, '0')}`;
  }
  const s = String(v ?? '').replace(/^\uFEFF/, '').trim();
  if (!s) return null;

  // Numeric Excel serial stored as string
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial > 20000 && serial < 100000) {
      return parseIsoDateCell(serial, isDate1904);
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${isoMatch[1]}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY (auto-swap if MM/DD/YYYY where 2nd part > 12)
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    let p1 = Number(dmyMatch[1]);
    let p2 = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (p2 > 12 && p1 <= 12) {
      [p1, p2] = [p2, p1];
    }
    if (p2 >= 1 && p2 <= 12 && p1 >= 1 && p1 <= 31) {
      return `${year}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`;
    }
  }

  // DD Mon YYYY (ID or EN month names)
  const namedMatch = s.match(/^(\d{1,2})[\s/-]+([a-zA-Z]+)[\s,/-]+(\d{2,4})/);
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const monthNum = POS_MONTH_NAMES[namedMatch[2].toLowerCase()];
    let year = Number(namedMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (monthNum && day >= 1 && day <= 31) {
      return `${year}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

export function excelDateToIsoKey(v: unknown, isDate1904 = false): string {
  return parseIsoDateCell(v, isDate1904) ?? String(v ?? '').trim().slice(0, 10);
}

function cleanCellStr(v: unknown): string {
  return String(v ?? '').replace(/^\uFEFF/, '').trim();
}

export function parsePosNumber(val: unknown, isCurrency = false): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  if (typeof val !== 'string') return 0;
  let cleaned = val.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return 0;

  // Normalize Unicode minus/dashes
  cleaned = cleaned.replace(/[\u2212\u2013\u2014]/g, '-');

  // Accounting negative format: (150.000) or (150,000)
  let isParenNeg = false;
  if (/^\(.*\)$/.test(cleaned)) {
    isParenNeg = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  const hasCurrencyPrefix = /(?:^|[\s-])(?:rp\.?|idr)\b/i.test(cleaned);
  cleaned = cleaned.replace(/(?:rp\.?|idr)/gi, '').replace(/\s+/g, '');
  if (!cleaned || cleaned === '-') return 0;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // Indonesian style: 1.250.000,50 -> 1250000.50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,250,000.50 -> 1250000.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    if (/^-?[1-9]\d{0,2}(,\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(/,/g, '.');
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount >= 2) {
      cleaned = cleaned.replace(/\./g, '');
    } else if (
      (isCurrency || hasCurrencyPrefix) &&
      /^-?[1-9]\d{0,2}\.\d{3}$/.test(cleaned)
    ) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  return isParenNeg && parsed > 0 ? -parsed : parsed;
}

function isSummaryLabel(label: string): boolean {
  return /^(grand\s*)?total\b|^subtotal\b/i.test(label.trim());
}

function normalizeUnitToKgMultiplier(
  unitRaw: unknown,
  productName?: TrackedProduct | string
): number {
  const u = cleanCellStr(unitRaw).toLowerCase();
  if (u === 'gr' || u === 'g' || u === 'gram') return 0.001;
  if (
    (productName === 'Es Tube' || productName === 'Es Serut') &&
    (u === 'pack' || u.startsWith('pack ') || u === 'pak' || u === 'bal' || u === 'sak')
  ) {
    return 18;
  }
  return 1;
}

function isCsvBufferOrName(buffer: ArrayBuffer, fileName: string): boolean {
  if (/\.csv$/i.test(fileName)) return true;
  const bytes = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength));
  if (bytes.length >= 4) {
    // ZIP (.xlsx) or OLE2 (.xls)
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
      return false;
    }
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      return false;
    }
  }
  // UTF-8 BOM or printable ASCII
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return true;
  }
  return bytes.length > 0 && bytes[0] >= 0x20 && bytes[0] <= 0x7e;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  if (!line.includes('"')) {
    return line.split(delimiter);
  }
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function parseCsvBufferToRows(buffer: ArrayBuffer): unknown[][] {
  const text = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  // Auto-detect delimiter from first non-empty line with commas or semicolons
  let delimiter = ',';
  for (let i = 0; i < Math.min(20, lines.length); i++) {
    const l = lines[i];
    if (!l) continue;
    const commas = (l.match(/,/g) || []).length;
    const semis = (l.match(/;/g) || []).length;
    if (semis > commas && semis >= 2) {
      delimiter = ';';
      break;
    }
    if (commas >= 2) {
      delimiter = ',';
      break;
    }
  }

  const rows: unknown[][] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim()) continue;
    const cols = parseCsvLine(line, delimiter);
    // Skip blank separator rows (e.g. ",,,,,,")
    let hasContent = false;
    for (let j = 0; j < cols.length; j++) {
      if (cols[j].trim() !== '') {
        hasContent = true;
        break;
      }
    }
    if (hasContent) rows.push(cols);
  }
  return rows;
}

/**
 * Parse weight input string into kilograms.
 * Accepts "5673", "5673 gr", "8690 g", "8690 gram", "8.69 kg", "8,69".
 * Unit defaults to `defaultUnit` ('kg' or 'g').
 */
export function parseWeightKg(
  raw: string | number | undefined | null,
  defaultUnit: 'kg' | 'g' = 'kg',
  packSizeKg?: number
): number {
  if (raw === undefined || raw === null) return 0;
  const trimmed = String(raw).trim().toLowerCase();
  if (!trimmed) return 0;
  const match = trimmed.match(/^([\d.,]+)\s*(kg|g|gr|gram|pack|pak|bal|sak)?$/);
  if (!match) return 0;
  let numStr = match[1];
  const unit = match[2] || defaultUnit;

  if (numStr.includes(',') && numStr.includes('.')) {
    numStr =
      numStr.lastIndexOf(',') > numStr.lastIndexOf('.')
        ? numStr.replace(/\./g, '').replace(',', '.')
        : numStr.replace(/,/g, '');
  } else if (numStr.includes(',')) {
    numStr = numStr.replace(/,/g, '.');
  } else if (numStr.includes('.')) {
    const dotCount = (numStr.match(/\./g) ?? []).length;
    const isGramUnit = unit === 'g' || unit === 'gr' || unit === 'gram';
    if (dotCount >= 2 || (isGramUnit && /^[1-9]\d{0,2}\.\d{3}$/.test(numStr))) {
      numStr = numStr.replace(/\./g, '');
    }
  }

  const num = Number(numStr);
  if (!Number.isFinite(num) || num < 0) return 0;
  if (unit === 'pack' || unit === 'pak' || unit === 'bal' || unit === 'sak') {
    return packSizeKg && packSizeKg > 0 ? num * packSizeKg : num;
  }
  return unit === 'kg' ? num : num / 1000;
}

export function formatKg1(x: number): string {
  const val = Math.round(x * 10) / 10;
  return (Object.is(val, -0) ? 0 : val).toFixed(1);
}

export function formatKgSmart(x: number): string {
  if (!Number.isFinite(x) || Math.abs(x) < 1e-9) return '0.0';
  const abs = Math.abs(x);
  if (abs < 0.05) return x.toFixed(3);
  if (abs < 0.2) return x.toFixed(2);
  return formatKg1(x);
}

export function formatKg1Id(x: number): string {
  return formatKg1(x).replace('.', ',');
}

function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

export function getPoItemDefinitions(
  params: PoSambalParams & {
    esTubeShrinkagePct?: number;
    esSerutShrinkagePct?: number;
  }
): PoItemDefinition[] {
  const parsedYield = Number(params.sambalYieldKg);
  const y = Number.isFinite(parsedYield) && parsedYield > 0 ? parsedYield : 1.7;
  const gs = Math.max(0, Number(params.gramPerSereh) || 0) / 1000;
  const gl = Math.max(0, Number(params.gramPerLimau) || 0) / 1000;
  const gd = Math.max(0, Number(params.gramPerDaunJeruk) || 0) / 1000;
  const esTubeShrink = Math.max(0, Number(params.esTubeShrinkagePct) || 0);
  const esSerutShrink = Math.max(0, Number(params.esSerutShrinkagePct) || 0);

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
    {
      name: 'Es Tube',
      sourceKey: 'Es Tube',
      factor: 1,
      defaultMinPo: 0,
      isDerivedFromSambal: false,
      packSizeKg: 18,
      shrinkagePct: esTubeShrink,
    },
    {
      name: 'Es Serut',
      sourceKey: 'Es Serut',
      factor: 1,
      defaultMinPo: 0,
      isDerivedFromSambal: false,
      packSizeKg: 18,
      shrinkagePct: esSerutShrink,
    },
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
  const defs = getPoItemDefinitions({
    ...baseParams,
    esTubeShrinkagePct: 30,
    esSerutShrinkagePct: 40,
  });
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
    esTubeShrinkagePct: 30,
    esSerutShrinkagePct: 40,
    roundIceToPack: true,
    ...baseParams,
    minPoByItem,
    stockInputs,
    incomingInputs,
    incomingByDate: {},
    stockInputUnit: 'g',
    lastWeeklyUpload: null,
  };
}

export function getMidDatesBetween(
  stockDate: string,
  targetDate: string
): string[] {
  const midDates: string[] = [];
  if (stockDate && targetDate && stockDate < targetDate) {
    for (
      let d = addDaysIso(stockDate, 1);
      d < targetDate;
      d = addDaysIso(d, 1)
    ) {
      midDates.push(d);
      if (midDates.length > 60) break;
    }
  }
  return midDates;
}

export function getIncomingInputForMidDate(
  settings: PoSettings,
  dateIso: string,
  itemName: string,
  midDates: string[]
): string {
  const byDate = settings.incomingByDate?.[dateIso];
  if (byDate && Object.prototype.hasOwnProperty.call(byDate, itemName)) {
    return byDate[itemName] ?? '';
  }
  // Backward-compatible fallback when a single gap day has not yet been edited in incomingByDate
  if (midDates.length === 1 && byDate === undefined) {
    return settings.incomingInputs?.[itemName] ?? '';
  }
  return '';
}

export function detectPoReportKindFromA1(a1Text: string): PoReportKind | null {
  const t = cleanCellStr(a1Text);
  if (t.includes('Recapitulation')) return 'recap';
  if (t.includes('Daily Sales')) return 'daily';
  if (t.includes('Menu Material')) return 'menu_material';
  if (t.includes('Material Usage')) return 'material_usage';
  return null;
}

/**
 * Pure Excel & CSV buffer parser for POS reports.
 * Safe to invoke inside a Web Worker or main thread fallback.
 */
export function parsePoExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  onProgress?: (pct: number, stage: string) => void
): PoFileIngestResult {
  let R: unknown[][];
  let isDate1904 = false;
  if (isCsvBufferOrName(buffer, fileName)) {
    onProgress?.(20, 'Membaca file CSV...');
    R = parseCsvBufferToRows(buffer);
    onProgress?.(55, 'Mengurai baris CSV...');
  } else {
    onProgress?.(15, 'Membuka workbook Excel...');
    const wb = XLSX.read(buffer, { type: 'array' });
    if (!wb.SheetNames.length) {
      throw new Error('File Excel kosong atau tidak memiliki sheet.');
    }
    isDate1904 = Boolean(wb.Workbook?.WBProps?.date1904);
    onProgress?.(45, 'Membaca baris data...');
    const sheet = wb.Sheets[wb.SheetNames[0]];
    R = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      blankrows: false,
    });
  }

  if (!R.length || !R[0]) {
    throw new Error('File tidak memiliki data.');
  }

  const titleA1 = cleanCellStr(R[0][0]);
  const kind = detectPoReportKindFromA1(titleA1);
  if (!kind) {
    throw new Error('Jenis laporan tidak dikenali dari sel A1.');
  }

  const normHdr = (v: unknown) =>
    cleanCellStr(v).replace(/\s+/g, ' ').toLowerCase();

  const findHeader = (a: string, b?: string): number => {
    const al = a.toLowerCase();
    const bl = b?.toLowerCase();
    return R.findIndex(
      (r) =>
        normHdr(r?.[0]) === al && (bl === undefined || normHdr(r?.[1]) === bl)
    );
  };

  onProgress?.(70, 'Mengelompokkan dan menghitung data...');

  if (kind === 'recap') {
    const h = findHeader('Sales Date');
    if (h < 0) throw new Error('Header "Sales Date" tidak ditemukan.');
    const H = R[h].map(normHdr);
    const cDate = H.indexOf('sales date');
    const cMenu = H.indexOf('menu');
    const cCat = H.indexOf('menu category');
    const cQty = H.indexOf('qty');
    if (cDate < 0 || cMenu < 0 || cCat < 0 || cQty < 0) {
      throw new Error('Kolom Sales Date / Menu / Menu Category / Qty tidak lengkap.');
    }

    const loc: PoRecapData = {};
    let parsedRows = 0;
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      if (!r || !r[cDate]) continue;
      const d = parseIsoDateCell(r[cDate], isDate1904);
      if (!d) continue;
      const menuName = cleanCellStr(r[cMenu]);
      const catName = cleanCellStr(r[cCat]);
      if (!menuName || isSummaryLabel(menuName)) continue;
      const qty = parsePosNumber(r[cQty], false);
      if (qty === 0) continue;
      const k = `${menuName}|${catName}`;
      if (!loc[d]) loc[d] = {};
      loc[d][k] = (loc[d][k] || 0) + qty;
      parsedRows++;
    }

    const ds = Object.keys(loc).sort();
    onProgress?.(100, 'Selesai');
    return {
      kind: 'recap',
      fileName,
      recap: loc,
      rowCount: parsedRows,
      summary: ds.length
        ? `Recap penjualan ${ds[0]} s/d ${ds[ds.length - 1]} (${ds.length} hari)`
        : 'Recap penjualan (0 hari)',
    };
  }

  if (kind === 'daily') {
    const h = findHeader('Sales Date');
    if (h < 0) throw new Error('Header "Sales Date" tidak ditemukan.');
    const H = R[h].map(normHdr);
    const cDate = H.indexOf('sales date');
    const cNet = H.indexOf('net sales');
    if (cDate < 0 || cNet < 0) throw new Error('Kolom "Sales Date" / "Net Sales" tidak ditemukan.');

    const daily: PoDailySalesData = {};
    let n = 0;
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      if (!r || !r[cDate]) continue;
      if (typeof r[cDate] === 'string' && isSummaryLabel(r[cDate])) continue;
      const d = parseIsoDateCell(r[cDate], isDate1904);
      if (!d) continue;
      daily[d] = parsePosNumber(r[cNet], true);
      n++;
    }
    const ds = Object.keys(daily).sort();
    onProgress?.(100, 'Selesai');
    return {
      kind: 'daily',
      fileName,
      daily,
      rowCount: n,
      summary: ds.length
        ? `Ringkasan harian ${ds[0]} s/d ${ds[ds.length - 1]} (${ds.length} hari)`
        : `Ringkasan harian (${n} hari)`,
    };
  }

  if (kind === 'menu_material') {
    const h = findHeader('Product', 'Product Code');
    if (h < 0) throw new Error('Header "Product" & "Product Code" tidak ditemukan.');
    const H = R[h].map(normHdr);
    const cProd = H.indexOf('product');
    const cProdCode = H.indexOf('product code');
    const cProdCat = H.indexOf('category');
    const cUnit = H.indexOf('unit');
    const cMenu = H.indexOf('menu');
    const cMenuPkg = H.indexOf('menu package');
    const cCat = H.indexOf('menu category');
    const cMenuQty = H.indexOf('menu qty');
    const cQty = H.indexOf('qty');
    if (cProd < 0 || cMenu < 0 || cCat < 0 || cMenuQty < 0 || cQty < 0) {
      throw new Error('Kolom Product / Menu / Menu Category / Menu Qty / Qty tidak lengkap.');
    }

    const acc: Record<string, Record<string, { q: number; m: number }>> = {};
    const allAcc: Record<string, Record<string, { q: number; m: number }>> = {};
    const allProductMeta: Record<string, PoProductMeta> = {};
    const knownPkgSet = new Set<string>();
    let matchedRows = 0;
    let totalRows = 0;
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      if (!r) continue;
      const p = cleanCellStr(r[cProd]);
      const menuName = cleanCellStr(r[cMenu]);
      if (!p || !menuName || isSummaryLabel(p) || isSummaryLabel(menuName)) continue;
      if (cMenuPkg >= 0) {
        const pkgName = cleanCellStr(r[cMenuPkg]);
        if (pkgName && pkgName !== '-') {
          knownPkgSet.add(pkgName);
        }
      }
      const k = `${menuName}|${cleanCellStr(r[cCat])}`;
      const rawQty = parsePosNumber(r[cQty], false);
      const menuQty = parsePosNumber(r[cMenuQty], false);
      if (menuQty <= 0) continue;

      if (!allProductMeta[p]) {
        allProductMeta[p] = {
          name: p,
          category: cProdCat >= 0 ? cleanCellStr(r[cProdCat]) || 'Lainnya' : 'Lainnya',
          unit: cUnit >= 0 ? cleanCellStr(r[cUnit]) || 'Unit' : 'Unit',
          code: cProdCode >= 0 ? cleanCellStr(r[cProdCode]) : '',
        };
      }
      if (!allAcc[k]) allAcc[k] = {};
      if (!allAcc[k][p]) allAcc[k][p] = { q: 0, m: 0 };
      allAcc[k][p].q += rawQty;
      allAcc[k][p].m += menuQty;
      totalRows++;

      const canonical = canonicalizeTrackedProduct(p);
      if (!canonical) continue;
      if (!acc[k]) acc[k] = {};
      if (!acc[k][canonical]) acc[k][canonical] = { q: 0, m: 0 };
      const unitMult = cUnit >= 0 ? normalizeUnitToKgMultiplier(r[cUnit], canonical) : 1;
      acc[k][canonical].q += rawQty * unitMult;
      acc[k][canonical].m += menuQty;
      matchedRows++;
    }

    const recipe: PoRecipeData = {};
    for (const k of Object.keys(acc)) {
      recipe[k] = {};
      for (const p of Object.keys(acc[k])) {
        if (acc[k][p].m > 0) {
          recipe[k][p] = acc[k][p].q / acc[k][p].m;
        }
      }
    }

    const allRecipe: PoRecipeData = {};
    for (const k of Object.keys(allAcc)) {
      allRecipe[k] = {};
      for (const p of Object.keys(allAcc[k])) {
        if (allAcc[k][p].m > 0) {
          allRecipe[k][p] = Number((allAcc[k][p].q / allAcc[k][p].m).toFixed(6));
        }
      }
    }

    onProgress?.(100, 'Selesai');
    return {
      kind: 'menu_material',
      fileName,
      recipe,
      allRecipe,
      allProductMeta,
      knownPackages: Array.from(knownPkgSet),
      rowCount: totalRows || matchedRows,
      summary: `Resep per menu (${Object.keys(allAcc).length} menu, ${Object.keys(allProductMeta).length} bahan)`,
    };
  }

  // kind === 'material_usage'
  const h = findHeader('Branch', 'Product');
  if (h < 0) throw new Error('Header "Branch" & "Product" tidak ditemukan.');
  const H = R[h].map(normHdr);
  const cProd = H.indexOf('product');
  const cUnit = H.indexOf('unit');
  const cQty = H.indexOf('qty');
  if (cProd < 0 || cQty < 0) {
    throw new Error('Kolom "Product" atau "Qty" tidak ditemukan.');
  }

  const q: Record<string, number> = {};
  let matchedRows = 0;
  for (let i = h + 1; i < R.length; i++) {
    const r = R[i];
    if (!r) continue;
    const p = cleanCellStr(r[cProd]);
    if (!p || isSummaryLabel(p)) continue;
    const canonical = canonicalizeTrackedProduct(p);
    if (canonical) {
      const unitMult = cUnit >= 0 ? normalizeUnitToKgMultiplier(r[cUnit], canonical) : 1;
      q[canonical] = (q[canonical] || 0) + parsePosNumber(r[cQty], false) * unitMult;
      matchedRows++;
    }
  }

  const periodRow = R.find((r) => r && normHdr(r[0]) === 'period');
  const periodText = cleanCellStr(periodRow?.[1]);
  let fromIso = '';
  let toIso = '';
  const dmyRange = periodText.match(
    /(\d{1,2})[-/](\d{1,2})[-/](\d{4})\s*[-–—]\s*(\d{1,2})[-/](\d{1,2})[-/](\d{4})/
  );
  const isoRange = periodText.match(
    /(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*[-–—]\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/
  );
  if (dmyRange) {
    fromIso = `${dmyRange[3]}-${dmyRange[2].padStart(2, '0')}-${dmyRange[1].padStart(2, '0')}`;
    toIso = `${dmyRange[6]}-${dmyRange[5].padStart(2, '0')}-${dmyRange[4].padStart(2, '0')}`;
  } else if (isoRange) {
    fromIso = `${isoRange[1]}-${isoRange[2].padStart(2, '0')}-${isoRange[3].padStart(2, '0')}`;
    toIso = `${isoRange[4]}-${isoRange[5].padStart(2, '0')}-${isoRange[6].padStart(2, '0')}`;
  }
  if (!fromIso || !toIso) {
    throw new Error('Baris "Period" (format dd-mm-yyyy - dd-mm-yyyy) tidak ditemukan.');
  }
  const usage: PoMaterialUsageReport = {
    q,
    from: fromIso <= toIso ? fromIso : toIso,
    to: fromIso <= toIso ? toIso : fromIso,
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
    // Merge new recipes into existing dictionary so partial uploads never wipe
    // seasonal menus that didn't sell, while any menu present in the new POS
    // report fully replaces its previous recipe (even if tracked ingredients were removed).
    const nextRecipe: PoRecipeData = { ...(prev.recipe ?? {}) };
    if (result.allRecipe) {
      for (const menuKey of Object.keys(result.allRecipe)) {
        if (result.recipe[menuKey]) {
          nextRecipe[menuKey] = result.recipe[menuKey];
        } else {
          delete nextRecipe[menuKey];
        }
      }
    } else {
      Object.assign(nextRecipe, result.recipe);
    }

    next = {
      ...prev,
      recipe: nextRecipe,
      allRecipe: result.allRecipe
        ? {
            ...(prev.allRecipe ?? {}),
            ...result.allRecipe,
          }
        : prev.allRecipe ?? null,
      allProductMeta: result.allProductMeta
        ? {
            ...(prev.allProductMeta ?? {}),
            ...result.allProductMeta,
          }
        : prev.allProductMeta ?? null,
      knownPackages:
        result.knownPackages && result.knownPackages.length > 0
          ? Array.from(
              new Set([
                ...(prev.knownPackages ?? []),
                ...result.knownPackages,
              ])
            )
          : prev.knownPackages ?? null,
      recipeUpdatedAt: new Date().toISOString(),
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
 * Compute daily product usage, outlier days, day-of-week-matched trend factor,
 * POS recipe anomalies, and Material Usage validation.
 */
export function preparePoAnalytics(
  store: PoStoreData,
  enableTrend: boolean
): PoPreparedAnalytics {
  const usageByDate: Record<string, Record<string, number>> = {};
  const fallbackMatchedSet = new Set<string>();
  const recipeAnomalies: PoRecipeAnomaly[] = [];
  const unmatchedMap: Record<
    string,
    { menuName: string; menuCategory: string; totalSold: number; recent7Sold: number; lastDate: string }
  > = {};

  const allRecipe =
    store.allRecipe && Object.keys(store.allRecipe).length > 0
      ? store.allRecipe
      : null;

  // Build effective tracked recipe: start from store.recipe and backfill any newly tracked
  // products (such as Es Tube & Es Serut) from store.allRecipe + store.allProductMeta so
  // existing saved datasets work immediately without requiring a re-upload.
  let effectiveRecipe: PoRecipeData | null = null;
  if (store.recipe || allRecipe) {
    effectiveRecipe = {};
    if (store.recipe) {
      for (const [k, rec] of Object.entries(store.recipe)) {
        effectiveRecipe[k] = { ...rec };
      }
    }
    if (allRecipe) {
      for (const [k, rawRec] of Object.entries(allRecipe)) {
        for (const [rawProd, nativePerPortion] of Object.entries(rawRec)) {
          const canonical = canonicalizeTrackedProduct(rawProd);
          if (!canonical) continue;
          if (!effectiveRecipe[k]) effectiveRecipe[k] = {};
          if (effectiveRecipe[k][canonical] === undefined) {
            const unit = store.allProductMeta?.[rawProd]?.unit;
            const mult = normalizeUnitToKgMultiplier(unit, canonical);
            effectiveRecipe[k][canonical] = nativePerPortion * mult;
          }
        }
      }
    }
  }

  const trackedRecipeMenuCount = effectiveRecipe
    ? Object.keys(effectiveRecipe).length
    : 0;

  if (effectiveRecipe) {
    const recipe = effectiveRecipe;
    const recipeByMenuName: Record<string, Record<string, number>> = {};
    const allRecipeByMenuName: Record<string, Record<string, number>> = {};
    const variantsByMenu: Record<string, { cat: string; rec: Record<string, number> }[]> = {};

    for (const [k, rec] of Object.entries(recipe)) {
      const sepIdx = k.lastIndexOf('|');
      const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
      const catName = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';
      if (!variantsByMenu[menuName]) variantsByMenu[menuName] = [];
      variantsByMenu[menuName].push({ cat: catName, rec });
      // Prefer dine-in (non-TA) recipe as base menu fallback
      if (!recipeByMenuName[menuName] || !catName.endsWith(' TA')) {
        recipeByMenuName[menuName] = rec;
      }
    }

    if (allRecipe) {
      for (const [k, rec] of Object.entries(allRecipe)) {
        const sepIdx = k.lastIndexOf('|');
        const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
        const catName = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';
        if (!allRecipeByMenuName[menuName] || !catName.endsWith(' TA')) {
          allRecipeByMenuName[menuName] = rec;
        }
      }
    }

    const knownPkgLowerSet = new Set<string>(
      (store.knownPackages ?? []).map((p) => p.trim().toLowerCase())
    );

    const lookupInDict = (
      dict: Record<string, Record<string, number>>,
      byMenu: Record<string, Record<string, number>>,
      k: string,
      trackFallback: boolean
    ): Record<string, number> | null => {
      if (dict[k]) return dict[k];
      const sepIdx = k.lastIndexOf('|');
      const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
      const catName = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';
      // Fallback 1: toggle TA suffix (Dine-in <-> Take-Away)
      const altCat = catName.endsWith(' TA')
        ? catName.slice(0, -3)
        : `${catName} TA`;
      if (dict[`${menuName}|${altCat}`]) {
        if (trackFallback) fallbackMatchedSet.add(k);
        return dict[`${menuName}|${altCat}`];
      }
      // Fallback 2: strip promo prefixes like "(Menu Murah) " or "[FREE]"
      const cleaned = menuName
        .replace(/^\(Menu Murah\)\s*/i, '')
        .replace(/^\[FREE\]\s*/i, '')
        .trim();
      if (cleaned && cleaned !== menuName) {
        if (byMenu[cleaned]) {
          if (trackFallback) fallbackMatchedSet.add(k);
          return byMenu[cleaned];
        }
        if (byMenu[`Mie ${cleaned}`]) {
          if (trackFallback) fallbackMatchedSet.add(k);
          return byMenu[`Mie ${cleaned}`];
        }
      }
      return null;
    };

    const allRecapDatesSorted = Object.keys(store.recap).sort();
    const recent7Set = new Set(allRecapDatesSorted.slice(-7));

    const totalSoldByKey: Record<string, number> = {};
    for (const d of allRecapDatesSorted) {
      const u: Record<string, number> = {};
      const daySales = store.recap[d];
      const isRecent7 = recent7Set.has(d);
      for (const k of Object.keys(daySales)) {
        const qty = daySales[k] || 0;
        if (qty <= 0) continue;
        totalSoldByKey[k] = (totalSoldByKey[k] || 0) + qty;
        const r = lookupInDict(recipe, recipeByMenuName, k, true);
        if (r) {
          for (const p of Object.keys(r)) {
            u[p] = (u[p] || 0) + qty * r[p];
          }
        } else if (allRecipe) {
          // Check whether this menu is completely missing from the full POS recipe dictionary
          const anyRec = lookupInDict(allRecipe, allRecipeByMenuName, k, false);
          if (!anyRec) {
            const sepIdx = k.lastIndexOf('|');
            const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
            const menuCategory = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';
            const isKnownPkg = knownPkgLowerSet.has(menuName.trim().toLowerCase());
            if (!isKnownPkg) {
              if (!unmatchedMap[k]) {
                unmatchedMap[k] = {
                  menuName,
                  menuCategory,
                  totalSold: 0,
                  recent7Sold: 0,
                  lastDate: d,
                };
              }
              unmatchedMap[k].totalSold += qty;
              if (isRecent7) unmatchedMap[k].recent7Sold += qty;
              if (d > unmatchedMap[k].lastDate) unmatchedMap[k].lastDate = d;
            }
          }
        }
      }
      usageByDate[d] = u;
    }

    // Detect POS recipe anomalies (same menu with >= 2x ingredient ratio between Dine-in and TA)
    for (const [menuName, variants] of Object.entries(variantsByMenu)) {
      if (variants.length < 2) continue;
      for (const p of TRACKED_PRODUCTS) {
        const withProd = variants
          .filter((v) => (v.rec[p] || 0) > 0)
          .sort((a, b) => (a.rec[p] || 0) - (b.rec[p] || 0));
        if (withProd.length < 2) continue;
        const low = withProd[0];
        const high = withProd[withProd.length - 1];
        const lowVal = low.rec[p] || 0;
        const highVal = high.rec[p] || 0;
        if (lowVal > 0 && highVal / lowVal >= 2) {
          const soldHigh = totalSoldByKey[`${menuName}|${high.cat}`] || 0;
          recipeAnomalies.push({
            menu: menuName,
            product: p,
            highCategory: high.cat,
            highKgPerPortion: highVal,
            lowCategory: low.cat,
            lowKgPerPortion: lowVal,
            ratioMultiple: highVal / lowVal,
            estimatedExcessKg: soldHigh * (highVal - lowVal),
          });
        }
      }
    }
    recipeAnomalies.sort((a, b) => b.estimatedExcessKg - a.estimatedExcessKg);
  }

  const unmatchedMenus: PoUnmatchedMenu[] = Object.entries(unmatchedMap)
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => b.recent7Sold - a.recent7Sold || b.totalSold - a.totalSold);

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
    const recent7Dates = dn.slice(-7);
    const prev21Dates = dn.slice(-28, -7);
    // Compare each day in recent7 against the mean of the SAME weekday in prev21
    // to avoid weekday/weekend composition bias when outliers are excluded.
    const prevByDow: Record<number, number[]> = {};
    for (const d of prev21Dates) {
      const dow = getDayOfWeekUtc(d);
      if (!prevByDow[dow]) prevByDow[dow] = [];
      prevByDow[dow].push(D[d]);
    }
    let sumRecent = 0;
    let sumBaseline = 0;
    for (const d of recent7Dates) {
      const dow = getDayOfWeekUtc(d);
      const baseVals = prevByDow[dow];
      if (baseVals && baseVals.length > 0) {
        sumRecent += D[d];
        sumBaseline += avg(baseVals);
      }
    }
    if (sumBaseline > 0) {
      trendFactor = Math.min(1.1, Math.max(0.9, sumRecent / sumBaseline));
    } else {
      const recent7 = avg(recent7Dates.map((d) => D[d]));
      const prev21 = avg(prev21Dates.map((d) => D[d]));
      if (prev21 > 0) {
        trendFactor = Math.min(1.1, Math.max(0.9, recent7 / prev21));
      }
    }
  }

  const warnings: string[] = [];
  if (!store.recipe) {
    warnings.push('Upload Sales Menu Material Usage Report agar resep terbaca.');
  }
  if (!Object.keys(store.recap).length) {
    warnings.push('Upload Sales Menu Recapitulation By Time Report agar pemakaian harian terhitung.');
  }

  let validation: PoValidationResult = {
    status: 'idle',
    message: '',
    mismatches: [],
  };

  if (store.usage && store.recipe) {
    const storedRecapDates = Object.keys(usageByDate).sort();
    const earliestRecap = storedRecapDates[0] ?? '';

    if (
      earliestRecap &&
      store.usage.from &&
      store.usage.from < earliestRecap
    ) {
      // Usage comparison report predates the rolling 70-day window — do not raise a false mismatch alarm
      validation = {
        status: 'expired',
        message: `File pembanding Sales Material Usage Report (${store.usage.from} s/d ${store.usage.to}) sudah melewati batas simpan 70 hari terakhir. Unggah file Sales Material Usage Report periode terbaru bila ingin mengecek akurasi resep.`,
        mismatches: [],
      };
    } else {
      // Check whether Recap covers every date in Material Usage period
      const missingUsageDates: string[] = [];
      if (store.usage.from && store.usage.to && store.usage.from <= store.usage.to) {
        const totalSpanDays = diffDaysIso(store.usage.from, store.usage.to) + 1;
        if (totalSpanDays <= 90) {
          for (let d = store.usage.from; d <= store.usage.to; d = addDaysIso(d, 1)) {
            if (!usageByDate[d]) missingUsageDates.push(d);
          }
        }
      }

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
        const missingNote =
          missingUsageDates.length > 0
            ? ` (${missingUsageDates.length} tanggal di periode Sales Material Usage Report ${store.usage.from} s/d ${store.usage.to} belum ada di Sales Menu Recapitulation By Time Report.)`
            : ' Periksa rentang jam, tanggal file, atau lengkapi file Sales Menu Material Usage Report.';
        validation = {
          status: 'mismatch',
          message: `Cek akurasi: ada selisih dengan laporan pemakaian (${detail}).${missingNote}`,
          mismatches,
          missingUsageDates,
        };
      } else {
        validation = {
          status: 'ok',
          message:
            'Cek akurasi: hitungan resep × penjualan cocok 100% dengan laporan pemakaian bahan.',
          mismatches: [],
          missingUsageDates,
        };
      }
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
    recipeAnomalies,
    fallbackMatchedMenus: Array.from(fallbackMatchedSet).sort(),
    unmatchedMenus,
    trackedRecipeMenuCount,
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
 * If no same-weekday history exists (e.g. <7 days uploaded), falls back to recent
 * non-outlier days (preferring weekday vs weekend group) so PO never collapses to 0.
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
  usedFallbackSamples: boolean;
  samples: { date: string; dayName: string; usageKg: number; weight: number; isLatest: boolean }[];
} {
  const targetDow = getDayOfWeekUtc(dateIso);
  const wLatest = clampLatestWeekWeight(latestWeekWeight);

  let matchingDates = Object.keys(usageByDate)
    .filter(
      (d) =>
        d < dateIso &&
        getDayOfWeekUtc(d) === targetDow &&
        !outliers.has(d)
    )
    .sort()
    .slice(-4);

  let usedFallbackSamples = false;
  if (matchingDates.length === 0) {
    const priorNonOutliers = Object.keys(usageByDate)
      .filter((d) => d < dateIso && !outliers.has(d))
      .sort();
    const isTargetWeekend = targetDow === 0 || targetDow === 6;
    const sameGroup = priorNonOutliers.filter((d) => {
      const dow = getDayOfWeekUtc(d);
      return (dow === 0 || dow === 6) === isTargetWeekend;
    });
    if (sameGroup.length > 0) {
      matchingDates = sameGroup.slice(-7);
      usedFallbackSamples = true;
    } else if (priorNonOutliers.length > 0) {
      matchingDates = priorNonOutliers.slice(-7);
      usedFallbackSamples = true;
    }
  }

  let weightedSum = 0;
  let totalWeight = 0;
  const samplesAsc = matchingDates.map((d, idx) => {
    const isLatest = idx === matchingDates.length - 1;
    // Use uniform weight 1 when falling back across different weekdays
    const weight = !usedFallbackSamples && isLatest ? wLatest : 1;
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
    usedFallbackSamples,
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

  const allRecap = Object.keys(store.recap).sort();
  const allDaily = Object.keys(store.daily).sort();
  const allUnion = [...new Set([...allRecap, ...allDaily])].sort();
  const latestStoredDate = allUnion.length > 0 ? allUnion[allUnion.length - 1] : '';

  const explicitRecap = lastWeeklyUpload
    ? [...new Set(lastWeeklyUpload.recapDates)].filter((d) => store.recap[d] !== undefined).sort()
    : [];
  const explicitDaily = lastWeeklyUpload
    ? [...new Set(lastWeeklyUpload.dailyDates)].filter((d) => store.daily[d] !== undefined).sort()
    : [];
  const explicitUnion = [...new Set([...explicitRecap, ...explicitDaily])].sort();
  const explicitLatestDate = explicitUnion.length > 0 ? explicitUnion[explicitUnion.length - 1] : '';

  const useExplicitUpload = Boolean(
    explicitUnion.length > 0 &&
      (!latestStoredDate || explicitLatestDate >= latestStoredDate)
  );

  if (useExplicitUpload) {
    source = 'weekly_upload';
    recapDates = explicitRecap;
    dailyDates = explicitDaily;
  } else if (allUnion.length > 0) {
    source = 'inferred';
    const lastStored = allUnion[allUnion.length - 1];
    // Find the Monday..Sunday week containing lastStored
    const dow = getDayOfWeekUtc(lastStored);
    const offsetToMonday = dow === 0 ? 6 : dow - 1;
    const mondayOfLast = addDaysIso(lastStored, -offsetToMonday);
    const sundayOfLast = addDaysIso(mondayOfLast, 6);
    recapDates = allRecap.filter((d) => d >= mondayOfLast && d <= sundayOfLast);
    dailyDates = allDaily.filter((d) => d >= mondayOfLast && d <= sundayOfLast);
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
  const shrinkageByItem: Record<string, number> = {};
  for (const def of defs) {
    shrinkageByItem[def.name] = def.shrinkagePct ?? 0;
  }
  const targetDow = settings.targetDate
    ? getDayOfWeekUtc(settings.targetDate)
    : -1;
  const targetDayName = targetDow >= 0 ? DAYS_ID[targetDow] : '';

  const totalsByItem: Record<string, number> = {};
  const posTotalsByItem: Record<string, number> = {};
  for (const name of itemNames) {
    totalsByItem[name] = 0;
    posTotalsByItem[name] = 0;
  }

  let totalNetSales = 0;
  let salesDaysCount = 0;

  const rows: PoWeeklySummaryRow[] = weekDates.map((d) => {
    const dow = getDayOfWeekUtc(d);
    const dayUsage = analytics.usageByDate[d] ?? {};
    const usageByItem: Record<string, number> = {};
    const posUsageByItem: Record<string, number> = {};
    for (const def of defs) {
      const posKg = (dayUsage[def.sourceKey] || 0) * def.factor;
      const shrinkMult = 1 + (def.shrinkagePct ?? 0) / 100;
      const actualKg = posKg * shrinkMult;
      posUsageByItem[def.name] = posKg;
      usageByItem[def.name] = actualKg;
      posTotalsByItem[def.name] += posKg;
      totalsByItem[def.name] += actualKg;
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
      posUsageByItem,
    };
  });

  const avgPerDayByItem: Record<string, number> = {};
  const posAvgPerDayByItem: Record<string, number> = {};
  for (const name of itemNames) {
    avgPerDayByItem[name] = rows.length ? totalsByItem[name] / rows.length : 0;
    posAvgPerDayByItem[name] = rows.length
      ? posTotalsByItem[name] / rows.length
      : 0;
  }

  const sameWeekdayRow =
    rows.find((r) => r.isSameWeekdayAsTarget) ?? null;

  return {
    rows,
    itemNames,
    shrinkageByItem,
    totalsByItem,
    posTotalsByItem,
    avgPerDayByItem,
    posAvgPerDayByItem,
    totalNetSales,
    avgNetSales: salesDaysCount > 0 ? totalNetSales / salesDaysCount : 0,
    sameWeekdayRow,
    targetDayName,
  };
}

/**
 * Run full PO calculation for all 14 items (including Es Tube & Es Serut with optional
 * melting/shrinkage adjustment and 18 kg pack rounding).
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

  const midDates = getMidDatesBetween(stockDate, targetDate);
  const usePerDateIncoming = midDates.length >= 1 && midDates.length <= 3;

  const last7Dates = allUsageDates.slice(-7);
  const lastDate = allUsageDates[allUsageDates.length - 1];
  const stockShortLabel = formatCompactDayDateId(stockDate);
  const targetShortLabel = formatCompactDayDateId(targetDate);
  const midRangeLabel =
    midDates.length === 1
      ? formatCompactDayDateId(midDates[0])
      : midDates.length > 1
      ? `${formatCompactDayDateId(midDates[0])} – ${formatCompactDayDateId(
          midDates[midDates.length - 1]
        )}`
      : '';

  const items: PoItemResult[] = defs.map((it) => {
    const shrinkagePct = Math.max(0, it.shrinkagePct ?? 0);
    const shrinkMult = 1 + shrinkagePct / 100;
    const effectiveFactor = it.factor * shrinkMult;

    const stockKg = parseWeightKg(settings.stockInputs[it.name], 'g', it.packSizeKg);
    const incomingByMidDate: Record<string, number> = {};
    let incomingKg = 0;

    if (usePerDateIncoming) {
      for (const d of midDates) {
        const raw = getIncomingInputForMidDate(settings, d, it.name, midDates);
        const kg = parseWeightKg(raw, 'kg', it.packSizeKg);
        incomingByMidDate[d] = kg;
        incomingKg += kg;
      }
    } else {
      incomingKg = parseWeightKg(settings.incomingInputs[it.name], 'kg', it.packSizeKg);
    }

    const totalAvailableTodayKg = stockKg + incomingKg;
    const minPoKg = 0;

    const posUsageOn = (d: string): number =>
      (analytics.usageByDate[d]?.[it.sourceKey] || 0) * it.factor;

    const actualUsageOn = (d: string): number =>
      posUsageOn(d) * shrinkMult;

    const F = (d: string): number =>
      forecastTrackedProductKg(
        analytics.usageByDate,
        analytics.outliers,
        analytics.trendFactor,
        manualAdjPct,
        it.sourceKey,
        d,
        latestWeekWeight
      ) * effectiveFactor;

    const targetDetailed = forecastTrackedProductDetailed(
      analytics.usageByDate,
      analytics.outliers,
      analytics.trendFactor,
      manualAdjPct,
      it.sourceKey,
      targetDate,
      latestWeekWeight
    );

    let usedBetweenKg = 0;
    let actualMidDateCount = 0;
    let forecastMidDateCount = 0;
    const stockoutDates: string[] = [];
    let initialRemainingKg = totalAvailableTodayKg;

    if (usePerDateIncoming) {
      // Physically accurate day-by-day simulation: closing stock cannot go below 0
      let runningStock = stockKg;
      for (const d of midDates) {
        const incOnDay = incomingByMidDate[d] || 0;
        const hasActual = Boolean(analytics.usageByDate[d]);
        const usedOnDay = hasActual ? actualUsageOn(d) : F(d);
        if (hasActual) actualMidDateCount++;
        else forecastMidDateCount++;
        usedBetweenKg += usedOnDay;
        runningStock = runningStock + incOnDay - usedOnDay;
        if (runningStock < -1e-9) {
          stockoutDates.push(d);
          runningStock = 0;
        }
      }
      initialRemainingKg = Math.max(0, runningStock);
    } else if (midDates.length > 0) {
      for (const d of midDates) {
        if (analytics.usageByDate[d]) {
          usedBetweenKg += actualUsageOn(d);
          actualMidDateCount++;
        } else {
          usedBetweenKg += F(d);
          forecastMidDateCount++;
        }
      }
      const rawRem = totalAvailableTodayKg - usedBetweenKg;
      if (rawRem < -1e-9) {
        stockoutDates.push(midDates[midDates.length - 1]);
      }
      initialRemainingKg = Math.max(0, rawRem);
    }

    const posRawForecastTargetKg = targetDetailed.forecastKg * it.factor;
    const rawForecastTargetKg = posRawForecastTargetKg * shrinkMult;
    const weightedBaseAvgKg = targetDetailed.weightedBaseAvgKg * effectiveFactor;
    const targetNeedKg = rawForecastTargetKg * bufferMult;
    const gapKg = targetNeedKg - initialRemainingKg;

    let poKg = 0;
    let poPacks = 0;
    let roundedToPack = false;

    if (gapKg > 1e-9) {
      if (it.packSizeKg && it.packSizeKg > 0 && settings.roundIceToPack) {
        poPacks = Math.ceil((gapKg - 1e-9) / it.packSizeKg);
        poKg = poPacks * it.packSizeKg;
        roundedToPack = true;
      } else {
        poKg = Math.ceil(gapKg - 1e-9);
        if (it.packSizeKg && it.packSizeKg > 0) {
          poPacks = Number((poKg / it.packSizeKg).toFixed(2));
        }
      }
    }
    const usedMinPoOverride = false;

    const midUsageType =
      actualMidDateCount > 0 && forecastMidDateCount === 0
        ? 'terpakai aktual'
        : actualMidDateCount > 0
        ? 'terpakai (aktual + estimasi)'
        : 'estimasi terpakai';

    const stockoutNote =
      stockoutDates.length > 0
        ? ` (stok sempat habis di ${stockoutDates
            .map((d) => formatCompactDayDateId(d))
            .join(', ')})`
        : '';

    const shrinkNote =
      shrinkagePct > 0
        ? ` Termasuk susut cair +${shrinkagePct}% (POS ${formatKgSmart(
            posRawForecastTargetKg
          )} kg → lapangan ${formatKgSmart(rawForecastTargetKg)} kg).`
        : '';

    const packRoundNote =
      roundedToPack && poPacks > 0 && it.packSizeKg
        ? ` Dibulatkan ke ${poPacks} pack (${poKg} kg @ ${it.packSizeKg} kg/pack).`
        : '';

    const baseReason =
      midDates.length > 0 && usedBetweenKg > 0
        ? gapKg > 0
          ? `Stok ${stockShortLabel} (${formatKgSmart(stockKg)} kg) + kiriman ${formatKgSmart(incomingKg)} kg − ${midUsageType} ${formatKgSmart(usedBetweenKg)} kg (${midRangeLabel})${stockoutNote} → sisa awal ${targetShortLabel}: ${formatKgSmart(initialRemainingKg)} kg (kurang dari target ${formatKgSmart(targetNeedKg)} kg).`
          : `Stok ${stockShortLabel} (${formatKgSmart(stockKg)} kg) + kiriman ${formatKgSmart(incomingKg)} kg − ${midUsageType} ${formatKgSmart(usedBetweenKg)} kg (${midRangeLabel})${stockoutNote} → sisa awal ${targetShortLabel}: ${formatKgSmart(initialRemainingKg)} kg (cukup di atas target ${formatKgSmart(targetNeedKg)} kg).`
        : gapKg > 0
        ? `Total tersedia ${formatKgSmart(totalAvailableTodayKg)} kg (kurang dari target ${targetShortLabel} ${formatKgSmart(targetNeedKg)} kg).`
        : `Total tersedia ${formatKgSmart(totalAvailableTodayKg)} kg (cukup di atas target ${targetShortLabel} ${formatKgSmart(targetNeedKg)} kg).`;

    const reason = `${baseReason}${shrinkNote}${packRoundNote}`;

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
      usageKg: s.usageKg * effectiveFactor,
      posUsageKg: shrinkagePct > 0 ? s.usageKg * it.factor : undefined,
      weight: s.weight,
      isLatest: s.isLatest,
    }));

    return {
      name: it.name,
      sourceKey: it.sourceKey,
      isDerivedFromSambal: it.isDerivedFromSambal,
      packSizeKg: it.packSizeKg,
      shrinkagePct,
      stockKg,
      incomingKg,
      incomingByMidDate,
      totalAvailableTodayKg,
      usedBetweenKg,
      actualMidDateCount,
      forecastMidDateCount,
      stockoutDates,
      initialRemainingKg,
      targetNeedKg,
      rawForecastTargetKg,
      posRawForecastTargetKg,
      weightedBaseAvgKg,
      gapKg,
      poKg,
      poPacks,
      roundedToPack,
      minPoKg,
      usedMinPoOverride,
      usedFallbackSamples: targetDetailed.usedFallbackSamples,
      enoughUntil,
      reason,
      lastUsageKg: actualUsageOn(lastDate),
      posLastUsageKg: posUsageOn(lastDate),
      avg7UsageKg: avg(last7Dates.map(actualUsageOn)),
      posAvg7UsageKg: avg(last7Dates.map(posUsageOn)),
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
    .map((r) =>
      r.roundedToPack && r.poPacks > 0 && r.packSizeKg
        ? `${r.name} ${r.poPacks} pack (${r.poKg} kg)`
        : `${r.name} ${r.poKg} kg`
    );
  return `PO untuk ${calc.targetDate}\n${lines.join('\n')}`;
}

/**
 * Estimate actual field shrinkage (%) for Es Tube & Es Serut by comparing
 * cumulative Stock Opname net differences (minus = melting/over-scoop loss)
 * against POS recipe consumption across up to the latest 30 overlapping dates.
 */
export function estimateIceShrinkageFromOpname(
  stockData: StockDataset,
  usageByDate: Record<string, Record<string, number>>
): Record<'Es Tube' | 'Es Serut', IceShrinkageEstimate> {
  const iceProducts: ('Es Tube' | 'Es Serut')[] = ['Es Tube', 'Es Serut'];
  const soDatesDesc = Object.keys(stockData).sort().reverse();

  const result = {} as Record<'Es Tube' | 'Es Serut', IceShrinkageEstimate>;

  for (const prod of iceProducts) {
    const matchedDates: string[] = [];
    let totalPosKg = 0;
    let netDiffKg = 0;

    for (const d of soDatesDesc) {
      if (matchedDates.length >= 30) break;
      const posKg = usageByDate[d]?.[prod] ?? 0;
      if (posKg <= 0) continue;

      const rows = stockData[d] ?? [];
      let dayDiffKg = 0;
      let foundInSo = false;
      for (const rawRow of rows) {
        if (canonicalizeTrackedProduct(rawRow[0]) !== prod) continue;
        const converted = convertRowWithMeta(rawRow).row;
        const mult = normalizeUnitToKgMultiplier(converted[1], prod);
        const diffQty = Number(converted[4]) || 0;
        dayDiffKg += diffQty * mult;
        foundInSo = true;
      }

      if (!foundInSo) continue;
      matchedDates.push(d);
      totalPosKg += posKg;
      netDiffKg += dayDiffKg;
    }

    const overlapDays = matchedDates.length;
    const netLossKg = Math.max(0, -netDiffKg);
    const totalActualKg = Math.max(0, totalPosKg + netLossKg);
    const rawPct = totalPosKg > 0 ? (netLossKg / totalPosKg) * 100 : 0;
    const recommendedPct = Math.min(150, Math.max(0, Math.round(rawPct)));

    result[prod] = {
      product: prod,
      overlapDays,
      firstDate: overlapDays > 0 ? matchedDates[overlapDays - 1] : null,
      lastDate: overlapDays > 0 ? matchedDates[0] : null,
      totalPosKg,
      netDiffKg,
      netLossKg,
      totalActualKg,
      avgDailyPosKg: overlapDays > 0 ? totalPosKg / overlapDays : 0,
      avgDailyActualKg: overlapDays > 0 ? totalActualKg / overlapDays : 0,
      recommendedPct,
    };
  }

  return result;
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
    allRecipe: readJson<PoRecipeData | null>(PO_STORAGE_KEYS.allRecipe, null),
    allProductMeta: readJson<Record<string, PoProductMeta> | null>(
      PO_STORAGE_KEYS.allProductMeta,
      null
    ),
    knownPackages: readJson<string[] | null>(
      PO_STORAGE_KEYS.knownPackages,
      null
    ),
    recipeUpdatedAt: readJson<string | null>(
      PO_STORAGE_KEYS.recipeUpdatedAt,
      null
    ),
  };
}

export function savePoStoreToStorage(
  store: PoStoreData
): { ok: boolean; error?: string } {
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
    if (store.allRecipe) {
      localStorage.setItem(
        PO_STORAGE_KEYS.allRecipe,
        JSON.stringify(store.allRecipe)
      );
    } else {
      localStorage.removeItem(PO_STORAGE_KEYS.allRecipe);
    }
    if (store.allProductMeta) {
      localStorage.setItem(
        PO_STORAGE_KEYS.allProductMeta,
        JSON.stringify(store.allProductMeta)
      );
    } else {
      localStorage.removeItem(PO_STORAGE_KEYS.allProductMeta);
    }
    if (store.knownPackages) {
      localStorage.setItem(
        PO_STORAGE_KEYS.knownPackages,
        JSON.stringify(store.knownPackages)
      );
    } else {
      localStorage.removeItem(PO_STORAGE_KEYS.knownPackages);
    }
    if (store.recipeUpdatedAt) {
      localStorage.setItem(
        PO_STORAGE_KEYS.recipeUpdatedAt,
        JSON.stringify(store.recipeUpdatedAt)
      );
    } else {
      localStorage.removeItem(PO_STORAGE_KEYS.recipeUpdatedAt);
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Penyimpanan browser penuh atau diblokir — data POS terbaru tidak dapat disimpan permanen. Hapus sebagian data lama atau kosongkan cache terlebih dahulu.',
    };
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
      incomingByDate: parsed.incomingByDate ?? {},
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
    localStorage.removeItem(PO_STORAGE_KEYS.allRecipe);
    localStorage.removeItem(PO_STORAGE_KEYS.allProductMeta);
    localStorage.removeItem(PO_STORAGE_KEYS.knownPackages);
    localStorage.removeItem(PO_STORAGE_KEYS.recipeUpdatedAt);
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
  'Es Tube': ['es tube', 'ice tube'],
  'Es Serut': ['es serut', 'ice serut'],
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

export function extractStockFromLatestOpname(
  stockData: StockDataset,
  preferredDate?: string
): {
  latestDate: string | null;
  matched: Record<string, string>;
  count: number;
  usedPreferredDate: boolean;
} {
  const dates = Object.keys(stockData).sort();
  if (!dates.length) {
    return { latestDate: null, matched: {}, count: 0, usedPreferredDate: false };
  }
  const hasPreferred = Boolean(preferredDate && stockData[preferredDate]?.length);
  const targetDate = hasPreferred
    ? (preferredDate as string)
    : dates[dates.length - 1];
  const rows = stockData[targetDate] ?? [];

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
  return {
    latestDate: targetDate,
    matched,
    count: Object.keys(matched).length,
    usedPreferredDate: hasPreferred,
  };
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
  matchedByDate: Record<string, Record<string, string>>;
  count: number;
  datesCovered: string[];
} {
  const matchedKg: Record<string, number> = {};
  const matchedKgByDate: Record<string, Record<string, number>> = {};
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
    const safeKg = Math.max(0, kg);
    matchedKg[poName] = (matchedKg[poName] || 0) + safeKg;
    if (!matchedKgByDate[it.dt]) matchedKgByDate[it.dt] = {};
    matchedKgByDate[it.dt][poName] = (matchedKgByDate[it.dt][poName] || 0) + safeKg;
    datesSet.add(it.dt);
  }

  const matched: Record<string, string> = {};
  for (const [k, v] of Object.entries(matchedKg)) {
    matched[k] = Number(v.toFixed(3)).toString();
  }
  const matchedByDate: Record<string, Record<string, string>> = {};
  for (const [dt, byItem] of Object.entries(matchedKgByDate)) {
    matchedByDate[dt] = {};
    for (const [k, v] of Object.entries(byItem)) {
      matchedByDate[dt][k] = Number(v.toFixed(3)).toString();
    }
  }
  return {
    matched,
    matchedByDate,
    count: Object.keys(matched).length,
    datesCovered: Array.from(datesSet).sort(),
  };
}

const PO_EXCLUDED_SET = new Set<string>(
  [
    ...TRACKED_PRODUCTS,
    'Bawang Merah',
    'Sereh',
    'Jeruk Limau',
    'Daun Jeruk',
  ].map((s) => s.toLowerCase())
);

export function isExcludedPoProduct(productName: string): boolean {
  return PO_EXCLUDED_SET.has(String(productName ?? '').trim().toLowerCase());
}

export const OTHER_MATERIAL_GROUP_LABELS: Record<OtherMaterialGroupId, string> = {
  fresh: 'Sayur & Buah',
  packaging: 'Kemasan & Amenities',
  dry: 'Dry Store',
  wip: 'WIP',
  meat_dbl: 'Meat & DBL',
  other: 'Lainnya',
};

export function classifyOtherMaterialGroup(
  name: string,
  category: string
): OtherMaterialGroupId {
  const catLower = String(category ?? '').trim().toLowerCase();
  const nameLower = String(name ?? '').trim().toLowerCase();
  if (
    catLower === 'amenities' ||
    /\b(bungkus|cup|kertas|dolley|sendok|plastik|sedotan|straw|lid|cone|wrapper|box|mika|kresek|kantong|tutup|seal|sumpit|garpu|tissue|tisu|keychain)\b/i.test(
      nameLower
    )
  ) {
    return 'packaging';
  }
  if (catLower === 'wip' || nameLower.startsWith('wip -')) {
    return 'wip';
  }
  if (catLower === 'meat' || catLower === 'dbl' || nameLower.startsWith('dbl -')) {
    return 'meat_dbl';
  }
  if (
    /\b(vegetable|vegetables|fruit|fruits|sayur|buah|produce|fresh)\b/i.test(
      catLower
    ) ||
    /\b(selada|lettuce|kubis|kol|wortel|strawberry|stroberi|ketimun|timun|jeruk nipis|daun bawang|buah apel|apel|bawang merah|bawang putih|sereh|serai|jeruk limau|daun jeruk|cabai|cabe|tomat|sawi|kangkung|lemon|jeruk)\b/i.test(
      nameLower
    )
  ) {
    return 'fresh';
  }
  if (catLower === 'dry store') {
    return 'dry';
  }
  return 'other';
}

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function formatShortDayDateId(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return isoDate || '-';
  const monthIdx = Number(m[2]) - 1;
  const dayNum = Number(m[3]);
  const dayName = DAYS_ID[getDayOfWeekUtc(isoDate)] ?? '';
  const monthLabel = MONTHS_SHORT_ID[monthIdx] ?? m[2];
  return `${dayName}, ${dayNum} ${monthLabel}`;
}

export function formatCompactDayDateId(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return isoDate || '-';
  const monthIdx = Number(m[2]) - 1;
  const dayNum = Number(m[3]);
  const dayShort = (DAYS_ID[getDayOfWeekUtc(isoDate)] ?? '').slice(0, 3);
  const monthLabel = MONTHS_SHORT_ID[monthIdx] ?? m[2];
  return `${dayShort}, ${dayNum} ${monthLabel}`;
}

/**
 * Format an exact POS ratio/quantity without forced rounding (up to 6 significant
 * decimal places, stripping IEEE-754 floating-point noise and trailing zeros).
 * E.g. 0.02 -> "0,02", 0.0025 -> "0,0025", 1 -> "1".
 */
export function formatExactPosQty(qty: number): string {
  if (!Number.isFinite(qty) || Math.abs(qty) < 1e-9) return '0';
  const cleaned = Number(qty.toFixed(6));
  if (Math.abs(cleaned) < 1e-9) return '0';
  return cleaned.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  });
}

/**
 * Format a quantity cleanly in its native POS unit (Pcs, KG, GR, L, Pack, PORSI, etc.)
 */
export function formatNativeUnitQty(qty: number, unit: string): string {
  if (!Number.isFinite(qty) || Math.abs(qty) < 1e-9) return '0';
  const cleaned = Number(qty.toFixed(6));
  const u = String(unit ?? '').trim().toLowerCase();
  const abs = Math.abs(cleaned);
  const isNearInt = Math.abs(cleaned - Math.round(cleaned)) < 0.0005;
  const isDiscrete =
    u === 'pcs' ||
    u === 'btl' ||
    u === 'botol' ||
    u === 'porsi' ||
    u.startsWith('porsi ') ||
    u === 'cup' ||
    u === 'buah' ||
    u === 'biji' ||
    u === 'lembar';

  if (isDiscrete && isNearInt) {
    return Math.round(cleaned).toLocaleString('id-ID');
  }
  if (abs >= 100 && isNearInt) {
    return Math.round(cleaned).toLocaleString('id-ID');
  }
  let maxFrac = 3;
  if (isDiscrete) maxFrac = 2;
  else if (u === 'gr' || u === 'g' || u === 'ml') maxFrac = abs >= 10 ? 1 : 2;
  else if (abs >= 100) maxFrac = 2;
  else if (abs < 0.1) maxFrac = 6;

  return cleaned.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFrac,
  });
}

/**
 * Compute daily usage and averages for ALL POS materials outside the 12 PO Bahan items
 * using the shared Recap By Time + full Menu Material Usage recipe store.
 */
export function prepareOtherMaterialsAnalytics(
  store: PoStoreData,
  rangeDays: 7 | 14 | 'all' = 'all'
): PoOtherMaterialAnalytics {
  const allDates = Object.keys(store.recap).sort();
  const hasRecap = allDates.length > 0;
  const allRecipe = store.allRecipe ?? null;
  const allMeta = store.allProductMeta ?? null;
  const hasAllRecipe = Boolean(
    allRecipe && Object.keys(allRecipe).length > 0
  );

  if (!hasRecap || !hasAllRecipe || !allRecipe) {
    return {
      allDates,
      rangeDates: [],
      latest7Dates: allDates.slice(-7),
      items: [],
      hasRecap,
      hasAllRecipe,
      totalAllProductsCount: allMeta ? Object.keys(allMeta).length : 0,
      excludedPoCount: 0,
    };
  }

  const latest7Dates = allDates.slice(-7);
  const rangeDates =
    rangeDays === 'all' ? allDates : allDates.slice(-rangeDays);
  const rangeDateSet = new Set(rangeDates);
  const latest7Set = new Set(latest7Dates);

  // Build TA-aware fallback index so promo menus match their base menu WITHOUT
  // crossing Dine-In <-> Take-Away boundaries (which would distort packaging counts).
  const baseDineInByMenu: Record<string, Record<string, number>> = {};
  const baseTaByMenu: Record<string, Record<string, number>> = {};
  for (const [k, rec] of Object.entries(allRecipe)) {
    const sepIdx = k.lastIndexOf('|');
    const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
    const catName = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';
    const isTa = /\bTA$/i.test(catName);
    if (isTa) {
      if (!baseTaByMenu[menuName]) baseTaByMenu[menuName] = rec;
    } else {
      if (!baseDineInByMenu[menuName]) baseDineInByMenu[menuName] = rec;
    }
  }

  const lookupAllRecipe = (k: string): Record<string, number> | null => {
    if (allRecipe[k]) return allRecipe[k];
    const sepIdx = k.lastIndexOf('|');
    const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
    const catName = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';
    const isTa = /\bTA$/i.test(catName);
    const samePostureMap = isTa ? baseTaByMenu : baseDineInByMenu;

    const cleaned = menuName
      .replace(/^\(Menu Murah\)\s*/i, '')
      .replace(/^\[FREE\]\s*/i, '')
      .trim();
    if (cleaned && cleaned !== menuName) {
      if (samePostureMap[cleaned]) return samePostureMap[cleaned];
      if (samePostureMap[`Mie ${cleaned}`]) return samePostureMap[`Mie ${cleaned}`];
    }
    return null;
  };

  // Discover all product names present in recipes or metadata
  const productSet = new Set<string>();
  if (allMeta) {
    for (const p of Object.keys(allMeta)) productSet.add(p);
  }
  for (const rec of Object.values(allRecipe)) {
    for (const p of Object.keys(rec)) productSet.add(p);
  }

  const excludedPoCount = 0;
  const nonPoProducts = new Set<string>(productSet);

  // Accumulate per-date usage (for allDates needed by range + latest7) and per-menu contributions (for rangeDates)
  const usageByProdDate: Record<string, Record<string, number>> = {};
  const contribByProd: Record<
    string,
    Record<
      string,
      {
        menuName: string;
        menuCategory: string;
        totalMenuQty: number;
        totalMaterialQty: number;
        qtyPerPortion: number;
      }
    >
  > = {};

  for (const d of allDates) {
    const inRange = rangeDateSet.has(d);
    const inLatest7 = latest7Set.has(d);
    if (!inRange && !inLatest7) continue;

    const daySales = store.recap[d];
    for (const [k, menuQty] of Object.entries(daySales)) {
      if (!menuQty) continue;
      const rec = lookupAllRecipe(k);
      if (!rec) continue;
      const sepIdx = k.lastIndexOf('|');
      const menuName = sepIdx >= 0 ? k.slice(0, sepIdx) : k;
      const menuCategory = sepIdx >= 0 ? k.slice(sepIdx + 1) : '';

      for (const [p, perPortion] of Object.entries(rec)) {
        if (!nonPoProducts.has(p) || !perPortion) continue;
        const used = menuQty * perPortion;
        if (!usageByProdDate[p]) usageByProdDate[p] = {};
        usageByProdDate[p][d] = (usageByProdDate[p][d] || 0) + used;

        if (inRange) {
          if (!contribByProd[p]) contribByProd[p] = {};
          if (!contribByProd[p][k]) {
            contribByProd[p][k] = {
              menuName,
              menuCategory,
              totalMenuQty: 0,
              totalMaterialQty: 0,
              qtyPerPortion: perPortion,
            };
          }
          contribByProd[p][k].totalMenuQty += menuQty;
          contribByProd[p][k].totalMaterialQty += used;
        }
      }
    }
  }

  const lastDate = allDates[allDates.length - 1];
  const items: PoOtherMaterialSummary[] = [];

  for (const p of nonPoProducts) {
    const meta = allMeta?.[p];
    const category = meta?.category || 'Lainnya';
    const unit = meta?.unit || 'Unit';
    const code = meta?.code || '';
    const byDate = usageByProdDate[p] ?? {};

    let totalQty = 0;
    let maxDay: { date: string; qty: number } | null = null;
    let minDay: { date: string; qty: number } | null = null;
    const dailyEntries: PoOtherMaterialDailyEntry[] = [];

    for (const d of rangeDates) {
      const q = byDate[d] || 0;
      totalQty += q;
      dailyEntries.push({
        date: d,
        dayName: DAYS_ID[getDayOfWeekUtc(d)],
        qty: q,
      });
      if (!maxDay || q > maxDay.qty) maxDay = { date: d, qty: q };
      if (!minDay || q < minDay.qty) minDay = { date: d, qty: q };
    }

    let sum7 = 0;
    for (const d of latest7Dates) {
      sum7 += byDate[d] || 0;
    }

    // Only include products that had usage in the uploaded period or latest 7 days
    if (totalQty <= 0 && sum7 <= 0) continue;

    const avgPeriodQty = rangeDates.length > 0 ? totalQty / rangeDates.length : 0;
    const avg7Qty = latest7Dates.length > 0 ? sum7 / latest7Dates.length : 0;
    const lastQty = byDate[lastDate] || 0;

    const contribs = Object.entries(contribByProd[p] ?? {})
      .map(([menuKey, c]) => ({
        menuKey,
        menuName: c.menuName,
        menuCategory: c.menuCategory,
        totalMenuQty: c.totalMenuQty,
        totalMaterialQty: c.totalMaterialQty,
        qtyPerPortion: c.qtyPerPortion,
      }))
      .sort((a, b) => b.totalMaterialQty - a.totalMaterialQty);

    items.push({
      name: p,
      category,
      groupId: classifyOtherMaterialGroup(p, category),
      unit,
      code,
      usageByDate: byDate,
      dailyEntries,
      totalQty,
      avgPeriodQty,
      avg7Qty,
      lastDate,
      lastQty,
      maxDay,
      minDay,
      topMenus: contribs,
    });
  }

  return {
    allDates,
    rangeDates,
    latest7Dates,
    items,
    hasRecap,
    hasAllRecipe,
    totalAllProductsCount: productSet.size,
    excludedPoCount,
  };
}
