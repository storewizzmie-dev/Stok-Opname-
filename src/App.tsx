// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Beef,
  Boxes,
  CalendarDays,
  CalendarRange,
  Check,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Coins,
  Crown,
  FileSpreadsheet,
  Home,
  Info,
  Layers,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Moon,
  Package,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  TrendingDown,
  TrendingUp,
  Trophy,
  Truck,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import {
  GsapWordTitle,
  LenisGsapProvider,
  MotionCard,
  MotionCardButton,
  MotionSection,
} from './components/AnimationPrimitives';
import {
  BerandaDetailModal,
  BerandaModalType,
} from './components/BerandaDetailModal';
import { DateRangePicker } from './components/DateRangePicker';
import { HarianV2, BarangV2 } from './components/v2/StockViews';
import { InfoButton, InfoDialog, InfoGuideKey } from './components/InfoGuide';
import { ProfitLossView } from './components/ProfitLossView';
import {
  PendingPnlUploadItem,
  PnlPeriodPickerModal,
} from './components/PnlPeriodPickerModal';
import {
  KeperluanDetailPage,
  KeperluanGroupId,
} from './components/KeperluanDetailPage';
import {
  BerandaKpiDetailPage,
  BerandaKpiPageType,
} from './components/BerandaKpiDetailPage';
import {
  BagianDetailPage,
  BerandaPnlDetailPage,
  BerandaPnlMetricKey,
  PrioritasDetailPage,
} from './components/BerandaSubPages';
import {
  KedatanganItem,
  KedatanganView,
  PengaturanPoImageUploader,
  loadKedatanganData,
  saveKedatanganData,
} from './components/KedatanganView';
import { PoBahanView } from './components/PoBahanView';
import { PemakaianBahanView } from './components/PemakaianBahanView';
import { MobileRightNav } from './components/MobileRightNav';
import { DesktopSidebar } from './components/DesktopSidebar';
import { BerandaDashboardView } from './components/BerandaDashboardView';
import {
  loadPoStoreFromStorage,
  mergeIngestResult,
  parsePoExcelBuffer,
  savePoStoreToStorage,
} from './lib/poEngine';
import heroInventory3d from './assets/images/hero_inventory_3d_1795152375997.jpg';
import {
  PnlDataset,
  PnlMonthReport,
  applyPnlManualPeriod,
  clearPnlAiCache,
  clearPnlPermanentNotes,
  detectExcelReportType,
  formatPercentId,
  formatPnlPeriodRange,
  formatSignedRupiah,
  getPnlPeriodDatesList,
  getPnlPeriodDays,
  parseProfitLossBuffer,
  sanitizePnlDataset,
} from './lib/profitLoss';
import {
  ConvertedStockRow,
  StockDataset,
  ViewScope,
  buildSelisihFormulaBreakdown,
  computeSummary,
  convertRowWithMeta,
  formatCompactContainerDiff,
  formatCompactRupiah,
  formatDateFullId,
  formatDateId,
  formatDateRangeFullLabel,
  formatDateRangeLabel,
  formatMonthId,
  formatOuterContainerDiff,
  formatQty,
  formatQtyMap,
  formatRupiah,
  formatSignedQty,
  getItemPackagingSpec,
  parseExcelBuffer,
  sanitizeDataset,
} from './lib/stockOpname';

const STORAGE_KEY = 'so';
const PNL_STORAGE_KEY = 'so_pnl_v1';
const THEME_KEY = 'so_theme_v3';

type MenuTab =
  | 'beranda'
  | 'harian'
  | 'barang'
  | 'labarugi'
  | 'kedatangan'
  | 'po'
  | 'pemakaian'
  | 'pengaturan';
type DailyFilter = 'all' | 'diff' | 'neg' | 'pos' | 'pas';
type ProductFilter = 'all' | 'neg' | 'pos' | 'pas';
type RankMode = 'neg' | 'pos';

interface StatusMessage {
  text: string;
  isError?: boolean;
}

interface UploadReport {
  addedDates: string[];
  updatedDates: string[];
  unchangedDates: string[];
  monthsAffected: string[];
  totalRows: number;
  diffRows: number;
  pasRows: number;
  uniqueProducts: number;
}

function areStockDateRowsEqual(
  existingRows: StockDataset[string] | undefined,
  incomingRows: StockDataset[string] | undefined
): boolean {
  if (!existingRows || !incomingRows) return false;
  if (existingRows.length !== incomingRows.length) return false;

  const normalizeRowKey = (r: StockDataset[string][number]) =>
    [
      (r[0] ?? '').trim(),
      (r[1] ?? '').trim(),
      Math.round((Number(r[2]) || 0) * 1e6),
      Math.round((Number(r[3]) || 0) * 1e6),
      Math.round((Number(r[4]) || 0) * 1e6),
      Math.round((Number(r[5]) || 0) * 1e4),
      Math.round((Number(r[6]) || 0) * 1e4),
      (r[13] ?? '').trim(),
    ].join('|');

  for (let i = 0; i < existingRows.length; i++) {
    if (normalizeRowKey(existingRows[i]) !== normalizeRowKey(incomingRows[i])) {
      return false;
    }
  }
  return true;
}

interface KeperluanGroupMeta {
  id: 'food' | 'packaging' | 'beverage' | 'operational';
  title: string;
  shortLabel: string;
  indicationNeg: string;
  indicationPos: string;
  barColor: string;
  badgeClass: string;
}

const KEPERLUAN_GROUP_DEFINITIONS: KeperluanGroupMeta[] = [
  {
    id: 'food',
    title: 'Bahan Makanan & Masakan',
    shortLabel: 'Bahan Makanan',
    indicationNeg: 'Potensi waste / takaran porsi berlebih',
    indicationPos: 'Potensi porsi kurang / belum terpotong di sistem',
    barColor: '#2563EB',
    badgeClass:
      'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
  },
  {
    id: 'packaging',
    title: 'Kemasan & Plastik (Packaging)',
    shortLabel: 'Kemasan & Plastik',
    indicationNeg: 'Potensi salah input / tercecer / hilang',
    indicationPos: 'Potensi salah hitung pack/pcs atau take-away belum tercatat',
    barColor: '#0284C7',
    badgeClass:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  },
  {
    id: 'beverage',
    title: 'Bahan Minuman & Bar',
    shortLabel: 'Bahan Minuman',
    indicationNeg: 'Potensi takaran resep berlebih / tumpah di bar',
    indicationPos: 'Potensi takaran minuman kurang / selisih konversi botol-ml',
    barColor: '#0891B2',
    badgeClass:
      'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
  },
  {
    id: 'operational',
    title: 'Perlengkapan & Operasional',
    shortLabel: 'Operasional',
    indicationNeg: 'Pemakaian kebersihan harian / selisih pencatatan',
    indicationPos: 'Stok gudang operasional belum diinput pemakaian',
    barColor: '#475569',
    badgeClass:
      'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30',
  },
];

function classifyItemKeperluanGroup(
  name: string,
  category: string,
  subcategory: string
): KeperluanGroupMeta['id'] {
  const combined = `${name} ${category} ${subcategory}`.toLowerCase();
  if (
    /\b(packaging|kemasan|cup|lid|straw|sedotan|paper|papper|bowl|lunch\s*box|box|plastik|kresek|tas|spunbond|sumpit|sendok|spoons|garpu|tutup|seal|wrap|mika|kantong|chopstick|sticker|kertas)\b/i.test(
      combined
    )
  ) {
    return 'packaging';
  }
  if (
    /\b(tissue|tisu|sabun|cleaner|soap|sanitizer|nobla|suma|portex|gas|lpg|topi|undangan|balon|birthday|chemical|atk|operasional|kebersihan|general)\b/i.test(
      combined
    )
  ) {
    return 'operational';
  }
  if (
    /\b(beverage|drink|minuman|bar|milk|susu|sirup|syrup|powder|tea|teh|coffee|kopi|sunquick|frappe|matcha|taro|redvelvet|skm|gelato|whipping|air\s*mineral|yakult|jelly|boba|toping\s*(caramel|coklat)|leci|rozen|hazelnut|vanila)\b/i.test(
      combined
    )
  ) {
    return 'beverage';
  }
  return 'food';
}

export default function App() {
  const [data, setData] = useState<StockDataset>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return sanitizeDataset(JSON.parse(raw));
    } catch {
      // Ignore corrupted localStorage
    }
    return {};
  });

  const [pnlData, setPnlData] = useState<PnlDataset>(() => {
    try {
      const raw = localStorage.getItem(PNL_STORAGE_KEY);
      if (raw) return sanitizePnlDataset(JSON.parse(raw));
    } catch {
      // Ignore corrupted localStorage
    }
    return {};
  });

  const [kedatanganItems, setKedatanganItems] = useState<KedatanganItem[]>(() =>
    loadKedatanganData()
  );

  const handleUpdateKedatanganItems = (
    nextOrUpdater:
      | KedatanganItem[]
      | ((prev: KedatanganItem[]) => KedatanganItem[])
  ) => {
    setKedatanganItems((prev) => {
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(prev)
          : nextOrUpdater;
      saveKedatanganData(next);
      return next;
    });
  };

  const [activeTab, setActiveTab] = useState<MenuTab>(() =>
    Object.keys(data).length > 0
      ? 'beranda'
      : Object.keys(pnlData).length > 0
      ? 'labarugi'
      : 'pengaturan'
  );
  const [navResetTick, setNavResetTick] = useState(0);
  const [poSyncTick, setPoSyncTick] = useState(0);
  const [viewScope, setViewScope] = useState<ViewScope>('range');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedPnlMonth, setSelectedPnlMonth] = useState<string>('');
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  } | null>(null);
  const [isRangePickerOpen, setIsRangePickerOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dailyFilter, setDailyFilter] = useState<DailyFilter>('all');
  const [dailySearch, setDailySearch] = useState<string>('');
  const [purposeFilter, setPurposeFilter] = useState<string>('ALL');
  const [productFilter, setProductFilter] = useState<ProductFilter>('all');
  const [productCategoryFilter, setProductCategoryFilter] =
    useState<string>('ALL');
  const [rankMode, setRankMode] = useState<RankMode>('neg');
  const [purposeRankMode, setPurposeRankMode] = useState<RankMode>('neg');
  const [activeKeperluanPageId, setActiveKeperluanPageId] =
    useState<KeperluanGroupId | null>(null);
  const [activeBerandaKpiPage, setActiveBerandaKpiPage] =
    useState<BerandaKpiPageType | null>(null);
  const [activeBagianPageCategory, setActiveBagianPageCategory] =
    useState<string | null>(null);
  const [bagianPageMode, setBagianPageMode] = useState<'neg' | 'pos' | 'all'>(
    'neg'
  );
  const [activePrioritasPageProduct, setActivePrioritasPageProduct] =
    useState<string | null>(null);
  const [activeBerandaPnlMetric, setActiveBerandaPnlMetric] =
    useState<BerandaPnlMetricKey | null>(null);

  const resetBerandaSubPages = () => {
    setActiveKeperluanPageId(null);
    setActiveBerandaKpiPage(null);
    setActiveBagianPageCategory(null);
    setActivePrioritasPageProduct(null);
    setActiveBerandaPnlMetric(null);
  };
  const [selectedCombinedMonths, setSelectedCombinedMonths] = useState<
    string[]
  >([]);
  const [combinedChartTab, setCombinedChartTab] = useState<
    'daily_timeline' | 'month_compare'
  >('daily_timeline');
  const [activeCombinedDate, setActiveCombinedDate] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({});
  const [activeBarDate, setActiveBarDate] = useState<string>('');
  const [activeInfoKey, setActiveInfoKey] = useState<InfoGuideKey | null>(null);
  const [berandaModal, setBerandaModal] = useState<BerandaModalType>(null);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [lastUpload, setLastUpload] = useState<UploadReport | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isPnlDragging, setIsPnlDragging] = useState(false);
  const [pendingPnlQueue, setPendingPnlQueue] = useState<
    PendingPnlUploadItem[]
  >([]);
  const [pendingPnlBatchTotal, setPendingPnlBatchTotal] = useState<number>(0);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) !== 'light';
    } catch {
      return false;
    }
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pnlFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  const allDates = useMemo(() => Object.keys(data).sort(), [data]);
  const allMonths = useMemo(
    () => Array.from(new Set(allDates.map((d) => d.slice(0, 7)))),
    [allDates]
  );

  const activeMonth = useMemo(() => {
    if (!allMonths.length) return '';
    return allMonths.includes(selectedMonth)
      ? selectedMonth
      : allMonths[allMonths.length - 1];
  }, [allMonths, selectedMonth]);

  const activeMonthDates = useMemo(
    () => allDates.filter((d) => d.startsWith(activeMonth)),
    [allDates, activeMonth]
  );

  const activeDay = useMemo(() => {
    if (!activeMonthDates.length) return '';
    return activeMonthDates.includes(selectedDay)
      ? selectedDay
      : activeMonthDates[activeMonthDates.length - 1];
  }, [activeMonthDates, selectedDay]);

  const activeDayIndex = useMemo(
    () => activeMonthDates.indexOf(activeDay),
    [activeMonthDates, activeDay]
  );

  const activeRange = useMemo(() => {
    if (!activeMonthDates.length) {
      return { start: '', end: '' };
    }
    const defaultStart = activeMonthDates[0];
    const defaultEnd = activeMonthDates[activeMonthDates.length - 1];
    if (
      dateRange &&
      dateRange.start.startsWith(activeMonth) &&
      dateRange.end.startsWith(activeMonth)
    ) {
      return dateRange.start <= dateRange.end
        ? dateRange
        : { start: dateRange.end, end: dateRange.start };
    }
    return { start: defaultStart, end: defaultEnd };
  }, [activeMonth, activeMonthDates, dateRange]);

  const summary = useMemo(() => {
    if (!activeMonth || !activeMonthDates.length) return null;
    return computeSummary(data, activeMonth, viewScope, activeDay, activeRange);
  }, [data, activeMonth, activeMonthDates.length, viewScope, activeDay, activeRange]);

  const monthCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of allDates) {
      const m = d.slice(0, 7);
      counts[m] = (counts[m] ?? 0) + 1;
    }
    return counts;
  }, [allDates]);

  const persistData = (next: StockDataset) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      setStatus({
        text: 'Gagal menyimpan: penyimpanan browser penuh atau diblokir.',
        isError: true,
      });
    }
  };

  const persistPnlData = (next: PnlDataset) => {
    try {
      localStorage.setItem(PNL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      setStatus({
        text: 'Gagal menyimpan data Laba Rugi: penyimpanan browser penuh atau diblokir.',
        isError: true,
      });
    }
  };

  // Unified Upload Handler: Automatically detects Stock Opname (.xlsx/.xls) & Profit Loss Consolidation (.xlsx/.xls)
  const handleUnifiedFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setStatus({ text: 'Sedang membaca dan mengenali file Excel...' });

    try {
      const addedDates: string[] = [];
      const updatedDates: string[] = [];
      const unchangedDates: string[] = [];
      let totalRows = 0;
      let diffRows = 0;
      let pasRows = 0;
      const productSet = new Set<string>();
      const nextData: StockDataset = { ...data };
      let hasStockFiles = false;
      const parsedPnlItems: PendingPnlUploadItem[] = [];
      const poSummaries: string[] = [];

      const batchParsedStock: StockDataset = {};

      for (const file of list) {
        const buffer = await file.arrayBuffer();
        const reportType = detectExcelReportType(buffer);

        if (reportType === 'po') {
          const parsedPo = parsePoExcelBuffer(buffer, file.name);
          const nextPoStore = mergeIngestResult(loadPoStoreFromStorage(), parsedPo);
          const saved = savePoStoreToStorage(nextPoStore);
          if (!saved.ok && saved.error) {
            throw new Error(saved.error);
          }
          poSummaries.push(parsedPo.summary);
          continue;
        }

        if (reportType === 'pnl') {
          const parsedPnl = parseProfitLossBuffer(buffer, file.name);
          parsedPnlItems.push({
            report: parsedPnl,
            fileName: file.name,
          });
          continue;
        }

        hasStockFiles = true;
        const parsed = parseExcelBuffer(buffer);
        for (const dateKey of Object.keys(parsed)) {
          const incomingRows = parsed[dateKey];
          if (!batchParsedStock[dateKey]) {
            batchParsedStock[dateKey] = [...incomingRows];
          } else {
            const seenKeys = new Set(
              batchParsedStock[dateKey].map((r) =>
                [
                  (r[0] ?? '').trim(),
                  (r[1] ?? '').trim(),
                  Math.round((Number(r[2]) || 0) * 1e6),
                  Math.round((Number(r[3]) || 0) * 1e6),
                  Math.round((Number(r[4]) || 0) * 1e6),
                  Math.round((Number(r[5]) || 0) * 1e4),
                  Math.round((Number(r[6]) || 0) * 1e4),
                  (r[10] ?? '').trim(),
                  (r[11] ?? '').trim(),
                  (r[13] ?? '').trim(),
                ].join('|')
              )
            );
            for (const r of incomingRows) {
              const rowSig = [
                (r[0] ?? '').trim(),
                (r[1] ?? '').trim(),
                Math.round((Number(r[2]) || 0) * 1e6),
                Math.round((Number(r[3]) || 0) * 1e6),
                Math.round((Number(r[4]) || 0) * 1e6),
                Math.round((Number(r[5]) || 0) * 1e4),
                Math.round((Number(r[6]) || 0) * 1e4),
                (r[10] ?? '').trim(),
                (r[11] ?? '').trim(),
                (r[13] ?? '').trim(),
              ].join('|');
              if (!seenKeys.has(rowSig)) {
                seenKeys.add(rowSig);
                batchParsedStock[dateKey].push(r);
              }
            }
          }
        }
      }

      if (hasStockFiles) {
        for (const dateKey of Object.keys(batchParsedStock)) {
          const rowsForDate = batchParsedStock[dateKey];
          if (nextData[dateKey]) {
            if (areStockDateRowsEqual(nextData[dateKey], rowsForDate)) {
              if (
                !unchangedDates.includes(dateKey) &&
                !updatedDates.includes(dateKey) &&
                !addedDates.includes(dateKey)
              ) {
                unchangedDates.push(dateKey);
              }
            } else {
              if (!updatedDates.includes(dateKey)) updatedDates.push(dateKey);
              const unchangedIdx = unchangedDates.indexOf(dateKey);
              if (unchangedIdx >= 0) unchangedDates.splice(unchangedIdx, 1);
            }
          } else {
            if (!addedDates.includes(dateKey)) addedDates.push(dateKey);
          }
          nextData[dateKey] = rowsForDate;
          totalRows += rowsForDate.length;
          for (const r of rowsForDate) {
            productSet.add(r[0]);
            if (Math.abs(r[4]) > 1e-9 || Math.abs(r[6]) > 1e-4) diffRows++;
            else pasRows++;
          }
        }
      }

      if (hasStockFiles) {
        const importedDates = [
          ...addedDates,
          ...updatedDates,
          ...unchangedDates,
        ].sort();

        if (!importedDates.length && !parsedPnlItems.length) {
          throw new Error('Tidak ada baris data yang terbaca dari file Excel.');
        }

        if (importedDates.length > 0) {
          const latestDate = importedDates[importedDates.length - 1];
          const latestMonth = latestDate.slice(0, 7);
          const monthsAffected = Array.from(
            new Set(importedDates.map((d) => d.slice(0, 7)))
          ).sort();

          setData(nextData);
          persistData(nextData);
          setSelectedMonth(latestMonth);
          setSelectedDay(latestDate);
          setDateRange(null);
          setIsRangePickerOpen(false);
          setSelectedProduct('');
          setSearchQuery('');
          setDailySearch('');
          setPurposeFilter('ALL');
          setProductCategoryFilter('ALL');
          setActiveBarDate('');
          setLastUpload({
            addedDates: addedDates.sort(),
            updatedDates: updatedDates.sort(),
            unchangedDates: unchangedDates.sort(),
            monthsAffected,
            totalRows,
            diffRows,
            pasRows,
            uniqueProducts: productSet.size,
          });
        }
      }

      if (parsedPnlItems.length > 0) {
        const nextPnlData: PnlDataset = { ...pnlData };
        const savedLabels: string[] = [];
        let lastSavedId = '';

        for (const item of parsedPnlItems) {
          const s =
            item.report.periodStart <= item.report.periodEnd
              ? item.report.periodStart
              : item.report.periodEnd;
          const e =
            item.report.periodStart <= item.report.periodEnd
              ? item.report.periodEnd
              : item.report.periodStart;
          const monthKey = s.slice(0, 7);

          const existingInMonth = Object.values(nextPnlData).filter(
            (r) => r && r.monthKey === monthKey
          );

          let effectiveStart = s;
          let effectiveEnd = e;
          if (existingInMonth.length > 0 && s === e) {
            const earliestStart = existingInMonth.reduce(
              (min, r) => (r.periodStart < min ? r.periodStart : min),
              s
            );
            const latestEnd = existingInMonth.reduce(
              (max, r) => (r.periodEnd > max ? r.periodEnd : max),
              e
            );
            effectiveStart = earliestStart;
            effectiveEnd = latestEnd;
          }

          const finalizedReport = applyPnlManualPeriod(
            item.report,
            effectiveStart,
            effectiveEnd,
            item.fileName
          );

          for (const [k, v] of Object.entries(nextPnlData)) {
            if (v && v.monthKey === finalizedReport.monthKey) {
              delete nextPnlData[k];
            }
          }
          nextPnlData[finalizedReport.id] = finalizedReport;
          clearPnlAiCache(finalizedReport.monthKey);
          lastSavedId = finalizedReport.id;
          savedLabels.push(
            `${formatPnlPeriodRange(finalizedReport)} (Net Sales ${formatSignedRupiah(
              finalizedReport.netSales
            )})`
          );
        }

        setPnlData(nextPnlData);
        persistPnlData(nextPnlData);
        if (lastSavedId) {
          setSelectedPnlMonth(lastSavedId);
        }
        setPendingPnlBatchTotal(0);
        setPendingPnlQueue([]);
        setStatus({
          text: `Profit Loss Consolidation berhasil disimpan otomatis berdasarkan tanggal di dalam file: ${savedLabels.join(
            ', '
          )}.`,
        });
      } else if (hasStockFiles) {
        const updateSummaryText =
          updatedDates.length > 0
            ? `${updatedDates.length} tanggal diperbarui`
            : 'tidak ada yang diperbarui';
        setStatus({
          text: `Berhasil membaca Stock Opname (${totalRows} baris · ${productSet.size} barang: ${diffRows} selisih, ${pasRows} pas): ${addedDates.length} tanggal baru, ${updateSummaryText}.`,
        });
      }

      if (poSummaries.length > 0) {
        setPoSyncTick((prev) => prev + 1);
        if (!hasStockFiles && parsedPnlItems.length === 0) {
          setStatus({
            text: `Laporan POS untuk PO Bahan berhasil dimuat: ${poSummaries.join(' · ')}.`,
          });
          setActiveTab('po');
          return;
        }
      }

      setActiveTab('pengaturan');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Format file tidak sesuai.';
      setStatus({
        text: `Gagal membaca file Excel: ${message}`,
        isError: true,
      });
    }
  };

  const handleConfirmPnlPeriod = (periodStart: string, periodEnd: string) => {
    const currentItem = pendingPnlQueue[0];
    if (!currentItem) return;

    const s = periodStart <= periodEnd ? periodStart : periodEnd;
    const e = periodStart <= periodEnd ? periodEnd : periodStart;
    const monthKey = s.slice(0, 7);

    const existingInMonth = Object.values(pnlData).filter(
      (r) => r && r.monthKey === monthKey
    );

    let effectiveStart = s;
    let effectiveEnd = e;
    if (existingInMonth.length > 0 && s === e) {
      const earliestStart = existingInMonth.reduce(
        (min, r) => (r.periodStart < min ? r.periodStart : min),
        s
      );
      const latestEnd = existingInMonth.reduce(
        (max, r) => (r.periodEnd > max ? r.periodEnd : max),
        e
      );
      effectiveStart = earliestStart;
      effectiveEnd = latestEnd;
    }

    const finalizedReport = applyPnlManualPeriod(
      currentItem.report,
      effectiveStart,
      effectiveEnd,
      currentItem.fileName
    );

    const cleanedPnlData: PnlDataset = {};
    for (const [k, v] of Object.entries(pnlData)) {
      if (v && v.monthKey !== finalizedReport.monthKey) {
        cleanedPnlData[k] = v;
      }
    }
    const nextPnlData: PnlDataset = {
      ...cleanedPnlData,
      [finalizedReport.id]: finalizedReport,
    };

    clearPnlAiCache(finalizedReport.monthKey);
    setPnlData(nextPnlData);
    persistPnlData(nextPnlData);
    setSelectedPnlMonth(finalizedReport.id);

    const remainingQueue = pendingPnlQueue.slice(1);
    setPendingPnlQueue(remainingQueue);

    const periodLabel = formatPnlPeriodRange(finalizedReport);
    if (remainingQueue.length > 0) {
      setStatus({
        text: `Periode ${periodLabel} (${formatSignedRupiah(
          finalizedReport.netSales
        )}) tersimpan. Silakan tentukan periode untuk file berikutnya: "${
          remainingQueue[0].fileName
        }".`,
      });
    } else {
      setPendingPnlBatchTotal(0);
      setStatus({
        text: `Profit Loss Consolidation periode ${periodLabel} (Net Sales ${formatSignedRupiah(
          finalizedReport.netSales
        )}) berhasil diperbarui di Menu Laba Rugi.`,
      });
    }
  };

  const handleCancelPnlPeriod = () => {
    const remainingQueue = pendingPnlQueue.slice(1);
    setPendingPnlQueue(remainingQueue);
    if (remainingQueue.length === 0) {
      setPendingPnlBatchTotal(0);
    }
    setStatus({
      text: 'Pemilihan periode Profit Loss dibatalkan.',
    });
  };

  const handlePickProduct = (productName: string) => {
    setSelectedProduct(productName);
    setSearchQuery(productName);
    setActiveTab('barang');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDayInHarian = (dateKey: string) => {
    const targetMonth = dateKey.slice(0, 7);
    if (targetMonth && targetMonth !== activeMonth) {
      setSelectedMonth(targetMonth);
      setDateRange(null);
      setViewScope('range');
    } else if (
      (viewScope === 'day' && activeDay !== dateKey) ||
      (viewScope === 'range' && !summary?.activeDates.includes(dateKey))
    ) {
      setDateRange(null);
      setViewScope('range');
    }
    setOpenDays((prev) => ({ ...prev, [dateKey]: true }));
    setActiveTab('harian');
    window.requestAnimationFrame(() => {
      const target = document.getElementById(`day-${dateKey}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleDeletePnlMonth = (reportKey: string) => {
    const targetReport = pnlData[reportKey];
    const next = { ...pnlData };
    delete next[reportKey];
    if (targetReport) {
      clearPnlAiCache(targetReport.monthKey);
      clearPnlPermanentNotes(targetReport.id);
      clearPnlPermanentNotes(targetReport.monthKey);
    }
    setPnlData(next);
    persistPnlData(next);
    if (selectedPnlMonth === reportKey) {
      const remaining = Object.keys(next).sort();
      setSelectedPnlMonth(remaining[remaining.length - 1] ?? '');
    }
    setStatus({
      text: `Data Profit Loss periode ${
        targetReport ? formatPnlPeriodRange(targetReport) : reportKey
      } dihapus.`,
    });
  };

  const matchingProducts = useMemo(() => {
    if (!summary) return [];
    const q = searchQuery.trim().toLowerCase();
    let names = Object.keys(summary.productMap).filter((name) => {
      const stat = summary.productMap[name];
      if (
        productCategoryFilter !== 'ALL' &&
        stat.category !== productCategoryFilter
      ) {
        return false;
      }
      if (productFilter === 'neg') return stat.netVal < -0.5;
      if (productFilter === 'pos') return stat.netVal > 0.5;
      if (productFilter === 'pas') return Math.abs(stat.netVal) <= 0.5;
      return true;
    });
    if (q) {
      names = names.filter((name) => {
        const stat = summary.productMap[name];
        return (
          name.toLowerCase().includes(q) ||
          stat.code.toLowerCase().includes(q) ||
          stat.category.toLowerCase().includes(q) ||
          stat.subcategory.toLowerCase().includes(q) ||
          stat.purposes.some((p) => p.toLowerCase().includes(q))
        );
      });
    }
    names.sort((a, b) => {
      const sa = summary.productMap[a];
      const sb = summary.productMap[b];
      if (productFilter === 'pos') return sb.netVal - sa.netVal;
      if (productFilter === 'pas') return a.localeCompare(b, 'id');
      return sa.netVal - sb.netVal;
    });
    return names;
  }, [summary, searchQuery, productFilter, productCategoryFilter]);

  const effectiveSelectedProduct = useMemo(() => {
    if (!summary) return '';
    if (selectedProduct && summary.productMap[selectedProduct]) {
      return selectedProduct;
    }
    return matchingProducts[0] ?? '';
  }, [summary, selectedProduct, matchingProducts]);

  const selectedProductStat =
    summary && effectiveSelectedProduct
      ? summary.productMap[effectiveSelectedProduct]
      : null;

  const selectedProductTimeline = useMemo(() => {
    if (!summary || !effectiveSelectedProduct) return [];
    const entries: { date: string; meta: ConvertedStockRow }[] = [];
    for (const date of summary.activeDates) {
      for (const rawRow of data[date]) {
        if (rawRow[0] === effectiveSelectedProduct) {
          entries.push({ date, meta: convertRowWithMeta(rawRow) });
        }
      }
    }
    return entries;
  }, [summary, effectiveSelectedProduct, data]);

  const maxDailyDeficit = useMemo(() => {
    if (!summary) return 1;
    return Math.max(1, ...summary.dailyStats.map((d) => Math.abs(d.negVal)));
  }, [summary]);

  const worstDay = useMemo(() => {
    if (!summary || !summary.dailyStats.length) return null;
    return summary.dailyStats.reduce(
      (min, curr) => (curr.negVal < min.negVal ? curr : min),
      summary.dailyStats[0]
    );
  }, [summary]);

  const highlightedBarStat = useMemo(() => {
    if (!summary) return null;
    if (viewScope === 'day' && activeDay) {
      return summary.dailyStats.find((d) => d.date === activeDay) ?? null;
    }
    if (activeBarDate) {
      const found = summary.dailyStats.find((d) => d.date === activeBarDate);
      if (found) return found;
    }
    return worstDay && worstDay.negVal < 0 ? worstDay : null;
  }, [summary, viewScope, activeDay, activeBarDate, worstDay]);

  const pnlReportList = useMemo(
    () =>
      Object.values(pnlData).sort((a, b) => {
        if (a.periodStart !== b.periodStart) {
          return a.periodStart.localeCompare(b.periodStart);
        }
        return a.periodEnd.localeCompare(b.periodEnd);
      }),
    [pnlData]
  );

  const pnlMonths = useMemo(
    () =>
      Array.from(
        new Set(pnlReportList.map((r) => r.monthKey).filter(Boolean))
      ).sort(),
    [pnlReportList]
  );

  const berandaPnlReport = useMemo<PnlMonthReport | null>(() => {
    if (!pnlReportList.length) return null;
    if (selectedPnlMonth && pnlData[selectedPnlMonth]) {
      return pnlData[selectedPnlMonth];
    }
    if (activeMonth) {
      const inActiveMonth = pnlReportList.filter(
        (r) => r.monthKey === activeMonth
      );
      if (inActiveMonth.length > 0) {
        return inActiveMonth[inActiveMonth.length - 1];
      }
    }
    return pnlReportList[pnlReportList.length - 1] ?? null;
  }, [pnlReportList, pnlData, activeMonth, selectedPnlMonth]);

  const navItems: {
    id: MenuTab;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    activeIcon?: React.ReactNode;
  }[] = [
    {
      id: 'beranda',
      label: 'Beranda',
      mobileLabel: 'Beranda',
      icon: <Home className="w-5 h-5" />,
    },
    {
      id: 'harian',
      label: 'Harian',
      mobileLabel: 'Harian',
      icon: <CalendarDays className="w-5 h-5" />,
    },
    {
      id: 'barang',
      label: 'All Item',
      mobileLabel: 'All Item',
      icon: <Package className="w-5 h-5" />,
    },
    {
      id: 'labarugi',
      label: 'Laba',
      mobileLabel: 'Laba',
      icon: <Coins className="w-5 h-5" />,
    },
    {
      id: 'kedatangan',
      label: 'Kedatangan',
      mobileLabel: 'Datang',
      icon: <Truck className="w-5 h-5" />,
    },
    {
      id: 'po',
      label: 'PO Bahan',
      mobileLabel: 'PO',
      icon: <ShoppingCart className="w-5 h-5" />,
    },
    {
      id: 'pemakaian',
      label: 'Pakai',
      mobileLabel: 'Pakai',
      icon: <Layers className="w-5 h-5" />,
    },
    {
      id: 'pengaturan',
      label: 'Pengaturan',
      mobileLabel: 'Atur',
      icon: <Settings className="w-5 h-5" />,
    },
  ];

  const handleSelectMonth = (monthKey: string) => {
    setSelectedMonth(monthKey);
    setSelectedDay('');
    setDateRange(null);
    setIsRangePickerOpen(false);
    setSelectedProduct('');
    setActiveBarDate('');
  };

  useEffect(() => {
    const order: MenuTab[] = [
      'beranda',
      'harian',
      'barang',
      'labarugi',
      'kedatangan',
      'po',
      'pemakaian',
      'pengaturan',
    ];
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= order.length && !e.metaKey && !e.ctrlKey) {
        const targetTab = order[n - 1];
        setActiveKeperluanPageId(null);
        setActiveBerandaKpiPage(null);
        setActiveBagianPageCategory(null);
        setActivePrioritasPageProduct(null);
        setActiveBerandaPnlMetric(null);
        if (targetTab === 'harian' || targetTab === 'barang') {
          setNavResetTick((prev) => prev + 1);
          setViewScope(targetTab === 'harian' ? 'month' : 'range');
        } else if (targetTab === 'kedatangan') {
          setNavResetTick((prev) => prev + 1);
        }
        setActiveTab(targetTab);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const hasActiveBerandaSubPage = Boolean(
    activeBerandaKpiPage ||
      activeKeperluanPageId ||
      activeBagianPageCategory ||
      activePrioritasPageProduct ||
      activeBerandaPnlMetric
  );

  const handleSelectNavTab = (id: string) => {
    const targetId = id as MenuTab;
    resetBerandaSubPages();
    if (targetId === 'harian' || targetId === 'barang') {
      setNavResetTick((prev) => prev + 1);
      setViewScope(targetId === 'harian' ? 'month' : 'range');
    } else if (targetId === 'kedatangan') {
      setNavResetTick((prev) => prev + 1);
    }
    setActiveTab(targetId);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const currentPeriodChipLabel =
    viewScope === 'day' && activeDay
      ? formatDateId(activeDay)
      : activeRange.start && activeRange.end
      ? formatDateRangeFullLabel(activeRange.start, activeRange.end)
      : '';

  return (
      <LenisGsapProvider
      activeKey={`${activeTab}-${activeMonth}-${viewScope}-${selectedPnlMonth}-${activeKeperluanPageId ?? 'main'}-${activeBerandaKpiPage ?? 'main'}-${activeBagianPageCategory ?? 'main'}-${activePrioritasPageProduct ?? 'main'}-${activeBerandaPnlMetric ?? 'main'}`}
    >
      <div className="min-h-screen app-canvas-bg acct-root pb-0 transition-colors">
      {/* Unified Hidden File Input: Stock Opname & Profit Loss Consolidation */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleUnifiedFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="stokku-app-shell min-h-screen">
      {/* PC / Desktop Executive Accounting Sidebar Navigation (>= 1024px) */}
      <DesktopSidebar
        items={navItems}
        activeId={activeTab}
        onSelect={handleSelectNavTab}
        branchName={berandaPnlReport?.branchName}
      />

      <div className="min-w-0 flex flex-col min-h-screen">
      {/* ===== Native Mobile App Top Bar + Fixed Bottom Tab Bar (< 1024px) ===== */}
      <MobileRightNav
        items={navItems}
        activeId={activeTab}
        pageTitle={
          ({
            beranda: 'Beranda',
            harian: 'Laporan Harian',
            barang: 'All Item',
            labarugi: 'Laba & Rugi',
            kedatangan: 'Kedatangan',
            po: 'PO Bahan',
            pemakaian: 'Pemakaian Bahan',
            pengaturan: 'Pengaturan',
          } as Record<string, string>)[activeTab] || 'Beranda'
        }
        onSelect={handleSelectNavTab}
        branchName={berandaPnlReport?.branchName}
        isDark={isDark}
        onToggleDark={() => setIsDark((prev) => !prev)}
        periodLabel={currentPeriodChipLabel || undefined}
        onOpenDatePicker={activeMonth ? () => setIsRangePickerOpen(true) : undefined}
        onQuickUpload={() => fileInputRef.current?.click()}
      />

      {/* ===== PC Desktop Executive Accounting Topbar (>= 1024px) ===== */}
      {!(activeTab === 'beranda' && hasActiveBerandaSubPage) && (
      <header className="hidden lg:flex stokku-topbar items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display font-bold text-[18px] tracking-tight acct-ink truncate">
            {({
              beranda: 'Beranda',
              harian: 'Laporan Harian',
              barang: 'All Item',
              labarugi: 'Laba & Rugi',
              kedatangan: 'Kedatangan',
              po: 'PO Bahan',
              pemakaian: 'Pemakaian Bahan',
              pengaturan: 'Pengaturan',
            } as Record<string, string>)[activeTab] || 'Beranda'}
          </h1>

          {currentPeriodChipLabel && (
            <button
              type="button"
              onClick={() => setIsRangePickerOpen(true)}
              className="acct-btn-outline inline-flex items-center gap-2 px-3 py-1.5 text-[12px] cursor-pointer shrink-0"
            >
              <CalendarDays className="w-3.5 h-3.5 acct-cobalt" />
              <span>{currentPeriodChipLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 acct-muted" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={() => setIsDark((prev) => !prev)}
            className="acct-btn-outline inline-flex items-center gap-2 px-3 py-1.5 text-[12px] cursor-pointer"
            title={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 acct-warn" /> : <Moon className="w-3.5 h-3.5 acct-sec" />}
            <span>{isDark ? 'Terang' : 'Gelap'}</span>
          </button>

          {activeMonth ? (
            <button
              type="button"
              onClick={() => setIsRangePickerOpen(true)}
              className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] cursor-pointer"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Ubah Periode</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah Excel</span>
            </button>
          )}
        </div>
      </header>
      )}

      <main className="wz-main max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-7 pt-3 lg:pt-6 pb-24 lg:pb-10 space-y-4 flex-1 min-w-0">
        {status && (
          <div
            role="status"
            className={`px-4 py-3 rounded-xl text-sm font-medium border flex items-center justify-between gap-3 ${
              status.isError
                ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
            }`}
          >
            <span>{status.text}</span>
            <button
              type="button"
              onClick={() => setStatus(null)}
              className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
              aria-label="Tutup pesan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <motion.div
          key={`${activeTab}-${activeBerandaKpiPage ?? ''}-${activeKeperluanPageId ?? ''}-${activeBagianPageCategory ?? ''}-${activePrioritasPageProduct ?? ''}-${activeBerandaPnlMetric ?? ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
        {/* PAGE 1: BERANDA (Removed from navigation as requested by user) */}
        {activeTab === 'beranda' &&
          (() => {
            // Multi-Month & Multi-Period Combined Daily Profit (Net Sales) / Stock Chart Data
            const availableCombinedMonths = Array.from(
              new Set([...allMonths, ...pnlMonths])
            ).sort();
            const effectiveCombinedMonths = (() => {
              const validSelected = selectedCombinedMonths.filter((m) =>
                availableCombinedMonths.includes(m)
              );
              if (validSelected.length > 0) {
                return [...validSelected].sort();
              }
              return availableCombinedMonths;
            })();

            // Build per-date map of Net Sales from all uploaded Profit Loss Consolidation periods
            // Each period (e.g. 1–16 Nov 2026, 18 Nov 2026) distributes its Net Sales across its own selected dates
            const pnlDailyByDate = new Map<
              string,
              {
                dailyNetSales: number;
                dailyNetProfit: number;
                dailyOpex: number;
                periodLabels: string[];
              }
            >();
            for (const rep of pnlReportList) {
              const repDates = getPnlPeriodDatesList(rep);
              const daysCount = Math.max(1, repDates.length);
              const perDaySales = rep.netSales / daysCount;
              const perDayProfit = rep.netProfit / daysCount;
              const perDayOpex = rep.totalOpex / daysCount;
              const pLabel = formatPnlPeriodRange(rep);
              for (const dIso of repDates) {
                const prev = pnlDailyByDate.get(dIso);
                if (prev) {
                  prev.dailyNetSales += perDaySales;
                  prev.dailyNetProfit += perDayProfit;
                  prev.dailyOpex += perDayOpex;
                  if (!prev.periodLabels.includes(pLabel)) {
                    prev.periodLabels.push(pLabel);
                  }
                } else {
                  pnlDailyByDate.set(dIso, {
                    dailyNetSales: perDaySales,
                    dailyNetProfit: perDayProfit,
                    dailyOpex: perDayOpex,
                    periodLabels: [pLabel],
                  });
                }
              }
            }

            // Build per-month summary & combined daily timeline across effectiveCombinedMonths
            const combinedTimelineDays: {
              date: string;
              monthKey: string;
              isFirstOfMonth: boolean;
              negVal: number;
              posVal: number;
              netStockVal: number;
              dailyPnlProfit: number | null;
              dailyPnlOpex: number | null;
              pnlPeriodLabel: string | null;
              combinedDailyProfit: number;
              diffCount: number;
            }[] = [];

            const perMonthComparison: {
              monthKey: string;
              soDayCount: number;
              totalNeg: number;
              totalPos: number;
              netStock: number;
              avgDailyStockNet: number;
              pnlNetProfit: number | null;
              pnlNetSales: number | null;
              pnlDaysCount: number;
              avgDailyPnlProfit: number | null;
              combinedDailyAvg: number;
            }[] = [];

            for (const mKey of effectiveCombinedMonths) {
              const mDates = allDates.filter((d) => d.startsWith(mKey)).sort();
              const monthPnlReports = pnlReportList.filter(
                (r) => r.monthKey === mKey
              );
              const monthPnlDates = Array.from(pnlDailyByDate.keys())
                .filter((d) => d.startsWith(mKey))
                .sort();

              const effectiveMonthDates = Array.from(
                new Set([...mDates, ...monthPnlDates])
              ).sort();

              let mNeg = 0;
              let mPos = 0;

              effectiveMonthDates.forEach((date, idx) => {
                let dNeg = 0;
                let dPos = 0;
                let dDiffCount = 0;
                for (const r of data[date] ?? []) {
                  if (r[6] < 0) dNeg += r[6];
                  else if (r[6] > 0) dPos += r[6];
                  if (Math.abs(r[4]) > 1e-9 || Math.abs(r[6]) > 0.5) {
                    dDiffCount++;
                  }
                }
                mNeg += dNeg;
                mPos += dPos;
                const dNetStock = dNeg + dPos;
                const pnlDayInfo = pnlDailyByDate.get(date) ?? null;
                const dailyPnlSalesVal = pnlDayInfo
                  ? pnlDayInfo.dailyNetSales
                  : null;
                const dailyPnlOpexVal = pnlDayInfo
                  ? pnlDayInfo.dailyOpex
                  : null;
                const dCombinedProfit =
                  dailyPnlSalesVal !== null ? dailyPnlSalesVal : dNetStock;

                combinedTimelineDays.push({
                  date,
                  monthKey: mKey,
                  isFirstOfMonth: idx === 0,
                  negVal: dNeg,
                  posVal: dPos,
                  netStockVal: dNetStock,
                  dailyPnlProfit: dailyPnlSalesVal,
                  dailyPnlOpex: dailyPnlOpexVal,
                  pnlPeriodLabel: pnlDayInfo
                    ? pnlDayInfo.periodLabels.join(', ')
                    : null,
                  combinedDailyProfit: dCombinedProfit,
                  diffCount: dDiffCount,
                });
              });

              const mNetStock = mNeg + mPos;
              const avgDailyStockNet =
                mDates.length > 0 ? mNetStock / mDates.length : 0;
              const monthTotalNetSales =
                monthPnlReports.length > 0
                  ? monthPnlReports.reduce((acc, r) => acc + r.netSales, 0)
                  : null;
              const monthTotalNetProfit =
                monthPnlReports.length > 0
                  ? monthPnlReports.reduce((acc, r) => acc + r.netProfit, 0)
                  : null;
              const pnlDaysDivisor =
                monthPnlDates.length > 0
                  ? monthPnlDates.length
                  : effectiveMonthDates.length || 1;
              const avgDailyPnlSales =
                monthTotalNetSales !== null
                  ? monthTotalNetSales / Math.max(1, pnlDaysDivisor)
                  : null;
              const combinedDailyAvg =
                avgDailyPnlSales !== null ? avgDailyPnlSales : avgDailyStockNet;

              perMonthComparison.push({
                monthKey: mKey,
                soDayCount: effectiveMonthDates.length,
                totalNeg: mNeg,
                totalPos: mPos,
                netStock: mNetStock,
                avgDailyStockNet,
                pnlNetProfit: monthTotalNetProfit,
                pnlNetSales: monthTotalNetSales,
                pnlDaysCount: pnlDaysDivisor,
                avgDailyPnlProfit: avgDailyPnlSales,
                combinedDailyAvg,
              });
            }

            const hasAnyPnlInCombined = perMonthComparison.some(
              (m) => m.pnlNetSales !== null
            );

            const selectedCombinedDayObj =
              combinedTimelineDays.find((d) => d.date === activeCombinedDate) ??
              combinedTimelineDays[combinedTimelineDays.length - 1] ??
              null;

            const totalCombinedPosStock = perMonthComparison.reduce(
              (acc, m) => acc + m.totalPos,
              0
            );
            const totalCombinedPnlSales = perMonthComparison.reduce(
              (acc, m) => acc + (m.pnlNetSales ?? 0),
              0
            );

            const renderProfitChartSection = () => {
              const formatShortVal = (val: number) => {
                const abs = Math.abs(val);
                if (abs >= 1_000_000_000) {
                  return `${(abs / 1_000_000_000).toLocaleString('id-ID', {
                    maximumFractionDigits: 1,
                  })}M`;
                }
                if (abs >= 1_000_000) {
                  return `${(abs / 1_000_000).toLocaleString('id-ID', {
                    maximumFractionDigits: 1,
                  })}jt`;
                }
                if (abs >= 1_000) {
                  return `${Math.round(abs / 1_000)}rb`;
                }
                return `${Math.round(abs)}`;
              };

              const latestMonthKey =
                availableCombinedMonths[availableCombinedMonths.length - 1] ||
                activeMonth ||
                '2026-11';
              const activeYearStr = latestMonthKey.slice(0, 4);

              const MONTH_NAMES_UPPER = [
                'JANUARI',
                'FEBRUARI',
                'MARET',
                'APRIL',
                'MEI',
                'JUNI',
                'JULI',
                'AGUSTUS',
                'SEPTEMBER',
                'OKTOBER',
                'NOVEMBER',
                'DESEMBER',
              ];

              const twelveMonthsData = MONTH_NAMES_UPPER.map((mName, mIdx) => {
                const mKey = `${activeYearStr}-${String(mIdx + 1).padStart(
                  2,
                  '0'
                )}`;
                const mDates = allDates
                  .filter((d) => d.startsWith(mKey))
                  .sort();
                const monthPnlReports = pnlReportList.filter(
                  (r) => r.monthKey === mKey
                );
                const monthPnlDates = Array.from(pnlDailyByDate.keys())
                  .filter((d) => d.startsWith(mKey))
                  .sort();
                const combinedMonthDaysCount = new Set([
                  ...mDates,
                  ...monthPnlDates,
                ]).size;

                let mPos = 0;
                for (const d of mDates) {
                  for (const r of data[d] ?? []) {
                    if (r[6] > 0) mPos += r[6];
                  }
                }
                const hasData =
                  mDates.length > 0 || monthPnlReports.length > 0;
                const isSelectedMonth =
                  effectiveCombinedMonths.includes(mKey);
                const monthNetSalesSum =
                  monthPnlReports.length > 0
                    ? monthPnlReports.reduce((acc, r) => acc + r.netSales, 0)
                    : null;

                const barVal =
                  monthNetSalesSum !== null
                    ? Math.max(0, Math.abs(monthNetSalesSum))
                    : mPos;

                return {
                  monthKey: mKey,
                  label: mName,
                  shortLabel: mName.slice(0, 3),
                  hasData,
                  isSelected: isSelectedMonth,
                  dayCount: combinedMonthDaysCount,
                  periodCount: monthPnlReports.length,
                  barVal,
                  lineVal: barVal,
                  pnlNetSales: monthNetSalesSum,
                };
              });

              const chartColumns =
                combinedChartTab === 'daily_timeline'
                  ? combinedTimelineDays.map((d) => {
                      const dayNum = Number(d.date.slice(8));
                      const shortMo = formatDateId(d.date)
                        .split(' ')[1]
                        .toUpperCase();
                      const barValue =
                        d.dailyPnlProfit !== null
                          ? Math.max(0, d.dailyPnlProfit)
                          : Math.abs(d.posVal);
                      const isHighlighted =
                        selectedCombinedDayObj?.date === d.date ||
                        combinedTimelineDays.length <= 24;

                      return {
                        id: d.date,
                        dateKey: d.date,
                        monthKey: d.monthKey,
                        isFirstOfMonth: d.isFirstOfMonth,
                        bottomLabel: `${dayNum} ${shortMo}`,
                        barVal: barValue,
                        lineVal: barValue,
                        isActive: isHighlighted,
                        isFocused: selectedCombinedDayObj?.date === d.date,
                        hasRealData: true,
                      };
                    })
                  : twelveMonthsData.map((m) => ({
                      id: m.monthKey,
                      dateKey: '',
                      monthKey: m.monthKey,
                      isFirstOfMonth: false,
                      bottomLabel: m.label,
                      barVal: m.barVal,
                      lineVal: m.lineVal,
                      isActive: m.isSelected && m.hasData,
                      isFocused: m.isSelected && m.hasData,
                      hasRealData: m.hasData,
                    }));

              const rawMaxChartVal = Math.max(
                10_000,
                ...chartColumns.map((c) => c.barVal)
              );
              const magnitude = Math.pow(
                10,
                Math.max(3, Math.floor(Math.log10(rawMaxChartVal)) - 1)
              );
              const niceMaxScale =
                Math.ceil((rawMaxChartVal * 1.15) / magnitude) * magnitude;
              const yGridSteps = [
                1, 0.875, 0.75, 0.625, 0.5, 0.375, 0.25, 0.125, 0,
              ].map((ratio) => Math.round(niceMaxScale * ratio));

              const headerNetSalesVal = hasAnyPnlInCombined
                ? totalCombinedPnlSales
                : totalCombinedPosStock;

              const colCount = Math.max(1, chartColumns.length);
              const colSlotW =
                combinedChartTab === 'daily_timeline' ? 68 : 82;
              const plotLeft = 68;
              const plotRight = 24;
              const plotTop = 34;
              const plotBottom = 20;
              const plotH = 220;
              const plotW = colCount * colSlotW;
              const svgW = plotLeft + plotW + plotRight;
              const svgH = plotTop + plotH + plotBottom;
              const baseY = plotTop + plotH;

              const computedPts = chartColumns.map((col, idx) => {
                const cx = plotLeft + idx * colSlotW + colSlotW / 2;
                const barRatio = Math.min(
                  1,
                  Math.max(0, col.barVal / niceMaxScale)
                );
                const barH = col.hasRealData
                  ? Math.max(18, Math.round(barRatio * plotH))
                  : 12;
                const barY = baseY - barH;
                // Smooth curve sits gracefully inside the upper portion of each bar
                const lineY = col.hasRealData
                  ? Math.min(
                      baseY - 14,
                      Math.max(plotTop + 14, Math.round(barY + barH * 0.28))
                    )
                  : baseY - 18;

                return {
                  ...col,
                  cx,
                  barW: Math.min(26, Math.round(colSlotW * 0.44)),
                  barY,
                  barH,
                  lineY,
                };
              });

              const smoothCurvePath = (() => {
                if (computedPts.length === 0) return '';
                if (computedPts.length === 1) {
                  const p = computedPts[0];
                  return `M ${p.cx - 20} ${p.lineY} L ${p.cx + 20} ${p.lineY}`;
                }
                let d = `M ${computedPts[0].cx} ${computedPts[0].lineY}`;
                for (let i = 0; i < computedPts.length - 1; i++) {
                  const curr = computedPts[i];
                  const next = computedPts[i + 1];
                  const dx = (next.cx - curr.cx) * 0.44;
                  const cp1x = Math.round(curr.cx + dx);
                  const cp1y = curr.lineY;
                  const cp2x = Math.round(next.cx - dx);
                  const cp2y = next.lineY;
                  d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${next.cx} ${next.lineY}`;
                }
                return d;
              })();

              return (
                <MotionSection className="rounded-2xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-4 sm:p-5 space-y-4 shadow-xs">
                  {/* Top Header: Only Keuntungan (Net Sales) + Compact Per Hari / Per Bulan Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[#ECE7E2] dark:border-[#322B25]">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.12em] text-[#BE490C] dark:text-[#ACE25B]">
                        {hasAnyPnlInCombined
                          ? 'GRAFIK KEUNTUNGAN (NET SALES)'
                          : 'GRAFIK KEUNTUNGAN'}
                      </span>
                      <span className="text-lg sm:text-xl font-black font-mono text-[#451300] dark:text-white tabular-nums tracking-wide">
                        {headerNetSalesVal < 0 ? '-' : ''}
                        {formatRupiah(headerNetSalesVal)}
                      </span>
                    </div>

                    {/* Compact Mode Toggle & Gabung Semua */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="inline-flex items-center rounded-full bg-[#FBF6F1] dark:bg-[#17120E] border border-[#F8C8B6] dark:border-[#3E3731] p-0.5">
                        <button
                          type="button"
                          onClick={() => setCombinedChartTab('daily_timeline')}
                          className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer leading-none ${
                            combinedChartTab === 'daily_timeline'
                              ? 'bg-gradient-to-r from-[#D65106] to-[#A33D05] text-white shadow-xs'
                              : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
                          }`}
                        >
                          Per Hari ({combinedTimelineDays.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCombinedChartTab('month_compare')}
                          className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer leading-none ${
                            combinedChartTab === 'month_compare'
                              ? 'bg-gradient-to-r from-[#D65106] to-[#A33D05] text-white shadow-xs'
                              : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
                          }`}
                        >
                          Per Bulan
                        </button>
                      </div>

                      {availableCombinedMonths.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCombinedMonths(availableCombinedMonths)
                          }
                          className="px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#F9F5F0] hover:bg-[#FEE7DE] dark:bg-[#26201B] border border-[#F8C8B6] dark:border-[#3E3731] text-[#A33D05] dark:text-amber-300 transition-colors cursor-pointer leading-none"
                        >
                          Gabung ({availableCombinedMonths.length} Bln)
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Selected Day Quick Detail Bar (when in Per Hari mode) */}
                  {combinedChartTab === 'daily_timeline' &&
                    selectedCombinedDayObj && (
                      <div className="rounded-xl bg-[#FDF8F3] dark:bg-[#211B16] border border-[#F8C8B6] dark:border-[#3E3731] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#D65106] to-[#A33D05] text-white font-extrabold text-[11px]">
                            {formatDateFullId(selectedCombinedDayObj.date)}
                          </span>
                          {selectedCombinedDayObj.pnlPeriodLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-[#F1EDE8] dark:bg-purple-500/20 border border-[#F8C8B6] dark:border-purple-400/35 text-[#A33D05] dark:text-purple-200 font-bold text-[11px]">
                              Periode: {selectedCombinedDayObj.pnlPeriodLabel}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                          {selectedCombinedDayObj.dailyPnlProfit !== null && (
                            <span className="text-[#814730] dark:text-slate-300">
                              Net Sales/Hr:{' '}
                              <strong className="text-[#BE490C] dark:text-amber-300">
                                {selectedCombinedDayObj.dailyPnlProfit >= 0
                                  ? '+'
                                  : '-'}
                                {formatRupiah(
                                  selectedCombinedDayObj.dailyPnlProfit
                                )}
                              </strong>
                            </span>
                          )}
                          {allDates.includes(selectedCombinedDayObj.date) && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenDayInHarian(
                                  selectedCombinedDayObj.date
                                )
                              }
                              className="px-2 py-0.5 rounded-md bg-white hover:bg-[#FEEAE2] dark:bg-[#2E2721] border border-[#F8C8B6] dark:border-[#4A423D] font-sans font-bold text-[11px] text-[#A33D05] dark:text-white cursor-pointer"
                            >
                              Buka Tanggal →
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                  {/* Main Chart Canvas (Dominant White Surface with Pink & Purple Bars and Smooth Curve) */}
                  <div className="overflow-x-auto pb-1">
                    <div
                      style={{
                        minWidth: `${Math.max(660, svgW)}px`,
                      }}
                    >
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="w-full h-auto select-none overflow-visible"
                      >
                        <defs>
                          {/* Active Bar Gradient: Blue in Light Mode, Hot Pink in Dark Mode */}
                          <linearGradient
                            id="refActiveBarGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor={isDark ? '#FF70A8' : '#60A5FA'} />
                            <stop offset="50%" stopColor={isDark ? '#FF3D8B' : '#2563EB'} />
                            <stop offset="100%" stopColor={isDark ? '#D81B68' : '#1D4ED8'} />
                          </linearGradient>

                          {/* Inactive Bar Gradient */}
                          <linearGradient
                            id="refMutedBarGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor={isDark ? '#1A2D60' : '#EFF6FF'} />
                            <stop offset="100%" stopColor={isDark ? '#2E4A8F' : '#BFDBFE'} />
                          </linearGradient>

                          {/* Glow Filter for the Smooth Curve */}
                          <filter
                            id="refMagentaGlow"
                            x="-20%"
                            y="-20%"
                            width="140%"
                            height="140%"
                          >
                            <feDropShadow
                              dx="0"
                              dy="2"
                              stdDeviation="3"
                              floodColor={isDark ? '#FF3D8B' : '#2563EB'}
                              floodOpacity="0.35"
                            />
                          </filter>
                        </defs>

                        {/* 9 Horizontal Grid Lines + Left Y-Axis Scale Labels */}
                        {yGridSteps.map((stepVal, sIdx) => {
                          const yPos = Math.round(
                            plotTop +
                              (sIdx / (yGridSteps.length - 1)) * plotH
                          );
                          return (
                            <g key={`grid-${sIdx}`}>
                              <text
                                x={plotLeft - 10}
                                y={yPos + 4}
                                textAnchor="end"
                                fill={isDark ? '#FFFFFF' : '#334155'}
                                fontSize="10"
                                fontFamily="ui-monospace, monospace"
                              >
                                {stepVal === 0
                                  ? '0'
                                  : formatShortVal(stepVal)}
                              </text>
                              <line
                                x1={plotLeft}
                                y1={yPos}
                                x2={svgW - plotRight}
                                y2={yPos}
                                stroke={isDark ? '#2E2E33' : '#DBEAFE'}
                                strokeWidth="1"
                              />
                            </g>
                          );
                        })}

                        {/* Vertical Rounded Pill Bars + Top Value Labels */}
                        {computedPts.map((pt) => {
                          const xLeft = Math.round(pt.cx - pt.barW / 2);
                          return (
                            <g
                              key={`bar-${pt.id}`}
                              className="cursor-pointer"
                              onClick={() => {
                                if (
                                  combinedChartTab === 'daily_timeline' &&
                                  pt.dateKey
                                ) {
                                  setActiveCombinedDate(pt.dateKey);
                                } else if (pt.hasRealData) {
                                  const current = effectiveCombinedMonths;
                                  const isChecked = current.includes(
                                    pt.monthKey
                                  );
                                  if (isChecked && current.length > 1) {
                                    setSelectedCombinedMonths(
                                      current.filter((m) => m !== pt.monthKey)
                                    );
                                  } else if (!isChecked) {
                                    setSelectedCombinedMonths(
                                      [...current, pt.monthKey].sort()
                                    );
                                  }
                                }
                              }}
                            >
                              {/* Month boundary dashed line in daily mode */}
                              {combinedChartTab === 'daily_timeline' &&
                                pt.isFirstOfMonth && (
                                  <g>
                                    <line
                                      x1={pt.cx - Math.round(colSlotW / 2)}
                                      y1={plotTop - 10}
                                      x2={pt.cx - Math.round(colSlotW / 2)}
                                      y2={baseY}
                                      stroke={isDark ? 'rgba(255,255,255,0.35)' : 'rgba(37,99,235,0.35)'}
                                      strokeWidth="1.5"
                                      strokeDasharray="4 4"
                                    />
                                    <text
                                      x={pt.cx}
                                      y={plotTop - 14}
                                      textAnchor="middle"
                                      fill={isDark ? '#FFFFFF' : '#1D4ED8'}
                                      fontSize="9"
                                      fontWeight="800"
                                    >
                                      {formatMonthId(pt.monthKey).toUpperCase()}
                                    </text>
                                  </g>
                                )}

                              {/* Rounded Pill Bar */}
                              <rect
                                x={xLeft}
                                y={pt.barY}
                                width={pt.barW}
                                height={pt.barH}
                                rx={8}
                                ry={8}
                                fill={
                                  pt.isActive
                                    ? 'url(#refActiveBarGrad)'
                                    : 'url(#refMutedBarGrad)'
                                }
                                stroke={
                                  pt.isFocused
                                    ? isDark
                                      ? '#FFFFFF'
                                      : '#1D4ED8'
                                    : pt.isActive
                                    ? 'transparent'
                                    : isDark
                                    ? '#3F3F46'
                                    : '#BFDBFE'
                                }
                                strokeWidth={pt.isFocused ? '2' : '1'}
                              />

                              {/* Top Value Label right above the bar */}
                              {pt.isActive && pt.hasRealData && (
                                <text
                                  x={pt.cx}
                                  y={Math.max(12, pt.barY - 6)}
                                  textAnchor="middle"
                                  fill={isDark ? '#FFFFFF' : '#0F172A'}
                                  fontSize="10.5"
                                  fontWeight="800"
                                  fontFamily="ui-monospace, monospace"
                                >
                                  {formatShortVal(pt.barVal)}
                                </text>
                              )}
                            </g>
                          );
                        })}

                        {/* Smooth Cubic-Bezier Curve Overlay */}
                        {smoothCurvePath && (
                          <path
                            d={smoothCurvePath}
                            fill="none"
                            stroke={isDark ? '#FFFFFF' : '#2563EB'}
                            strokeWidth="2.75"
                            strokeLinecap="round"
                            filter="url(#refMagentaGlow)"
                          />
                        )}

                        {/* White-Centered Dots on the Curve */}
                        {computedPts.map((pt) => {
                          if (!pt.isActive || !pt.hasRealData) {
                            return null;
                          }
                          return (
                            <g
                              key={`dot-${pt.id}`}
                              className="cursor-pointer"
                              onClick={() => {
                                if (pt.dateKey) {
                                  setActiveCombinedDate(pt.dateKey);
                                }
                              }}
                            >
                              <circle
                                cx={pt.cx}
                                cy={pt.lineY}
                                r="6.5"
                                fill={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(37,99,235,0.2)'}
                              />
                              <circle
                                cx={pt.cx}
                                cy={pt.lineY}
                                r="4"
                                fill="#FFFFFF"
                                stroke={isDark ? '#52525B' : '#1D4ED8'}
                                strokeWidth="2.5"
                              />
                            </g>
                          );
                        })}
                      </svg>

                      {/* Bottom Column Labels Strip directly aligned with each bar */}
                      {combinedChartTab === 'daily_timeline' && (
                        <div
                          className="flex items-center gap-1 pt-1"
                          style={{
                            paddingLeft: `${plotLeft}px`,
                            paddingRight: `${plotRight}px`,
                          }}
                        >
                          {computedPts.map((pt) => (
                            <button
                              key={`col-lbl-${pt.id}`}
                              type="button"
                              onClick={() => {
                                if (pt.dateKey) {
                                  setActiveCombinedDate(pt.dateKey);
                                }
                              }}
                              style={{ width: `${colSlotW}px` }}
                              className={`py-1 px-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider text-center truncate transition-all cursor-pointer ${
                                pt.isFocused
                                  ? 'bg-gradient-to-r from-[#D65106] to-[#A33D05] text-white shadow-xs'
                                  : 'bg-[#FBF7F2] hover:bg-[#FEEAE2] dark:bg-[#211B16] border border-[#F8C8B6] dark:border-[#3E3731] text-[#6B2300] dark:text-slate-200'
                              }`}
                            >
                              {pt.bottomLabel}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom 12-Month Selector Bar (White + Pink + Purple Theme) */}
                  <div className="pt-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#924D32] dark:text-slate-300 mb-1.5 flex items-center justify-between">
                      <span>
                        Klik Bulan untuk Menggabungkan / Memisahkan Data (
                        {activeYearStr}):
                      </span>
                      <span className="text-[#BE490C] dark:text-amber-300">
                        Aktif:{' '}
                        {effectiveCombinedMonths
                          .map((m) => formatMonthId(m))
                          .join(' + ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2.5">
                      {twelveMonthsData.map((mItem) => {
                        const isSelected = mItem.isSelected;
                        const hasData = mItem.hasData;

                        return (
                          <button
                            key={mItem.monthKey}
                            type="button"
                            disabled={!hasData}
                            onClick={() => {
                              if (!hasData) return;
                              const current = effectiveCombinedMonths;
                              if (isSelected) {
                                if (current.length > 1) {
                                  setSelectedCombinedMonths(
                                    current.filter(
                                      (item) => item !== mItem.monthKey
                                    )
                                  );
                                }
                              } else {
                                setSelectedCombinedMonths(
                                  [...current, mItem.monthKey].sort()
                                );
                              }
                            }}
                            className={`py-2 px-2 rounded-lg text-[10px] font-extrabold uppercase tracking-wider text-center transition-all ${
                              isSelected && hasData
                                ? 'bg-gradient-to-r from-[#D65106] to-[#A33D05] border-b-[2px] border-[#722600] text-white shadow-xs cursor-pointer'
                                : hasData
                                ? 'bg-[#FBF7F2] hover:bg-[#FEEAE2] dark:bg-[#26201B] border border-[#F8C8B6] dark:border-[#3E3731] text-[#6B2300] dark:text-slate-200 cursor-pointer'
                                : 'bg-slate-50 dark:bg-[#15100D] border border-slate-200/70 dark:border-[#2E2721] text-slate-400 dark:text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <div className="truncate">{mItem.label}</div>
                            {hasData && (
                              <div className="text-[9px] font-mono tracking-wide opacity-90 mt-1">
                                {mItem.dayCount} hr
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </MotionSection>
              );
            };

            return (
              <div className="space-y-4">
                {activeBerandaPnlMetric && berandaPnlReport ? (
                  <BerandaPnlDetailPage
                    report={berandaPnlReport}
                    activeMetric={activeBerandaPnlMetric}
                    onSelectMetric={(metric) => {
                      setActiveBerandaPnlMetric(metric);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onBackToBeranda={() => {
                      setActiveBerandaPnlMetric(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenFullProfitLoss={(reportId) => {
                      resetBerandaSubPages();
                      if (reportId) setSelectedPnlMonth(reportId);
                      setActiveTab('labarugi');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                ) : !summary ? (
                  <>
                    <EmptyStateCard
                      onUploadClick={() => {
                        setActiveTab('pengaturan');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    />
                    {pnlReportList.length > 0 && renderProfitChartSection()}
                    <BerandaProfitLossCard
                      report={berandaPnlReport}
                      monthCount={pnlReportList.length}
                      onOpenProfitLoss={(reportId) => {
                        if (reportId) setSelectedPnlMonth(reportId);
                        setActiveTab('labarugi');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onOpenMetricDetail={(metric) => {
                        resetBerandaSubPages();
                        setActiveBerandaPnlMetric(metric);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onUploadClick={() => {
                        setActiveTab('pengaturan');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onOpenInfo={setActiveInfoKey}
                    />
                  </>
                ) : activeBerandaKpiPage ? (
                  <BerandaKpiDetailPage
                    pageType={activeBerandaKpiPage}
                    onChangePageType={(nextType) => {
                      setActiveBerandaKpiPage(nextType);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onBackToBeranda={() => {
                      setActiveBerandaKpiPage(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenProductInCekBarang={(name) => {
                      setActiveBerandaKpiPage(null);
                      handlePickProduct(name);
                    }}
                    onOpenDayInHarian={(date) => {
                      setActiveBerandaKpiPage(null);
                      handleOpenDayInHarian(date);
                    }}
                    onOpenRangePicker={() => setIsRangePickerOpen(true)}
                    summary={summary}
                    data={data}
                    activeMonth={activeMonth}
                    activeDay={activeDay}
                    activeRange={activeRange}
                    viewScope={viewScope}
                  />
                ) : activeKeperluanPageId ? (
                  <KeperluanDetailPage
                    activeKeperluanId={activeKeperluanPageId}
                    mode={purposeRankMode}
                    onChangeMode={setPurposeRankMode}
                    onSelectKeperluanId={(id) => {
                      setActiveKeperluanPageId(id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onBackToBeranda={() => {
                      setActiveKeperluanPageId(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenProductInCekBarang={(name) => {
                      setActiveKeperluanPageId(null);
                      handlePickProduct(name);
                    }}
                    onOpenDayInHarian={(date) => {
                      setActiveKeperluanPageId(null);
                      handleOpenDayInHarian(date);
                    }}
                    onOpenRangePicker={() => setIsRangePickerOpen(true)}
                    onChangeViewScope={(scope) => {
                      setViewScope(scope);
                      if (scope === 'day') setIsRangePickerOpen(false);
                    }}
                    onSelectDay={(date) => setSelectedDay(date)}
                    summary={summary}
                    data={data}
                    activeMonth={activeMonth}
                    activeDay={activeDay}
                    activeMonthDates={activeMonthDates}
                    viewScope={viewScope}
                  />
                ) : activeBagianPageCategory ? (
                  <BagianDetailPage
                    activeBagian={activeBagianPageCategory}
                    mode={bagianPageMode}
                    onChangeMode={setBagianPageMode}
                    onSelectBagian={(cat) => {
                      setActiveBagianPageCategory(cat);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onBackToBeranda={() => {
                      setActiveBagianPageCategory(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenProductInCekBarang={(name) => {
                      resetBerandaSubPages();
                      handlePickProduct(name);
                    }}
                    onOpenDayInHarian={(date) => {
                      resetBerandaSubPages();
                      handleOpenDayInHarian(date);
                    }}
                    onOpenRangePicker={() => setIsRangePickerOpen(true)}
                    onChangeViewScope={(scope) => {
                      setViewScope(scope);
                      if (scope === 'day') setIsRangePickerOpen(false);
                    }}
                    summary={summary}
                    data={data}
                    activeMonth={activeMonth}
                    activeDay={activeDay}
                    viewScope={viewScope}
                  />
                ) : activePrioritasPageProduct ? (
                  <PrioritasDetailPage
                    selectedProductName={activePrioritasPageProduct}
                    mode={rankMode}
                    onChangeMode={setRankMode}
                    onSelectProductName={(name) => {
                      setActivePrioritasPageProduct(name);
                    }}
                    onBackToBeranda={() => {
                      setActivePrioritasPageProduct(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenProductInCekBarang={(name) => {
                      resetBerandaSubPages();
                      handlePickProduct(name);
                    }}
                    onOpenDayInHarian={(date) => {
                      resetBerandaSubPages();
                      handleOpenDayInHarian(date);
                    }}
                    onOpenRangePicker={() => setIsRangePickerOpen(true)}
                    onChangeViewScope={(scope) => {
                      setViewScope(scope);
                      if (scope === 'day') setIsRangePickerOpen(false);
                    }}
                    summary={summary}
                    data={data}
                    activeMonth={activeMonth}
                    activeDay={activeDay}
                    viewScope={viewScope}
                  />
                ) : (
                  <>
                {(() => {
                  const totalUniqueProducts = Math.max(
                    1,
                    Object.keys(summary.productMap).length
                  );
                  const accuracyPct = Math.round(
                    (summary.pasProductCount / totalUniqueProducts) * 100
                  );
                  const activeDaysStat = summary.dailyStats.filter((d) =>
                    viewScope === 'month'
                      ? true
                      : summary.activeDates.includes(d.date)
                  );
                  const chartDays =
                    activeDaysStat.length > 0
                      ? activeDaysStat
                      : summary.dailyStats;

                  // Max value for Diverging Daily Chart (Lebih up, Kurang down)
                  const maxDailySideVal = Math.max(
                    1,
                    ...chartDays.map((d) =>
                      Math.max(Math.abs(d.negVal), Math.abs(d.posVal))
                    )
                  );

                  const selectedDailyBar =
                    chartDays.find((d) => d.date === activeBarDate) ??
                    (highlightedBarStat &&
                    chartDays.some((d) => d.date === highlightedBarStat.date)
                      ? highlightedBarStat
                      : chartDays[chartDays.length - 1] ?? null);

                  const worstMinusDay =
                    chartDays.length > 0
                      ? chartDays.reduce(
                          (worst, cur) =>
                            cur.negVal < worst.negVal ? cur : worst,
                          chartDays[0]
                        )
                      : null;

                  const bestPlusDay =
                    chartDays.length > 0
                      ? chartDays.reduce(
                          (best, cur) =>
                            cur.negVal + cur.posVal >
                            best.negVal + best.posVal
                              ? cur
                              : best,
                          chartDays[0]
                        )
                      : null;

                  const avgDailyNeg =
                    chartDays.length > 0
                      ? summary.totalNeg / chartDays.length
                      : 0;
                  const avgDailyPos =
                    chartDays.length > 0
                      ? summary.totalPos / chartDays.length
                      : 0;

                  // Rincian Per Keperluan (4 Operational Buckets: Bahan Makanan, Kemasan, Bahan Minuman, Operasional)
                  const keperluanBuckets = KEPERLUAN_GROUP_DEFINITIONS.map(
                    (def) => ({
                      ...def,
                      negVal: 0,
                      posVal: 0,
                      netVal: 0,
                      negItems: [] as (typeof summary.topDeficits)[number][],
                      posItems: [] as (typeof summary.topSurpluses)[number][],
                      totalCount: 0,
                    })
                  );
                  const bucketById = Object.fromEntries(
                    keperluanBuckets.map((b) => [b.id, b])
                  ) as Record<
                    KeperluanGroupMeta['id'],
                    (typeof keperluanBuckets)[number]
                  >;

                  for (const prod of Object.values(summary.productMap)) {
                    const gid = classifyItemKeperluanGroup(
                      prod.name,
                      prod.category,
                      prod.subcategory
                    );
                    const bucket = bucketById[gid];
                    bucket.totalCount++;
                    bucket.negVal += prod.negVal;
                    bucket.posVal += prod.posVal;
                    bucket.netVal += prod.netVal;
                    if (prod.negVal < -0.5) {
                      bucket.negItems.push(prod);
                    }
                    if (prod.posVal > 0.5) {
                      bucket.posItems.push(prod);
                    }
                  }

                  for (const b of keperluanBuckets) {
                    b.negItems.sort((a, c) => a.negVal - c.negVal);
                    b.posItems.sort((a, c) => c.posVal - a.posVal);
                  }

                  const totalKeperluanModeAbs =
                    keperluanBuckets.reduce(
                      (acc, b) =>
                        acc +
                        (purposeRankMode === 'neg'
                          ? Math.abs(b.negVal)
                          : Math.abs(b.posVal)),
                      0
                    ) || 1;

                  const sortedKeperluanBuckets = [...keperluanBuckets].sort(
                    (a, b) =>
                      purposeRankMode === 'neg'
                        ? Math.abs(b.negVal) - Math.abs(a.negVal)
                        : Math.abs(b.posVal) - Math.abs(a.posVal)
                  );

                  // Category Donut Breakdown matching Reference Image (Purple, Blue, Mint-Green, Amber-Orange, Rose-Pink)
                  const donutPalette = [
                    {
                      color: '#9333EA',
                      gradStart: '#C084FC',
                      gradEnd: '#7C3AED',
                      sphereGrad:
                        'radial-gradient(circle at 32% 28%, #E9D5FF 0%, #A855F7 48%, #6B21A8 100%)',
                      sphereShadow: '0 0 10px rgba(168, 85, 247, 0.55)',
                    },
                    {
                      color: '#2563EB',
                      gradStart: '#38BDF8',
                      gradEnd: '#1D4ED8',
                      sphereGrad:
                        'radial-gradient(circle at 32% 28%, #BAE6FD 0%, #3B82F6 48%, #1E40AF 100%)',
                      sphereShadow: '0 0 10px rgba(59, 130, 246, 0.55)',
                    },
                    {
                      color: '#10B981',
                      gradStart: '#34D399',
                      gradEnd: '#059669',
                      sphereGrad:
                        'radial-gradient(circle at 32% 28%, #A7F3D0 0%, #10B981 48%, #065F46 100%)',
                      sphereShadow: '0 0 10px rgba(16, 185, 129, 0.55)',
                    },
                    {
                      color: '#F97316',
                      gradStart: '#FBBF24',
                      gradEnd: '#EA580C',
                      sphereGrad:
                        'radial-gradient(circle at 32% 28%, #FDE68A 0%, #F97316 48%, #9A3412 100%)',
                      sphereShadow: '0 0 10px rgba(249, 115, 22, 0.55)',
                    },
                    {
                      color: '#EC4899',
                      gradStart: '#F472B6',
                      gradEnd: '#DB2777',
                      sphereGrad:
                        'radial-gradient(circle at 32% 28%, #FBCFE8 0%, #EC4899 48%, #9D174D 100%)',
                      sphereShadow: '0 0 10px rgba(236, 72, 153, 0.55)',
                    },
                  ];
                  const topCategories = summary.categoryStats.slice(0, 5);
                  const totalCatAbs =
                    topCategories.reduce(
                      (acc, c) => acc + Math.abs(c.negVal) + Math.abs(c.posVal),
                      0
                    ) || 1;
                  let cumulativeDeg = 0;
                  const categorySlices = topCategories.map((c, idx) => {
                    const weight =
                      Math.abs(c.negVal) + Math.abs(c.posVal);
                    const pct = Math.max(
                      1,
                      Math.round((weight / totalCatAbs) * 100)
                    );
                    const deg = (weight / totalCatAbs) * 360;
                    const startDeg = cumulativeDeg;
                    cumulativeDeg += deg;
                    const pal = donutPalette[idx % donutPalette.length];
                    return {
                      category: c.category,
                      pct,
                      netVal: c.netVal,
                      negVal: c.negVal,
                      color: pal.color,
                      gradStart: pal.gradStart,
                      gradEnd: pal.gradEnd,
                      sphereGrad: pal.sphereGrad,
                      sphereShadow: pal.sphereShadow,
                      startDeg,
                      endDeg: cumulativeDeg,
                    };
                  });

                  // Helper to build SVG annular sector path for each donut slice
                  const buildDonutArcPath = (
                    startAngleDeg: number,
                    endAngleDeg: number,
                    outerR: number,
                    innerR: number,
                    cx = 110,
                    cy = 110
                  ) => {
                    const clampedSpan = Math.min(
                      359.95,
                      Math.max(0.5, endAngleDeg - startAngleDeg)
                    );
                    const sRad = ((startAngleDeg - 90) * Math.PI) / 180;
                    const eRad =
                      ((startAngleDeg + clampedSpan - 90) * Math.PI) / 180;
                    const x1Out = cx + outerR * Math.cos(sRad);
                    const y1Out = cy + outerR * Math.sin(sRad);
                    const x2Out = cx + outerR * Math.cos(eRad);
                    const y2Out = cy + outerR * Math.sin(eRad);
                    const x1In = cx + innerR * Math.cos(eRad);
                    const y1In = cy + innerR * Math.sin(eRad);
                    const x2In = cx + innerR * Math.cos(sRad);
                    const y2In = cy + innerR * Math.sin(sRad);
                    const largeArc = clampedSpan > 180 ? 1 : 0;
                    return [
                      `M ${x1Out.toFixed(2)} ${y1Out.toFixed(2)}`,
                      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2Out.toFixed(2)} ${y2Out.toFixed(2)}`,
                      `L ${x1In.toFixed(2)} ${y1In.toFixed(2)}`,
                      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x2In.toFixed(2)} ${y2In.toFixed(2)}`,
                      'Z',
                    ].join(' ');
                  };

                  const allProductsList = Object.values(summary.productMap);
                  const negOnlyProducts = allProductsList
                    .filter((p) => p.negVal < -0.5)
                    .sort((a, b) => a.negVal - b.negVal);
                  const posOnlyProducts = allProductsList
                    .filter((p) => p.posVal > 0.5)
                    .sort((a, b) => b.posVal - a.posVal);

                  const rankedItems = (
                    rankMode === 'neg' ? negOnlyProducts : posOnlyProducts
                  ).slice(0, 10);
                  const totalRankedAbs =
                    (rankMode === 'neg'
                      ? Math.abs(summary.totalNeg)
                      : Math.abs(summary.totalPos)) || 1;

                  const accPctNum = summary.totalRowsCount
                    ? (summary.totalPasRowsCount / summary.totalRowsCount) * 100
                    : 0;
                  const accExact = summary.totalRowsCount
                    ? Number(accPctNum.toFixed(2)).toLocaleString('id-ID')
                    : '0';

                  const openKpiPage = (page: BerandaKpiPageType) => {
                    resetBerandaSubPages();
                    setActiveBerandaKpiPage(page);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  };

                  return (
                    <BerandaDashboardView
                      periodLabel={
                        viewScope === 'day'
                          ? formatDateId(activeDay)
                          : formatDateRangeFullLabel(
                              activeRange.start,
                              activeRange.end
                            )
                      }
                      branchName={berandaPnlReport?.branchName}
                      activeDaysCount={summary.activeDates.length}
                      totalRowsCount={summary.totalRowsCount}
                      totalPasRowsCount={summary.totalPasRowsCount}
                      dailyStats={chartDays}
                      onOpenDayInHarian={handleOpenDayInHarian}
                      totalNeg={summary.totalNeg}
                      totalPos={summary.totalPos}
                      netTotal={summary.netTotal}
                      negProductsCount={negOnlyProducts.length}
                      posProductsCount={posOnlyProducts.length}
                      pasProductCount={summary.pasProductCount}
                      totalUniqueProducts={totalUniqueProducts}
                      accExact={accExact}
                      accPctNum={accPctNum}
                      purposeRankMode={purposeRankMode}
                      onChangePurposeRankMode={setPurposeRankMode}
                      sortedKeperluanBuckets={sortedKeperluanBuckets.map((b) => ({
                        id: b.id,
                        title: b.title,
                        indicationNeg: b.indicationNeg,
                        indicationPos: b.indicationPos,
                        negVal: b.negVal,
                        posVal: b.posVal,
                        negItemsCount: b.negItems.length,
                        posItemsCount: b.posItems.length,
                      }))}
                      totalKeperluanModeAbs={totalKeperluanModeAbs}
                      rankMode={rankMode}
                      onChangeRankMode={setRankMode}
                      rankedItems={rankedItems.map((it) => ({
                        name: it.name,
                        code: it.code,
                        category: it.category,
                        negVal: it.negVal,
                        posVal: it.posVal,
                        netVal: it.netVal,
                        negDays: it.negDays,
                        posDays: it.posDays,
                      }))}
                      totalRankedAbs={totalRankedAbs}
                      categorySlices={categorySlices.map((s) => ({
                        category: s.category,
                        pct: s.pct,
                        negVal: s.negVal,
                        netVal: s.netVal,
                      }))}
                      pnlReport={berandaPnlReport}
                      pnlMonthCount={pnlReportList.length}
                      onOpenDatePicker={() => setIsRangePickerOpen(true)}
                      onOpenKpiPage={openKpiPage}
                      onOpenKeperluan={(id) => {
                        resetBerandaSubPages();
                        setActiveKeperluanPageId(id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onOpenBagian={(category) => {
                        resetBerandaSubPages();
                        setBagianPageMode('neg');
                        setActiveBagianPageCategory(category);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onOpenPrioritas={(productName) => {
                        resetBerandaSubPages();
                        setActivePrioritasPageProduct(productName);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onOpenProfitLoss={(reportId) => {
                        if (reportId) setSelectedPnlMonth(reportId);
                        setActiveTab('labarugi');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onOpenPnlMetricDetail={(metric) => {
                        resetBerandaSubPages();
                        setActiveBerandaPnlMetric(metric);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onUploadClick={() => fileInputRef.current?.click()}
                      onOpenInfo={setActiveInfoKey}
                    />
                  );
                })()}
                  </>
                )}
              </div>
            );
          })()}

        {/* PAGE 2: LAPORAN HARIAN */}
        {activeTab === 'harian' && (
          <div className="space-y-5">
            {!summary ? (
              <EmptyStateCard
                onUploadClick={() => {
                  setActiveTab('pengaturan');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : (
              <HarianV2
                summary={summary}
                data={data}
                activeMonth={activeMonth}
                allMonths={allMonths}
                viewScope={viewScope}
                activeDay={activeDay}
                activeRange={activeRange}
                onSetScope={(sc) => { setViewScope(sc); if (sc === 'day') setIsRangePickerOpen(false); }}
                onSelectDay={(d) => setSelectedDay(d)}
                onSelectMonth={(m) => handleSelectMonth(m)}
                onOpenRangePicker={() => setIsRangePickerOpen(true)}
                onOpenInfo={(k) => setActiveInfoKey(k)}
                resetKey={navResetTick}
              />
            )}
          </div>
        )}

        {/* PAGE 4: CEK BARANG */}
        {activeTab === 'barang' && (
          <div className="space-y-5">
            {!summary ? (
              <EmptyStateCard
                onUploadClick={() => {
                  setActiveTab('pengaturan');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : (
              <BarangV2
                summary={summary}
                data={data}
                activeMonth={activeMonth}
                allMonths={allMonths}
                viewScope={viewScope}
                activeDay={activeDay}
                activeRange={activeRange}
                onSetScope={(sc) => { setViewScope(sc); if (sc === 'day') setIsRangePickerOpen(false); }}
                onSelectDay={(d) => setSelectedDay(d)}
                onSelectMonth={(m) => handleSelectMonth(m)}
                onOpenRangePicker={() => setIsRangePickerOpen(true)}
                onOpenInfo={(k) => setActiveInfoKey(k)}
                selected={effectiveSelectedProduct}
                onSelect={(n) => setSelectedProduct(n)}
                resetKey={navResetTick}
              />
            )}
          </div>
        )}

        {/* PAGE 5: PENGATURAN (MindFlow Profile & Settings Style — Lengkap Inline) */}
        {activeTab === 'pengaturan' && (
          <div className="acct-root max-w-3xl mx-auto space-y-4">
            {/* Profile / Outlet Header Card */}
            <section className="mf-hero-card space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-[#7EE844] text-[#081209] font-display font-extrabold text-[20px] grid place-items-center shrink-0 shadow-[0_8px_22px_-6px_rgba(126,232,68,0.55)]">
                  {(berandaPnlReport?.branchName || 'Wizzmie Store')
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join('') || 'WM'}
                </div>
                <div className="min-w-0">
                  <h1 className="acct-h1 text-[19px] sm:text-[22px] acct-ink leading-snug">
                    {berandaPnlReport?.branchName || 'Stokku Outlet'}
                  </h1>
                  <p className="text-[12.5px] acct-muted mt-0.5 leading-snug">
                    Pusat Data Akuntansi, Upload Laporan Excel/CSV & Preferensi Tampilan
                  </p>
                </div>
              </div>

              {/* 3 Profile Counters (just like MindFlow Screen 08) */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="mf-metric-cell text-center">
                  <div className="acct-num text-[20px] sm:text-[22px] font-extrabold acct-lime leading-none">
                    {allDates.length}
                  </div>
                  <div className="text-[11.5px] font-semibold acct-ink mt-1.5">
                    Hari Opname
                  </div>
                  <div className="text-[10.5px] acct-muted mt-0.5">
                    {allMonths.length} bulan tersimpan
                  </div>
                </div>
                <div className="mf-metric-cell text-center">
                  <div className="acct-num text-[20px] sm:text-[22px] font-extrabold acct-ink leading-none">
                    {pnlReportList.length}
                  </div>
                  <div className="text-[11.5px] font-semibold acct-ink mt-1.5">
                    Laba Rugi
                  </div>
                  <div className="text-[10.5px] acct-muted mt-0.5">
                    periode P&L aktif
                  </div>
                </div>
                <div className="mf-metric-cell text-center">
                  <div className="acct-num text-[20px] sm:text-[22px] font-extrabold acct-ink leading-none">
                    {kedatanganItems.length}
                  </div>
                  <div className="text-[11.5px] font-semibold acct-ink mt-1.5">
                    Kedatangan
                  </div>
                  <div className="text-[10.5px] acct-muted mt-0.5">
                    item jadwal PO
                  </div>
                </div>
              </div>
            </section>

            {/* Upload Laporan Excel / CSV */}
            <section className="mf-card space-y-3">
              <div>
                <h2 className="acct-h2 text-[15px] acct-ink">
                  Upload File Excel / CSV (Otomatis Terdeteksi)
                </h2>
                <p className="text-[12.5px] acct-muted mt-1 leading-relaxed">
                  Mendukung Stock Opname harian (bisa unggah 1 sampai 30 file per tanggal sekaligus tanpa data tertimpa), Profit &amp; Loss Consolidation, dan laporan POS (Recapitulation, Daily Sales, Material Usage).
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="acct-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-[13.5px] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Pilih File Excel / CSV</span>
              </button>
            </section>

            {/* Scan Foto PO Kedatangan */}
            <section className="mf-card">
              <PengaturanPoImageUploader
                onItemsAdded={(newItems, summaryText) => {
                  handleUpdateKedatanganItems((prev) => [...prev, ...newItems]);
                  setStatus({ text: summaryText });
                }}
                onOpenKedatanganMenu={() => {
                  setActiveTab('kedatangan');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </section>

            {/* Preferensi Tema */}
            <section className="acct-sheet overflow-hidden">
              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                className="acct-tap-row"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--acct-lime-soft)] border border-[var(--acct-lime-border)] flex items-center justify-center shrink-0">
                    {isDark ? (
                      <Sun className="w-4 h-4 acct-lime" />
                    ) : (
                      <Moon className="w-4 h-4 acct-lime" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold acct-ink">
                      Tema Tampilan Layar
                    </div>
                    <div className="text-[12px] acct-muted leading-snug mt-0.5">
                      Saat ini: {isDark ? 'Mode Gelap (Obsidian Lime)' : 'Mode Terang (Emerald Light)'}
                    </div>
                  </div>
                </div>
                <span className="text-[12.5px] font-bold acct-lime shrink-0">
                  Ubah
                </span>
              </button>
            </section>

            {/* Panduan Lengkap Istilah Akuntansi & Stok — Langsung Terbaca Tanpa Popup */}
            <section className="mf-card space-y-3">
              <div>
                <h2 className="acct-h2 text-[15px] acct-ink">
                  Panduan Istilah Akuntansi &amp; Stock Opname
                </h2>
                <p className="text-[12px] acct-muted mt-0.5">
                  Penjelasan bahasa sederhana agar mudah dipahami seluruh tim outlet.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="mf-metric-cell space-y-1">
                  <div className="text-[12.5px] font-bold acct-lime">Penjualan Bersih (Net Sales)</div>
                  <p className="text-[12px] acct-sec leading-relaxed">
                    Total omzet penjualan setelah dikurangi diskon dan promo. Ini adalah dasar perhitungan seluruh persentase biaya.
                  </p>
                </div>
                <div className="mf-metric-cell space-y-1">
                  <div className="text-[12.5px] font-bold acct-ink">Modal Bahan (HPP / COGS)</div>
                  <p className="text-[12px] acct-sec leading-relaxed">
                    Total biaya bahan baku makanan, minuman, dan kemasan yang terpakai untuk menghasilkan penjualan pada periode berjalan.
                  </p>
                </div>
                <div className="mf-metric-cell space-y-1">
                  <div className="text-[12.5px] font-bold acct-neg">Selisih Minus (Kurang)</div>
                  <p className="text-[12px] acct-sec leading-relaxed">
                    Stok fisik di gudang lebih sedikit dibanding catatan sistem (Fisik &lt; Sistem). Menandakan potensi waste, salah takar, atau barang keluar belum tercatat.
                  </p>
                </div>
                <div className="mf-metric-cell space-y-1">
                  <div className="text-[12.5px] font-bold acct-pos">Selisih Plus (Lebih)</div>
                  <p className="text-[12px] acct-sec leading-relaxed">
                    Stok fisik di gudang lebih banyak dibanding catatan sistem (Fisik &gt; Sistem). Biasanya karena barang datang belum di-input ke sistem atau salah hitung.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* PAGE: KEDATANGAN (Info Barang Kedatangan PO) */}
        {activeTab === 'kedatangan' && (
          <KedatanganView
            items={kedatanganItems}
            onChangeItems={handleUpdateKedatanganItems}
            resetKey={navResetTick}
            onGoToPengaturan={() => {
              setActiveTab('pengaturan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {/* PAGE: LABA RUGI (Profit Loss, % dari Net Sales) */}
        {activeTab === 'labarugi' && (
          <ProfitLossView
            pnlData={pnlData}
            activeMonth={selectedPnlMonth}
            onSelectMonth={setSelectedPnlMonth}
            onDeleteMonth={handleDeletePnlMonth}
            onOpenInfo={setActiveInfoKey}
          />
        )}

        {/* PAGE: PO BAHAN (Kalkulator PO Bahan Harian) */}
        {activeTab === 'po' && (
          <PoBahanView
            stockData={data}
            kedatanganItems={kedatanganItems}
            externalSyncTick={poSyncTick}
            onStoreUpdated={() => setPoSyncTick((t) => t + 1)}
          />
        )}

        {/* PAGE: PEMAKAIAN BAHAN (Riwayat Harian Bahan Non-PO) */}
        {activeTab === 'pemakaian' && (
          <PemakaianBahanView
            externalSyncTick={poSyncTick}
            onGoToPo={() => setActiveTab('po')}
            onPoDataUpdated={() => setPoSyncTick((t) => t + 1)}
          />
        )}
        </motion.div>
      </main>
      </div>
      </div>

      {/* Pop-up Pemilihan Tanggal & Bulan setelah Upload Profit Loss Consolidation */}
      <PnlPeriodPickerModal
        item={pendingPnlQueue[0] ?? null}
        queueIndex={Math.max(
          0,
          pendingPnlBatchTotal - pendingPnlQueue.length
        )}
        queueTotal={Math.max(1, pendingPnlBatchTotal)}
        existingPnlData={pnlData}
        defaultMonthKey={activeMonth || pnlMonths[pnlMonths.length - 1] || '2026-11'}
        onConfirm={handleConfirmPnlPeriod}
        onCancel={handleCancelPnlPeriod}
      />

      {/* Global Date Range Pop-up Modal (Copied from Menu Pengaturan Period Picker) */}
      {activeMonth && (
        <DateRangePicker
          monthKey={activeMonth}
          allMonths={allMonths}
          onSelectMonth={(m) => {
            handleSelectMonth(m);
            setCategoryFilter('ALL');
            setPurposeFilter('ALL');
          }}
          availableDates={activeMonthDates}
          allAvailableDates={allDates}
          rangeStart={viewScope === 'day' && activeDay ? activeDay : activeRange.start}
          rangeEnd={viewScope === 'day' && activeDay ? activeDay : activeRange.end}
          isOpen={isRangePickerOpen}
          onOpenChange={setIsRangePickerOpen}
          onConfirm={(start, end) => {
            const targetMonth = start.slice(0, 7);
            if (targetMonth && targetMonth !== activeMonth) {
              setSelectedMonth(targetMonth);
              setCategoryFilter('ALL');
              setPurposeFilter('ALL');
            }
            setDateRange({ start, end });
            if (start === end) {
              setSelectedDay(start);
              setViewScope('day');
            } else {
              setViewScope('range');
            }
            setIsRangePickerOpen(false);
          }}
        />
      )}

      {/* Global Info Guide Modal */}
      <InfoDialog
        guideKey={activeInfoKey}
        onClose={() => setActiveInfoKey(null)}
      />

      {/* Beranda Detail Modals (Kekurangan / Kelebihan / Hasil Gabungan) */}
      <BerandaDetailModal
        modalType={berandaModal}
        onChangeModalType={setBerandaModal}
        onClose={() => setBerandaModal(null)}
        onOpenProductInCekBarang={(name) => {
          setBerandaModal(null);
          handlePickProduct(name);
        }}
        onOpenDayInHarian={(date) => {
          setBerandaModal(null);
          handleOpenDayInHarian(date);
        }}
        summary={summary}
        data={data}
        activeMonth={activeMonth}
        activeDay={activeDay}
        viewScope={viewScope}
      />
      </div>
    </LenisGsapProvider>
  );
}

function EmptyStateCard({
  onUploadClick,
}: {
  onUploadClick: () => void;
}) {
  return (
    <div className="acct-root">
      <section className="acct-sheet p-6 sm:p-8 space-y-4">
        <div className="space-y-1.5 max-w-xl">
          <div className="text-[11px] font-bold uppercase tracking-wider acct-cobalt">
            Audit Stok & Keuangan
          </div>
          <h1 className="acct-h1 text-[20px] sm:text-[24px] acct-ink">
            Pantau Stok Gudang & Laba Rugi dengan Mudah
          </h1>
          <p className="text-[13px] acct-sec leading-relaxed">
            Upload file Excel Stock Opname harian atau Profit Loss melalui menu <strong>Pengaturan</strong>. Sistem langsung menghitung barang kurang, barang lebih, dan ringkasan keuangan dengan bahasa sederhana.
          </p>
        </div>
        <div>
          <button
            type="button"
            onClick={onUploadClick}
            className="acct-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload File di Pengaturan</span>
          </button>
        </div>
      </section>
    </div>
  );
}

function ReadableStockRow({
  title,
  subtitle,
  dateLabel,
  defaultExpanded = false,
  meta,
  onTitleClick,
}: {
  title: string;
  subtitle?: string;
  dateLabel?: string;
  defaultExpanded?: boolean;
  meta: ConvertedStockRow;
  onTitleClick?: () => void;
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isFormulaOpen, setIsFormulaOpen] = useState(false);
  const { row } = meta;
  const sysQty = row[2];
  const opQty = row[3];
  const diffQty = row[4];
  const valUnit = row[5];
  const diffVal = row[6];
  const unit = row[1];
  const category = row[8];
  const productCode = row[13];
  const subcategory = row[14];

  const state =
    diffQty < -1e-9 || diffVal < -0.5
      ? 'neg'
      : diffQty > 1e-9 || diffVal > 0.5
      ? 'pos'
      : 'eq';
  const itemSpec = getItemPackagingSpec(row[0]);

  const selisihDetailText =
    state === 'eq' ? '' : formatCompactContainerDiff(diffQty, unit, row[0]);

  const subtitleText =
    subtitle ??
    ([
      productCode ? `Kode: ${productCode}` : '',
      category
        ? subcategory && subcategory !== category
          ? `${category} / ${subcategory}`
          : category
        : '',
    ]
      .filter(Boolean)
      .join(' · ') ||
      'Stok Opname Harian');

  const packagingDisplay = itemSpec?.specText || '-';

  const outerFileDiff =
    state === 'eq'
      ? `0 ${unit}`
      : formatOuterContainerDiff(diffQty, unit, row[0], meta);

  const fileDateSummaryLine = dateLabel
    ? `${dateLabel} : Di file ${outerFileDiff}`
    : `Di file ${outerFileDiff}`;

  return (
    <>
      <article
        className="bg-white dark:bg-[#241E19] border border-[#F8C8B6] dark:border-[#3E3731] rounded-2xl overflow-hidden shadow-sm transition-all duration-200"
        data-purpose="inventory-item"
      >
        <div className="p-3.5 sm:p-4">
          {/* Top Row: Product Name & Diff Status Tag */}
          <div className={`flex justify-between items-start gap-2 ${isExpanded ? 'mb-2.5' : ''}`}>
            <div className="pr-2 min-w-0">
              {onTitleClick ? (
                <button
                  type="button"
                  onClick={onTitleClick}
                  className="text-sm sm:text-[15px] font-bold text-[#451300] dark:text-[#FBF6F1] hover:text-[#BE490C] dark:hover:text-[#ACE25B] leading-snug text-left break-words cursor-pointer"
                >
                  {title}
                </button>
              ) : (
                <h2 className="text-sm sm:text-[15px] font-bold text-[#451300] dark:text-[#FBF6F1] leading-snug break-words">
                  {title}
                </h2>
              )}
              <span className="block text-[10px] sm:text-[11px] text-[#924D32] dark:text-[#BEB6AC] mt-0.5">
                {subtitleText}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsFormulaOpen(true)}
              title="Ketuk untuk lihat rumus lengkap selisih"
              className="text-right shrink-0 tabular-nums rounded-lg px-1.5 py-1 -mr-1.5 -mt-1 hover:bg-[#FAF6F1] dark:hover:bg-[#312A25]/70 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-end space-x-1.5">
                <span
                  className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full leading-none tracking-wide ${
                    state === 'neg'
                      ? 'bg-rose-500 dark:bg-[#FF5B62] text-white'
                      : state === 'pos'
                      ? 'bg-emerald-500 dark:bg-[#16D6A0] text-white dark:text-[#140F0B]'
                      : 'bg-[#ECE7E2] dark:bg-[#312A25] text-[#6B2300] dark:text-[#BEB6AC]'
                  }`}
                >
                  {state === 'neg' ? 'MINUS' : state === 'pos' ? 'LEBIH' : 'PAS'}
                </span>
                <span
                  className={`text-xs sm:text-sm font-bold group-hover:underline ${
                    state === 'neg'
                      ? 'text-rose-600 dark:text-[#FF5B62]'
                      : state === 'pos'
                      ? 'text-emerald-600 dark:text-[#16D6A0]'
                      : 'text-[#814730] dark:text-[#BEB6AC]'
                  }`}
                >
                  {formatQty(Math.abs(diffQty))} {unit}
                </span>
              </div>
              <div
                className={`text-[11px] sm:text-xs font-semibold mt-0.5 tracking-tight font-mono ${
                  state === 'neg'
                    ? 'text-rose-600 dark:text-[#FF5B62]'
                    : state === 'pos'
                    ? 'text-emerald-600 dark:text-[#16D6A0]'
                    : 'text-[#814730] dark:text-[#BEB6AC]'
                }`}
              >
                {state === 'neg'
                  ? `- ${formatRupiah(diffVal)}`
                  : state === 'pos'
                  ? `+ ${formatRupiah(diffVal)}`
                  : 'Rp 0'}
              </div>
            </button>
          </div>

          {/* Expanded Section: Di Sistem ESB vs Hitungan Gudang + Quick Metrics Row */}
          {isExpanded && (
            <>
              <div className="grid grid-cols-2 gap-2 bg-[#FBF6F1] dark:bg-[#1C1611] p-2.5 rounded-xl border border-[#F6D6C9] dark:border-[#3E3731]/60 text-xs tabular-nums">
                <div className="flex items-center space-x-2">
                  <svg
                    className="w-4 h-4 text-[#BE490C] dark:text-[#C2B4A1] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC] leading-tight">
                      Di Sistem ESB
                    </p>
                    <p className="font-bold text-[#451300] dark:text-[#FBF6F1] text-xs sm:text-[13px] font-mono mt-0.5">
                      {formatQty(sysQty)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 border-l border-[#F6CFC0] dark:border-[#3E3731]/50 pl-2.5">
                  <svg
                    className="w-4 h-4 text-[#BE490C] dark:text-[#C2B4A1] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC] leading-tight">
                      Hitungan Gudang
                    </p>
                    <p className="font-bold text-[#451300] dark:text-[#FBF6F1] text-xs sm:text-[13px] font-mono mt-0.5">
                      {formatQty(opQty)} {unit}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 pt-2.5 mt-2.5 border-t border-[#F6D8CC] dark:border-[#3E3731]/60 text-xs tabular-nums">
              <div className="col-span-5 flex items-center space-x-1.5 min-w-0">
                <svg
                  className="w-3.5 h-3.5 text-[#BE490C] dark:text-[#ACE25B] shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
                <div className="min-w-0">
                  <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC] leading-tight">
                    Harga / Unit
                  </p>
                  <p className="font-bold text-[#451300] dark:text-[#FBF6F1] text-[11px] sm:text-xs font-mono mt-0.5 whitespace-nowrap">
                    {valUnit > 0 ? formatRupiah(valUnit, false) : '-'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFormulaOpen(true)}
                title="Ketuk untuk lihat rincian rumus selisih"
                className="col-span-7 flex items-center space-x-1.5 border-l border-[#F6CFC0] dark:border-[#3E3731]/50 pl-2 min-w-0 text-left rounded-lg py-0.5 -my-0.5 hover:bg-[#FAF6F1] dark:hover:bg-[#312A25]/70 transition-colors cursor-pointer group"
              >
                <svg
                  className="w-3.5 h-3.5 text-[#BE490C] dark:text-[#C2B4A1] shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC] leading-tight">
                    Selisih
                  </p>
                  <p
                    className={`font-bold text-[11px] sm:text-xs font-mono mt-0.5 min-h-[16px] whitespace-nowrap group-hover:underline ${
                      state === 'neg'
                        ? 'text-rose-600 dark:text-[#FF5B62]'
                        : state === 'pos'
                        ? 'text-emerald-600 dark:text-[#16D6A0]'
                        : 'text-[#814730] dark:text-[#BEB6AC]'
                    }`}
                  >
                    {selisihDetailText || 'Pas (0)'}
                  </p>
                </div>
              </button>
              </div>
            </>
          )}
        </div>

        {/* Disclosed Metadata Section */}
        {isExpanded && (
          <div
            className="bg-[#FDF8F3] dark:bg-[#312A25]/50 border-t border-[#F6D8CC] dark:border-[#3E3731] px-3.5 py-2.5 space-y-2 text-[11px]"
            data-purpose="item-expanded-metadata"
          >
            <div>
              <span className="block text-[9px] text-[#924D32] dark:text-[#BEB6AC]/80">
                Kemasan / Konversi:
              </span>
              <span className="text-[#451300] dark:text-[#FBF6F1] font-medium">
                {packagingDisplay}
              </span>
            </div>

            <div className="pt-2 border-t border-[#F6D8CC] dark:border-[#3E3731]/60 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] text-[#924D32] dark:text-[#BEB6AC] tabular-nums font-mono">
                {fileDateSummaryLine}
              </span>
              <button
                type="button"
                onClick={() => setIsFormulaOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEEAE2] hover:bg-[#FED6C7] dark:bg-[#C2B4A1]/15 dark:hover:bg-[#C2B4A1]/25 border border-[#FEBFA8] dark:border-[#C2B4A1]/30 text-[10px] font-bold text-[#8B3202] dark:text-[#C2B4A1] transition-colors cursor-pointer"
              >
                <span>Klik untuk rincian rumus</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {/* Toggle Button (Lihat Detail / Tutup Detail) */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="w-full py-1.5 px-3 bg-[#F7F3EE] hover:bg-[#ECE8E3] dark:bg-[#29221D] dark:hover:bg-[#312A25]/80 flex items-center justify-center space-x-1.5 text-[11px] text-[#672200] dark:text-[#BEB6AC] font-semibold border-t border-[#F6D8CC] dark:border-[#3E3731] transition-colors cursor-pointer"
          data-purpose="detail-toggle-button"
        >
          <span>{isExpanded ? 'Tutup Detail' : 'Lihat Detail'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              isExpanded ? 'rotate-180' : ''
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M19 9l-7 7-7-7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </button>
      </article>

      {isFormulaOpen && (
        <SelisihFormulaModal
          meta={meta}
          dateLabel={dateLabel}
          outerFileDiff={outerFileDiff}
          selisihDetailText={selisihDetailText}
          onClose={() => setIsFormulaOpen(false)}
        />
      )}
    </>
  );
}

function SelisihFormulaModal({
  meta,
  dateLabel,
  outerFileDiff,
  selisihDetailText,
  onClose,
}: {
  meta: ConvertedStockRow;
  dateLabel?: string;
  outerFileDiff: string;
  selisihDetailText: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const b = useMemo(() => buildSelisihFormulaBreakdown(meta), [meta]);
  const signSymbol = b.state === 'neg' ? '-' : b.state === 'pos' ? '+' : '';
  const statusWord =
    b.state === 'neg'
      ? 'MINUS (Stok Kurang)'
      : b.state === 'pos'
      ? 'LEBIH (Stok Lebih)'
      : 'PAS (Sesuai)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-lenis-prevent
      aria-label={`Rincian Rumus Selisih ${b.productName}`}
      className="s3-modal fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-sm overscroll-contain"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl bg-white dark:bg-[#16110D] border border-slate-200 dark:border-[#3E3731] rounded-t-3xl sm:rounded-3xl overflow-hidden max-h-[92vh] flex flex-col shadow-2xl"
      >
        {/* Premium Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-[#3E3731] bg-slate-50/90 dark:bg-[#120D0A] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/35 text-amber-700 dark:text-[#ACE25B]">
                Rincian Rumus Perhitungan
              </span>
              {dateLabel && (
                <span className="text-xs font-semibold text-slate-500 dark:text-[#BEB6AC]">
                  {dateLabel}
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-[#FBF6F1] leading-snug pt-0.5">
              {b.productName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#BEB6AC]">
              {b.productCode ? `Kode: ${b.productCode} · ` : ''}Bagian:{' '}
              {b.category}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup penjelasan rumus"
            className="w-9 h-9 rounded-xl bg-slate-200/70 dark:bg-[#2C2520] border border-slate-300/60 dark:border-[#47403A] text-slate-600 dark:text-[#FBF6F1] hover:opacity-80 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body with Generous Spacing */}
        <div
          data-modal-scroll
          className="p-5 sm:p-6 overflow-y-auto overscroll-contain space-y-5 text-xs sm:text-sm"
        >
          {/* Hero Summary Card */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border ${
              b.state === 'neg'
                ? 'bg-rose-50/90 dark:bg-[#191511] border-rose-200 dark:border-[#FF5B62]/40'
                : b.state === 'pos'
                ? 'bg-emerald-50/90 dark:bg-[#211D1A] border-emerald-200 dark:border-[#16D6A0]/40'
                : 'bg-slate-100 dark:bg-[#241E19] border-slate-200 dark:border-[#3E3731]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#BEB6AC]">
                Hasil Akhir Selisih
              </span>
              <span
                className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full tracking-wide ${
                  b.state === 'neg'
                    ? 'bg-rose-500 dark:bg-[#FF5B62] text-white'
                    : b.state === 'pos'
                    ? 'bg-emerald-500 dark:bg-[#16D6A0] text-white dark:text-[#140F0B]'
                    : 'bg-slate-300 dark:bg-[#312A25] text-slate-800 dark:text-[#FBF6F1]'
                }`}
              >
                {statusWord}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10 tabular-nums">
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-[#BEB6AC]">
                  Jumlah Selisih Fisik
                </span>
                <div
                  className={`text-lg sm:text-xl font-black font-mono mt-0.5 ${
                    b.state === 'neg'
                      ? 'text-rose-600 dark:text-[#FF5B62]'
                      : b.state === 'pos'
                      ? 'text-emerald-600 dark:text-[#16D6A0]'
                      : 'text-slate-800 dark:text-[#FBF6F1]'
                  }`}
                >
                  {signSymbol} {formatQty(Math.abs(b.diffQty))} {b.unit}
                </div>
                {selisihDetailText && (
                  <div className="text-xs font-semibold text-slate-600 dark:text-[#BEB6AC] font-mono mt-0.5">
                    Setara: {selisihDetailText}
                  </div>
                )}
              </div>

              <div className="sm:text-right sm:border-l sm:border-slate-200/70 dark:sm:border-white/10 sm:pl-4">
                <span className="block text-[11px] text-slate-500 dark:text-[#BEB6AC]">
                  Nilai Rupiah Selisih
                </span>
                <div
                  className={`text-lg sm:text-xl font-black font-mono mt-0.5 ${
                    b.state === 'neg'
                      ? 'text-rose-600 dark:text-[#FF5B62]'
                      : b.state === 'pos'
                      ? 'text-emerald-600 dark:text-[#16D6A0]'
                      : 'text-slate-600 dark:text-[#BEB6AC]'
                  }`}
                >
                  {b.state === 'eq'
                    ? 'Rp 0'
                    : `${signSymbol} ${formatRupiah(b.diffVal)}`}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#BEB6AC] font-mono mt-0.5">
                  Di file Excel: {outerFileDiff}
                </div>
              </div>
            </div>
          </div>

          {/* Step 1: Rumus Dasar Selisih */}
          <div className="bg-slate-50/90 dark:bg-[#241E19] border border-slate-200 dark:border-[#3E3731] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-sky-500/15 dark:bg-[#C2B4A1]/20 border border-sky-500/30 dark:border-[#C2B4A1]/30 text-sky-700 dark:text-[#C2B4A1] font-extrabold text-xs flex items-center justify-center shrink-0">
                1
              </span>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-[#FBF6F1] text-sm">
                  Cara Hitung Selisih Jumlah ({b.unit})
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-[#BEB6AC]">
                  Rumus: Hitungan Gudang dikurangi Di Sistem ESB
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#140F0B] border border-slate-200/80 dark:border-[#3E3731] rounded-xl p-3.5 font-mono text-xs sm:text-[13px] tabular-nums space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-sans text-slate-500 dark:text-[#BEB6AC]">
                  Hitungan Gudang (Fisik)
                </span>
                <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                  {formatQty(b.opQty)} {b.unit}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-sans text-slate-500 dark:text-[#BEB6AC]">
                  Di Sistem ESB
                </span>
                <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                  - {formatQty(b.sysQty)} {b.unit}
                </span>
              </div>
              <div className="border-t border-slate-200 dark:border-[#3E3731] pt-2.5 flex items-center justify-between gap-3">
                <span className="font-sans font-bold text-slate-800 dark:text-[#FBF6F1]">
                  Hasil Selisih
                </span>
                <span
                  className={`text-sm font-extrabold ${
                    b.state === 'neg'
                      ? 'text-rose-600 dark:text-[#FF5B62]'
                      : b.state === 'pos'
                      ? 'text-emerald-600 dark:text-[#16D6A0]'
                      : 'text-slate-900 dark:text-[#FBF6F1]'
                  }`}
                >
                  = {formatSignedQty(b.diffQty)} {b.unit}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-[#BEB6AC] leading-relaxed">
              {b.state === 'neg'
                ? `Penjelasan: Stok fisik di gudang lebih sedikit ${formatQty(
                    Math.abs(b.diffQty)
                  )} ${b.unit} dibandingkan catatan Sistem ESB.`
                : b.state === 'pos'
                ? `Penjelasan: Stok fisik di gudang lebih banyak ${formatQty(
                    Math.abs(b.diffQty)
                  )} ${b.unit} dibandingkan catatan Sistem ESB.`
                : 'Penjelasan: Stok fisik di gudang sudah sama persis dengan catatan Sistem ESB.'}
            </p>
          </div>

          {/* Step 2: Rumus Konversi Kemasan (Dus / Pack / Botol / Pcs) */}
          <div className="bg-slate-50/90 dark:bg-[#241E19] border border-slate-200 dark:border-[#3E3731] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-amber-500/15 dark:bg-[#ACE25B]/20 border border-amber-500/30 dark:border-[#ACE25B]/30 text-amber-700 dark:text-[#ACE25B] font-extrabold text-xs flex items-center justify-center shrink-0">
                2
              </span>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-[#FBF6F1] text-sm">
                  Cara Hitung Konversi Kemasan (Dus / Pack)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-[#BEB6AC]">
                  Mengubah {formatQty(Math.abs(b.diffQty))} {b.unit} ke satuan kemasan gudang
                </p>
              </div>
            </div>

            <div className="bg-amber-500/10 dark:bg-[#312A25]/80 border border-amber-500/25 dark:border-[#47403A] rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-xs text-slate-500 dark:text-[#BEB6AC]">
                Standar Kemasan Barang:
              </span>
              <strong className="text-xs sm:text-sm text-slate-900 dark:text-[#ACE25B]">
                {b.specText}
              </strong>
            </div>

            {b.conversionSteps.length > 0 ? (
              <div className="space-y-2.5">
                {b.conversionSteps.map((step, i) => (
                  <div
                    key={`${step.targetUnitLabel}-${i}`}
                    className="bg-white dark:bg-[#140F0B] border border-slate-200/80 dark:border-[#3E3731] rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-[#FBF6F1]">
                        Konversi ke {step.targetUnitLabel}
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-extrabold font-mono px-2.5 py-0.5 rounded-md ${
                          b.state === 'neg'
                            ? 'bg-rose-500/10 text-rose-600 dark:bg-[#FF5B62]/15 dark:text-[#FF5B62]'
                            : 'bg-emerald-500/10 text-emerald-600 dark:bg-[#16D6A0]/15 dark:text-[#16D6A0]'
                        }`}
                      >
                        {step.resultText}
                      </span>
                    </div>

                    <div className="bg-slate-50 dark:bg-[#1C1611] border border-slate-200/60 dark:border-[#3E3731]/60 rounded-lg px-3 py-2 font-mono text-xs tabular-nums flex items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-[#BEB6AC]">
                        {step.formulaText}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                        = {step.resultText}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-[#BEB6AC] leading-relaxed">
                      {step.explanationText}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-[#BEB6AC]">
                Barang ini menggunakan satuan dasar ({b.unit}) tanpa konversi dus/pack tambahan.
              </p>
            )}

            <div className="bg-white dark:bg-[#140F0B] border border-slate-200/80 dark:border-[#3E3731] rounded-xl p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-slate-800 dark:text-[#FBF6F1]">
                Asal Angka &ldquo;Di file {outerFileDiff}&rdquo;
              </div>
              {b.wasConvertedFromFile ? (
                <p className="text-xs text-slate-600 dark:text-[#BEB6AC] leading-relaxed">
                  Di file Excel asli, barang ini tercatat dalam satuan{' '}
                  <strong>{b.originalUnit}</strong> sebesar{' '}
                  <strong className="font-mono text-slate-900 dark:text-[#FBF6F1]">
                    {formatSignedQty(b.originalDiffQty)} {b.originalUnit}
                  </strong>
                  . Aplikasi mengalikan{' '}
                  <strong className="font-mono text-slate-900 dark:text-[#FBF6F1]">
                    {formatSignedQty(b.originalDiffQty)} × {b.originalFactor}
                  </strong>{' '}
                  agar tampil dalam satuan{' '}
                  <strong className="font-mono text-slate-900 dark:text-[#FBF6F1]">
                    {formatSignedQty(b.diffQty)} {b.unit}
                  </strong>
                  .
                </p>
              ) : (
                <p className="text-xs text-slate-600 dark:text-[#BEB6AC] leading-relaxed">
                  Angka{' '}
                  <strong className="font-mono text-slate-900 dark:text-[#FBF6F1]">
                    {outerFileDiff}
                  </strong>{' '}
                  adalah hasil konversi selisih{' '}
                  <strong className="font-mono text-slate-900 dark:text-[#FBF6F1]">
                    {formatSignedQty(b.diffQty)} {b.unit}
                  </strong>{' '}
                  ke satuan kemasan utama (2 angka di belakang koma sesuai standar laporan Excel).
                </p>
              )}
            </div>
          </div>

          {/* Step 3: Rumus Nilai Rupiah */}
          <div className="bg-slate-50/90 dark:bg-[#241E19] border border-slate-200 dark:border-[#3E3731] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/15 dark:bg-[#16D6A0]/20 border border-emerald-500/30 dark:border-[#16D6A0]/30 text-emerald-700 dark:text-[#16D6A0] font-extrabold text-xs flex items-center justify-center shrink-0">
                3
              </span>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-[#FBF6F1] text-sm">
                  Cara Hitung Nilai Rupiah
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-[#BEB6AC]">
                  Rumus: Jumlah Selisih dikali Harga Satuan
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#140F0B] border border-slate-200/80 dark:border-[#3E3731] rounded-xl p-3.5 font-mono text-xs sm:text-[13px] tabular-nums space-y-2.5">
              {b.wasConvertedFromFile && b.originalFactor > 1 ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-sans text-slate-500 dark:text-[#BEB6AC]">
                      Selisih di File ({b.originalUnit})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                      {formatSignedQty(b.originalDiffQty)} {b.originalUnit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-sans text-slate-500 dark:text-[#BEB6AC]">
                      Harga per {b.originalUnit}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                      × {formatRupiah(b.valUnit, false)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-sans text-slate-500 dark:text-[#BEB6AC]">
                      Jumlah Selisih ({b.unit})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                      {formatSignedQty(b.diffQty)} {b.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-sans text-slate-500 dark:text-[#BEB6AC]">
                      Harga / Unit ({b.unit})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-[#FBF6F1]">
                      × {formatRupiah(b.valUnit, false)}
                    </span>
                  </div>
                </>
              )}
              <div className="border-t border-slate-200 dark:border-[#3E3731] pt-2.5 flex items-center justify-between gap-3">
                <span className="font-sans font-bold text-slate-800 dark:text-[#FBF6F1]">
                  Total Nilai Selisih
                </span>
                <span
                  className={`text-sm font-extrabold ${
                    b.state === 'neg'
                      ? 'text-rose-600 dark:text-[#FF5B62]'
                      : b.state === 'pos'
                      ? 'text-emerald-600 dark:text-[#16D6A0]'
                      : 'text-slate-900 dark:text-[#FBF6F1]'
                  }`}
                >
                  ={' '}
                  {b.state === 'eq'
                    ? 'Rp 0'
                    : `${signSymbol} ${formatRupiah(b.diffVal)}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Button */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 dark:border-[#3E3731] bg-slate-50 dark:bg-[#120D0A] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-500 text-white font-extrabold text-xs sm:text-sm transition-colors shadow-sm cursor-pointer"
          >
            Tutup Rincian Rumus
          </button>
        </div>
      </div>
    </div>
  );
}

function BerandaProfitLossCard({
  report,
  monthCount,
  onOpenProfitLoss,
  onOpenMetricDetail,
  onUploadClick,
  onOpenInfo,
}: {
  report: PnlMonthReport | null;
  monthCount: number;
  onOpenProfitLoss: (monthKey?: string) => void;
  onOpenMetricDetail?: (metric: BerandaPnlMetricKey) => void;
  onUploadClick: () => void;
  onOpenInfo: (key: InfoGuideKey) => void;
}) {
  if (!report) {
    return (
      <MotionSection className="wizzmie-glass-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/15 border border-amber-300/60 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <h2 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                <GsapWordTitle text="Informasi Menu Laba Rugi" />
              </h2>
              <InfoButton guideKey="profitLoss" onOpen={onOpenInfo} />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300/85 leading-relaxed">
              Belum ada laporan Profit Loss yang diupload. Upload file Excel <strong>Profit Loss Consolidation (.xlsx / .xls)</strong> untuk melihat Net Sales (100%), Total COGS, Gross Profit, Biaya Operasional, Net Profit, serta analisa sederhana setiap pos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenProfitLoss()}
            className="btn-3d-soft px-3.5 py-2 text-xs font-semibold rounded-xl text-slate-700 dark:text-slate-200 flex items-center gap-1.5 min-h-[40px] whitespace-nowrap cursor-pointer"
          >
            <span>Buka Menu Laba Rugi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </MotionSection>
    );
  }

  const pct = (value: number) =>
    report.netSales > 0 ? (value / report.netSales) * 100 : 0;

  const isLoss = report.netProfit < 0;

  const metrics: {
    key: BerandaPnlMetricKey;
    label: string;
    sub: string;
    value: string;
    tone: string;
    box: string;
  }[] = [
    {
      key: 'netSales',
      label: 'Net Sales',
      sub: 'Acuan 100,00%',
      value: formatSignedRupiah(report.netSales),
      tone: 'text-[#1D4ED8] dark:text-white',
      box: 'btn-3d-soft hover:border-[#3B82F6] dark:hover:border-zinc-400',
    },
    {
      key: 'totalCogs',
      label: 'Total COGS',
      sub: `${formatPercentId(pct(report.totalCogs))} dari Net Sales`,
      value: formatSignedRupiah(report.totalCogs),
      tone: 'text-[#0F172A] dark:text-white',
      box: 'btn-3d-soft hover:border-[#3B82F6] dark:hover:border-zinc-400',
    },
    {
      key: 'grossProfit',
      label: 'Gross Profit',
      sub: `${formatPercentId(pct(report.grossProfit))} dari Net Sales`,
      value: formatSignedRupiah(report.grossProfit),
      tone: 'text-[#1D4ED8] dark:text-white',
      box: 'btn-3d-soft hover:border-[#3B82F6] dark:hover:border-zinc-400',
    },
    {
      key: 'totalOpex',
      label: 'Biaya Operasional',
      sub: `${formatPercentId(pct(report.totalOpex))} dari Net Sales`,
      value: formatSignedRupiah(report.totalOpex),
      tone: 'text-[#0F172A] dark:text-white',
      box: 'btn-3d-soft hover:border-[#3B82F6] dark:hover:border-zinc-400',
    },
    {
      key: 'netProfit',
      label: isLoss ? 'Net Loss (Rugi Bersih)' : 'Net Profit (Laba Bersih)',
      sub: `${formatPercentId(pct(report.netProfit))} dari Net Sales`,
      value: formatSignedRupiah(report.netProfit),
      tone: isLoss
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-emerald-600 dark:text-emerald-400',
      box: isLoss
        ? 'stat-badge-loss hover:border-rose-400 col-span-2 sm:col-span-1'
        : 'stat-badge-gain hover:border-emerald-400 col-span-2 sm:col-span-1',
    },
  ];

  return (
    <MotionSection className="wizzmie-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DBEAFE] dark:border-[#3F3F46]">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] dark:bg-[#27272A] border border-[#BFDBFE] dark:border-[#3F3F46] flex items-center justify-center text-[#1D4ED8] dark:text-white shrink-0">
            <Coins className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onOpenMetricDetail
                    ? onOpenMetricDetail('netSales')
                    : onOpenProfitLoss(report.id)
                }
                className="font-bold text-sm sm:text-base text-[#1D4ED8] dark:text-white leading-tight truncate hover:underline cursor-pointer text-left"
              >
                <GsapWordTitle
                  text={`Ringkasan Menu Laba Rugi · ${formatMonthId(
                    report.monthKey
                  )}`}
                />
              </button>
              <InfoButton guideKey="profitLoss" onOpen={onOpenInfo} />
            </div>
            <p className="text-[11px] sm:text-xs text-[#334155] dark:text-white mt-0.5 truncate">
              Periode {formatPnlPeriodRange(report)}
              {report.branchName ? ` · ${report.branchName}` : ''}
              {monthCount > 1 ? ` · ${monthCount} periode tersimpan` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenProfitLoss(report.id)}
          className="btn-3d-primary shrink-0 px-3.5 py-2 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all min-h-[38px] cursor-pointer"
        >
          <span>Buka Detail Laba Rugi</span>
          <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {metrics.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() =>
              onOpenMetricDetail
                ? onOpenMetricDetail(m.key)
                : onOpenProfitLoss(report.id)
            }
            className={`text-left rounded-xl border p-3.5 sm:p-4 space-y-1.5 transition-all cursor-pointer group ${m.box}`}
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#334155] dark:text-white truncate">
              <span className="truncate">{m.label}</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </div>
            <div
              className={`text-sm sm:text-base font-black font-mono tabular-nums tracking-wide break-words leading-relaxed ${m.tone}`}
            >
              {m.value}
            </div>
            <div className="text-[11px] text-[#334155] dark:text-white font-medium tabular-nums tracking-wide truncate">
              {m.sub}
            </div>
          </button>
        ))}
      </div>

      <p className="text-[11px] sm:text-xs text-[#334155] dark:text-white leading-relaxed">
        Ketuk salah satu kotak ringkasan di atas untuk membuka halaman rincian posnya, atau ketuk <strong>Buka Detail Laba Rugi</strong>.
      </p>
    </MotionSection>
  );
}
