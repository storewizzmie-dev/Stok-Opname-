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
      Math.round((Number(r[2]) || 0) * 1e4),
      Math.round((Number(r[3]) || 0) * 1e4),
      Math.round((Number(r[4]) || 0) * 1e4),
      Math.round((Number(r[5]) || 0) * 100),
      Math.round((Number(r[6]) || 0) * 100),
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
  const [isIslandHovered, setIsIslandHovered] = useState<boolean>(false);
  const [isMobileIslandOpen, setIsMobileIslandOpen] = useState<boolean>(false);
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

      for (const file of list) {
        const buffer = await file.arrayBuffer();
        const reportType = detectExcelReportType(buffer);

        if (reportType === 'po') {
          const parsedPo = parsePoExcelBuffer(buffer, file.name);
          const nextPoStore = mergeIngestResult(loadPoStoreFromStorage(), parsedPo);
          savePoStoreToStorage(nextPoStore);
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
          const rowsForDate = parsed[dateKey];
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
            if (Math.abs(r[4]) > 1e-9 || Math.abs(r[6]) > 0.5) diffRows++;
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
  }[] = [
    {
      id: 'beranda',
      label: 'Beranda',
      mobileLabel: 'Home',
      icon: <Home className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'harian',
      label: 'Harian',
      mobileLabel: 'Harian',
      icon: <CalendarDays className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'barang',
      label: 'Cek Barang',
      mobileLabel: 'Barang',
      icon: <PackageSearch className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'labarugi',
      label: 'Laba Rugi',
      mobileLabel: 'Laba',
      icon: <Coins className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'kedatangan',
      label: 'Kedatangan',
      mobileLabel: 'Kedatangan',
      icon: <Truck className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'po',
      label: 'PO Bahan',
      mobileLabel: 'PO',
      icon: <ShoppingCart className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'pemakaian',
      label: 'Pemakaian Bahan',
      mobileLabel: 'Pakai',
      icon: <Layers className="w-5 h-5 md:w-4 md:h-4" />,
    },
    {
      id: 'pengaturan',
      label: 'Pengaturan',
      mobileLabel: 'Atur',
      icon: <Settings className="w-5 h-5 md:w-4 md:h-4" />,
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

  return (
      <LenisGsapProvider
      activeKey={`${activeTab}-${activeMonth}-${viewScope}-${selectedPnlMonth}-${activeKeperluanPageId ?? 'main'}-${activeBerandaKpiPage ?? 'main'}-${activeBagianPageCategory ?? 'main'}-${activePrioritasPageProduct ?? 'main'}-${activeBerandaPnlMetric ?? 'main'}`}
    >
      <div className="min-h-screen app-canvas-bg text-slate-900 dark:text-slate-100 pb-10 transition-colors">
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

      <div>
      {/* ===== Command bar (Desktop flush at top; hidden on mobile so top floating pill has no extra bar) ===== */}
      {!(activeTab === 'beranda' && hasActiveBerandaSubPage) && (
      <header className="wz-topbar">
        <div className="flex items-center gap-3 min-w-0">
          <span className="wz-logo shrink-0">S</span>
          <div className="min-w-0">
            <div className="wz-crumb">{navItems.find((n) => n.id === activeTab)?.label}</div>
            {activeTab !== 'beranda' && (
              <h1 className="wz-page-title truncate">
                {({
                  harian: 'Opname Harian',
                  barang: 'Cek per Barang',
                  labarugi: 'Laba & Rugi',
                  kedatangan: 'Info Barang Kedatangan',
                  po: 'Kalkulator PO Bahan',
                  pemakaian: 'Pemakaian Bahan Harian',
                  pengaturan: 'Data & Pengaturan',
                } as Record<string, string>)[activeTab]}
              </h1>
            )}
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsDark((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] text-xs font-bold text-[#1D4ED8] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FF3D8B] transition-colors cursor-pointer"
            title={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            aria-label={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
          </button>
        </div>
      </header>
      )}

      <main className="wz-main max-w-[1560px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-13 md:pt-5 pb-3.5 sm:pb-5 space-y-4">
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
          initial={{ opacity: 0, y: 16, scale: 0.992 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.46, ease: [0.22, 1, 0.36, 1] }}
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

                  return (
                    <div className="space-y-4">
                      {/* V2 BERANDA HERO & 4 COMPACT KPI CARDS (ANGKA REAL TANPA PENGGENAPAN) */}
                      {(() => {
                        const accExact = summary.totalRowsCount
                          ? Number(
                              (
                                (summary.totalPasRowsCount /
                                  summary.totalRowsCount) *
                                100
                              ).toFixed(2)
                            ).toLocaleString('id-ID')
                          : '0';
                        const sign = (v: number) =>
                          v < -0.5 ? '−' : v > 0.5 ? '+' : '';
                        const openKpiPage = (page: BerandaKpiPageType) => {
                          resetBerandaSubPages();
                          setActiveBerandaKpiPage(page);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        };
                        return (
                          <>
                            <section className="v2-hero">
                              <div className="v2-hero-glow" />
                              <div className="relative flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openKpiPage('net')}
                                      title="Ketuk untuk buka halaman rincian selisih stok bersih"
                                      className={`v2-hero-num text-left cursor-pointer hover:opacity-85 transition-opacity ${
                                        summary.netTotal < -0.5
                                          ? 'v2-t-neg'
                                          : 'v2-t-pos'
                                      }`}
                                    >
                                      {sign(summary.netTotal)}
                                      {formatRupiah(
                                        Math.abs(summary.netTotal),
                                        false
                                      )}
                                    </button>
                                    <InfoButton
                                      guideKey="overview"
                                      onOpen={setActiveInfoKey}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openKpiPage('net')}
                                    className="v2-hero-sub truncate text-left hover:underline cursor-pointer flex items-center gap-1"
                                  >
                                    <span>
                                      Selisih stok bersih ·{' '}
                                      {viewScope === 'day'
                                        ? formatDateId(activeDay)
                                        : formatDateRangeFullLabel(
                                            activeRange.start,
                                            activeRange.end
                                          )}
                                    </span>
                                    <ChevronRight className="w-3.5 h-3.5 shrink-0 inline" />
                                  </button>
                                </div>
                                <div className="v2-controls shrink-0">
                                  <button
                                    type="button"
                                    className="v2-ghost"
                                    onClick={() => setIsRangePickerOpen(true)}
                                  >
                                    <CalendarRange className="w-3.5 h-3.5" />{' '}
                                    Ubah Tanggal
                                  </button>
                                </div>
                              </div>
                            </section>

                            <div className="v2-kpis">
                              <button
                                type="button"
                                className="v2-kpi v2-neg text-left cursor-pointer hover:border-rose-400 transition-colors"
                                onClick={() => openKpiPage('neg')}
                              >
                                <div className="v2-kpi-head">
                                  <div className="v2-kpi-icon">
                                    <TrendingDown />
                                  </div>
                                  <div className="v2-kpi-label">
                                    Stok Minus
                                  </div>
                                </div>
                                <div className="v2-kpi-value">
                                  −{formatRupiah(Math.abs(summary.totalNeg), false)}
                                </div>
                                <div className="v2-kpi-sub">
                                  {negOnlyProducts.length} barang minus
                                </div>
                              </button>
                              <button
                                type="button"
                                className="v2-kpi v2-pos text-left cursor-pointer hover:border-emerald-400 transition-colors"
                                onClick={() => openKpiPage('pos')}
                              >
                                <div className="v2-kpi-head">
                                  <div className="v2-kpi-icon">
                                    <TrendingUp />
                                  </div>
                                  <div className="v2-kpi-label">
                                    Stok Lebih
                                  </div>
                                </div>
                                <div className="v2-kpi-value">
                                  +{formatRupiah(Math.abs(summary.totalPos), false)}
                                </div>
                                <div className="v2-kpi-sub">
                                  {posOnlyProducts.length} barang lebih
                                </div>
                              </button>
                              <button
                                type="button"
                                className={`v2-kpi ${
                                  summary.netTotal < -0.5 ? 'v2-neg' : 'v2-pos'
                                } text-left cursor-pointer hover:border-pink-400 transition-colors`}
                                onClick={() => openKpiPage('net')}
                              >
                                <div className="v2-kpi-head">
                                  <div className="v2-kpi-icon">
                                    <Scale />
                                  </div>
                                  <div className="v2-kpi-label">
                                    Hasil Gabungan
                                  </div>
                                </div>
                                <div className="v2-kpi-value">
                                  {sign(summary.netTotal)}
                                  {formatRupiah(Math.abs(summary.netTotal), false)}
                                </div>
                                <div className="v2-kpi-sub">
                                  stok lebih + minus
                                </div>
                              </button>
                              <button
                                type="button"
                                className="v2-kpi v2-acc text-left cursor-pointer hover:border-sky-400 transition-colors"
                                onClick={() => openKpiPage('pas')}
                              >
                                <div className="v2-kpi-head">
                                  <div className="v2-kpi-icon">
                                    <Check />
                                  </div>
                                  <div className="v2-kpi-label">
                                    Akurasi Stok Pas
                                  </div>
                                </div>
                                <div className="v2-kpi-value">{accExact}%</div>
                                <div className="v2-kpi-sub">
                                  {summary.pasProductCount} barang pas
                                </div>
                              </button>
                            </div>
                          </>
                        );
                      })()}

                      {/* RINCIAN PER KEPERLUAN */}
                      <section className="grid grid-cols-1 gap-3.5 items-stretch">
                        <MotionSection className="surface-3d rounded-2xl bg-white dark:bg-[#18130F] border border-[#BFDBFE] dark:border-[#3F3F46] p-4 sm:p-5 flex flex-col justify-between gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  resetBerandaSubPages();
                                  setActiveKeperluanPageId(
                                    sortedKeperluanBuckets[0]?.id || 'food'
                                  );
                                  window.scrollTo({
                                    top: 0,
                                    behavior: 'smooth',
                                  });
                                }}
                                className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#1D4ED8] dark:text-white hover:underline cursor-pointer text-left"
                              >
                                RINCIAN PER KEPERLUAN
                              </button>
                              <p className="text-[11px] text-[#334155] dark:text-white mt-0.5">
                                Deteksi cepat sumber selisih: bahan makanan (waste/porsi) vs kemasan (salah input/hilang).
                              </p>
                            </div>

                            <div className="inline-flex items-center rounded-full border border-[#BFDBFE] dark:border-[#3F3F46] bg-[#EFF6FF] dark:bg-[#17120E] p-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPurposeRankMode('neg')}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                  purposeRankMode === 'neg'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-[#334155] dark:text-white'
                                }`}
                              >
                                Minus
                              </button>
                              <button
                                type="button"
                                onClick={() => setPurposeRankMode('pos')}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                  purposeRankMode === 'pos'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-[#334155] dark:text-white'
                                }`}
                              >
                                Lebih
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2.5 my-auto">
                            {sortedKeperluanBuckets.map((bucket) => {
                              const activeVal =
                                purposeRankMode === 'neg'
                                  ? bucket.negVal
                                  : bucket.posVal;
                              const activeItems =
                                purposeRankMode === 'neg'
                                  ? bucket.negItems
                                  : bucket.posItems;
                              const pct =
                                Math.abs(activeVal) > 0.5
                                  ? Math.min(
                                      100,
                                      Math.max(
                                        3,
                                        Math.round(
                                          (Math.abs(activeVal) /
                                            totalKeperluanModeAbs) *
                                            100
                                        )
                                      )
                                    )
                                  : 0;
                              return (
                                <button
                                  key={bucket.id}
                                  type="button"
                                  onClick={() => {
                                    resetBerandaSubPages();
                                    setActiveKeperluanPageId(bucket.id);
                                    window.scrollTo({
                                      top: 0,
                                      behavior: 'smooth',
                                    });
                                  }}
                                  className="btn-3d-soft group w-full text-left rounded-xl p-3.5 space-y-2.5 transition-all cursor-pointer"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                            purposeRankMode === 'neg'
                                              ? 'bg-rose-600 dark:bg-rose-400'
                                              : 'bg-emerald-600 dark:bg-emerald-400'
                                          }`}
                                        />
                                        <span className="text-xs sm:text-sm font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] dark:text-white dark:group-hover:text-white truncate">
                                          {bucket.title}
                                        </span>
                                        <ChevronRight className="w-3.5 h-3.5 text-[#2563EB] dark:text-white opacity-85 group-hover:translate-x-0.5 transition-transform shrink-0" />
                                      </div>
                                      <div className="text-[11px] font-medium text-[#334155] dark:text-white mt-1">
                                        {purposeRankMode === 'neg'
                                          ? bucket.indicationNeg
                                          : bucket.indicationPos}
                                      </div>
                                    </div>

                                    <div className="text-right shrink-0 font-mono tabular-nums tracking-wide space-y-0.5">
                                      <div
                                        className={`text-xs sm:text-sm font-black ${
                                          purposeRankMode === 'neg'
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-emerald-600 dark:text-emerald-400'
                                        }`}
                                      >
                                        {purposeRankMode === 'neg'
                                          ? `-${formatRupiah(bucket.negVal)}`
                                          : `+${formatRupiah(bucket.posVal)}`}
                                      </div>
                                      <div className="text-[11px] font-bold text-[#334155] dark:text-white">
                                        {activeItems.length} barang ({pct}%)
                                      </div>
                                    </div>
                                  </div>

                                  {/* Horizontal Progress Bar */}
                                  <div className="w-full h-2.5 rounded-full track-3d overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        purposeRankMode === 'neg'
                                          ? 'bg-rose-600 dark:bg-rose-400'
                                          : 'bg-emerald-600 dark:bg-emerald-400'
                                      }`}
                                      style={{
                                        width: `${pct}%`,
                                      }}
                                    />
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              resetBerandaSubPages();
                              setActiveKeperluanPageId(
                                sortedKeperluanBuckets[0]?.id || 'food'
                              );
                              window.scrollTo({
                                top: 0,
                                behavior: 'smooth',
                              });
                            }}
                            className="w-full pt-2 border-t border-[#DBEAFE] dark:border-[#3F3F46] flex items-center justify-between text-[11px] text-[#334155] dark:text-white hover:text-[#1D4ED8] dark:hover:text-white cursor-pointer"
                          >
                            <span>Ketuk keperluan untuk buka halaman rinciannya</span>
                            <span className="font-mono font-bold inline-flex items-center gap-1">
                              <span>4 Kelompok Keperluan</span>
                              <ArrowRight className="w-3 h-3" />
                            </span>
                          </button>
                        </MotionSection>
                      </section>

                      {/* ROW 3: RINCIAN PER BAGIAN (6 cols) + BARANG PRIORITAS DICEK (6 cols) */}
                      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                        {/* Col 1 (6 cols): RINCIAN PER BAGIAN (Reference Layout with Navy Card/Buttons, Pure White Text, Orange Minus & Subtle Hot Pink Accent in Dark Mode) */}
                        <MotionSection
                          className="surface-3d lg:col-span-6 relative overflow-hidden rounded-3xl p-4 sm:p-6 flex flex-col justify-between border border-[#BFDBFE] dark:border-[#2E4A8F]"
                        >
                          {/* Top Header: 3-Bar Icon Badge + Title & Subtitle + Info Button */}
                          <div className="relative z-10 flex items-start justify-between gap-3 mb-3">
                            <button
                              type="button"
                              onClick={() => {
                                resetBerandaSubPages();
                                setBagianPageMode('neg');
                                setActiveBagianPageCategory(
                                  categorySlices[0]?.category || 'Dry Store'
                                );
                                window.scrollTo({
                                  top: 0,
                                  behavior: 'smooth',
                                });
                              }}
                              className="flex items-center gap-3.5 text-left group cursor-pointer min-w-0"
                            >
                              {/* 3D Glossy Bar-Chart Icon Tile */}
                              <span
                                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                                style={{
                                  background: isDark
                                    ? 'linear-gradient(145deg, #FF66A3 0%, #FF3D8B 55%, #D81B68 100%)'
                                    : 'linear-gradient(145deg, #60A5FA 0%, #2563EB 55%, #1D4ED8 100%)',
                                  boxShadow: isDark
                                    ? 'inset 0 2px 2px rgba(255, 255, 255, 0.42), inset 0 -2px 4px rgba(0, 0, 0, 0.35), 0 8px 18px -4px rgba(255, 61, 139, 0.45)'
                                    : 'inset 0 2px 2px rgba(255, 255, 255, 0.5), inset 0 -2px 4px rgba(0, 0, 0, 0.25), 0 8px 18px -4px rgba(37, 99, 235, 0.4)',
                                  border: isDark
                                    ? '1px solid #FF85B8'
                                    : '1px solid #93C5FD',
                                }}
                              >
                                <svg
                                  className="w-6 h-6 text-white"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <rect x="4" y="13" width="3.8" height="7" rx="1.6" />
                                  <rect x="10.1" y="9.5" width="3.8" height="10.5" rx="1.6" />
                                  <rect x="16.2" y="5" width="3.8" height="15" rx="1.6" />
                                </svg>
                              </span>

                              <div className="min-w-0">
                                <span className="block text-base sm:text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-white group-hover:underline truncate">
                                  Rincian Per Bagian
                                </span>
                                <span className="block text-xs sm:text-sm font-medium text-[#334155] dark:text-white mt-0.5 truncate">
                                  Total kurang dari seluruh bagian
                                </span>
                              </div>
                            </button>

                            <InfoButton
                              guideKey="categories"
                              onOpen={setActiveInfoKey}
                            />
                          </div>

                          {/* Middle Content: Left 3D SVG Donut Chart + Right 5 Pill Capsules */}
                          <div className="relative z-10 my-auto py-2 grid grid-cols-12 gap-3 sm:gap-5 items-center">
                            {/* Left: 3D SVG Donut Chart with Recessed Center */}
                            <div className="col-span-5 sm:col-span-5 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={() => {
                                  resetBerandaSubPages();
                                  setBagianPageMode('neg');
                                  setActiveBagianPageCategory(
                                    categorySlices[0]?.category || 'Dry Store'
                                  );
                                  window.scrollTo({
                                    top: 0,
                                    behavior: 'smooth',
                                  });
                                }}
                                title="Ketuk untuk buka halaman Rincian Per Bagian"
                                className="relative w-36 h-36 sm:w-48 sm:h-48 flex items-center justify-center hover:scale-[1.03] transition-transform cursor-pointer"
                              >
                                <svg
                                  viewBox="0 0 220 220"
                                  className="w-full h-full overflow-visible drop-shadow-[0_12px_22px_rgba(0,0,0,0.45)]"
                                >
                                  <defs>
                                    {categorySlices.map((s, idx) => (
                                      <linearGradient
                                        key={`dgrad-${idx}`}
                                        id={`berandaDonutGrad-${idx}`}
                                        x1="0%"
                                        y1="0%"
                                        x2="100%"
                                        y2="100%"
                                      >
                                        <stop offset="0%" stopColor={s.gradStart} />
                                        <stop offset="100%" stopColor={s.gradEnd} />
                                      </linearGradient>
                                    ))}
                                  </defs>

                                  {/* Outer subtle bezel ring */}
                                  <circle
                                    cx="110"
                                    cy="110"
                                    r="99"
                                    fill="none"
                                    stroke={
                                      isDark
                                        ? 'rgba(255, 255, 255, 0.16)'
                                        : 'rgba(37, 99, 235, 0.14)'
                                    }
                                    strokeWidth="2"
                                  />

                                  {/* Donut Sectors */}
                                  {categorySlices.map((s, idx) => (
                                    <path
                                      key={`slice-${s.category}`}
                                      d={buildDonutArcPath(
                                        s.startDeg,
                                        s.endDeg,
                                        97,
                                        64
                                      )}
                                      fill={`url(#berandaDonutGrad-${idx})`}
                                      stroke={isDark ? '#0F1B3D' : '#FFFFFF'}
                                      strokeWidth="2"
                                      strokeLinejoin="round"
                                    />
                                  ))}

                                  {/* Glossy Specular Highlight Ring along Outer Edge */}
                                  <circle
                                    cx="110"
                                    cy="110"
                                    r="95.5"
                                    fill="none"
                                    stroke="rgba(255, 255, 255, 0.28)"
                                    strokeWidth="1.2"
                                    pointerEvents="none"
                                  />

                                  {/* Inner Deep Navy Recessed Bezel Shadow Ring */}
                                  <circle
                                    cx="110"
                                    cy="110"
                                    r="64"
                                    fill={isDark ? '#0A1229' : '#FFFFFF'}
                                    stroke={
                                      isDark
                                        ? '#14234C'
                                        : 'rgba(191, 219, 254, 0.9)'
                                    }
                                    strokeWidth="5"
                                  />
                                </svg>

                                {/* Center Content Overlay inside the Donut Hole */}
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                                  {/* Down Arrow Circle Icon (Orange for Total Kurang in Dark Mode) */}
                                  <span
                                    className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center mb-1"
                                    style={{
                                      background: isDark
                                        ? 'rgba(255, 138, 30, 0.22)'
                                        : 'rgba(37, 99, 235, 0.10)',
                                      border: isDark
                                        ? '1.5px solid #FF8A1E'
                                        : '1.5px solid rgba(59, 130, 246, 0.45)',
                                      boxShadow: isDark
                                        ? '0 0 10px rgba(255, 138, 30, 0.35)'
                                        : 'none',
                                    }}
                                  >
                                    <svg
                                      className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FF8A1E]"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="M12 5v14" />
                                      <path d="m18 13-6 6-6-6" />
                                    </svg>
                                  </span>

                                  <span className="text-[10px] sm:text-xs font-medium text-[#334155] dark:text-white leading-tight">
                                    Total Kurang
                                  </span>

                                  <span className="text-[10px] sm:text-[13px] font-extrabold font-mono text-rose-600 dark:text-[#FF8A1E] tabular-nums tracking-tight leading-tight mt-0.5">
                                    -Rp{' '}
                                    {Math.round(
                                      Math.abs(summary.totalNeg)
                                    ).toLocaleString('id-ID')}
                                  </span>

                                  <span
                                    className="w-7 sm:w-9 h-[2px] rounded-full mt-1.5"
                                    style={{
                                      background: isDark
                                        ? 'linear-gradient(90deg, transparent, #FF8A1E, transparent)'
                                        : 'linear-gradient(90deg, transparent, #2563EB, transparent)',
                                    }}
                                  />
                                </div>
                              </button>
                            </div>

                            {/* Right: 5 Rounded Grey Pill Capsules with 3D Glossy Spheres */}
                            <div className="col-span-7 sm:col-span-7 space-y-2">
                              {categorySlices.map((slice) => (
                                <button
                                  key={slice.category}
                                  type="button"
                                  onClick={() => {
                                    resetBerandaSubPages();
                                    setBagianPageMode('neg');
                                    setActiveBagianPageCategory(slice.category);
                                    window.scrollTo({
                                      top: 0,
                                      behavior: 'smooth',
                                    });
                                  }}
                                  className="btn-3d-soft w-full flex items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-full transition-all cursor-pointer group hover:translate-x-0.5"
                                >
                                  <span className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                    <span
                                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full shrink-0"
                                      style={{
                                        background: slice.sphereGrad,
                                        boxShadow: slice.sphereShadow,
                                      }}
                                    />
                                    <span className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                                      {slice.category}
                                    </span>
                                  </span>

                                  <span className="font-mono font-extrabold text-xs sm:text-base text-[#0F172A] dark:text-white tabular-nums shrink-0 flex items-center gap-1">
                                    <span>{slice.pct}%</span>
                                    <ChevronRight className="w-3.5 h-3.5 text-[#334155] dark:text-white group-hover:translate-x-0.5 transition-transform" />
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Bottom Footer Bar inside Rounded Grey Container */}
                          <button
                            type="button"
                            onClick={() => {
                              resetBerandaSubPages();
                              setBagianPageMode('neg');
                              setActiveBagianPageCategory(
                                categorySlices[0]?.category || 'Dry Store'
                              );
                              window.scrollTo({
                                top: 0,
                                behavior: 'smooth',
                              });
                            }}
                            className="btn-3d-soft relative z-10 w-full mt-3 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl flex items-center justify-between gap-2 text-left transition-all cursor-pointer group"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[#EFF6FF] dark:bg-[#1C3066] border border-[#BFDBFE] dark:border-[#FF3D8B] text-[#2563EB] dark:text-[#FF3D8B]">
                                <CalendarDays className="w-3.5 h-3.5" />
                              </span>
                              <span className="text-[11px] sm:text-xs font-medium text-[#334155] dark:text-white truncate">
                                Ketuk bagian untuk buka halaman rinciannya
                              </span>
                            </span>

                            <span
                              className="px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5 shrink-0"
                              style={{
                                background: isDark
                                  ? 'linear-gradient(165deg, #2B4794 0%, #1C3066 100%)'
                                  : '#FFFFFF',
                                border: isDark
                                  ? '1px solid #FF3D8B'
                                  : '1px solid #BFDBFE',
                              }}
                            >
                              <span>{summary.categoryStats.length} Bagian</span>
                              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                            </span>
                          </button>
                        </MotionSection>

                        {/* Col 2 (6 cols): BARANG PRIORITAS DICEK (10 Horizontal Progress Bars + View All Link) */}
                        <MotionSection className="surface-3d lg:col-span-6 rounded-2xl bg-white dark:bg-[#18130F] border border-[#BFDBFE] dark:border-[#3F3F46] p-4 sm:p-5 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  resetBerandaSubPages();
                                  setActivePrioritasPageProduct(
                                    rankedItems[0]?.name || '__ALL__'
                                  );
                                  window.scrollTo({
                                    top: 0,
                                    behavior: 'smooth',
                                  });
                                }}
                                className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#1D4ED8] dark:text-white truncate hover:underline cursor-pointer text-left block"
                              >
                                BARANG PRIORITAS DICEK (TOP 10)
                              </button>
                              <p className="text-[11px] text-[#334155] dark:text-white mt-0.5">
                                10 barang dengan nilai selisih Rupiah terbesar pada periode ini.
                              </p>
                            </div>
                            <div className="inline-flex items-center rounded-full border border-[#BFDBFE] dark:border-[#3F3F46] bg-[#EFF6FF] dark:bg-[#17120E] p-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setRankMode('neg')}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                  rankMode === 'neg'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-[#334155] dark:text-white'
                                }`}
                              >
                                Minus
                              </button>
                              <button
                                type="button"
                                onClick={() => setRankMode('pos')}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                  rankMode === 'pos'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-[#334155] dark:text-white'
                                }`}
                              >
                                Lebih
                              </button>
                            </div>
                          </div>

                          {rankedItems.length === 0 ? (
                            <p className="text-xs text-[#334155] dark:text-white py-8 text-center">
                              Tidak ada barang selisih pada kategori ini.
                            </p>
                          ) : (
                            <div className="divide-y divide-[#DBEAFE] dark:divide-[#2E2E33] my-auto">
                              {rankedItems.map((item, idx) => {
                                const itemModeVal =
                                  rankMode === 'neg'
                                    ? item.negVal
                                    : item.posVal;
                                const exactPct =
                                  (Math.abs(itemModeVal) / totalRankedAbs) *
                                  100;
                                const sharePct = Math.min(
                                  100,
                                  Math.max(1, Math.round(exactPct))
                                );
                                const barWidthPct = Math.min(
                                  100,
                                  Math.max(4, Math.round(exactPct))
                                );
                                return (
                                  <button
                                    key={item.name}
                                    type="button"
                                    onClick={() => {
                                      resetBerandaSubPages();
                                      setActivePrioritasPageProduct(item.name);
                                      window.scrollTo({
                                        top: 0,
                                        behavior: 'smooth',
                                      });
                                    }}
                                    className="w-full text-left hover:bg-[#EFF6FF] dark:hover:bg-[#27272A] rounded-xl py-2.5 px-2 sm:px-3 transition-colors cursor-pointer space-y-1.5 group"
                                  >
                                    <div className="flex items-center justify-between gap-2.5">
                                      <div className="flex items-center gap-2 min-w-0 flex-1">
                                        <span className="w-6 h-6 rounded-md bg-[#EFF6FF] dark:bg-[#27272A] border border-[#BFDBFE] dark:border-[#3F3F46] text-[#1D4ED8] dark:text-white font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                                          {idx + 1}
                                        </span>
                                        <span className="font-semibold text-xs sm:text-[13px] text-[#0F172A] group-hover:text-[#1D4ED8] dark:text-white dark:group-hover:text-white truncate">
                                          {item.name}
                                        </span>
                                        <ChevronRight className="w-3.5 h-3.5 text-[#2563EB] dark:text-white opacity-80 group-hover:translate-x-0.5 transition-transform shrink-0" />
                                      </div>

                                      <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0 font-mono tabular-nums">
                                        <span
                                          className={`text-xs sm:text-[13px] font-bold text-right whitespace-nowrap ${
                                            rankMode === 'neg'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-emerald-600 dark:text-emerald-400'
                                          }`}
                                        >
                                          {rankMode === 'neg' ? '−' : '+'}
                                          {formatRupiah(
                                            Math.abs(itemModeVal),
                                            false
                                          )}
                                        </span>
                                        <span className="w-10 text-right text-[11px] font-bold text-[#334155] dark:text-white whitespace-nowrap">
                                          {sharePct}%
                                        </span>
                                      </div>
                                    </div>

                                    <div className="pl-8">
                                      <div className="w-full h-2 rounded-full track-3d overflow-hidden">
                                        <div
                                          className={`h-full rounded-full ${
                                            rankMode === 'neg'
                                              ? 'bg-gradient-to-r from-rose-700 to-rose-500 dark:from-rose-500 dark:to-rose-400'
                                              : 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                                          }`}
                                          style={{ width: `${barWidthPct}%` }}
                                        />
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="pt-2 mt-1 border-t border-[#DBEAFE] dark:border-[#3F3F46] flex items-center justify-between">
                            <span className="text-[11px] text-[#334155] dark:text-white">
                              Ketuk barang untuk buka halaman rinciannya
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                resetBerandaSubPages();
                                setActivePrioritasPageProduct(
                                  rankedItems[0]?.name || '__ALL__'
                                );
                                window.scrollTo({
                                  top: 0,
                                  behavior: 'smooth',
                                });
                              }}
                              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1D4ED8] dark:text-white hover:underline cursor-pointer"
                            >
                              <span>
                                Lihat Halaman Rincian ({totalUniqueProducts})
                              </span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </MotionSection>
                      </section>
                    </div>
                  );
                })()}

                {/* Informasi Menu Laba Rugi */}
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

        {/* PAGE 5: PENGATURAN */}
        {activeTab === 'pengaturan' && (
          <div className="flex flex-col items-center justify-center gap-3.5 py-10">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="wizzmie-pink-pill inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold cursor-pointer"
            >
              <Upload className="w-4 h-4" /> Upload File Excel
            </button>

            {/* Upload Gambar PO untuk disalin otomatis ke Menu Kedatangan */}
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

            {/* Tombol Ganti Tema khusus tampilan HP (md:hidden) */}
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="md:hidden inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full border border-slate-300 dark:border-[#3A2E35] bg-white dark:bg-[#1A1417] text-slate-900 dark:text-white text-sm font-extrabold shadow-xs cursor-pointer transition-colors"
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Ganti Tema: Mode Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>Ganti Tema: Mode Gelap</span>
                </>
              )}
            </button>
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

      {/* Mobile click-outside catcher when mobile Dynamic Island is expanded */}
      {isMobileIslandOpen && (
        <div
          className="fixed inset-0 z-[47] md:hidden"
          onClick={() => setIsMobileIslandOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Unified Dynamic Island Floating Pill Navigation (Top of Screen: Mode HP & Mode Laptop) */}
      <div className="wz-island-wrap">
        {/* Mode HP (< 768px): Hidden as Circular Logo by default, Smoothly Expands on Click/Tap, No Theme Toggle */}
        <motion.nav
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          aria-label="Menu utama"
          className={`wz-dynamic-island md:hidden ${!isMobileIslandOpen ? 'is-collapsed' : ''}`}
        >
          {isMobileIslandOpen ? (
            <div className="wz-island-track">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <motion.button
                    layout
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    onClick={() => {
                      resetBerandaSubPages();
                      if (item.id === 'harian' || item.id === 'barang') {
                        setNavResetTick((prev) => prev + 1);
                        setViewScope(item.id === 'harian' ? 'month' : 'range');
                      } else if (item.id === 'kedatangan') {
                        setNavResetTick((prev) => prev + 1);
                      }
                      setActiveTab(item.id);
                      setIsMobileIslandOpen(false);
                    }}
                    className={`wz-island-item ${isActive ? 'is-active' : ''}`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="dynamic-island-active-pill-mobile"
                        className="wz-island-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      />
                    )}
                    <span className="wz-island-icon relative z-10">{item.icon}</span>
                    <span className="wz-island-label relative z-10">{item.mobileLabel}</span>
                  </motion.button>
                );
              })}
            </div>
          ) : (
            <motion.button
              layout
              type="button"
              onClick={() => setIsMobileIslandOpen(true)}
              className="wz-island-mini-trigger"
              title="Ketuk untuk membuka menu"
              aria-label="Ketuk untuk membuka menu"
            >
              <span className="wz-island-icon">
                {navItems.find((n) => n.id === activeTab)?.icon}
              </span>
            </motion.button>
          )}
        </motion.nav>

        {/* Mode Laptop (>= 768px): Hidden as Circular Logo by default, Smoothly Expands on Cursor Hover */}
        <motion.nav
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          aria-label="Menu utama desktop"
          onMouseEnter={() => setIsIslandHovered(true)}
          onMouseLeave={() => setIsIslandHovered(false)}
          className={`wz-dynamic-island hidden md:inline-flex ${!isIslandHovered ? 'is-collapsed' : ''}`}
        >
          {isIslandHovered ? (
            <>
              <div className="wz-island-track">
                {navItems.map((item, idx) => {
                  const isActive = activeTab === item.id;
                  return (
                    <motion.button
                      layout
                      key={item.id}
                      type="button"
                      aria-label={item.label}
                      onClick={() => {
                        resetBerandaSubPages();
                        if (item.id === 'harian' || item.id === 'barang') {
                          setNavResetTick((prev) => prev + 1);
                          setViewScope(item.id === 'harian' ? 'month' : 'range');
                        } else if (item.id === 'kedatangan') {
                          setNavResetTick((prev) => prev + 1);
                        }
                        setActiveTab(item.id);
                      }}
                      className={`wz-island-item ${isActive ? 'is-active' : ''}`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="dynamic-island-active-pill-desktop"
                          className="wz-island-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        />
                      )}
                      <span className="wz-island-icon relative z-10">{item.icon}</span>
                      <span className="wz-island-label relative z-10">{item.label}</span>
                      <kbd className="wz-island-kbd relative z-10 hidden lg:inline-block">{idx + 1}</kbd>
                    </motion.button>
                  );
                })}
              </div>

              <div className="wz-island-divider" />

              <div className="wz-island-actions">
                <button
                  type="button"
                  onClick={() => setIsDark((prev) => !prev)}
                  className="wz-island-action-btn"
                  title={isDark ? 'Mode Terang' : 'Mode Gelap'}
                  aria-label={isDark ? 'Mode Terang' : 'Mode Gelap'}
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </>
          ) : (
            <motion.div
              layout
              className="wz-island-mini-trigger"
              title="Arahkan kursor untuk membuka Dynamic Island"
            >
              <span className="wz-island-icon">
                {navItems.find((n) => n.id === activeTab)?.icon}
              </span>
            </motion.div>
          )}
        </motion.nav>
      </div>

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
  onUploadClick: _onUploadClick,
}: {
  onUploadClick: () => void;
}) {
  return (
    <MotionSection className="surface-3d rounded-3xl p-6 sm:p-8 lg:p-10">
      <div className="flex flex-col justify-center space-y-3">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 dark:text-white text-balance">
          <GsapWordTitle text="Pantau Stok Gudang Jadi Lebih Gampang" />
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
          Silakan buka menu <strong>Pengaturan</strong> untuk mengupload file Excel stok opname harian atau laba rugi Anda. Aplikasi langsung menghitung mana barang yang kurang, mana yang lebih, dan membantu mengecek kemungkinan salah hitung dengan bahasa sederhana.
        </p>
      </div>
    </MotionSection>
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
