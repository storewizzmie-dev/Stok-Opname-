import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  Info,
  Layers,
  Package,
  RefreshCw,
  ShoppingCart,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { MotionCard, MotionSection } from './AnimationPrimitives';
import { Sheet } from './v2/Sheet';
import type { StockDataset } from '../lib/stockOpname';
import type { KedatanganItem } from './KedatanganView';
import {
  DAYS_ID,
  TRACKED_PRODUCTS,
  addDaysIso,
  buildCopyPoText,
  buildWeeklySummary,
  calculatePo,
  clampLatestWeekWeight,
  clearAllPoDataStorage,
  createDefaultPoSettings,
  estimateIceShrinkageFromOpname,
  formatCompactDayDateId,
  formatKg1,
  formatKgSmart,
  getDayOfWeekUtc,
  getIncomingInputForMidDate,
  getLocalTodayIso,
  getMidDatesBetween,
  getPoItemDefinitions,
  inspectLatestWeekStatus,
  loadPoSettingsFromStorage,
  loadPoStoreFromStorage,
  mergeIngestResult,
  parsePoExcelBuffer,
  parseWeightKg,
  preparePoAnalytics,
  savePoSettingsToStorage,
  savePoStoreToStorage,
  type PoCalculationOutput,
  type PoFileIngestResult,
  type PoItemResult,
  type PoSettings,
  type PoStoreData,
} from '../lib/poEngine';

interface UploadFileStatus {
  id: string;
  fileName: string;
  state: 'parsing' | 'done' | 'error';
  pct: number;
  message: string;
}

interface PoBahanViewProps {
  stockData: StockDataset;
  kedatanganItems: KedatanganItem[];
  externalSyncTick?: number;
  onStoreUpdated?: () => void;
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

function formatShortDayDateId(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return isoDate || '-';
  const monthIdx = Number(m[2]) - 1;
  const dayNum = Number(m[3]);
  const dayName = DAYS_ID[getDayOfWeekUtc(isoDate)] ?? '';
  const monthLabel = MONTHS_SHORT_ID[monthIdx] ?? m[2];
  return `${dayName}, ${dayNum} ${monthLabel}`;
}

function formatUpdatedAtShortId(isoTimestamp?: string | null): string {
  if (!isoTimestamp) return '';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '';
  const day = dt.getDate();
  const monthLabel = MONTHS_SHORT_ID[dt.getMonth()] ?? '';
  return `${day} ${monthLabel}`;
}

function parseDraftNumber(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (
    !normalized ||
    normalized === '-' ||
    normalized === '.' ||
    normalized === '-.'
  ) {
    return null;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function formatPackEquiv(kg: number, packSizeKg?: number): string | null {
  if (!packSizeKg || packSizeKg <= 0 || kg <= 0) return null;
  const packs = kg / packSizeKg;
  const rounded = Math.round(packs * 10) / 10;
  const label = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', ',');
  return `${label} pack`;
}

function parseExcelInWorker(
  file: File,
  onProgress: (pct: number, stage: string) => void
): Promise<PoFileIngestResult> {
  return new Promise((resolve, reject) => {
    file
      .arrayBuffer()
      .then((buffer) => {
        try {
          const worker = new Worker(
            new URL('../lib/poParser.worker.ts', import.meta.url),
            { type: 'module' }
          );
          const reqId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          worker.onmessage = (event: MessageEvent) => {
            const msg = event.data;
            if (!msg || msg.id !== reqId) return;
            if (msg.type === 'progress') {
              onProgress(msg.pct, msg.stage);
            } else if (msg.type === 'result') {
              worker.terminate();
              resolve(msg.result as PoFileIngestResult);
            } else if (msg.type === 'error') {
              worker.terminate();
              reject(new Error(msg.message || 'Gagal membaca file Excel.'));
            }
          };

          worker.onerror = () => {
            worker.terminate();
            // Fallback to main-thread parse if worker fails to initialize
            file
              .arrayBuffer()
              .then((fallbackBuf) => {
                resolve(parsePoExcelBuffer(fallbackBuf, file.name, onProgress));
              })
              .catch(reject);
          };

          worker.postMessage(
            { id: reqId, fileName: file.name, buffer },
            [buffer]
          );
        } catch {
          // Fallback if Worker constructor is unsupported
          resolve(parsePoExcelBuffer(buffer, file.name, onProgress));
        }
      })
      .catch(reject);
  });
}

export function PoBahanView({
  stockData,
  externalSyncTick = 0,
  onStoreUpdated,
}: PoBahanViewProps) {
  const [store, setStore] = useState<PoStoreData>(() => loadPoStoreFromStorage());
  const [settings, setSettings] = useState<PoSettings>(() =>
    loadPoSettingsFromStorage()
  );
  const [paramDrafts, setParamDrafts] = useState(() => ({
    bufferPct: String(settings.bufferPct),
    manualAdjPct: String(settings.manualAdjPct),
    sambalYieldKg:
      settings.sambalYieldKg > 0 ? String(settings.sambalYieldKg) : '',
    gramPerSereh: String(settings.gramPerSereh),
    gramPerLimau: String(settings.gramPerLimau),
    gramPerDaunJeruk: String(settings.gramPerDaunJeruk),
    latestWeekWeight: String(settings.latestWeekWeight),
    esTubeShrinkagePct: String(settings.esTubeShrinkagePct ?? 30),
    esSerutShrinkagePct: String(settings.esSerutShrinkagePct ?? 40),
  }));
  const [uploadStatuses, setUploadStatuses] = useState<UploadFileStatus[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsingBatch, setIsParsingBatch] = useState(false);
  const [showAllUnmatchedMenus, setShowAllUnmatchedMenus] = useState(false);
  const [expandedSampleItems, setExpandedSampleItems] = useState<
    Record<string, boolean>
  >({});
  const [historyLimit, setHistoryLimit] = useState<number>(14);
  const [historyDayFilter, setHistoryDayFilter] = useState<number | 'all'>('all');
  const [calcResult, setCalcResult] = useState<PoCalculationOutput | null>(null);
  const [selectedMobileItem, setSelectedMobileItem] =
    useState<PoItemResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultSectionRef = useRef<HTMLDivElement>(null);

  // Sync if Pengaturan unified upload added POS files externally
  useEffect(() => {
    if (externalSyncTick > 0) {
      setStore(loadPoStoreFromStorage());
    }
  }, [externalSyncTick]);

  // Persist settings whenever user changes any parameter or input
  useEffect(() => {
    savePoSettingsToStorage(settings);
  }, [settings]);

  const itemDefs = useMemo(
    () => getPoItemDefinitions(settings),
    [
      settings.sambalYieldKg,
      settings.gramPerSereh,
      settings.gramPerLimau,
      settings.gramPerDaunJeruk,
      settings.esTubeShrinkagePct,
      settings.esSerutShrinkagePct,
    ]
  );

  const analytics = useMemo(
    () => preparePoAnalytics(store, settings.enableTrend),
    [store, settings.enableTrend]
  );

  const iceShrinkageEstimates = useMemo(
    () => estimateIceShrinkageFromOpname(stockData, analytics.usageByDate),
    [stockData, analytics.usageByDate]
  );

  const recapDates = useMemo(() => Object.keys(store.recap).sort(), [store.recap]);
  const dailyDates = useMemo(() => Object.keys(store.daily).sort(), [store.daily]);
  const recipeMenuCount = useMemo(
    () =>
      Math.max(
        store.recipe ? Object.keys(store.recipe).length : 0,
        analytics.trackedRecipeMenuCount
      ),
    [store.recipe, analytics.trackedRecipeMenuCount]
  );
  const allRecipeMenuCount = useMemo(
    () => (store.allRecipe ? Object.keys(store.allRecipe).length : 0),
    [store.allRecipe]
  );

  const weeklyStatus = useMemo(
    () =>
      inspectLatestWeekStatus(
        store,
        settings.lastWeeklyUpload,
        settings.targetDate
      ),
    [store, settings.lastWeeklyUpload, settings.targetDate]
  );

  const summaryWeekDates = useMemo(() => {
    if (weeklyStatus.hasData && weeklyStatus.weekDates.length > 0) {
      return weeklyStatus.weekDates;
    }
    return recapDates.slice(-7);
  }, [weeklyStatus.hasData, weeklyStatus.weekDates, recapDates]);

  const weeklySummary = useMemo(
    () =>
      buildWeeklySummary(analytics, store, settings, summaryWeekDates),
    [analytics, store, settings, summaryWeekDates]
  );

  const latestWeekDateSet = useMemo(
    () => new Set(summaryWeekDates),
    [summaryWeekDates]
  );
  const usageDatesDesc = useMemo(
    () => Object.keys(analytics.usageByDate).sort().reverse(),
    [analytics.usageByDate]
  );
  const filteredHistoryDates = useMemo(
    () =>
      historyDayFilter === 'all'
        ? usageDatesDesc
        : usageDatesDesc.filter((d) => getDayOfWeekUtc(d) === historyDayFilter),
    [usageDatesDesc, historyDayFilter]
  );
  const displayedHistoryDates = useMemo(
    () => filteredHistoryDates.slice(0, historyLimit),
    [filteredHistoryDates, historyLimit]
  );
  const historySummary = useMemo(() => {
    const avgByItem: Record<string, number> = {};
    const posAvgByItem: Record<string, number> = {};
    for (const def of itemDefs) {
      avgByItem[def.name] = 0;
      posAvgByItem[def.name] = 0;
    }
    let salesSum = 0;
    let salesCount = 0;
    for (const d of displayedHistoryDates) {
      const rowUsage = analytics.usageByDate[d] ?? {};
      for (const def of itemDefs) {
        const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
        const shrinkMult = 1 + (def.shrinkagePct ?? 0) / 100;
        posAvgByItem[def.name] += posKg;
        avgByItem[def.name] += posKg * shrinkMult;
      }
      if (store.daily[d] !== undefined && store.daily[d] > 0) {
        salesSum += store.daily[d];
        salesCount++;
      }
    }
    const n = displayedHistoryDates.length;
    if (n > 0) {
      for (const def of itemDefs) {
        avgByItem[def.name] = avgByItem[def.name] / n;
        posAvgByItem[def.name] = posAvgByItem[def.name] / n;
      }
    }
    return {
      avgByItem,
      posAvgByItem,
      avgSales: salesCount > 0 ? salesSum / salesCount : 0,
    };
  }, [displayedHistoryDates, itemDefs, analytics.usageByDate, store.daily]);

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const midDates = useMemo(
    () => getMidDatesBetween(settings.stockDate, settings.targetDate),
    [settings.stockDate, settings.targetDate]
  );
  const usePerDateIncoming = midDates.length >= 1 && midDates.length <= 3;

  const emptyLaterMidDates = useMemo(() => {
    if (midDates.length < 2 || midDates.length > 3) return [];
    return midDates.slice(1).filter((d) =>
      itemDefs.every(
        (it) =>
          parseWeightKg(
            getIncomingInputForMidDate(settings, d, it.name, midDates),
            'kg',
            it.packSizeKg
          ) <= 0
      )
    );
  }, [midDates, itemDefs, settings]);

  const toggleSampleRow = (itemName: string) => {
    setExpandedSampleItems((prev) => ({
      ...prev,
      [itemName]: !prev[itemName],
    }));
  };

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      /\.(xlsx?|csv)$/i.test(f.name)
    );
    if (!files.length) {
      setInlineNotice({
        tone: 'warn',
        text: 'Pilih file Excel (.xlsx/.xls) atau CSV (.csv) laporan POS terlebih dahulu.',
      });
      return;
    }

    setIsParsingBatch(true);
    setInlineNotice(null);

    const initialStatuses: UploadFileStatus[] = files.map((f, idx) => ({
      id: `${Date.now()}-${idx}-${f.name}`,
      fileName: f.name,
      state: 'parsing',
      pct: 5,
      message: 'Menunggu antrean...',
    }));
    setUploadStatuses(initialStatuses);

    let workingStore = loadPoStoreFromStorage();
    let batchRecapDates: string[] | null = null;
    let batchDailyDates: string[] | null = null;
    let storageError: string | null = null;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const statusId = initialStatuses[i].id;

      setUploadStatuses((prev) =>
        prev.map((s) =>
          s.id === statusId
            ? { ...s, pct: 12, message: 'Membaca & mengenali jenis laporan...' }
            : s
        )
      );

      try {
        const res = await parseExcelInWorker(file, (pct, stage) => {
          setUploadStatuses((prev) =>
            prev.map((s) =>
              s.id === statusId ? { ...s, pct, message: stage } : s
            )
          );
        });

        workingStore = mergeIngestResult(workingStore, res);
        const saved = savePoStoreToStorage(workingStore);
        if (!saved.ok && saved.error) {
          storageError = saved.error;
        }
        setStore(workingStore);
        onStoreUpdated?.();

        if (res.kind === 'recap' && res.recap) {
          const ds = Object.keys(res.recap).sort();
          batchRecapDates = batchRecapDates
            ? [...new Set([...batchRecapDates, ...ds])].sort()
            : ds;
        } else if (res.kind === 'daily' && res.daily) {
          const ds = Object.keys(res.daily).sort();
          batchDailyDates = batchDailyDates
            ? [...new Set([...batchDailyDates, ...ds])].sort()
            : ds;
        }

        setUploadStatuses((prev) =>
          prev.map((s) =>
            s.id === statusId
              ? { ...s, state: 'done', pct: 100, message: res.summary }
              : s
          )
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal membaca file Excel.';
        setUploadStatuses((prev) =>
          prev.map((s) =>
            s.id === statusId
              ? { ...s, state: 'error', pct: 100, message: msg }
              : s
          )
        );
      }
    }

    if (batchRecapDates !== null || batchDailyDates !== null) {
      const maxBatchCount = Math.max(
        batchRecapDates?.length ?? 0,
        batchDailyDates?.length ?? 0
      );
      const allBatchDates = [
        ...(batchRecapDates ?? []),
        ...(batchDailyDates ?? []),
      ].sort();
      const newestBatchDate = allBatchDates[allBatchDates.length - 1] ?? '';
      const allStoredDates = [
        ...Object.keys(workingStore.recap),
        ...Object.keys(workingStore.daily),
      ].sort();
      const newestStoredDate = allStoredDates[allStoredDates.length - 1] ?? '';

      if (maxBatchCount > 10) {
        // Full monthly / multi-week upload: let weekly status auto-detect the latest Mon-Sun week
        setSettings((prev) => ({
          ...prev,
          lastWeeklyUpload: null,
        }));
      } else if (newestBatchDate && (!newestStoredDate || newestBatchDate >= newestStoredDate)) {
        // Compact weekly batch (<= 10 days) for the latest period
        const batchMinDate = allBatchDates[0] ?? newestBatchDate;
        const batchWindowStart = addDaysIso(batchMinDate, -6);
        const batchWindowEnd = addDaysIso(newestBatchDate, 6);

        setSettings((prev) => {
          const prevRecap = prev.lastWeeklyUpload?.recapDates ?? [];
          const prevDaily = prev.lastWeeklyUpload?.dailyDates ?? [];
          const keepPrevRecap = prevRecap.filter(
            (d) => d >= batchWindowStart && d <= batchWindowEnd
          );
          const keepPrevDaily = prevDaily.filter(
            (d) => d >= batchWindowStart && d <= batchWindowEnd
          );

          return {
            ...prev,
            lastWeeklyUpload: {
              recapDates: batchRecapDates ?? keepPrevRecap,
              dailyDates: batchDailyDates ?? keepPrevDaily,
              uploadedAt: new Date().toISOString(),
            },
          };
        });
      }
    }

    if (storageError) {
      setInlineNotice({
        tone: 'err',
        text: storageError,
      });
    }

    setIsParsingBatch(false);
  }, [onStoreUpdated]);

  const handleCalculate = () => {
    if (!usageDatesDesc.length) {
      setInlineNotice({
        tone: 'warn',
        text: 'Upload minimal file Sales Menu Recapitulation By Time Report dan Sales Menu Material Usage Report terlebih dahulu agar pemakaian harian terbaca.',
      });
      return;
    }
    if (!settings.stockDate || !settings.targetDate) {
      setInlineNotice({
        tone: 'warn',
        text: 'Lengkapi tanggal sisa stok kemarin dan tanggal PO untuk besok terlebih dahulu.',
      });
      return;
    }
    if (settings.stockDate > settings.targetDate) {
      setInlineNotice({
        tone: 'warn',
        text: `Tanggal sisa stok (${settings.stockDate}) tidak boleh lebih baru dari tanggal PO (${settings.targetDate}). Sesuaikan tanggal terlebih dahulu.`,
      });
      return;
    }

    const out = calculatePo(store, settings);
    if (!out) {
      setInlineNotice({
        tone: 'err',
        text: 'Tidak dapat menghitung PO. Pastikan data penjualan dan resep tersedia.',
      });
      return;
    }

    setInlineNotice(null);
    setCalcResult(out);
    setCopied(false);
    window.requestAnimationFrame(() => {
      resultSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const handleCopyPo = async () => {
    if (!calcResult) return;
    const text = buildCopyPoText(calcResult);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyFallbackText(text);
    }
  };

  const handleResetAllData = () => {
    clearAllPoDataStorage();
    setStore({
      recap: {},
      daily: {},
      recipe: null,
      usage: null,
      allRecipe: null,
      allProductMeta: null,
      knownPackages: null,
      recipeUpdatedAt: null,
    });
    onStoreUpdated?.();
    setSettings((prev) => ({ ...prev, lastWeeklyUpload: null }));
    setUploadStatuses([]);
    setShowAllUnmatchedMenus(false);
    setExpandedSampleItems({});
    setCalcResult(null);
    setSelectedMobileItem(null);
    setConfirmResetOpen(false);
    setInlineNotice({
      tone: 'ok',
      text: 'Seluruh data laporan POS di PO Bahan telah dibersihkan.',
    });
  };

  const handleResetDefaultSettings = () => {
    const def = createDefaultPoSettings();
    setSettings((prev) => ({
      ...def,
      stockInputs: prev.stockInputs,
      incomingInputs: prev.incomingInputs,
      incomingByDate: prev.incomingByDate ?? {},
      lastWeeklyUpload: prev.lastWeeklyUpload,
    }));
    setParamDrafts({
      bufferPct: String(def.bufferPct),
      manualAdjPct: String(def.manualAdjPct),
      sambalYieldKg: String(def.sambalYieldKg),
      gramPerSereh: String(def.gramPerSereh),
      gramPerLimau: String(def.gramPerLimau),
      gramPerDaunJeruk: String(def.gramPerDaunJeruk),
      latestWeekWeight: String(def.latestWeekWeight),
      esTubeShrinkagePct: String(def.esTubeShrinkagePct),
      esSerutShrinkagePct: String(def.esSerutShrinkagePct),
    });
    setInlineNotice({
      tone: 'ok',
      text: 'Parameter cadangan, bobot minggu terbaru, sambal matah, dan susut es dikembalikan ke nilai standar.',
    });
  };

  const handleApplyIceShrinkageFromSo = () => {
    const estTube = iceShrinkageEstimates['Es Tube'];
    const estSerut = iceShrinkageEstimates['Es Serut'];
    if (estTube.overlapDays === 0 && estSerut.overlapDays === 0) return;

    const nextTube =
      estTube.overlapDays > 0
        ? estTube.recommendedPct
        : settings.esTubeShrinkagePct;
    const nextSerut =
      estSerut.overlapDays > 0
        ? estSerut.recommendedPct
        : settings.esSerutShrinkagePct;

    setSettings((prev) => ({
      ...prev,
      esTubeShrinkagePct: nextTube,
      esSerutShrinkagePct: nextSerut,
    }));
    setParamDrafts((prev) => ({
      ...prev,
      esTubeShrinkagePct: String(nextTube),
      esSerutShrinkagePct: String(nextSerut),
    }));
    setInlineNotice({
      tone: 'ok',
      text: `Susut aktual dari Stok Opname diterapkan (Es Tube +${nextTube}%, Es Serut +${nextSerut}%). Klik Hitung PO untuk memperbarui hasil.`,
    });
  };

  const updateStockInput = (name: string, val: string) => {
    setSettings((prev) => ({
      ...prev,
      stockInputs: { ...prev.stockInputs, [name]: val },
    }));
  };

  const updateIncomingInput = (name: string, val: string) => {
    setSettings((prev) => ({
      ...prev,
      incomingInputs: { ...prev.incomingInputs, [name]: val },
    }));
  };

  const updateIncomingByDateInput = (
    dateIso: string,
    name: string,
    val: string
  ) => {
    setSettings((prev) => {
      const prevForDate = prev.incomingByDate?.[dateIso] ?? {};
      const nextByDate = {
        ...(prev.incomingByDate ?? {}),
        [dateIso]: {
          ...prevForDate,
          [name]: val,
        },
      };
      return {
        ...prev,
        incomingByDate: nextByDate,
        incomingInputs:
          midDates.length === 1 && midDates[0] === dateIso
            ? { ...prev.incomingInputs, [name]: val }
            : prev.incomingInputs,
      };
    });
  };

  const applyPoDatePreset = (offsetDaysFromToday: 1 | 2) => {
    const baseStock = addDaysIso(todayIso, -1);
    const nextTarget = addDaysIso(todayIso, offsetDaysFromToday);
    setSettings((prev) => ({
      ...prev,
      stockDate: baseStock,
      targetDate: nextTarget,
    }));
  };

  return (
    <div className="space-y-4">
      {/* Inline Notice Banner */}
      {inlineNotice && (
        <div
          role="status"
          data-no-countup
          className={`surface-3d rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 border ${
            inlineNotice.tone === 'ok'
              ? 'border-[#22C55E] text-[#15803D] dark:text-[#4ADE80]'
              : inlineNotice.tone === 'warn'
              ? 'border-[#FF8A1E] text-[#C2410C] dark:text-[#FF8A1E]'
              : 'border-rose-500 text-rose-700 dark:text-rose-400'
          }`}
        >
          <span className="flex items-center gap-2">
            {inlineNotice.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{inlineNotice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setInlineNotice(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* SECTION 1: UPLOAD LAPORAN POS */}
      <MotionSection className="s3-card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="s3-eyebrow flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>1. Upload Laporan POS (.xlsx / .csv)</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
              Kalkulator PO Bahan Harian
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Upload laporan Sales Menu Recapitulation By Time Report, Daily Sales Summary Report, Sales Menu Material Usage Report, dan Sales Material Usage Report (format Excel .xlsx/.xls maupun .csv). Diproses di browser Anda dan disimpan otomatis.
            </p>
          </div>
          {(recapDates.length > 0 ||
            dailyDates.length > 0 ||
            recipeMenuCount > 0 ||
            store.usage) && (
            <div className="flex items-center gap-2">
              {!confirmResetOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] text-xs font-bold text-slate-700 dark:text-white hover:border-[#FF8A1E] hover:text-[#FF8A1E] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Data POS</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl border border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#1C3066]">
                  <span className="text-[11px] font-bold px-2 text-[#C2410C] dark:text-[#FF8A1E]">
                    Hapus semua data POS?
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAllData}
                    className="px-2.5 py-1 rounded-lg bg-[#FF8A1E] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-700 dark:text-white cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Single Hidden File Input for Smart Auto-Detect Upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Single Unified Smart Auto-Detect Upload Dropzone */}
        <div
          data-no-countup
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl border-2 border-dashed p-4 sm:p-5 transition-colors space-y-3.5 ${
            isDragging
              ? 'border-[#2563EB] dark:border-[#FF3D8B] bg-[#DBEAFE] dark:bg-[#243B7A]'
              : 'border-[#93C5FD] dark:border-[#3454A3] bg-[#EFF6FF] dark:bg-[#172857]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl grid place-items-center bg-[#2563EB] dark:bg-[#FF3D8B] text-white shadow-md shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Upload File Laporan POS (Otomatis Kenali Jenis Laporan)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                  Pilih atau seret 1 sampai 4 file sekaligus (Excel <b>.xlsx/.xls</b> atau <b>.csv</b>). Sistem otomatis mengenali isi file, menggabungkan tanggal baru tanpa duplikat, dan menjaga 10 minggu terakhir (70 hari).
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isParsingBatch}
              onClick={() => fileInputRef.current?.click()}
              className="sm:w-auto w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm text-white bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#FF3D8B] dark:hover:bg-[#E11D74] shadow-md transition-colors cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>
                {isParsingBatch
                  ? 'Memproses File POS...'
                  : 'Pilih File Laporan POS'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#BFDBFE] dark:border-[#2E4A8F] text-[11px] text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-[#2563EB] dark:text-[#FF3D8B] shrink-0" />
              <span>
                <b>Awal / Bulanan:</b> upload 4 file laporan POS sekaligus.
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
              <span>
                <b>Rutin Mingguan (7 hari):</b> cukup 2 file (<b>Recap</b> + <b>Daily Summary</b>).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-[#EA580C] dark:text-[#FF8A1E] shrink-0" />
              <span>
                <b>Ada Menu / Resep Baru:</b> cukup upload 1 file <b>Sales Menu Material Usage</b>.
              </span>
            </div>
          </div>
        </div>

        {/* Stored Dataset Status Chips (4 slots) */}
        <div
          data-no-countup
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          <div className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold tracking-tight text-slate-600 dark:text-slate-300 leading-snug">
                Sales Menu Recapitulation By Time Report
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  recapDates.length > 0 ? 'bg-[#22C55E]' : 'bg-slate-400'
                }`}
              />
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
              {recapDates.length > 0
                ? `${recapDates[0]} s/d ${recapDates[recapDates.length - 1]}`
                : 'Belum diupload'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
              {recapDates.length} hari tercatat (maks. 70 hari)
            </div>
          </div>

          <div className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold tracking-tight text-slate-600 dark:text-slate-300 leading-snug">
                Daily Sales Summary Report
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  dailyDates.length > 0 ? 'bg-[#22C55E]' : 'bg-slate-400'
                }`}
              />
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
              {dailyDates.length > 0
                ? `${dailyDates[0]} s/d ${dailyDates[dailyDates.length - 1]}`
                : 'Belum diupload'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
              {dailyDates.length} hari · {analytics.outlierDates.length} outlier
            </div>
          </div>

          <div
            className={`rounded-xl p-3 border bg-white dark:bg-[#162755] ${
              analytics.unmatchedMenus.length > 0
                ? 'border-[#FF8A1E]'
                : 'border-[#BFDBFE] dark:border-[#2E4A8F]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold tracking-tight text-slate-600 dark:text-slate-300 leading-snug">
                Sales Menu Material Usage Report
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  analytics.unmatchedMenus.length > 0
                    ? 'bg-[#FF8A1E]'
                    : recipeMenuCount > 0
                    ? 'bg-[#22C55E]'
                    : 'bg-slate-400'
                }`}
              />
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
              {recipeMenuCount > 0
                ? `${recipeMenuCount} menu bahan PO${
                    allRecipeMenuCount > recipeMenuCount
                      ? ` (${allRecipeMenuCount} total)`
                      : ''
                  }`
                : 'Belum diupload'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5 truncate">
              {analytics.unmatchedMenus.length > 0
                ? `${analytics.unmatchedMenus.length} menu baru belum punya resep`
                : store.recipeUpdatedAt
                ? `Diperbarui ${formatUpdatedAtShortId(store.recipeUpdatedAt)} · ${TRACKED_PRODUCTS.length} bahan utama`
                : `${TRACKED_PRODUCTS.length} bahan utama dilacak`}
            </div>
          </div>

          <div className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold tracking-tight text-slate-600 dark:text-slate-300 leading-snug">
                Sales Material Usage Report
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  store.usage ? 'bg-[#22C55E]' : 'bg-slate-400'
                }`}
              />
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
              {store.usage
                ? `${store.usage.from} s/d ${store.usage.to}`
                : 'Belum diupload'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
              {analytics.validation.status === 'expired'
                ? 'Periode lama · opsional diperbarui'
                : 'Pembanding akurasi resep (opsional)'}
            </div>
          </div>
        </div>

        {/* Per-File Upload Progress & Results */}
        {uploadStatuses.length > 0 && (
          <div data-no-countup className="space-y-2">
            {uploadStatuses.map((st) => (
              <div
                key={st.id}
                className="rounded-xl px-3.5 py-2.5 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#13224A] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {st.fileName}
                  </span>
                  <span
                    className={`font-bold shrink-0 ${
                      st.state === 'done'
                        ? 'text-[#16A34A] dark:text-[#22C55E]'
                        : st.state === 'error'
                        ? 'text-rose-600 dark:text-[#FF8A1E]'
                        : 'text-[#2563EB] dark:text-[#FF3D8B]'
                    }`}
                  >
                    {st.state === 'parsing'
                      ? `${st.pct}% · ${st.message}`
                      : st.message}
                  </span>
                </div>
                {st.state === 'parsing' && (
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#0F1B3D] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2563EB] dark:bg-[#FF3D8B] transition-all duration-200"
                      style={{ width: `${st.pct}%` }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Warnings & Validation Banner */}
        <div data-no-countup className="space-y-2">
          {analytics.warnings.map((w, idx) => (
            <div
              key={idx}
              className="rounded-xl px-3.5 py-2.5 border border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A] text-xs font-semibold text-[#C2410C] dark:text-[#FF8A1E] flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{w}</span>
            </div>
          ))}

          {analytics.validation.status === 'ok' && (
            <div className="rounded-xl px-3.5 py-2.5 border border-[#22C55E] bg-[#F0FDF4] dark:bg-[#112B3C] text-xs font-semibold text-[#15803D] dark:text-[#22C55E] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{analytics.validation.message}</span>
            </div>
          )}

          {analytics.validation.status === 'expired' && (
            <div className="rounded-xl px-3.5 py-2.5 border border-[#93C5FD] dark:border-[#3454A3] bg-[#EFF6FF] dark:bg-[#162755] text-xs font-semibold text-[#1D4ED8] dark:text-blue-200 flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>{analytics.validation.message}</span>
            </div>
          )}

          {analytics.validation.status === 'mismatch' && (
            <div className="rounded-xl px-3.5 py-2.5 border border-rose-500 bg-rose-50 dark:bg-[#2D1633] text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{analytics.validation.message}</span>
            </div>
          )}

          {analytics.unmatchedMenus.length > 0 && (
            <div className="rounded-xl px-3.5 py-3 border border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A] text-xs font-semibold text-[#C2410C] dark:text-[#FF8A1E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold">
                    {analytics.unmatchedMenus.length} menu terjual belum punya resep di Sales Menu Material Usage Report
                  </div>
                  <button
                    type="button"
                    disabled={isParsingBatch}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-extrabold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3 h-3 shrink-0" />
                    <span>Upload Resep Terbaru</span>
                  </button>
                </div>
                <p className="font-medium text-slate-700 dark:text-orange-200/90 leading-snug">
                  Pemakaian bahan untuk menu di bawah ini belum ikut terhitung di estimasi PO (dianggap 0 kg). Upload file <b>Sales Menu Material Usage Report</b> terbaru ke kotak upload di atas agar resep menu baru terbaca.
                </p>
                <ul className="list-disc pl-4 space-y-0.5 font-medium text-slate-800 dark:text-orange-100">
                  {(showAllUnmatchedMenus
                    ? analytics.unmatchedMenus
                    : analytics.unmatchedMenus.slice(0, 5)
                  ).map((m) => (
                    <li key={m.key}>
                      <b>{m.menuName}</b>
                      {m.menuCategory ? ` (${m.menuCategory})` : ''} —{' '}
                      <b>{m.totalSold.toLocaleString('id-ID')} porsi</b> terjual
                      {m.recent7Sold > 0
                        ? ` (${m.recent7Sold.toLocaleString('id-ID')} porsi di 7 hari terakhir)`
                        : ''}
                    </li>
                  ))}
                </ul>
                {analytics.unmatchedMenus.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllUnmatchedMenus((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold underline underline-offset-2 text-[#C2410C] dark:text-[#FF8A1E] cursor-pointer"
                  >
                    {showAllUnmatchedMenus
                      ? 'Tampilkan lebih ringkas'
                      : `Lihat semua (${analytics.unmatchedMenus.length} menu)`}
                  </button>
                )}
              </div>
            </div>
          )}

          {analytics.recipeAnomalies.length > 0 && (
            <div className="rounded-xl px-3.5 py-2.5 border border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A] text-xs font-semibold text-[#C2410C] dark:text-[#FF8A1E] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <div className="font-extrabold">
                  Anomali resep POS terdeteksi (perbedaan takaran Dine-In vs TA):
                </div>
                <ul className="list-disc pl-4 space-y-0.5 font-medium">
                  {analytics.recipeAnomalies.map((an) => (
                    <li key={`${an.menu}-${an.product}`}>
                      <b>{an.menu}</b> ({an.highCategory}): <b>{an.product}</b>{' '}
                      tercatat <b>{Math.round(an.highKgPerPortion * 1000)} g/porsi</b>{' '}
                      vs {an.lowCategory} <b>{Math.round(an.lowKgPerPortion * 1000)} g/porsi</b>{' '}
                      ({an.ratioMultiple.toFixed(1)}× lipat
                      {an.estimatedExcessKg > 0.05
                        ? `, menaikkan angka laporan sekitar +${formatKg1(an.estimatedExcessKg)} kg`
                        : ''}
                      ). Periksa setting resep di sistem POS.
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </MotionSection>

      {/* SECTION 1B: DATA 7 HARI TERBARU (MINGGU ACUAN) */}
      <MotionSection className="s3-card space-y-4" delay={0.03}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="s3-eyebrow flex items-center gap-1.5">
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Status Minggu Acuan (7 Hari)</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
              Data 7 hari terbaru
            </h2>
            <p
              data-no-countup
              className="text-xs text-slate-600 dark:text-slate-300 mt-0.5"
            >
              Pemeriksaan otomatis minggu terbaru (Senin–Minggu) dari laporan POS yang sudah tersimpan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {weeklyStatus.hasData && (
              <span
                data-no-countup
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                  weeklyStatus.recapDailyMismatch
                    ? 'border-rose-500 bg-rose-50 dark:bg-[#2D1633] text-rose-700 dark:text-rose-300'
                    : weeklyStatus.isComplete7Days && !weeklyStatus.isStale
                    ? 'border-[#22C55E] bg-[#F0FDF4] dark:bg-[#112B3C] text-[#15803D] dark:text-[#22C55E]'
                    : 'border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A] text-[#C2410C] dark:text-[#FF8A1E]'
                }`}
              >
                {weeklyStatus.isComplete7Days &&
                !weeklyStatus.recapDailyMismatch &&
                !weeklyStatus.isStale ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>7 hari lengkap</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Perlu perhatian</span>
                  </>
                )}
              </span>
            )}
            <button
              type="button"
              disabled={isParsingBatch}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#FF3D8B] dark:hover:bg-[#E11D74] text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {isParsingBatch ? 'Memproses...' : 'Upload Update Mingguan'}
              </span>
            </button>
          </div>
        </div>

        {/* Missing Recipe Alert */}
        {weeklyStatus.missingRecipe && (
          <div
            data-no-countup
            className="rounded-xl px-3.5 py-2.5 border border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A] text-xs font-bold text-[#C2410C] dark:text-[#FF8A1E] flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Upload dulu file Sales Menu Material Usage Report (sekali saja, atau setiap ada menu baru).
            </span>
          </div>
        )}

        {/* Waiting State before any data vs Automatic Post-Upload Status Card */}
        {!weeklyStatus.hasData ? (
          <div
            data-no-countup
            className="rounded-2xl p-4 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#13224A] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <Info className="w-4 h-4 mt-0.5 text-[#2563EB] dark:text-[#FF3D8B] shrink-0" />
              <div>
                <div className="font-extrabold text-slate-900 dark:text-white">
                  Belum ada data penjualan yang diupload
                </div>
                <div>
                  Upload file <b>Sales Menu Recapitulation By Time Report</b> dan <b>Daily Sales Summary Report</b> pada kotak upload di atas. Setelah diupload, kelengkapan 7 hari (Senin–Minggu) dan jarak ke tanggal PO akan diperiksa otomatis di sini.
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            data-no-countup
            className="rounded-2xl p-3.5 sm:p-4 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#13224A] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Pemeriksaan Otomatis Minggu Acuan
              </div>
              <span className="text-[11px] font-bold text-[#15803D] dark:text-[#22C55E]">
                {weeklyStatus.source === 'weekly_upload'
                  ? 'Dari upload 7 hari terbaru'
                  : 'Terdeteksi otomatis dari minggu terbaru'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {/* Check 1: Read range & day count */}
              <div className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#162755]">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                  Rentang Terbaca
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                  {weeklyStatus.firstDate} s/d {weeklyStatus.lastDate}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                  {weeklyStatus.dayCount} hari terbaca (
                  {weeklyStatus.firstDate
                    ? DAYS_ID[getDayOfWeekUtc(weeklyStatus.firstDate)]
                    : '-'}
                  {' – '}
                  {weeklyStatus.lastDate
                    ? DAYS_ID[getDayOfWeekUtc(weeklyStatus.lastDate)]
                    : '-'}
                  )
                </div>
              </div>

              {/* Check 2: 7 consecutive days starting Monday */}
              <div
                className={`rounded-xl p-3 border ${
                  weeklyStatus.isComplete7Days
                    ? 'border-[#22C55E] bg-[#F0FDF4] dark:bg-[#112B3C]'
                    : 'border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                  {weeklyStatus.isComplete7Days ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FF8A1E] shrink-0" />
                  )}
                  <span
                    className={
                      weeklyStatus.isComplete7Days
                        ? 'text-[#15803D] dark:text-[#22C55E]'
                        : 'text-[#C2410C] dark:text-[#FF8A1E]'
                    }
                  >
                    Kelengkapan 7 Hari
                  </span>
                </div>
                {weeklyStatus.isComplete7Days ? (
                  <div className="text-xs font-bold text-[#15803D] dark:text-[#22C55E] mt-1">
                    Lengkap 7 hari berturut-turut, mulai Senin.
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-[#C2410C] dark:text-[#FF8A1E] mt-1 space-y-0.5 leading-snug">
                    {!weeklyStatus.startsOnMonday && weeklyStatus.firstDate && (
                      <div>
                        Tidak dimulai hari Senin (mulai{' '}
                        <b>{DAYS_ID[getDayOfWeekUtc(weeklyStatus.firstDate)]}</b>
                        ).
                      </div>
                    )}
                    {weeklyStatus.dayCount < 7 && (
                      <div>
                        Rentang kurang dari 7 hari ({weeklyStatus.dayCount}{' '}
                        hari).
                      </div>
                    )}
                    {weeklyStatus.missingDates.length > 0 && (
                      <div>
                        Hari hilang:{' '}
                        <b>
                          {weeklyStatus.missingDates
                            .map(
                              (d) => `${DAYS_ID[getDayOfWeekUtc(d)]} (${d})`
                            )
                            .join(', ')}
                        </b>
                        .
                      </div>
                    )}
                    {weeklyStatus.recapDates.length === 0 && (
                      <div>File Sales Menu Recapitulation By Time Report minggu ini belum diupload.</div>
                    )}
                    {weeklyStatus.dailyDates.length === 0 && (
                      <div>
                        File Daily Sales Summary Report minggu ini belum diupload.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Check 3: Gap between lastDate and selected targetDate */}
              <div
                className={`rounded-xl p-3 border ${
                  weeklyStatus.isStale
                    ? 'border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A]'
                    : 'border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#162755]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                  {weeklyStatus.isStale ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FF8A1E] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
                  )}
                  <span
                    className={
                      weeklyStatus.isStale
                        ? 'text-[#C2410C] dark:text-[#FF8A1E]'
                        : 'text-slate-600 dark:text-slate-300'
                    }
                  >
                    Jarak ke Tanggal PO
                  </span>
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                  {weeklyStatus.daysUntilTarget === null
                    ? 'Pilih tanggal PO untuk besok'
                    : weeklyStatus.daysUntilTarget >= 0
                    ? `Selisih ${weeklyStatus.daysUntilTarget} hari`
                    : `${Math.abs(weeklyStatus.daysUntilTarget)} hari setelah tanggal PO`}
                </div>
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    weeklyStatus.isStale
                      ? 'text-[#C2410C] dark:text-[#FF8A1E]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {weeklyStatus.isStale
                    ? 'Data sudah lama, upload minggu terbaru.'
                    : `Untuk PO besok ${settings.targetDate || '-'}.`}
                </div>
              </div>
            </div>

            {/* Check 4: Red Warning if Recap and Daily Summary dates do not match */}
            {weeklyStatus.recapDailyMismatch && (
              <div className="rounded-xl px-3.5 py-2.5 border border-rose-500 bg-rose-50 dark:bg-[#2D1633] text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-extrabold">
                    Tanggal Sales Menu Recapitulation By Time Report dan Daily Sales Summary Report tidak sama!
                  </div>
                  {weeklyStatus.onlyInRecap.length > 0 && (
                    <div>
                      Hanya ada di Recap:{' '}
                      <b>{weeklyStatus.onlyInRecap.join(', ')}</b>
                    </div>
                  )}
                  {weeklyStatus.onlyInDaily.length > 0 && (
                    <div>
                      Hanya ada di Daily Summary:{' '}
                      <b>{weeklyStatus.onlyInDaily.join(', ')}</b>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </MotionSection>

      {/* SECTION 2: PENGATURAN */}
      <MotionSection className="s3-card space-y-4" delay={0.04}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="s3-eyebrow flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>2. Pengaturan Perhitungan</span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
              Tanggal, Cadangan, Bobot & Parameter Sambal Matah
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetDefaultSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] text-xs font-bold text-[#1D4ED8] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FF3D8B] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset Standar</span>
          </button>
        </div>

        <div
          data-no-countup
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Tanggal stok awal (tutup toko)
            </span>
            <input
              type="date"
              value={settings.stockDate}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, stockDate: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">
              {settings.stockDate
                ? `${formatShortDayDateId(settings.stockDate)} · Sisa tutup toko`
                : 'Pilih tanggal sisa stok'}
            </span>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Tanggal target PO (hari pakai)
            </span>
            <input
              type="date"
              value={settings.targetDate}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, targetDate: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">
              {settings.targetDate
                ? `${formatShortDayDateId(settings.targetDate)} · Jeda ${midDates.length} hari`
                : 'Pilih tanggal pemakaian PO'}
            </span>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Cadangan (%)
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="15"
              value={paramDrafts.bufferPct}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, bufferPct: raw }));
                const num = parseDraftNumber(raw);
                setSettings((prev) => ({
                  ...prev,
                  bufferPct: num !== null ? num : 0,
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Penyesuaian manual (%)
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={paramDrafts.manualAdjPct}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, manualAdjPct: raw }));
                const num = parseDraftNumber(raw);
                setSettings((prev) => ({
                  ...prev,
                  manualAdjPct: num !== null ? num : 0,
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Hasil 1 resep sambal matah (kg)
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="1.7"
              value={paramDrafts.sambalYieldKg}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, sambalYieldKg: raw }));
                const num = parseDraftNumber(raw);
                setSettings((prev) => ({
                  ...prev,
                  sambalYieldKg: num !== null && num > 0 ? num : 0,
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Gram per batang sereh
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="30"
              value={paramDrafts.gramPerSereh}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, gramPerSereh: raw }));
                const num = parseDraftNumber(raw);
                setSettings((prev) => ({
                  ...prev,
                  gramPerSereh: num !== null && num >= 0 ? num : 0,
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Gram per biji limau
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="20"
              value={paramDrafts.gramPerLimau}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, gramPerLimau: raw }));
                const num = parseDraftNumber(raw);
                setSettings((prev) => ({
                  ...prev,
                  gramPerLimau: num !== null && num >= 0 ? num : 0,
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Gram per lembar daun jeruk
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.5"
              value={paramDrafts.gramPerDaunJeruk}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, gramPerDaunJeruk: raw }));
                const num = parseDraftNumber(raw);
                setSettings((prev) => ({
                  ...prev,
                  gramPerDaunJeruk: num !== null && num >= 0 ? num : 0,
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </label>
        </div>

        {/* Latest Week Weight Setting (1 to 3, default 2) */}
        <div
          data-no-countup
          className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Layers className="w-4 h-4 mt-0.5 text-[#2563EB] dark:text-[#FF3D8B] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                Bobot minggu terbaru (1 sampai 3)
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Sampel hari sama yang paling baru diberi bobot ini, sisanya bobot 1. Isi <b>1</b> untuk rata-rata biasa tanpa bobot.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-1 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#0F1B3D]">
              {[1, 2, 3].map((w) => {
                const active = settings.latestWeekWeight === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setSettings((prev) => ({ ...prev, latestWeekWeight: w }));
                      setParamDrafts((prev) => ({
                        ...prev,
                        latestWeekWeight: String(w),
                      }));
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white shadow-sm'
                        : 'text-slate-700 dark:text-white hover:text-[#2563EB] dark:hover:text-[#FF3D8B]'
                    }`}
                  >
                    {w}×
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Bobot minggu terbaru"
              placeholder="2"
              value={paramDrafts.latestWeekWeight}
              onChange={(e) => {
                const raw = e.target.value;
                setParamDrafts((prev) => ({ ...prev, latestWeekWeight: raw }));
                const num = parseDraftNumber(raw);
                if (num !== null) {
                  setSettings((prev) => ({
                    ...prev,
                    latestWeekWeight: clampLatestWeekWeight(num),
                  }));
                }
              }}
              className="w-16 px-2.5 py-1.5 text-center rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#0F1B3D] text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
            />
          </div>
        </div>

        {/* Trend Toggle Switch */}
        <div
          data-no-countup
          className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <TrendingUp className="w-4 h-4 mt-0.5 text-[#2563EB] dark:text-[#FF3D8B] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                Sesuaikan dengan tren penjualan 7 hari terakhir (maks. ±10%)
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                {analytics.normalDayCount >= 28
                  ? `Aktif tersedia (${analytics.normalDayCount} hari normal). Faktor tren saat ini: ${analytics.trendFactor.toFixed(2)}×.`
                  : `Butuh minimal 28 hari data normal tanpa outlier (saat ini ${analytics.normalDayCount} hari).`}
              </div>
              {weeklyStatus.isComplete7Days && (
                <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-[#DBEAFE] dark:bg-[#243B7A] text-[11px] font-extrabold text-[#1D4ED8] dark:text-[#FF3D8B]">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>Aktifkan karena minggu terbaru sudah diupload</span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enableTrend}
            onClick={() =>
              setSettings((prev) => ({ ...prev, enableTrend: !prev.enableTrend }))
            }
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              settings.enableTrend
                ? 'bg-[#2563EB] dark:bg-[#FF3D8B]'
                : 'bg-slate-300 dark:bg-[#2E4A8F]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                settings.enableTrend ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Ice Shrinkage & Pack Rounding Controls (Es Tube & Es Serut) */}
        {(() => {
          const estTube = iceShrinkageEstimates['Es Tube'];
          const estSerut = iceShrinkageEstimates['Es Serut'];
          const hasSoOverlap =
            estTube.overlapDays > 0 || estSerut.overlapDays > 0;
          return (
            <div
              data-no-countup
              className="rounded-xl p-3.5 border border-[#A5F3FC] dark:border-[#0E7490]/70 bg-[#ECFEFF] dark:bg-[#102A45] space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Snowflake className="w-4 h-4 mt-0.5 text-[#0E7490] dark:text-[#67E8F9] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                      Pengaturan Khusus Es Tube &amp; Es Serut (Susut Mencair &amp; Pack 18 kg)
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      Tambahkan persentase susut mencair di box &amp; over-scoop khusus es (tidak memengaruhi sayur/buah). Isi <b>0</b> jika ingin pakai angka murni resep POS.
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Susut / mencair Es Tube (%)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={paramDrafts.esTubeShrinkagePct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((prev) => ({
                        ...prev,
                        esTubeShrinkagePct: raw,
                      }));
                      const num = parseDraftNumber(raw);
                      setSettings((prev) => ({
                        ...prev,
                        esTubeShrinkagePct:
                          num !== null && num >= 0 ? Math.min(200, num) : 0,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#A5F3FC] dark:border-[#0E7490]/70 bg-white dark:bg-[#0F1B3D] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#0E7490] dark:focus:border-[#67E8F9]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Susut / mencair Es Serut (%)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={paramDrafts.esSerutShrinkagePct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((prev) => ({
                        ...prev,
                        esSerutShrinkagePct: raw,
                      }));
                      const num = parseDraftNumber(raw);
                      setSettings((prev) => ({
                        ...prev,
                        esSerutShrinkagePct:
                          num !== null && num >= 0 ? Math.min(200, num) : 0,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#A5F3FC] dark:border-[#0E7490]/70 bg-white dark:bg-[#0F1B3D] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#0E7490] dark:focus:border-[#67E8F9]"
                  />
                </label>

                <div className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 border border-[#A5F3FC] dark:border-[#0E7490]/70 bg-white dark:bg-[#0F1B3D]">
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white leading-tight">
                      Bulatkan PO Es per Pack
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-300 leading-tight">
                      Kelipatan 1 pack (18 kg)
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Bulatkan PO Es ke kelipatan 1 pack 18 kg"
                    aria-checked={Boolean(settings.roundIceToPack)}
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        roundIceToPack: !prev.roundIceToPack,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      settings.roundIceToPack
                        ? 'bg-[#0E7490] dark:bg-[#06B6D4]'
                        : 'bg-slate-300 dark:bg-[#2E4A8F]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        settings.roundIceToPack ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Automatic Shrinkage Recommendation from Stock Opname */}
              {hasSoOverlap ? (
                <div className="rounded-xl px-3 py-2.5 border border-[#67E8F9] dark:border-[#0E7490] bg-white/90 dark:bg-[#0F1B3D] flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold text-[#0E7490] dark:text-[#67E8F9] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Rekomendasi susut aktual dari Stok Opname</span>
                    </div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-200 leading-snug">
                      {estTube.overlapDays > 0 && (
                        <span className="mr-3 inline-block">
                          <b>Es Tube</b> ({estTube.overlapDays} hari): POS{' '}
                          {formatKgSmart(estTube.avgDailyPosKg)} kg/hr → Aktual{' '}
                          <b>{formatKgSmart(estTube.avgDailyActualKg)} kg/hr</b> (
                          <b className="text-[#0E7490] dark:text-[#67E8F9]">
                            +{estTube.recommendedPct}%
                          </b>
                          )
                        </span>
                      )}
                      {estSerut.overlapDays > 0 && (
                        <span className="inline-block">
                          <b>Es Serut</b> ({estSerut.overlapDays} hari): POS{' '}
                          {formatKgSmart(estSerut.avgDailyPosKg)} kg/hr → Aktual{' '}
                          <b>{formatKgSmart(estSerut.avgDailyActualKg)} kg/hr</b> (
                          <b className="text-[#0E7490] dark:text-[#67E8F9]">
                            +{estSerut.recommendedPct}%
                          </b>
                          )
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyIceShrinkageFromSo}
                    className="px-3 py-1.5 rounded-lg bg-[#0E7490] hover:bg-[#155E75] dark:bg-[#06B6D4] dark:hover:bg-[#0891B2] text-white dark:text-slate-950 text-xs font-extrabold transition-colors cursor-pointer shrink-0"
                  >
                    Terapkan dari SO
                  </button>
                </div>
              ) : (
                <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  💡 Tip: Jika data <b>Stok Opname</b> memiliki tanggal yang sama dengan laporan POS, rekomendasi % susut aktual Es Tube &amp; Es Serut akan otomatis dihitung di sini.
                </div>
              )}
            </div>
          );
        })()}

        {/* Usage Note for Weight & Trend */}
        <div
          data-no-countup
          className="rounded-xl p-3.5 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#13224A] flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
        >
          <Info className="w-4 h-4 mt-0.5 text-[#2563EB] dark:text-[#FF3D8B] shrink-0" />
          <div className="space-y-1">
            <div className="font-extrabold text-slate-900 dark:text-white">
              Catatan Penggunaan
            </div>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Setelah ganti tombol <b>1× / 2× / 3×</b> atau mengubah saklar{' '}
                <b>Tren</b>, tinggal klik <b>Hitung PO</b> lagi untuk melihat
                hasil barunya.
              </li>
              <li>
                Di tabel <b>Hasil PO</b>, Anda juga bisa klik{' '}
                <b>Sampel yang dipakai</b> di baris tiap bahan (misalnya Selada)
                untuk langsung melihat daftar 4 tanggal hari yang sama beserta
                bobotnya.
              </li>
              <li>
                Untuk aman dan paling simpel sehari-hari: biarkan di <b>2×</b>{' '}
                dan <b>Tren MATI</b>, lalu nyalakan Tren hanya kalau minggu
                kemarin terasa jauh lebih ramai atau jauh lebih sepi sepanjang
                minggu.
              </li>
            </ul>
          </div>
        </div>
      </MotionSection>

      {/* SECTION 3: STOK AWAL & KIRIMAN PER TANGGAL JEDA */}
      <MotionSection className="s3-card space-y-4" delay={0.07}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="s3-eyebrow flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5" />
              <span>3. Stok Awal &amp; Kiriman Masuk per Tanggal</span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
              Hitung PO untuk{' '}
              <span className="text-[#1D4ED8] dark:text-[#FF3D8B]">
                {settings.targetDate
                  ? formatShortDayDateId(settings.targetDate)
                  : 'Pilih tanggal'}
              </span>
            </h2>
            <p
              data-no-countup
              className="text-xs text-slate-600 dark:text-slate-300 mt-0.5"
            >
              Isi <b>Stok sisa</b> dalam <b>gram</b> (contoh: <b>5673</b>, atau ketik <b>18 kg</b> / <b>1 pack</b> khusus es), dan isi <b>Kiriman / PO masuk</b> di tiap hari jeda dalam <b>kg</b> (atau tambahkan <b>gr</b> / <b>pack</b>).
            </p>
          </div>
        </div>

        {/* Inline Date Selector + Quick Presets (H+1 / H+2) + Visual Timeline */}
        {(() => {
          const h1Date = addDaysIso(todayIso, 1);
          const h2Date = addDaysIso(todayIso, 2);
          const yesterdayIso = addDaysIso(todayIso, -1);
          const isH1Active =
            settings.stockDate === yesterdayIso && settings.targetDate === h1Date;
          const isH2Active =
            settings.stockDate === yesterdayIso && settings.targetDate === h2Date;

          return (
            <div
              data-no-countup
              className="rounded-2xl p-3.5 sm:p-4 border border-[#93C5FD] dark:border-[#3454A3] bg-[#EFF6FF] dark:bg-[#162755] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Atur Tanggal Perhitungan (Hari ini: {formatShortDayDateId(todayIso)})
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPoDatePreset(1)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                      isH1Active
                        ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white border-[#2563EB] dark:border-[#FF3D8B] shadow-sm'
                        : 'bg-white dark:bg-[#0F1B3D] text-slate-700 dark:text-white border-[#BFDBFE] dark:border-[#2E4A8F] hover:border-[#2563EB] dark:hover:border-[#FF3D8B]'
                    }`}
                  >
                    PO Besok ({formatCompactDayDateId(h1Date)})
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPoDatePreset(2)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                      isH2Active
                        ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white border-[#2563EB] dark:border-[#FF3D8B] shadow-sm'
                        : 'bg-white dark:bg-[#0F1B3D] text-slate-700 dark:text-white border-[#BFDBFE] dark:border-[#2E4A8F] hover:border-[#2563EB] dark:hover:border-[#FF3D8B]'
                    }`}
                  >
                    PO Lusa / H+2 ({formatCompactDayDateId(h2Date)})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#0F1B3D]">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Stok Awal (Tutup Toko)
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {settings.stockDate
                        ? formatShortDayDateId(settings.stockDate)
                        : '-'}
                    </div>
                  </div>
                  <input
                    type="date"
                    aria-label="Tanggal stok awal"
                    value={settings.stockDate}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        stockDate: e.target.value,
                      }))
                    }
                    className="px-2 py-1 rounded-lg border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#162755] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#0F1B3D]">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#FF3D8B]">
                      Target PO (Hari Pakai)
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {settings.targetDate
                        ? formatShortDayDateId(settings.targetDate)
                        : '-'}
                    </div>
                  </div>
                  <input
                    type="date"
                    aria-label="Tanggal target PO"
                    value={settings.targetDate}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        targetDate: e.target.value,
                      }))
                    }
                    className="px-2 py-1 rounded-lg border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#162755] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                  />
                </label>
              </div>

              {/* Visual Calculation Flow Timeline */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 pt-1 border-t border-[#BFDBFE] dark:border-[#2E4A8F]">
                <span className="px-2 py-1 rounded-lg bg-white dark:bg-[#0F1B3D] border border-[#BFDBFE] dark:border-[#2E4A8F]">
                  Stok {formatCompactDayDateId(settings.stockDate)}
                </span>
                {midDates.length > 0 && (
                  <>
                    <span className="font-black text-[#16A34A] dark:text-[#22C55E]">+</span>
                    <span className="px-2 py-1 rounded-lg bg-[#F0FDF4] dark:bg-[#112B3C] text-[#15803D] dark:text-[#22C55E] border border-[#86EFAC] dark:border-[#22C55E]/50">
                      Kiriman{' '}
                      {midDates.length <= 3
                        ? midDates.map((d) => formatCompactDayDateId(d)).join(' & ')
                        : `${formatCompactDayDateId(midDates[0])} – ${formatCompactDayDateId(
                            midDates[midDates.length - 1]
                          )}`}
                    </span>
                    <span className="font-black text-[#EA580C] dark:text-[#FF8A1E]">−</span>
                    <span className="px-2 py-1 rounded-lg bg-[#FFF7ED] dark:bg-[#231E3A] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FDBA74] dark:border-[#FF8A1E]/50">
                      Pakai jeda ({midDates.length} hari)
                    </span>
                  </>
                )}
                <span className="font-black text-[#2563EB] dark:text-[#FF3D8B]">→</span>
                <span className="px-2 py-1 rounded-lg bg-[#2563EB] dark:bg-[#FF3D8B] text-white">
                  PO {formatCompactDayDateId(settings.targetDate)}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Anti-lupa Reminder when multi-day gap has empty later PO/delivery column */}
        {emptyLaterMidDates.length > 0 && (
          <div
            data-no-countup
            className="rounded-xl px-3.5 py-2.5 border border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A] text-xs font-semibold text-[#C2410C] dark:text-[#FF8A1E] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Ada <b>{midDates.length} hari jeda</b> sebelum{' '}
              <b>{formatShortDayDateId(settings.targetDate)}</b>, tetapi kolom kiriman/PO untuk{' '}
              <b>
                {emptyLaterMidDates.map((d) => formatShortDayDateId(d)).join(' & ')}
              </b>{' '}
              masih kosong semua (0). Jika sudah ada PO yang dipesan untuk hari tersebut, masukkan angkanya di kolom terkait agar PO{' '}
              <b>{formatCompactDayDateId(settings.targetDate)}</b> tidak dobel.
            </span>
          </div>
        )}

        <div data-no-countup className="overflow-x-auto rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F]">
          <table className="w-full text-xs sm:text-sm border-collapse tabular-nums">
            <thead>
              <tr className="bg-[#EFF6FF] dark:bg-[#1C3066] text-slate-700 dark:text-white border-b border-[#BFDBFE] dark:border-[#2E4A8F]">
                <th className="sticky left-0 z-10 bg-[#EFF6FF] dark:bg-[#1C3066] text-left px-3 py-2.5 font-extrabold whitespace-nowrap border-r border-[#BFDBFE] dark:border-[#2E4A8F]">
                  Bahan
                </th>
                <th className="text-right px-3 py-2.5 font-extrabold whitespace-nowrap">
                  <div>Stok Sisa (gram)</div>
                  <div className="text-[10px] font-bold text-[#1D4ED8] dark:text-[#FF3D8B]">
                    {settings.stockDate
                      ? formatCompactDayDateId(settings.stockDate)
                      : '-'}
                  </div>
                </th>
                {usePerDateIncoming ? (
                  midDates.map((d, idx) => (
                    <th
                      key={d}
                      className="text-right px-3 py-2.5 font-extrabold whitespace-nowrap"
                    >
                      <div>
                        {idx === 0 ? 'Kiriman' : 'Kiriman / PO'} ({formatCompactDayDateId(d)})
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-300">
                        {d === todayIso
                          ? 'Datang hari ini (kg)'
                          : idx === 0
                          ? 'Masuk hari jeda 1 (kg)'
                          : 'PO sudah dipesan (kg)'}
                      </div>
                    </th>
                  ))
                ) : (
                  <th className="text-right px-3 py-2.5 font-extrabold whitespace-nowrap">
                    <div>Kiriman Masuk (kg)</div>
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-300">
                      {midDates.length > 0
                        ? `${formatCompactDayDateId(midDates[0])} – ${formatCompactDayDateId(
                            midDates[midDates.length - 1]
                          )}`
                        : formatCompactDayDateId(settings.stockDate)}
                    </div>
                  </th>
                )}
                <th className="text-right px-3 py-2.5 font-extrabold whitespace-nowrap">
                  <div>Total Tersedia</div>
                  <div className="text-[10px] font-bold text-slate-500 dark:text-slate-300">
                    {midDates.length > 0
                      ? `s/d ${formatCompactDayDateId(midDates[midDates.length - 1])}`
                      : formatCompactDayDateId(settings.targetDate)}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBEAFE] dark:divide-[#243B7A] bg-white dark:bg-[#13224A]">
              {itemDefs.map((it) => {
                const rawStock = settings.stockInputs[it.name] ?? '';
                const parsedStock = parseWeightKg(rawStock, 'g', it.packSizeKg);
                const stockPackHint = formatPackEquiv(parsedStock, it.packSizeKg);
                let totalIncKg = 0;

                if (usePerDateIncoming) {
                  for (const d of midDates) {
                    totalIncKg += parseWeightKg(
                      getIncomingInputForMidDate(settings, d, it.name, midDates),
                      'kg',
                      it.packSizeKg
                    );
                  }
                } else {
                  totalIncKg = parseWeightKg(
                    settings.incomingInputs[it.name],
                    'kg',
                    it.packSizeKg
                  );
                }

                const totalAvailable = parsedStock + totalIncKg;
                const rawSingleInc = settings.incomingInputs[it.name] ?? '';
                const hasConvertedSingleInc =
                  (/g/i.test(rawSingleInc) && !/kg/i.test(rawSingleInc)) ||
                  /(pack|pak|bal|sak)/i.test(rawSingleInc);

                return (
                  <tr
                    key={it.name}
                    className="group hover:bg-[#F8FAFC] dark:hover:bg-[#182B5E] transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white dark:bg-[#13224A] group-hover:bg-[#F8FAFC] dark:group-hover:bg-[#182B5E] px-3 py-2 font-bold text-slate-900 dark:text-white whitespace-nowrap border-r border-[#DBEAFE] dark:border-[#243B7A]">
                      <div className="flex items-center gap-2">
                        <span>{it.name}</span>
                        {it.isDerivedFromSambal && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#EFF6FF] dark:bg-[#243B7A] text-[#1D4ED8] dark:text-[#FF3D8B] border border-[#BFDBFE] dark:border-[#3A5BB8]">
                            Sambal
                          </span>
                        )}
                        {it.packSizeKg && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#ECFEFF] dark:bg-[#163554] text-[#0E7490] dark:text-[#67E8F9] border border-[#A5F3FC] dark:border-[#0E7490]/60">
                            1 pack {it.packSizeKg} kg
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <div className="inline-flex flex-col items-end">
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder={it.packSizeKg ? '0 gr / kg / pack' : '0 gr'}
                          value={rawStock}
                          onChange={(e) => updateStockInput(it.name, e.target.value)}
                          className="w-24 sm:w-28 px-2.5 py-1.5 text-right rounded-lg border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#0F1B3D] text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                        />
                        {parsedStock > 0 && (
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-300 mt-0.5">
                            = {Number(parsedStock.toFixed(3))} kg
                            {stockPackHint ? ` (${stockPackHint})` : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    {usePerDateIncoming ? (
                      midDates.map((d) => {
                        const rawVal = getIncomingInputForMidDate(
                          settings,
                          d,
                          it.name,
                          midDates
                        );
                        const parsedDayInc = parseWeightKg(
                          rawVal,
                          'kg',
                          it.packSizeKg
                        );
                        const hasConverted =
                          (/g/i.test(rawVal) && !/kg/i.test(rawVal)) ||
                          /(pack|pak|bal|sak)/i.test(rawVal);
                        return (
                          <td key={d} className="px-3 py-1.5 text-right">
                            <div className="inline-flex flex-col items-end">
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder={it.packSizeKg ? '0 kg / pack' : '0 kg'}
                                value={rawVal}
                                onChange={(e) =>
                                  updateIncomingByDateInput(
                                    d,
                                    it.name,
                                    e.target.value
                                  )
                                }
                                className="w-24 sm:w-28 px-2.5 py-1.5 text-right rounded-lg border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#0F1B3D] text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                              />
                              {hasConverted && parsedDayInc > 0 && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-300 mt-0.5">
                                  = {Number(parsedDayInc.toFixed(2))} kg
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })
                    ) : (
                      <td className="px-3 py-1.5 text-right">
                        <div className="inline-flex flex-col items-end">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder={it.packSizeKg ? '0 kg / pack' : '0 kg'}
                            value={rawSingleInc}
                            onChange={(e) =>
                              updateIncomingInput(it.name, e.target.value)
                            }
                            className="w-24 sm:w-28 px-2.5 py-1.5 text-right rounded-lg border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#0F1B3D] text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                          />
                          {hasConvertedSingleInc && totalIncKg > 0 && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-300 mt-0.5">
                              = {Number(totalIncKg.toFixed(2))} kg
                            </span>
                          )}
                        </div>
                      </td>
                    )}
                    <td className="px-3 py-2 text-right font-extrabold text-[#1D4ED8] dark:text-[#FF3D8B] whitespace-nowrap">
                      {formatKg1(totalAvailable)} kg
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleCalculate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-extrabold text-sm text-white bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#FF3D8B] dark:hover:bg-[#E11D74] shadow-md transition-colors cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Hitung PO</span>
          </button>

          {calcResult && (
            <button
              type="button"
              onClick={handleCopyPo}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#2563EB] dark:border-[#FF3D8B] bg-[#EFF6FF] dark:bg-[#1C3066] text-xs sm:text-sm font-extrabold text-[#1D4ED8] dark:text-white hover:opacity-90 transition-opacity cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#22C55E]" />
                  <span>Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Salin daftar PO</span>
                </>
              )}
            </button>
          )}
        </div>
      </MotionSection>

      {/* SECTION 4: HASIL PO */}
      {calcResult && (
        <div ref={resultSectionRef}>
          <MotionSection className="s3-card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="s3-eyebrow flex items-center gap-1.5">
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Hasil Perhitungan PO</span>
                </div>
                <h2
                  data-no-countup
                  className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5"
                >
                  PO untuk {calcResult.targetDayName}, {calcResult.targetDate}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCopyPo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] text-xs font-extrabold text-[#1D4ED8] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FF3D8B] transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    <span>Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin daftar PO</span>
                  </>
                )}
              </button>
            </div>

            {/* KPI Summary Cards (Count-up enabled on KPI numbers) */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <MotionCard className="rounded-2xl p-3 sm:p-4 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755]">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Total PO
                </div>
                <div className="text-xl sm:text-2xl font-black text-[#1D4ED8] dark:text-[#FF3D8B] mt-1 tabular-nums">
                  {calcResult.totalPoKg} kg
                </div>
              </MotionCard>

              <MotionCard className="rounded-2xl p-3 sm:p-4 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755]">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Bahan Dipesan
                </div>
                <div className="text-xl sm:text-2xl font-black text-[#15803D] dark:text-[#22C55E] mt-1 tabular-nums">
                  {calcResult.orderedItemCount} item
                </div>
              </MotionCard>

              <MotionCard className="rounded-2xl p-3 sm:p-4 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755]">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Jeda Hari
                </div>
                <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {calcResult.midDates.length} hari
                </div>
              </MotionCard>
            </div>

            {/* Mobile Cards (< 768px) — Tap opens Bottom Sheet */}
            <div data-no-countup className="md:hidden space-y-2.5">
              {calcResult.items.map((r) => {
                const isOrder = r.poKg > 0;
                const isShort = r.gapKg > 0;
                const fewSamples = r.sampleCount < 4;
                return (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => setSelectedMobileItem(r)}
                    className="w-full text-left rounded-2xl p-3.5 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] shadow-sm active:scale-[0.99] transition-transform cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                            {r.name}
                          </span>
                          {r.shrinkagePct > 0 && (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#ECFEFF] dark:bg-[#163554] text-[#0E7490] dark:text-[#67E8F9] border border-[#A5F3FC] dark:border-[#0E7490]/60">
                              +{r.shrinkagePct}% susut
                            </span>
                          )}
                          {r.usedFallbackSamples ? (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FF8A1E]">
                              estimasi hari lain ({r.sampleCount})
                            </span>
                          ) : fewSamples ? (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FF8A1E]">
                              hanya {r.sampleCount} sampel
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          Tersedia{' '}
                          <b className="text-[#1D4ED8] dark:text-white">
                            {formatKgSmart(r.totalAvailableTodayKg)} kg
                          </b>{' '}
                          · Sisa awal {formatCompactDayDateId(calcResult.targetDate)}{' '}
                          <b
                            className={
                              isShort
                                ? 'text-[#EA580C] dark:text-[#FF8A1E]'
                                : 'text-[#16A34A] dark:text-[#22C55E]'
                            }
                          >
                            {formatKgSmart(r.initialRemainingKg)} kg
                          </b>{' '}
                          · Target <b>{formatKgSmart(r.targetNeedKg)} kg</b>
                          {r.shrinkagePct > 0 && (
                            <span className="text-slate-500 dark:text-slate-400">
                              {' '}
                              (POS {formatKgSmart(r.posRawForecastTargetKg)} kg)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex flex-col items-end">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-black tabular-nums ${
                              isOrder
                                ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white'
                                : 'bg-[#F0FDF4] dark:bg-[#112B3C] text-[#15803D] dark:text-[#22C55E] border border-[#22C55E]'
                            }`}
                          >
                            {isOrder
                              ? r.roundedToPack && r.poPacks > 0
                                ? `PO ${r.poPacks} pack`
                                : `PO ${r.poKg} kg`
                              : 'Cukup'}
                          </span>
                          {isOrder && r.packSizeKg && (
                            <span className="text-[10px] font-bold text-[#0E7490] dark:text-[#67E8F9] mt-0.5">
                              {r.roundedToPack
                                ? `${r.poKg} kg`
                                : `≈ ${formatPackEquiv(r.poKg, r.packSizeKg)}`}
                            </span>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#DBEAFE] dark:border-[#243B7A] flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Cukup sampai: {r.enoughUntil}</span>
                      <span className="font-semibold text-[#1D4ED8] dark:text-[#FF3D8B]">
                        Rincian &amp; sampel ({r.sampleCount})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Wide Table (>= 768px) with Expandable "Sampel yang dipakai" */}
            {(() => {
              const calcStockLabel = formatCompactDayDateId(calcResult.stockDate);
              const calcTargetLabel = formatCompactDayDateId(calcResult.targetDate);
              const calcMidLabel =
                calcResult.midDates.length === 1
                  ? formatCompactDayDateId(calcResult.midDates[0])
                  : calcResult.midDates.length > 1
                  ? `${formatCompactDayDateId(
                      calcResult.midDates[0]
                    )} – ${formatCompactDayDateId(
                      calcResult.midDates[calcResult.midDates.length - 1]
                    )}`
                  : 'Tanpa jeda';

              return (
            <div
              data-no-countup
              className="hidden md:block overflow-x-auto rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F]"
            >
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="bg-[#EFF6FF] dark:bg-[#1C3066] text-slate-700 dark:text-white border-b border-[#BFDBFE] dark:border-[#2E4A8F]">
                    <th className="text-left px-3 py-2.5 font-extrabold whitespace-nowrap">
                      Bahan
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      <div>Stok Awal</div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                        {calcStockLabel}
                      </div>
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      <div>Kiriman Masuk</div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                        {calcMidLabel}
                      </div>
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      Total Tersedia
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      <div>Terpakai Jeda</div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                        {calcMidLabel}
                      </div>
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      <div>Sisa Awal</div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                        {calcTargetLabel}
                      </div>
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      <div>Target Pakai</div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                        {calcTargetLabel}
                      </div>
                    </th>
                    <th className="text-right px-3 py-2.5 font-extrabold whitespace-nowrap">
                      PO (kg)
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      Cukup sampai
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                      <div>Terakhir ({formatShortDayDateId(calcResult.lastDate)}) / rata-rata 7h</div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Info pembanding
                      </div>
                    </th>
                    <th className="text-left px-3 py-2.5 font-extrabold min-w-[240px]">
                      Alasan &amp; Sampel
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DBEAFE] dark:divide-[#243B7A] bg-white dark:bg-[#13224A]">
                  {calcResult.items.map((r) => {
                    const isShort = r.gapKg > 0;
                    const isExpanded = Boolean(expandedSampleItems[r.name]);
                    const fewSamples = r.sampleCount < 4;
                    return (
                      <React.Fragment key={r.name}>
                        <tr className="hover:bg-[#F8FAFC] dark:hover:bg-[#182B5E] transition-colors">
                          <td className="px-3 py-2.5 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <span>{r.name}</span>
                              {r.shrinkagePct > 0 && (
                                <span className="inline-flex w-fit items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#ECFEFF] dark:bg-[#163554] text-[#0E7490] dark:text-[#67E8F9] border border-[#A5F3FC] dark:border-[#0E7490]/60">
                                  Susut cair +{r.shrinkagePct}%
                                </span>
                              )}
                              {r.stockoutDates.length > 0 && (
                                <span className="inline-flex w-fit items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-[#2D1633] text-rose-700 dark:text-rose-300 border border-rose-400">
                                  habis di {r.stockoutDates.map((d) => formatCompactDayDateId(d)).join(', ')}
                                </span>
                              )}
                              {r.usedFallbackSamples ? (
                                <span className="inline-flex w-fit items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FF8A1E]">
                                  estimasi hari lain ({r.sampleCount})
                                </span>
                              ) : fewSamples ? (
                                <span className="inline-flex w-fit items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FF8A1E]">
                                  hanya {r.sampleCount} sampel
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {formatKgSmart(r.stockKg)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {formatKgSmart(r.incomingKg)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-extrabold text-[#1D4ED8] dark:text-[#FF3D8B] whitespace-nowrap">
                            {formatKgSmart(r.totalAvailableTodayKg)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {formatKgSmart(r.usedBetweenKg)}
                          </td>
                          <td
                            className={`px-2.5 py-2.5 text-right font-bold whitespace-nowrap ${
                              isShort
                                ? 'text-[#EA580C] dark:text-[#FF8A1E]'
                                : 'text-[#15803D] dark:text-[#22C55E]'
                            }`}
                          >
                            {formatKgSmart(r.initialRemainingKg)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <div>{formatKgSmart(r.targetNeedKg)}</div>
                            {r.shrinkagePct > 0 && (
                              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                POS {formatKgSmart(r.posRawForecastTargetKg)} kg
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            {r.poKg > 0 ? (
                              <div className="inline-flex flex-col items-end">
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-sm font-black bg-[#2563EB] dark:bg-[#FF3D8B] text-white">
                                  {r.poKg}
                                </span>
                                {r.packSizeKg && (
                                  <span
                                    className={`text-[10px] font-extrabold mt-0.5 ${
                                      r.roundedToPack
                                        ? 'text-[#0E7490] dark:text-[#67E8F9]'
                                        : 'text-slate-500 dark:text-slate-300'
                                    }`}
                                  >
                                    {r.roundedToPack
                                      ? `${r.poPacks} pack`
                                      : `≈ ${formatPackEquiv(r.poKg, r.packSizeKg)}`}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="font-bold text-[#15803D] dark:text-[#22C55E]">
                                -
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {r.enoughUntil}
                          </td>
                          <td className="px-2.5 py-2.5 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            <div>
                              {formatKgSmart(r.lastUsageKg)} / {formatKgSmart(r.avg7UsageKg)}
                            </div>
                            {r.shrinkagePct > 0 && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                POS {formatKgSmart(r.posLastUsageKg)} / {formatKgSmart(r.posAvg7UsageKg)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-left text-slate-600 dark:text-slate-300 leading-snug">
                            <div className="space-y-1.5">
                              <div>{r.reason}</div>
                              <button
                                type="button"
                                onClick={() => toggleSampleRow(r.name)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] text-[11px] font-extrabold text-[#1D4ED8] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FF3D8B] transition-colors cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  Sampel yang dipakai ({r.sampleCount})
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#F8FAFC] dark:bg-[#0F1B3D]">
                            <td colSpan={11} className="px-4 py-3">
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#FF3D8B]">
                                    Sampel yang dipakai untuk prediksi hari{' '}
                                    {calcResult.targetDayName} ({r.name})
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    {r.shrinkagePct > 0 && (
                                      <>
                                        Resep POS:{' '}
                                        <b className="text-slate-900 dark:text-white">
                                          {formatKgSmart(r.posRawForecastTargetKg)} kg
                                        </b>{' '}
                                        → Lapangan (+{r.shrinkagePct}%):{' '}
                                      </>
                                    )}
                                    {r.shrinkagePct === 0 && (
                                      <>
                                        Rata-rata berbobot:{' '}
                                        <b className="text-slate-900 dark:text-white">
                                          {formatKgSmart(r.weightedBaseAvgKg)} kg
                                        </b>{' '}
                                        → Prediksi:{' '}
                                      </>
                                    )}
                                    <b className="text-slate-900 dark:text-white">
                                      {formatKgSmart(r.rawForecastTargetKg)} kg
                                    </b>{' '}
                                    → Target (+{calcResult.bufferPct}%):{' '}
                                    <b className="text-slate-900 dark:text-white">
                                      {formatKgSmart(r.targetNeedKg)} kg
                                    </b>
                                  </div>
                                </div>

                                {r.usedFallbackSamples ? (
                                  <div className="text-[11px] font-bold text-[#C2410C] dark:text-[#FF8A1E] flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      Belum ada histori hari {calcResult.targetDayName} sebelumnya — menggunakan rata-rata {r.sampleCount} hari terdekat yang tersedia.
                                    </span>
                                  </div>
                                ) : fewSamples ? (
                                  <div className="text-[11px] font-bold text-[#C2410C] dark:text-[#FF8A1E] flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      Peringatan: hanya {r.sampleCount} sampel
                                      hari {calcResult.targetDayName} yang
                                      tersedia (kurang dari 4).
                                    </span>
                                  </div>
                                ) : null}

                                {r.samples.length === 0 ? (
                                  <div className="text-xs text-slate-500 dark:text-slate-300">
                                    Belum ada sampel hari{' '}
                                    {calcResult.targetDayName} sebelum{' '}
                                    {calcResult.targetDate}.
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                                    {r.samples.map((s) => (
                                      <div
                                        key={s.date}
                                        className={`rounded-xl p-2.5 border ${
                                          s.isLatest
                                            ? 'border-[#2563EB] dark:border-[#FF3D8B] bg-[#EFF6FF] dark:bg-[#1C3066]'
                                            : 'border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755]'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                                            {s.dayName}, {s.date}
                                          </span>
                                          <span
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                              s.isLatest
                                                ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white'
                                                : 'bg-slate-200 dark:bg-[#243B7A] text-slate-700 dark:text-white'
                                            }`}
                                          >
                                            Bobot {s.weight}×
                                          </span>
                                        </div>
                                        <div className="text-sm font-black text-slate-900 dark:text-white mt-1">
                                          {formatKgSmart(s.usageKg)} kg
                                        </div>
                                        {s.posUsageKg !== undefined && (
                                          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                            Resep POS: {formatKgSmart(s.posUsageKg)} kg
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
              );
            })()}

            {/* Method Explanation Note */}
            <div
              data-no-countup
              className="rounded-xl p-3 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#162755] text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2"
            >
              <Info className="w-4 h-4 mt-0.5 text-[#2563EB] dark:text-[#FF3D8B] shrink-0" />
              <div>
                Prediksi memakai rata-rata berbobot maks. 4 hari{' '}
                <b>{calcResult.targetDayName}</b> terakhir (sampel terbaru bobot{' '}
                <b>{calcResult.latestWeekWeight}×</b>, lainnya <b>1×</b>),
                dikali faktor tren <b>{calcResult.trendFactor.toFixed(2)}</b>{' '}
                dan penyesuaian manual <b>{calcResult.manualAdjPct}%</b>, lalu
                ditambah cadangan <b>{calcResult.bufferPct}%</b>.{' '}
                {calcResult.outlierDates.length > 0 && (
                  <>
                    Hari dikecualikan karena penjualan jauh di bawah normal:{' '}
                    <b className="text-[#EA580C] dark:text-[#FF8A1E]">
                      {calcResult.outlierDates.join(', ')}
                    </b>
                    .{' '}
                  </>
                )}
                Info pembanding terakhir = pemakaian{' '}
                <b>{formatShortDayDateId(calcResult.lastDate)}</b> ({calcResult.lastDate}).
              </div>
            </div>
          </MotionSection>
        </div>
      )}

      {/* SECTION 4B: RINGKASAN MINGGU TERBARU */}
      {weeklySummary && (
        <MotionSection className="s3-card space-y-4" delay={0.08}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="s3-eyebrow flex items-center gap-1.5">
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>Minggu Acuan</span>
              </div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                Ringkasan minggu terbaru
              </h2>
              <p
                data-no-countup
                className="text-xs text-slate-600 dark:text-slate-300 mt-0.5"
              >
                Pemakaian {itemDefs.length} bahan selama{' '}
                <b>
                  {summaryWeekDates[0]} s/d{' '}
                  {summaryWeekDates[summaryWeekDates.length - 1]}
                </b>{' '}
                ({weeklySummary.rows.length} hari). Hari pakai terpilih:{' '}
                <b>
                  {weeklySummary.targetDayName} ({settings.targetDate})
                </b>
                .
              </p>
            </div>
          </div>

          {/* Mobile: Horizontally Swipeable Per-Day Cards (< 768px) */}
          <div data-no-countup className="md:hidden space-y-3">
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1">
              {weeklySummary.rows.map((row) => (
                <div
                  key={row.date}
                  className={`min-w-[265px] max-w-[285px] snap-start shrink-0 rounded-2xl p-3.5 border space-y-2.5 ${
                    row.isSameWeekdayAsTarget
                      ? 'border-[#2563EB] dark:border-[#FF3D8B] bg-[#EFF6FF] dark:bg-[#1C3066]'
                      : row.isOutlier
                      ? 'border-[#FF8A1E] bg-[#FFF7ED] dark:bg-[#231E3A]'
                      : 'border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#DBEAFE] dark:border-[#2E4A8F] pb-2">
                    <div>
                      <div className="text-sm font-black text-slate-900 dark:text-white">
                        {row.dayName}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {row.date}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {row.netSales !== null
                          ? `${formatKg1(row.netSales / 1e6)} jt`
                          : '-'}
                      </div>
                      {row.isSameWeekdayAsTarget && (
                        <span className="inline-block mt-0.5 text-[10px] font-black px-1.5 py-0.5 rounded bg-[#2563EB] dark:bg-[#FF3D8B] text-white">
                          Sama dgn hari pakai
                        </span>
                      )}
                      {row.isOutlier && (
                        <span className="inline-block mt-0.5 text-[10px] font-black px-1.5 py-0.5 rounded bg-[#FF8A1E] text-white">
                          Outlier
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
                    {weeklySummary.itemNames.map((name) => (
                      <div
                        key={name}
                        className="flex items-center justify-between gap-1"
                      >
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          {name}
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-white shrink-0">
                          {formatKg1(row.usageByItem[name] || 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-300 text-center">
              Geser ke samping untuk melihat hari lainnya ({weeklySummary.rows.length} hari)
            </div>

            {/* Mobile Compact Summary: Total, Rata-rata/hari, & Same-Weekday */}
            <div className="rounded-2xl p-3.5 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#13224A] space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white">
                <span>Total &amp; Rata-rata / hari (kg)</span>
                {weeklySummary.sameWeekdayRow && (
                  <span className="text-[11px] text-[#1D4ED8] dark:text-[#FF3D8B]">
                    {weeklySummary.sameWeekdayRow.dayName}{' '}
                    {weeklySummary.sameWeekdayRow.date}
                  </span>
                )}
              </div>
              <div className="divide-y divide-[#DBEAFE] dark:divide-[#243B7A] text-[11px] tabular-nums">
                <div className="grid grid-cols-4 pb-1.5 font-extrabold text-slate-500 dark:text-slate-300">
                  <span>Bahan</span>
                  <span className="text-right">Total</span>
                  <span className="text-right">Rata/hari</span>
                  <span className="text-right">
                    {weeklySummary.targetDayName}
                  </span>
                </div>
                {weeklySummary.itemNames.map((name) => (
                  <div
                    key={name}
                    className="grid grid-cols-4 py-1.5 items-center"
                  >
                    <span className="font-bold text-slate-900 dark:text-white truncate pr-1">
                      {name}
                    </span>
                    <span className="text-right font-bold text-slate-700 dark:text-slate-200">
                      {formatKg1(weeklySummary.totalsByItem[name] || 0)}
                    </span>
                    <span className="text-right text-slate-600 dark:text-slate-300">
                      {formatKg1(weeklySummary.avgPerDayByItem[name] || 0)}
                    </span>
                    <span className="text-right font-black text-[#1D4ED8] dark:text-[#FF3D8B]">
                      {weeklySummary.sameWeekdayRow
                        ? formatKg1(
                            weeklySummary.sameWeekdayRow.usageByItem[name] || 0
                          )
                        : '-'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Desktop: Full 7-Day × 12-Bahan Table (>= 768px) */}
          <div
            data-no-countup
            className="hidden md:block overflow-x-auto rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F]"
          >
            <table className="w-full text-xs border-collapse tabular-nums">
              <thead>
                <tr className="bg-[#EFF6FF] dark:bg-[#1C3066] text-slate-700 dark:text-white border-b border-[#BFDBFE] dark:border-[#2E4A8F]">
                  <th className="text-left px-3 py-2.5 font-extrabold whitespace-nowrap">
                    Hari / Tanggal
                  </th>
                  <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                    Sales (jt)
                  </th>
                  {weeklySummary.itemNames.map((name) => {
                    const shrink = weeklySummary.shrinkageByItem[name] || 0;
                    return (
                      <th
                        key={name}
                        className="text-right px-2 py-2.5 font-extrabold whitespace-nowrap"
                      >
                        <div>{name}</div>
                        {shrink > 0 && (
                          <div className="text-[10px] font-bold text-[#0E7490] dark:text-[#67E8F9]">
                            +{shrink}% susut
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBEAFE] dark:divide-[#243B7A] bg-white dark:bg-[#13224A]">
                {weeklySummary.rows.map((row) => (
                  <tr
                    key={row.date}
                    className={
                      row.isSameWeekdayAsTarget
                        ? 'bg-[#EFF6FF] dark:bg-[#1C3066] text-slate-900 dark:text-white font-bold'
                        : row.isOutlier
                        ? 'bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] font-bold'
                        : 'text-slate-800 dark:text-slate-100 hover:bg-[#F8FAFC] dark:hover:bg-[#182B5E]'
                    }
                  >
                    <td className="px-3 py-2 whitespace-nowrap font-bold">
                      <div className="flex items-center gap-1.5">
                        <span>{row.dayName}</span>
                        <span className="text-[11px] font-semibold opacity-75">
                          {row.date}
                        </span>
                        {row.isSameWeekdayAsTarget && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#2563EB] dark:bg-[#FF3D8B] text-white">
                            Hari pakai
                          </span>
                        )}
                        {row.isOutlier && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#FF8A1E] text-white">
                            Outlier
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2.5 py-2 text-right whitespace-nowrap">
                      {row.netSales !== null
                        ? formatKg1(row.netSales / 1e6)
                        : '-'}
                    </td>
                    {weeklySummary.itemNames.map((name) => {
                      const shrink = weeklySummary.shrinkageByItem[name] || 0;
                      return (
                        <td
                          key={name}
                          className="px-2 py-2 text-right whitespace-nowrap"
                        >
                          <div>{formatKgSmart(row.usageByItem[name] || 0)}</div>
                          {shrink > 0 && (
                            <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              POS {formatKgSmart(row.posUsageByItem[name] || 0)}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot className="divide-y divide-[#BFDBFE] dark:divide-[#2E4A8F] border-t-2 border-[#93C5FD] dark:border-[#3454A3]">
                {/* Total Row */}
                <tr className="bg-[#F8FAFC] dark:bg-[#162755] font-extrabold text-slate-900 dark:text-white">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    Total ({weeklySummary.rows.length} hari)
                  </td>
                  <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                    {weeklySummary.totalNetSales > 0
                      ? formatKg1(weeklySummary.totalNetSales / 1e6)
                      : '-'}
                  </td>
                  {weeklySummary.itemNames.map((name) => {
                    const shrink = weeklySummary.shrinkageByItem[name] || 0;
                    return (
                      <td
                        key={name}
                        className="px-2 py-2.5 text-right whitespace-nowrap"
                      >
                        <div>{formatKgSmart(weeklySummary.totalsByItem[name] || 0)}</div>
                        {shrink > 0 && (
                          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            POS {formatKgSmart(weeklySummary.posTotalsByItem[name] || 0)}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Daily Average Row */}
                <tr className="bg-[#F8FAFC] dark:bg-[#162755] font-bold text-slate-700 dark:text-slate-200">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    Rata-rata per hari
                  </td>
                  <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                    {weeklySummary.avgNetSales > 0
                      ? formatKg1(weeklySummary.avgNetSales / 1e6)
                      : '-'}
                  </td>
                  {weeklySummary.itemNames.map((name) => {
                    const shrink = weeklySummary.shrinkageByItem[name] || 0;
                    return (
                      <td
                        key={name}
                        className="px-2 py-2.5 text-right whitespace-nowrap"
                      >
                        <div>{formatKgSmart(weeklySummary.avgPerDayByItem[name] || 0)}</div>
                        {shrink > 0 && (
                          <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            POS {formatKgSmart(weeklySummary.posAvgPerDayByItem[name] || 0)}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Highlighted Row: Same Weekday as Target Date */}
                <tr className="bg-[#DBEAFE] dark:bg-[#243B7A] font-black text-[#1E3A8A] dark:text-white">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span>Hari yang sama dengan tanggal pakai</span>
                      {weeklySummary.sameWeekdayRow ? (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#2563EB] dark:bg-[#FF3D8B] text-white">
                          {weeklySummary.sameWeekdayRow.dayName}{' '}
                          {weeklySummary.sameWeekdayRow.date}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-[#C2410C] dark:text-[#FF8A1E]">
                          ({weeklySummary.targetDayName} tidak ada)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                    {weeklySummary.sameWeekdayRow &&
                    weeklySummary.sameWeekdayRow.netSales !== null
                      ? formatKg1(weeklySummary.sameWeekdayRow.netSales / 1e6)
                      : '-'}
                  </td>
                  {weeklySummary.itemNames.map((name) => (
                    <td
                      key={name}
                      className="px-2 py-2.5 text-right whitespace-nowrap"
                    >
                      {weeklySummary.sameWeekdayRow
                        ? formatKgSmart(
                            weeklySummary.sameWeekdayRow.usageByItem[name] || 0
                          )
                        : '-'}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </MotionSection>
      )}

      {/* SECTION 5: PEMAKAIAN HARI SEBELUMNYA (KG) */}
      <MotionSection className="s3-card space-y-4" delay={0.1}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="s3-eyebrow flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Riwayat Pemakaian</span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
              Pemakaian Hari Sebelumnya (kg) — {itemDefs.length} Bahan PO
            </h2>
            <p
              data-no-countup
              className="text-xs text-slate-600 dark:text-slate-300 mt-0.5"
            >
              {historyDayFilter === 'all'
                ? `Menampilkan ${displayedHistoryDates.length} dari ${filteredHistoryDates.length} hari tercatat.`
                : `Menampilkan ${displayedHistoryDates.length} hari ${DAYS_ID[historyDayFilter]} (dari total ${filteredHistoryDates.length} hari ${DAYS_ID[historyDayFilter]}).`}{' '}
              Bahan sambal matah (Bawang Merah, Sereh, Jeruk Limau, Daun Jeruk) dihitung otomatis dari resep.
            </p>
          </div>

          <div
            data-no-countup
            className="inline-flex items-center p-1 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755]"
          >
            {[
              { label: '14 hari', val: 14 },
              { label: 'Semua', val: 9999 },
            ].map((opt) => {
              const active = historyLimit === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setHistoryLimit(opt.val)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white shadow-sm'
                      : 'text-slate-700 dark:text-white hover:text-[#2563EB] dark:hover:text-[#FF3D8B]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Day-of-Week Filter Bar (Semua / Senin .. Minggu) */}
        <div
          data-no-countup
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { label: 'Semua Hari', val: 'all' as const },
              { label: 'Senin', val: 1 },
              { label: 'Selasa', val: 2 },
              { label: 'Rabu', val: 3 },
              { label: 'Kamis', val: 4 },
              { label: 'Jumat', val: 5 },
              { label: 'Sabtu', val: 6 },
              { label: 'Minggu', val: 0 },
            ] as const
          ).map((opt) => {
            const active = historyDayFilter === opt.val;
            return (
              <button
                key={String(opt.val)}
                type="button"
                onClick={() => setHistoryDayFilter(opt.val)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white border-[#2563EB] dark:border-[#FF3D8B] shadow-sm'
                    : 'bg-white dark:bg-[#162755] text-slate-700 dark:text-slate-200 border-[#BFDBFE] dark:border-[#2E4A8F] hover:border-[#2563EB] dark:hover:border-[#FF3D8B]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {displayedHistoryDates.length === 0 ? (
          <div className="rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#F8FAFC] dark:bg-[#162755] p-6 text-center text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {usageDatesDesc.length === 0 ? (
              <>
                Belum ada data pemakaian harian. Upload file{' '}
                <b>Sales Menu Recapitulation By Time Report</b> dan{' '}
                <b>Sales Menu Material Usage Report</b> terlebih dahulu.
              </>
            ) : (
              <>
                Belum ada data untuk hari{' '}
                <b>
                  {historyDayFilter === 'all'
                    ? 'yang dipilih'
                    : DAYS_ID[historyDayFilter]}
                </b>
                .
              </>
            )}
          </div>
        ) : (
          <div
            data-no-countup
            className="overflow-auto max-h-[500px] rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F]"
          >
            <table className="w-full text-xs border-collapse tabular-nums">
              <thead className="sticky top-0 z-20">
                <tr className="bg-[#EFF6FF] dark:bg-[#1C3066] text-slate-700 dark:text-white border-b border-[#BFDBFE] dark:border-[#2E4A8F]">
                  <th className="sticky left-0 z-30 bg-[#EFF6FF] dark:bg-[#1C3066] text-left px-3 py-2.5 font-extrabold whitespace-nowrap border-r border-[#BFDBFE] dark:border-[#2E4A8F] shadow-[2px_0_6px_-2px_rgba(15,23,42,0.14)]">
                    Tanggal / Hari
                  </th>
                  <th className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap">
                    Penjualan (jt)
                  </th>
                  {itemDefs.map((def) => {
                    const shrink = def.shrinkagePct ?? 0;
                    return (
                      <th
                        key={def.name}
                        className="text-right px-2.5 py-2.5 font-extrabold whitespace-nowrap"
                      >
                        <div>{def.name}</div>
                        <div
                          className={`text-[10px] font-bold ${
                            def.isDerivedFromSambal
                              ? 'text-[#1D4ED8] dark:text-[#FF3D8B]'
                              : shrink > 0
                              ? 'text-[#0E7490] dark:text-[#67E8F9]'
                              : 'text-slate-500 dark:text-slate-300'
                          }`}
                        >
                          {def.isDerivedFromSambal
                            ? 'kg · Sambal'
                            : shrink > 0
                            ? `kg · +${shrink}% susut`
                            : '(kg)'}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBEAFE] dark:divide-[#243B7A] bg-white dark:bg-[#13224A]">
                {displayedHistoryDates.map((d) => {
                  const isOutlier = analytics.outliers.has(d);
                  const isLatestWeek = latestWeekDateSet.has(d);
                  const salesVal = store.daily[d];
                  const rowUsage = analytics.usageByDate[d] ?? {};
                  const dayName = DAYS_ID[getDayOfWeekUtc(d)];
                  const stickyCellBg = isOutlier
                    ? 'bg-[#FFF7ED] dark:bg-[#2A203B]'
                    : isLatestWeek
                    ? 'bg-[#EFF6FF] dark:bg-[#1A2E66]'
                    : 'bg-white dark:bg-[#13224A] group-hover:bg-[#F8FAFC] dark:group-hover:bg-[#182B5E]';

                  return (
                    <tr
                      key={d}
                      className={
                        isOutlier
                          ? 'group bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] font-bold'
                          : isLatestWeek
                          ? 'group bg-[#EFF6FF] dark:bg-[#1A2E66] text-slate-900 dark:text-white'
                          : 'group text-slate-800 dark:text-slate-100 hover:bg-[#F8FAFC] dark:hover:bg-[#182B5E]'
                      }
                    >
                      <td
                        className={`sticky left-0 z-10 ${stickyCellBg} px-3 py-2 whitespace-nowrap font-bold border-r border-[#DBEAFE] dark:border-[#243B7A] shadow-[2px_0_6px_-2px_rgba(15,23,42,0.12)] ${
                          isLatestWeek
                            ? 'border-l-4 border-l-[#2563EB] dark:border-l-[#FF3D8B]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold">{d}</span>
                          <span className="text-[11px] font-bold opacity-80">
                            {dayName.slice(0, 3)}
                          </span>
                          {isLatestWeek && (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#DBEAFE] dark:bg-[#243B7A] text-[#1D4ED8] dark:text-[#FF3D8B] border border-[#93C5FD] dark:border-[#3B5CC4]">
                              Baru
                            </span>
                          )}
                          {isOutlier && (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FF8A1E] text-white">
                              Outlier
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-right whitespace-nowrap">
                        {salesVal ? `${formatKg1(salesVal / 1e6)} jt` : '-'}
                      </td>
                      {itemDefs.map((def) => {
                        const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
                        const shrink = def.shrinkagePct ?? 0;
                        const actualKg = posKg * (1 + shrink / 100);
                        return (
                          <td
                            key={def.name}
                            className="px-2.5 py-2 text-right whitespace-nowrap"
                          >
                            <div>{formatKgSmart(actualKg)} kg</div>
                            {shrink > 0 && (
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                POS {formatKgSmart(posKg)} kg
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-[#93C5FD] dark:border-[#3454A3]">
                <tr className="bg-[#EFF6FF] dark:bg-[#1C3066] font-extrabold text-slate-900 dark:text-white">
                  <td className="sticky left-0 z-10 bg-[#EFF6FF] dark:bg-[#1C3066] px-3 py-2.5 whitespace-nowrap border-r border-[#BFDBFE] dark:border-[#2E4A8F] shadow-[2px_0_6px_-2px_rgba(15,23,42,0.14)]">
                    Rata-rata{' '}
                    {historyDayFilter === 'all'
                      ? `(${displayedHistoryDates.length} hari)`
                      : `${DAYS_ID[historyDayFilter]} (${displayedHistoryDates.length}×)`}
                  </td>
                  <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                    {historySummary.avgSales > 0
                      ? `${formatKg1(historySummary.avgSales / 1e6)} jt`
                      : '-'}
                  </td>
                  {itemDefs.map((def) => {
                    const shrink = def.shrinkagePct ?? 0;
                    return (
                      <td
                        key={def.name}
                        className="px-2.5 py-2.5 text-right whitespace-nowrap text-[#1D4ED8] dark:text-[#FF3D8B]"
                      >
                        <div>
                          {formatKgSmart(historySummary.avgByItem[def.name] || 0)} kg
                        </div>
                        {shrink > 0 && (
                          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                            POS {formatKgSmart(historySummary.posAvgByItem[def.name] || 0)} kg
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <div
          data-no-countup
          className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300"
        >
          <span className="inline-flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded bg-[#2563EB] dark:bg-[#FF3D8B] shrink-0" />
            <span>Garis tepi &amp; label <b>Baru</b> menandai 7 hari minggu terbaru.</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded bg-[#FF8A1E] shrink-0" />
            <span>
              Baris oranye adalah hari outlier (penjualan &lt; 60% median hari sama) dan dikecualikan dari prediksi.
            </span>
          </span>
        </div>
      </MotionSection>

      {/* Mobile Bottom Sheet for PO Item Detail */}
      <Sheet
        open={Boolean(selectedMobileItem)}
        onClose={() => setSelectedMobileItem(null)}
        eyebrow={
          calcResult
            ? `PO untuk ${calcResult.targetDayName}, ${calcResult.targetDate}`
            : 'Rincian PO'
        }
        title={selectedMobileItem?.name}
      >
        {selectedMobileItem && (
          <div data-no-countup className="space-y-4">
            <div
              className={`s3-detail-hero ${
                selectedMobileItem.poKg > 0 ? 's3-edge-neg' : 's3-edge-pos'
              }`}
            >
              <div className="s3-eyebrow">Jumlah PO Disarankan</div>
              <div
                className={`s3-big-sm ${
                  selectedMobileItem.poKg > 0
                    ? 'text-[#1D4ED8] dark:text-[#FF3D8B]'
                    : 's3-t-pos'
                }`}
              >
                {selectedMobileItem.poKg > 0
                  ? selectedMobileItem.roundedToPack &&
                    selectedMobileItem.poPacks > 0
                    ? `${selectedMobileItem.poPacks} pack (${selectedMobileItem.poKg} kg)`
                    : `${selectedMobileItem.poKg} kg`
                  : '0 kg (Cukup)'}
              </div>
              {selectedMobileItem.poKg > 0 && selectedMobileItem.packSizeKg && (
                <div className="text-xs font-bold text-[#0E7490] dark:text-[#67E8F9] mt-0.5">
                  {selectedMobileItem.roundedToPack
                    ? `Dibulatkan per pack (1 pack = ${selectedMobileItem.packSizeKg} kg)`
                    : `≈ ${formatPackEquiv(selectedMobileItem.poKg, selectedMobileItem.packSizeKg)} (1 pack = ${selectedMobileItem.packSizeKg} kg)`}
                </div>
              )}
              <div className="s3-sub mt-1">
                Cukup sampai: <b>{selectedMobileItem.enoughUntil}</b>
              </div>
            </div>

            <div className="rounded-2xl p-3.5 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#162755] text-xs leading-relaxed text-slate-800 dark:text-white">
              <div className="font-extrabold text-[11px] uppercase tracking-wider text-[#1D4ED8] dark:text-[#FF3D8B] mb-1">
                Alasan Perhitungan
              </div>
              {selectedMobileItem.reason}
            </div>

            {/* Sampel yang dipakai (Mobile Sheet) */}
            <div className="rounded-2xl p-3.5 border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#13224A] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-[11px] uppercase tracking-wider text-[#1D4ED8] dark:text-[#FF3D8B]">
                  Sampel yang dipakai ({selectedMobileItem.sampleCount})
                </div>
                {selectedMobileItem.usedFallbackSamples ? (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FF8A1E]">
                    estimasi hari lain ({selectedMobileItem.sampleCount})
                  </span>
                ) : selectedMobileItem.sampleCount < 4 ? (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FFF7ED] dark:bg-[#2A203B] text-[#C2410C] dark:text-[#FF8A1E] border border-[#FF8A1E]">
                    hanya {selectedMobileItem.sampleCount} sampel
                  </span>
                ) : null}
              </div>

              {selectedMobileItem.samples.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  Belum ada sampel hari yang sama sebelum tanggal pakai.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedMobileItem.samples.map((s) => (
                    <div
                      key={s.date}
                      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 border text-xs ${
                        s.isLatest
                          ? 'border-[#2563EB] dark:border-[#FF3D8B] bg-[#EFF6FF] dark:bg-[#1C3066]'
                          : 'border-[#DBEAFE] dark:border-[#243B7A] bg-[#F8FAFC] dark:bg-[#162755]'
                      }`}
                    >
                      <div>
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {s.dayName}
                        </span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">
                          {s.date}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-black text-slate-900 dark:text-white">
                          {formatKgSmart(s.usageKg)} kg
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            s.isLatest
                              ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white'
                              : 'bg-slate-200 dark:bg-[#243B7A] text-slate-700 dark:text-white'
                          }`}
                        >
                          Bobot {s.weight}×
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                    Rata-rata berbobot:{' '}
                    <b className="text-slate-900 dark:text-white">
                      {formatKgSmart(selectedMobileItem.weightedBaseAvgKg)} kg
                    </b>
                  </div>
                </div>
              )}
            </div>

            {(() => {
              const activeStockDate = calcResult?.stockDate || settings.stockDate;
              const activeTargetDate = calcResult?.targetDate || settings.targetDate;
              const activeMidDates = calcResult?.midDates ?? [];
              const stockDateLabel = formatShortDayDateId(activeStockDate);
              const midDateLabel =
                activeMidDates.length === 1
                  ? formatShortDayDateId(activeMidDates[0])
                  : activeMidDates.length > 1
                  ? `${formatShortDayDateId(activeMidDates[0])} – ${formatShortDayDateId(
                      activeMidDates[activeMidDates.length - 1]
                    )}`
                  : stockDateLabel;
              const usedMidDateLabel =
                activeMidDates.length === 0 ? 'Tidak ada jeda hari' : midDateLabel;
              const targetDateLabel = formatShortDayDateId(activeTargetDate);
              const lastDateLabel = formatShortDayDateId(selectedMobileItem.lastDate);
              const dateSubClass =
                'text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-tight';

              return (
                <>
                  <dl className="s3-fields">
                    <div className="s3-field">
                      <dt>Stok awal</dt>
                      <div className={dateSubClass}>{stockDateLabel}</div>
                      <dd>{formatKgSmart(selectedMobileItem.stockKg)} kg</dd>
                    </div>
                    <div className="s3-field">
                      <dt>Kiriman masuk</dt>
                      <div className={dateSubClass}>
                        {activeMidDates.length > 1
                          ? activeMidDates
                              .map(
                                (d) =>
                                  `${formatCompactDayDateId(d)}: ${formatKgSmart(
                                    selectedMobileItem.incomingByMidDate?.[d] || 0
                                  )} kg`
                              )
                              .join(' · ')
                          : midDateLabel}
                      </div>
                      <dd>{formatKgSmart(selectedMobileItem.incomingKg)} kg</dd>
                    </div>
                    <div className="s3-field">
                      <dt>Total tersedia</dt>
                      <div className={dateSubClass}>{midDateLabel}</div>
                      <dd className="text-[#1D4ED8] dark:text-[#FF3D8B] font-extrabold">
                        {formatKgSmart(selectedMobileItem.totalAvailableTodayKg)} kg
                      </dd>
                    </div>
                    <div className="s3-field">
                      <dt>Terpakai jeda</dt>
                      <div className={dateSubClass}>{usedMidDateLabel}</div>
                      <dd>{formatKgSmart(selectedMobileItem.usedBetweenKg)} kg</dd>
                    </div>
                    <div className="s3-field">
                      <dt>Perkiraan sisa awal</dt>
                      <div className={dateSubClass}>{targetDateLabel}</div>
                      <dd
                        className={
                          selectedMobileItem.gapKg > 0
                            ? 'text-[#EA580C] dark:text-[#FF8A1E] font-bold'
                            : 'text-[#15803D] dark:text-[#22C55E] font-bold'
                        }
                      >
                        {formatKgSmart(selectedMobileItem.initialRemainingKg)} kg
                      </dd>
                    </div>
                    <div className="s3-field">
                      <dt>Target kebutuhan</dt>
                      <div className={dateSubClass}>
                        {targetDateLabel}
                        {selectedMobileItem.shrinkagePct > 0
                          ? ` · termasuk susut +${selectedMobileItem.shrinkagePct}%`
                          : ''}
                      </div>
                      <dd>{formatKgSmart(selectedMobileItem.targetNeedKg)} kg</dd>
                    </div>
                    {selectedMobileItem.shrinkagePct > 0 && (
                      <div className="s3-field">
                        <dt>Resep POS (tanpa susut)</dt>
                        <div className={dateSubClass}>{targetDateLabel}</div>
                        <dd>
                          {formatKgSmart(selectedMobileItem.posRawForecastTargetKg)}{' '}
                          kg
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="space-y-1.5 pt-1">
                    <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Info Pembanding
                    </div>
                    <dl className="s3-fields">
                      <div className="s3-field">
                        <dt>Pemakaian terakhir</dt>
                        <div className={dateSubClass}>
                          {lastDateLabel}
                          {selectedMobileItem.shrinkagePct > 0
                            ? ` · POS ${formatKgSmart(selectedMobileItem.posLastUsageKg)} kg`
                            : ''}
                        </div>
                        <dd>{formatKgSmart(selectedMobileItem.lastUsageKg)} kg</dd>
                      </div>
                      <div className="s3-field">
                        <dt>Rata-rata pakai / hari (7h)</dt>
                        {selectedMobileItem.shrinkagePct > 0 && (
                          <div className={dateSubClass}>
                            POS {formatKgSmart(selectedMobileItem.posAvg7UsageKg)} kg
                          </div>
                        )}
                        <dd>{formatKgSmart(selectedMobileItem.avg7UsageKg)} kg</dd>
                      </div>
                    </dl>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Sheet>

      {/* Solid Fallback Modal if Clipboard API is restricted inside iframe */}
      <Sheet
        open={Boolean(copyFallbackText)}
        onClose={() => setCopyFallbackText(null)}
        eyebrow="Salin Manual"
        title="Daftar PO Bahan"
      >
        {copyFallbackText && (
          <div data-no-countup className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Pilih dan salin daftar PO di bawah ini:
            </p>
            <textarea
              readOnly
              rows={8}
              value={copyFallbackText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full p-3 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#0F1B3D] text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => setCopyFallbackText(null)}
              className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#2563EB] dark:bg-[#FF3D8B] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4" />
                <span>Selesai</span>
              </span>
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
