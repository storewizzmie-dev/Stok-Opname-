import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  History,
  RefreshCw,
  ShoppingCart,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { StockDataset } from '../lib/stockOpname';
import type { KedatanganItem } from './KedatanganView';
import {
  DAYS_ID,
  addDaysIso,
  buildCopyPoText,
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
import {
  AcctPopup,
  AcctPopupKeyValue,
  AcctPopupSection,
  AcctPopupStatGrid,
} from './AcctPopup';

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

type PoSubTab = 'input' | 'hasil' | 'riwayat';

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

const WEEKDAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

function formatShortDayDateId(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return isoDate || '-';
  const monthIdx = Number(m[2]) - 1;
  const dayNum = Number(m[3]);
  const dayName = DAYS_ID[getDayOfWeekUtc(isoDate)] ?? '';
  const monthLabel = MONTHS_SHORT_ID[monthIdx] ?? m[2];
  return `${dayName}, ${dayNum} ${monthLabel}`;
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
            file
              .arrayBuffer()
              .then((fallbackBuf) => {
                resolve(parsePoExcelBuffer(fallbackBuf, file.name, onProgress));
              })
              .catch(reject);
          };

          worker.postMessage({ id: reqId, fileName: file.name, buffer }, [buffer]);
        } catch {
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

  const [activeSubTab, setActiveSubTab] = useState<PoSubTab>('input');
  const [uploadStatuses, setUploadStatuses] = useState<UploadFileStatus[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsingBatch, setIsParsingBatch] = useState(false);

  // History controls
  const [historyLimit, setHistoryLimit] = useState<number>(14);
  const [historyDayFilter, setHistoryDayFilter] = useState<number | 'all'>('all');

  // Calculation state
  const [calcResult, setCalcResult] = useState<PoCalculationOutput | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);

  // Popups
  const [uploadPopupOpen, setUploadPopupOpen] = useState(false);
  const [settingsPopupOpen, setSettingsPopupOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [selectedResultItem, setSelectedResultItem] = useState<PoItemResult | null>(null);
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string | null>(null);
  const [avgPopupOpen, setAvgPopupOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (externalSyncTick > 0) {
      setStore(loadPoStoreFromStorage());
    }
  }, [externalSyncTick]);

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

  const weeklyStatus = useMemo(
    () =>
      inspectLatestWeekStatus(
        store,
        settings.lastWeeklyUpload,
        settings.targetDate
      ),
    [store, settings.lastWeeklyUpload, settings.targetDate]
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

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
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
          setSettings((prev) => ({
            ...prev,
            lastWeeklyUpload: null,
          }));
        } else if (
          newestBatchDate &&
          (!newestStoredDate || newestBatchDate >= newestStoredDate)
        ) {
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
        setInlineNotice({ tone: 'err', text: storageError });
      }
      setIsParsingBatch(false);
    },
    [onStoreUpdated]
  );

  const handleCalculate = () => {
    if (!usageDatesDesc.length) {
      setInlineNotice({
        tone: 'warn',
        text: 'Upload minimal file Sales Menu Recapitulation By Time Report dan Sales Menu Material Usage Report terlebih dahulu.',
      });
      setUploadPopupOpen(true);
      return;
    }
    if (!settings.stockDate || !settings.targetDate) {
      setInlineNotice({
        tone: 'warn',
        text: 'Lengkapi tanggal sisa stok dan tanggal target PO terlebih dahulu.',
      });
      return;
    }
    if (settings.stockDate > settings.targetDate) {
      setInlineNotice({
        tone: 'warn',
        text: `Tanggal sisa stok (${settings.stockDate}) tidak boleh lebih baru dari tanggal PO (${settings.targetDate}).`,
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
    setActiveSubTab('hasil');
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
    setCalcResult(null);
    setSelectedResultItem(null);
    setSelectedHistoryDate(null);
    setConfirmResetOpen(false);
    setUploadPopupOpen(false);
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
      text: 'Parameter cadangan, bobot minggu, sambal matah, dan susut es dikembalikan ke standar.',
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
      text: `Susut aktual dari Stock Opname diterapkan (Es Tube +${nextTube}%, Es Serut +${nextSerut}%). Klik Hitung PO untuk memperbarui hasil.`,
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

  const hasData = usageDatesDesc.length > 0;
  const estTube = iceShrinkageEstimates['Es Tube'];
  const estSerut = iceShrinkageEstimates['Es Serut'];
  const hasIceSoEstimate = estTube.overlapDays > 0 || estSerut.overlapDays > 0;

  return (
    <div data-no-countup className="acct-root space-y-4">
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

      {/* Compact Executive Header + Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="acct-h1 text-[19px] sm:text-[21px] acct-ink truncate">
            PO Bahan Harian
          </h1>
          <p className="text-[12px] acct-muted truncate mt-0.5">
            {hasData
              ? `Target ${formatShortDayDateId(settings.targetDate)} · ${itemDefs.length} bahan PO aktif`
              : 'Upload laporan POS untuk menghitung saran belanja otomatis'}
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setUploadPopupOpen(true)}
            className="acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 acct-cobalt" />
            <span>Upload POS</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsPopupOpen(true)}
            className="acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 acct-cobalt" />
            <span>Resep & Es</span>
          </button>

          <button
            type="button"
            onClick={handleCalculate}
            className="acct-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer shrink-0"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Hitung PO</span>
          </button>
        </div>
      </div>

      {/* Inline Notice Banner */}
      {inlineNotice && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-[12.5px] font-semibold flex items-center justify-between gap-3 ${
            inlineNotice.tone === 'ok'
              ? 'acct-note-pos'
              : inlineNotice.tone === 'warn'
              ? 'acct-note-warn'
              : 'acct-note-neg'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {inlineNotice.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 acct-pos shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words">{inlineNotice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setInlineNotice(null)}
            className="text-[12px] font-bold opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Executive 3-Metric Summary Strip */}
      <section className="acct-sheet overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-[var(--acct-hairline)]">
          <button
            type="button"
            onClick={() => setUploadPopupOpen(true)}
            className="p-3.5 sm:p-4 text-left hover:bg-[var(--acct-bg-subtle)] transition-colors cursor-pointer min-w-0"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Data POS
            </div>
            <div className="mt-1 acct-num text-[16px] sm:text-[18px] font-bold acct-ink truncate">
              {usageDatesDesc.length} hari
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              {recipeMenuCount} menu resep
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('input')}
            className="p-3.5 sm:p-4 text-left hover:bg-[var(--acct-bg-subtle)] transition-colors cursor-pointer min-w-0"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Target PO
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[17px] font-bold acct-cobalt truncate">
              {formatCompactDayDateId(settings.targetDate)}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              Jeda {midDates.length} hari
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('hasil')}
            className="p-3.5 sm:p-4 text-left hover:bg-[var(--acct-bg-subtle)] transition-colors cursor-pointer min-w-0"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Total PO
            </div>
            <div className="mt-1 acct-num text-[16px] sm:text-[18px] font-bold acct-pos truncate">
              {calcResult ? `${formatKg1(calcResult.totalPoKg)} kg` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              {calcResult ? `${calcResult.orderedItemCount} bahan dipesan` : 'Belum dihitung'}
            </div>
          </button>
        </div>
      </section>

      {/* 3-Tab Segmented Switcher (Zero Horizontal Scroll) */}
      <div className="acct-seg grid grid-cols-3 w-full">
        <button
          type="button"
          onClick={() => setActiveSubTab('input')}
          className={`acct-seg-btn justify-center ${
            activeSubTab === 'input' ? 'is-active' : ''
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Input Stok</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('hasil')}
          className={`acct-seg-btn justify-center ${
            activeSubTab === 'hasil' ? 'is-active' : ''
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>Saran PO{calcResult ? ` (${calcResult.orderedItemCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('riwayat')}
          className={`acct-seg-btn justify-center ${
            activeSubTab === 'riwayat' ? 'is-active' : ''
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Riwayat</span>
        </button>
      </div>

      {/* ================= TAB 1: INPUT STOK & TARGET PO ================= */}
      {activeSubTab === 'input' && (
        <div className="space-y-4">
          {!hasData && (
            <div className="acct-note-info rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-bold acct-ink">
                  Belum ada file penjualan POS
                </div>
                <p className="text-[12px] acct-sec mt-0.5">
                  Upload <strong>Sales Menu Recapitulation</strong> & <strong>Sales Menu Material Usage</strong> agar saran PO bisa dihitung otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadPopupOpen(true)}
                className="acct-btn-primary px-3.5 py-2 text-[12.5px] font-semibold cursor-pointer shrink-0"
              >
                Upload File POS
              </button>
            </div>
          )}

          {/* Date Config Card */}
          <section className="acct-sheet p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="acct-h2 text-[14.5px] acct-ink">Jadwal PO & Sisa Stok</h2>
                <p className="text-[11.5px] acct-muted">
                  Tentukan tanggal sisa stok di gudang dan tanggal barang PO dipakai.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPoDatePreset(1)}
                  className="acct-btn-outline px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer"
                >
                  PO Besok
                </button>
                <button
                  type="button"
                  onClick={() => applyPoDatePreset(2)}
                  className="acct-btn-outline px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer"
                >
                  PO Lusa
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-semibold acct-sec mb-1">
                  Tanggal Sisa Stok (Closing)
                </label>
                <input
                  type="date"
                  value={settings.stockDate}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, stockDate: e.target.value }))
                  }
                  className="acct-input w-full px-3 py-2 text-[13px] acct-num font-semibold min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold acct-sec mb-1">
                  Tanggal Target PO (Barang Dipakai)
                </label>
                <input
                  type="date"
                  value={settings.targetDate}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, targetDate: e.target.value }))
                  }
                  className="acct-input w-full px-3 py-2 text-[13px] acct-num font-semibold min-h-[40px]"
                />
              </div>
            </div>
          </section>

          {/* Compact Vertical Stock & Incoming Form (Zero Horizontal Scroll!) */}
          <section className="acct-sheet overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--acct-hairline)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="acct-h2 text-[14.5px] acct-ink">
                  Stok Sisa & Kiriman Masuk ({itemDefs.length} Bahan)
                </h2>
                <p className="text-[11.5px] acct-muted">
                  Tulis dalam <strong>gram</strong> (misal 2500) atau pakai satuan <strong>kg / pack</strong> (misal 2,5kg atau 3 pack).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsPopupOpen(true)}
                className="text-[12px] font-bold acct-cobalt hover:underline cursor-pointer"
              >
                Susut Es: Tube +{settings.esTubeShrinkagePct}% · Serut +{settings.esSerutShrinkagePct}%
              </button>
            </div>

            <div className="acct-divide">
              {itemDefs.map((def) => {
                const stockVal = settings.stockInputs[def.name] ?? '';
                const parsedStockKg = parseWeightKg(stockVal, 'g', def.packSizeKg);
                const isIce = Boolean(def.packSizeKg);

                return (
                  <div key={def.name} className="p-3.5 sm:px-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-1.5">
                        {isIce && <Snowflake className="w-3.5 h-3.5 acct-cobalt shrink-0" />}
                        <span className="text-[13.5px] font-bold acct-ink truncate">
                          {def.name}
                        </span>
                        {def.isDerivedFromSambal && (
                          <span className="text-[10.5px] font-semibold acct-muted shrink-0">
                            · Sambal Matah
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] acct-num acct-muted shrink-0">
                        {parsedStockKg > 0 ? `= ${formatKgSmart(parsedStockKg)} kg` : def.packSizeKg ? `1 pack = ${def.packSizeKg} kg` : 'gram / kg'}
                      </span>
                    </div>

                    <div
                      className={`grid gap-2 ${
                        usePerDateIncoming && midDates.length > 1
                          ? 'grid-cols-1 sm:grid-cols-3'
                          : 'grid-cols-2'
                      }`}
                    >
                      <div>
                        <label className="block text-[10.5px] font-semibold acct-muted mb-1 truncate">
                          Sisa {formatCompactDayDateId(settings.stockDate)}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={stockVal}
                          onChange={(e) => updateStockInput(def.name, e.target.value)}
                          placeholder={isIce ? '0 pack / kg' : '0 g'}
                          className="acct-input w-full px-2.5 py-2 text-[13px] acct-num font-semibold min-h-[38px]"
                        />
                      </div>

                      {usePerDateIncoming ? (
                        midDates.map((md) => (
                          <div key={md}>
                            <label className="block text-[10.5px] font-semibold acct-muted mb-1 truncate">
                              Kiriman {formatCompactDayDateId(md)} (kg)
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={getIncomingInputForMidDate(settings, md, def.name, midDates)}
                              onChange={(e) =>
                                updateIncomingByDateInput(md, def.name, e.target.value)
                              }
                              placeholder={isIce ? '0 kg / pack' : '0 kg'}
                              className="acct-input w-full px-2.5 py-2 text-[13px] acct-num font-semibold min-h-[38px]"
                            />
                          </div>
                        ))
                      ) : (
                        <div>
                          <label className="block text-[10.5px] font-semibold acct-muted mb-1 truncate">
                            Kiriman Masuk (kg)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={settings.incomingInputs[def.name] ?? ''}
                            onChange={(e) => updateIncomingInput(def.name, e.target.value)}
                            placeholder={isIce ? '0 kg / pack' : '0 kg'}
                            className="acct-input w-full px-2.5 py-2 text-[13px] acct-num font-semibold min-h-[38px]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-[var(--acct-hairline)] bg-[var(--acct-bg-subtle)]">
              <button
                type="button"
                onClick={handleCalculate}
                className="acct-btn-primary w-full py-3 text-[13.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                <span>Hitung Saran PO Sekarang</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 2: HASIL SARAN PO ================= */}
      {activeSubTab === 'hasil' && (
        <div className="space-y-4">
          {!calcResult ? (
            <section className="acct-sheet p-8 text-center space-y-3">
              <ShoppingCart className="w-7 h-7 mx-auto acct-muted" />
              <h2 className="acct-h2 text-[16px] acct-ink">Belum Ada Hasil Perhitungan PO</h2>
              <p className="text-[12.5px] acct-muted max-w-md mx-auto">
                Isi sisa stok & kiriman masuk pada tab <strong>Input Stok</strong>, lalu tekan <strong>Hitung PO</strong> untuk melihat saran belanja otomatis.
              </p>
              <button
                type="button"
                onClick={handleCalculate}
                className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                <span>Hitung PO Sekarang</span>
              </button>
            </section>
          ) : (
            <section className="acct-sheet overflow-hidden">
              <div className="p-4 border-b border-[var(--acct-hairline)] flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider acct-cobalt">
                    Saran Belanja · {calcResult.targetDayName}
                  </div>
                  <h2 className="acct-h2 text-[15.5px] acct-ink">
                    PO untuk {formatShortDayDateId(calcResult.targetDate)}
                  </h2>
                  <p className="text-[11.5px] acct-muted mt-0.5">
                    Total <strong>{formatKg1(calcResult.totalPoKg)} kg</strong> ({calcResult.orderedItemCount} bahan dipesan) · ketuk bahan untuk rincian rumus
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleCalculate}
                    className="acct-btn-outline inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold cursor-pointer"
                    title="Hitung ulang"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Hitung Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPo()}
                    className="acct-btn-primary flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Tersalin WA' : 'Salin Format WA'}</span>
                  </button>
                </div>
              </div>

              {/* MOBILE VIEW (< md): Compact Tap List, ZERO Horizontal Scroll */}
              <div className="md:hidden acct-divide">
                {calcResult.items.map((item) => {
                  const hasOrder = item.poKg > 0;
                  const packStr = formatPackEquiv(item.poKg, item.packSizeKg);
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setSelectedResultItem(item)}
                      className="acct-tap-row"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {item.packSizeKg && (
                            <Snowflake className="w-3.5 h-3.5 acct-cobalt shrink-0" />
                          )}
                          <span className="text-[13.5px] font-bold acct-ink truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="text-[11.5px] acct-muted acct-num truncate mt-0.5">
                          Sisa {formatKgSmart(item.initialRemainingKg)} kg · Butuh {formatKgSmart(item.targetNeedKg)} kg
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-[14px] acct-num font-bold ${
                            hasOrder ? 'acct-cobalt' : 'acct-pos'
                          }`}
                        >
                          {hasOrder ? `${formatKg1(item.poKg)} kg` : 'Cukup'}
                        </div>
                        <div className="text-[10.5px] acct-muted">
                          {packStr || (hasOrder ? 'Perlu PO' : item.enoughUntil)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                    </button>
                  );
                })}
              </div>

              {/* DESKTOP VIEW (>= md): Crisp Executive Procurement Table */}
              <div className="hidden md:block">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--acct-hairline)]">
                      <th className="acct-th px-4 py-2.5 text-left">Nama Bahan</th>
                      <th className="acct-th px-3 py-2.5 text-right">Sisa + Kiriman</th>
                      <th className="acct-th px-3 py-2.5 text-right">Terpakai Jeda</th>
                      <th className="acct-th px-3 py-2.5 text-right">Kebutuhan Target</th>
                      <th className="acct-th px-4 py-2.5 text-right">Saran PO</th>
                      <th className="acct-th w-8 pr-3 py-2.5" aria-label="Detail" />
                    </tr>
                  </thead>
                  <tbody className="acct-divide text-[13px]">
                    {calcResult.items.map((item) => {
                      const hasOrder = item.poKg > 0;
                      const packStr = formatPackEquiv(item.poKg, item.packSizeKg);
                      return (
                        <tr
                          key={item.name}
                          onClick={() => setSelectedResultItem(item)}
                          className="acct-row-hover cursor-pointer"
                        >
                          <td className="px-4 py-3">
                            <div className="font-bold acct-ink flex items-center gap-1.5">
                              {item.packSizeKg && (
                                <Snowflake className="w-3.5 h-3.5 acct-cobalt shrink-0" />
                              )}
                              <span>{item.name}</span>
                            </div>
                            <div className="text-[11px] acct-muted truncate max-w-[240px]">
                              {item.reason}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right acct-num acct-sec whitespace-nowrap">
                            {formatKgSmart(item.totalAvailableTodayKg)} kg
                          </td>
                          <td className="px-3 py-3 text-right acct-num acct-muted whitespace-nowrap">
                            {formatKgSmart(item.usedBetweenKg)} kg
                          </td>
                          <td className="px-3 py-3 text-right acct-num acct-ink font-semibold whitespace-nowrap">
                            {formatKgSmart(item.targetNeedKg)} kg
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div
                              className={`acct-num font-extrabold text-[13.5px] ${
                                hasOrder ? 'acct-cobalt' : 'acct-pos'
                              }`}
                            >
                              {hasOrder ? `${formatKg1(item.poKg)} kg` : 'Cukup (0 kg)'}
                            </div>
                            {packStr && (
                              <div className="text-[11px] acct-muted">{packStr}</div>
                            )}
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
            </section>
          )}
        </div>
      )}

      {/* ================= TAB 3: RIWAYAT PEMAKAIAN HARIAN ================= */}
      {activeSubTab === 'riwayat' && (
        <div className="space-y-4">
          {!hasData ? (
            <section className="acct-sheet p-8 text-center space-y-3">
              <FileSpreadsheet className="w-7 h-7 mx-auto acct-muted" />
              <h2 className="acct-h2 text-[16px] acct-ink">Belum Ada Riwayat Pemakaian</h2>
              <p className="text-[12.5px] acct-muted">
                Upload laporan penjualan POS untuk melihat riwayat pemakaian bahan harian.
              </p>
              <button
                type="button"
                onClick={() => setUploadPopupOpen(true)}
                className="acct-btn-primary px-4 py-2 text-[12.5px] font-semibold cursor-pointer"
              >
                Upload File POS
              </button>
            </section>
          ) : (
            <section className="acct-sheet overflow-hidden">
              <div className="p-3.5 sm:p-4 border-b border-[var(--acct-hairline)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="acct-h2 text-[14.5px] acct-ink">
                      Riwayat Pemakaian Bahan PO
                    </h2>
                    <p className="text-[11.5px] acct-muted">
                      Ketuk tanggal mana pun untuk rincian lengkap {itemDefs.length} bahan (termasuk Sambal Matah & Es)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAvgPopupOpen(true)}
                      className="acct-btn-outline px-3 py-1.5 text-[12px] font-semibold acct-cobalt cursor-pointer"
                    >
                      Lihat Rata-rata
                    </button>
                    <div className="acct-seg inline-grid grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setHistoryLimit(14)}
                        className={`acct-seg-btn ${historyLimit === 14 ? 'is-active' : ''}`}
                      >
                        14 Hari
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryLimit(9999)}
                        className={`acct-seg-btn ${historyLimit > 14 ? 'is-active' : ''}`}
                      >
                        Semua ({filteredHistoryDates.length})
                      </button>
                    </div>
                  </div>
                </div>

                {/* Weekday Filter — 4x2 grid on mobile, inline on desktop, ZERO horizontal scroll */}
                <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryDayFilter('all')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[12px] font-semibold border cursor-pointer transition-colors ${
                      historyDayFilter === 'all'
                        ? 'acct-btn-primary border-transparent'
                        : 'acct-btn-outline'
                    }`}
                  >
                    Semua
                  </button>
                  {[1, 2, 3, 4, 5, 6, 0].map((dowIdx) => (
                    <button
                      key={dowIdx}
                      type="button"
                      onClick={() => setHistoryDayFilter(dowIdx)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[12px] font-semibold border cursor-pointer transition-colors ${
                        historyDayFilter === dowIdx
                          ? 'acct-btn-primary border-transparent'
                          : 'acct-btn-outline'
                      }`}
                    >
                      {WEEKDAY_SHORT[dowIdx]}
                    </button>
                  ))}
                </div>
              </div>

              {displayedHistoryDates.length === 0 ? (
                <div className="py-10 px-4 text-center text-[13px] acct-muted">
                  Tidak ada data untuk hari yang dipilih.
                </div>
              ) : (
                <div className="acct-divide">
                  {displayedHistoryDates.map((d) => {
                    const rowUsage = analytics.usageByDate[d] ?? {};
                    const isOutlier = analytics.outliers.has(d);
                    const sales = store.daily[d];
                    const totalKgDay = itemDefs.reduce((acc, def) => {
                      const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
                      const mult = 1 + (def.shrinkagePct ?? 0) / 100;
                      return acc + posKg * mult;
                    }, 0);

                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedHistoryDate(d)}
                        className="acct-tap-row"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-bold acct-ink">
                              {formatShortDayDateId(d)}
                            </span>
                            {isOutlier && (
                              <span className="text-[10.5px] font-bold acct-warn">
                                · Hari Ramai
                              </span>
                            )}
                          </div>
                          <div className="text-[11.5px] acct-muted acct-num truncate mt-0.5">
                            {sales && sales > 0
                              ? `Sales Rp ${Math.round(sales).toLocaleString('id-ID')}`
                              : d}{' '}
                            · {itemDefs.length} bahan PO
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[13px] acct-num font-bold acct-ink">
                            {formatKg1(totalKgDay)} kg
                          </div>
                          <div className="text-[10.5px] acct-cobalt font-semibold">
                            Rincian
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ================= POPUP 1: DETAIL PERHITUNGAN ITEM PO ================= */}
      <AcctPopup
        open={Boolean(selectedResultItem)}
        onClose={() => setSelectedResultItem(null)}
        eyebrow={
          selectedResultItem?.packSizeKg
            ? `Bahan Es · Susut +${selectedResultItem.shrinkagePct}%`
            : selectedResultItem?.isDerivedFromSambal
            ? 'Turunan Resep Sambal Matah'
            : 'Rincian Kalkulasi PO'
        }
        title={selectedResultItem?.name ?? ''}
        subtitle={
          calcResult
            ? `Target ${formatShortDayDateId(calcResult.targetDate)}`
            : undefined
        }
        size="lg"
      >
        {selectedResultItem && (
          <div className="space-y-4">
            <div
              className={`rounded-xl p-4 ${
                selectedResultItem.poKg > 0 ? 'acct-note-info' : 'acct-note-pos'
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                Rekomendasi Order (PO)
              </div>
              <div
                className={`mt-1 acct-num text-[24px] font-extrabold ${
                  selectedResultItem.poKg > 0 ? 'acct-cobalt' : 'acct-pos'
                }`}
              >
                {selectedResultItem.poKg > 0
                  ? `${formatKg1(selectedResultItem.poKg)} kg`
                  : 'Cukup (Tidak Perlu PO)'}
              </div>
              {selectedResultItem.poKg > 0 &&
                formatPackEquiv(selectedResultItem.poKg, selectedResultItem.packSizeKg) && (
                  <div className="text-[12.5px] acct-num font-bold acct-ink mt-0.5">
                    Setara{' '}
                    {formatPackEquiv(
                      selectedResultItem.poKg,
                      selectedResultItem.packSizeKg
                    )}{' '}
                    ({selectedResultItem.packSizeKg} kg/pack)
                  </div>
                )}
              <p className="mt-1 text-[12px] acct-sec leading-relaxed">
                {selectedResultItem.reason}
              </p>
            </div>

            <AcctPopupStatGrid
              items={[
                {
                  label: 'Sisa + Kiriman',
                  value: `${formatKgSmart(selectedResultItem.totalAvailableTodayKg)} kg`,
                },
                {
                  label: 'Terpakai Jeda',
                  value: `${formatKgSmart(selectedResultItem.usedBetweenKg)} kg`,
                },
                {
                  label: 'Sisa Awal Target',
                  value: `${formatKgSmart(selectedResultItem.initialRemainingKg)} kg`,
                },
                {
                  label: 'Kebutuhan Target',
                  value: `${formatKgSmart(selectedResultItem.targetNeedKg)} kg`,
                  tone: 'cobalt',
                },
              ]}
            />

            <AcctPopupSection title="Ringkasan Akuntansi Stok">
              <div className="acct-sheet-soft px-3.5 py-1">
                <AcctPopupKeyValue
                  label="Sisa Stok Input"
                  value={`${formatKgSmart(selectedResultItem.stockKg)} kg`}
                  mono
                />
                <AcctPopupKeyValue
                  label="Kiriman Masuk"
                  value={`${formatKgSmart(selectedResultItem.incomingKg)} kg`}
                  mono
                />
                <AcctPopupKeyValue
                  label="Rata-rata 7 Hari"
                  value={`${formatKgSmart(selectedResultItem.avg7UsageKg)} kg/hr`}
                  mono
                />
                <AcctPopupKeyValue
                  label="Estimasi Cukup Sampai"
                  value={selectedResultItem.enoughUntil}
                />
                {selectedResultItem.shrinkagePct > 0 && (
                  <AcctPopupKeyValue
                    label="Faktor Susut / Mencair"
                    value={`+${selectedResultItem.shrinkagePct}% (POS ${formatKgSmart(
                      selectedResultItem.posRawForecastTargetKg
                    )} kg → ${formatKgSmart(selectedResultItem.rawForecastTargetKg)} kg)`}
                    mono
                    tone="cobalt"
                  />
                )}
              </div>
            </AcctPopupSection>

            {selectedResultItem.samples.length > 0 && (
              <AcctPopupSection
                title={`Referensi Hari Sama (${selectedResultItem.samples.length} sampel)`}
              >
                <div className="acct-sheet overflow-hidden acct-divide">
                  {selectedResultItem.samples.map((sp) => (
                    <div
                      key={sp.date}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <div>
                        <span className="font-bold acct-ink">
                          {formatShortDayDateId(sp.date)}
                        </span>
                        {sp.isLatest && (
                          <span className="ml-1.5 text-[10.5px] font-bold acct-cobalt">
                            · Terbaru (bobot {sp.weight}×)
                          </span>
                        )}
                      </div>
                      <div className="acct-num font-bold acct-ink">
                        {formatKgSmart(sp.usageKg)} kg
                      </div>
                    </div>
                  ))}
                </div>
              </AcctPopupSection>
            )}
          </div>
        )}
      </AcctPopup>

      {/* ================= POPUP 2: RINCIAN PEMAKAIAN PER TANGGAL ================= */}
      <AcctPopup
        open={Boolean(selectedHistoryDate)}
        onClose={() => setSelectedHistoryDate(null)}
        eyebrow="Riwayat Pemakaian Harian"
        title={selectedHistoryDate ? formatShortDayDateId(selectedHistoryDate) : ''}
        subtitle={
          selectedHistoryDate && store.daily[selectedHistoryDate]
            ? `Net Sales: Rp ${Math.round(store.daily[selectedHistoryDate]).toLocaleString('id-ID')}`
            : selectedHistoryDate ?? undefined
        }
        size="lg"
      >
        {selectedHistoryDate && (() => {
          const rowUsage = analytics.usageByDate[selectedHistoryDate] ?? {};
          return (
            <div className="acct-sheet overflow-hidden acct-divide">
              {itemDefs.map((def) => {
                const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
                const shrinkPct = def.shrinkagePct ?? 0;
                const actualKg = posKg * (1 + shrinkPct / 100);
                const packStr = formatPackEquiv(actualKg, def.packSizeKg);
                return (
                  <div
                    key={def.name}
                    className="px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold acct-ink flex items-center gap-1.5">
                        {def.packSizeKg && (
                          <Snowflake className="w-3.5 h-3.5 acct-cobalt shrink-0" />
                        )}
                        <span className="truncate">{def.name}</span>
                      </div>
                      {shrinkPct > 0 && (
                        <div className="text-[11px] acct-muted acct-num">
                          POS {formatKgSmart(posKg)} kg + susut {shrinkPct}%
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] acct-num font-bold acct-ink">
                        {formatKgSmart(actualKg)} kg
                      </div>
                      {packStr && (
                        <div className="text-[10.5px] acct-cobalt font-semibold">
                          {packStr}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </AcctPopup>

      {/* ================= POPUP 3: RATA-RATA PEMAKAIAN ================= */}
      <AcctPopup
        open={avgPopupOpen}
        onClose={() => setAvgPopupOpen(false)}
        eyebrow="Ringkasan Rata-rata"
        title={`Rata-rata per Hari (${displayedHistoryDates.length} hari)`}
        subtitle={
          historyDayFilter === 'all'
            ? 'Semua hari dalam filter aktif'
            : `Khusus hari ${DAYS_ID[historyDayFilter]}`
        }
        size="md"
      >
        <div className="space-y-3">
          {historySummary.avgSales > 0 && (
            <div className="acct-note-info rounded-xl p-3 flex items-center justify-between">
              <span className="text-[12px] font-semibold acct-sec">Rata-rata Net Sales</span>
              <span className="text-[14px] acct-num font-bold acct-cobalt">
                Rp {Math.round(historySummary.avgSales).toLocaleString('id-ID')}
              </span>
            </div>
          )}
          <div className="acct-sheet overflow-hidden acct-divide">
            {itemDefs.map((def) => {
              const avgKg = historySummary.avgByItem[def.name] || 0;
              const packStr = formatPackEquiv(avgKg, def.packSizeKg);
              return (
                <div
                  key={def.name}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]"
                >
                  <span className="font-semibold acct-ink truncate">{def.name}</span>
                  <div className="text-right shrink-0">
                    <span className="acct-num font-bold acct-ink">
                      {formatKgSmart(avgKg)} kg/hr
                    </span>
                    {packStr && (
                      <span className="ml-1.5 text-[11px] acct-cobalt">({packStr})</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </AcctPopup>

      {/* ================= POPUP 4: UPLOAD & STATUS DATA POS ================= */}
      <AcctPopup
        open={uploadPopupOpen}
        onClose={() => {
          setUploadPopupOpen(false);
          setConfirmResetOpen(false);
        }}
        eyebrow="Sumber Data PO"
        title="Upload Laporan POS (.xlsx / .csv)"
        subtitle="Pilih satu atau banyak file sekaligus (Recapitulation, Daily Sales, Material Usage)."
        size="lg"
      >
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files) void handleFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border-2 border-dashed p-5 text-center space-y-2.5 transition-colors ${
              isDragging
                ? 'border-[var(--acct-cobalt)] bg-[var(--acct-cobalt-soft)]'
                : 'border-[var(--acct-border-strong)] bg-[var(--acct-bg-subtle)]'
            }`}
          >
            <Upload className="w-6 h-6 mx-auto acct-cobalt" />
            <div className="text-[13.5px] font-bold acct-ink">
              Tarik file Excel/CSV ke sini atau pilih dari perangkat
            </div>
            <p className="text-[12px] acct-muted">
              Mendukung upload harian (1–30 file sekaligus) maupun rekap bulanan.
            </p>
            <button
              type="button"
              disabled={isParsingBatch}
              onClick={() => fileInputRef.current?.click()}
              className="acct-btn-primary px-4 py-2 text-[12.5px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {isParsingBatch ? 'Membaca file...' : 'Pilih File POS'}
            </button>
          </div>

          {uploadStatuses.length > 0 && (
            <AcctPopupSection title="Status Upload Terakhir">
              <div className="acct-sheet overflow-hidden acct-divide">
                {uploadStatuses.map((st) => (
                  <div key={st.id} className="px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-bold acct-ink truncate">{st.fileName}</span>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          st.state === 'done'
                            ? 'acct-pos'
                            : st.state === 'error'
                            ? 'acct-neg'
                            : 'acct-cobalt'
                        }`}
                      >
                        {st.state === 'done'
                          ? 'Selesai'
                          : st.state === 'error'
                          ? 'Gagal'
                          : `${st.pct}%`}
                      </span>
                    </div>
                    <p className="text-[11.5px] acct-muted">{st.message}</p>
                  </div>
                ))}
              </div>
            </AcctPopupSection>
          )}

          <AcctPopupSection title="Data Tersimpan Saat Ini">
            <div className="acct-sheet-soft px-3.5 py-1">
              <AcctPopupKeyValue
                label="Sales Menu Recapitulation"
                value={`${recapDates.length} hari`}
                mono
              />
              <AcctPopupKeyValue
                label="Daily Sales Summary"
                value={`${dailyDates.length} hari`}
                mono
              />
              <AcctPopupKeyValue
                label="Menu Material Usage (Resep)"
                value={`${recipeMenuCount} menu`}
                mono
              />
              <AcctPopupKeyValue
                label="Status Mingguan"
                value={
                  weeklyStatus.isComplete7Days
                    ? 'Lengkap 7 hari'
                    : weeklyStatus.hasData
                    ? `${weeklyStatus.dayCount} hari tersimpan`
                    : 'Belum ada'
                }
              />
            </div>
          </AcctPopupSection>

          {(recapDates.length > 0 || dailyDates.length > 0 || recipeMenuCount > 0) && (
            <div className="pt-2 border-t border-[var(--acct-hairline)] flex items-center justify-between gap-2">
              {!confirmResetOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold acct-neg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan Semua Data POS</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 w-full justify-between">
                  <span className="text-[12px] font-semibold acct-neg">
                    Yakin hapus seluruh data POS?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className="acct-btn-outline px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAllData}
                      className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-[12px] font-semibold cursor-pointer"
                    >
                      Ya, Hapus
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </AcctPopup>

      {/* ================= POPUP 5: PENGATURAN RESEP SAMBAL & SUSUT ES ================= */}
      <AcctPopup
        open={settingsPopupOpen}
        onClose={() => setSettingsPopupOpen(false)}
        eyebrow="Kalibrasi PO"
        title="Parameter PO, Sambal Matah & Es"
        subtitle="Semua angka bisa dihapus atau dikosongkan lalu ketik angka baru. Tersimpan otomatis."
        size="lg"
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleResetDefaultSettings}
              className="acct-btn-outline px-3.5 py-2 text-[12px] font-semibold cursor-pointer"
            >
              Reset Standar
            </button>
            <button
              type="button"
              onClick={() => setSettingsPopupOpen(false)}
              className="acct-btn-primary px-4 py-2 text-[12.5px] font-semibold cursor-pointer"
            >
              Selesai
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Es Tube & Es Serut Shrinkage Section */}
          <AcctPopupSection title="Faktor Susut / Mencair Es (Box Lapangan)">
            <div className="acct-sheet-soft p-3.5 space-y-3">
              <p className="text-[12px] acct-sec leading-relaxed">
                Karena es di dalam box mencair sepanjang operasional, tambahkan persentase susut agar perhitungan pemakaian & saran PO sesuai fakta lapangan.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold acct-sec mb-1">
                    Susut Es Tube (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramDrafts.esTubeShrinkagePct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((d) => ({ ...d, esTubeShrinkagePct: raw }));
                      const parsed = parseDraftNumber(raw);
                      if (parsed !== null) {
                        const clamped = Math.max(0, Math.min(200, parsed));
                        setSettings((prev) => ({ ...prev, esTubeShrinkagePct: clamped }));
                      }
                    }}
                    placeholder="30"
                    className="acct-input w-full px-3 py-2 text-[13px] acct-num font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold acct-sec mb-1">
                    Susut Es Serut (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramDrafts.esSerutShrinkagePct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((d) => ({ ...d, esSerutShrinkagePct: raw }));
                      const parsed = parseDraftNumber(raw);
                      if (parsed !== null) {
                        const clamped = Math.max(0, Math.min(200, parsed));
                        setSettings((prev) => ({ ...prev, esSerutShrinkagePct: clamped }));
                      }
                    }}
                    placeholder="40"
                    className="acct-input w-full px-3 py-2 text-[13px] acct-num font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-[12.5px] font-medium acct-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.roundIceToPack}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      roundIceToPack: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span>Bulatkan PO Es ke kelipatan pack (10 kg / pack)</span>
              </label>

              {hasIceSoEstimate && (
                <div className="acct-note-info rounded-lg p-3 space-y-2">
                  <div className="text-[11.5px] font-bold acct-cobalt flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Estimasi Susut Aktual dari Data Stock Opname</span>
                  </div>
                  <div className="text-[11.5px] acct-sec acct-num">
                    {estTube.overlapDays > 0 && (
                      <div>
                        Es Tube ({estTube.overlapDays} hr): saran susut{' '}
                        <strong>+{estTube.recommendedPct}%</strong>
                      </div>
                    )}
                    {estSerut.overlapDays > 0 && (
                      <div>
                        Es Serut ({estSerut.overlapDays} hr): saran susut{' '}
                        <strong>+{estSerut.recommendedPct}%</strong>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyIceShrinkageFromSo}
                    className="acct-btn-primary px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer"
                  >
                    Terapkan Susut Aktual SO
                  </button>
                </div>
              )}
            </div>
          </AcctPopupSection>

          {/* Resep Sambal Matah Section */}
          <AcctPopupSection title="Resep Sambal Matah">
            <div className="acct-sheet-soft p-3.5 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold acct-sec mb-1">
                  Hasil 1 Resep Sambal (kg)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={paramDrafts.sambalYieldKg}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setParamDrafts((d) => ({ ...d, sambalYieldKg: raw }));
                    const parsed = parseDraftNumber(raw);
                    if (parsed !== null && parsed > 0) {
                      setSettings((prev) => ({ ...prev, sambalYieldKg: parsed }));
                    }
                  }}
                  placeholder="Contoh: 1.5"
                  className="acct-input w-full px-3 py-2 text-[13px] acct-num font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold acct-sec mb-1">
                  Sereh / Resep (gram)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={paramDrafts.gramPerSereh}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setParamDrafts((d) => ({ ...d, gramPerSereh: raw }));
                    const parsed = parseDraftNumber(raw);
                    if (parsed !== null && parsed >= 0) {
                      setSettings((prev) => ({ ...prev, gramPerSereh: parsed }));
                    }
                  }}
                  className="acct-input w-full px-3 py-2 text-[13px] acct-num font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold acct-sec mb-1">
                  Jeruk Limau / Resep (gram)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={paramDrafts.gramPerLimau}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setParamDrafts((d) => ({ ...d, gramPerLimau: raw }));
                    const parsed = parseDraftNumber(raw);
                    if (parsed !== null && parsed >= 0) {
                      setSettings((prev) => ({ ...prev, gramPerLimau: parsed }));
                    }
                  }}
                  className="acct-input w-full px-3 py-2 text-[13px] acct-num font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold acct-sec mb-1">
                  Daun Jeruk / Resep (gram)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={paramDrafts.gramPerDaunJeruk}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setParamDrafts((d) => ({ ...d, gramPerDaunJeruk: raw }));
                    const parsed = parseDraftNumber(raw);
                    if (parsed !== null && parsed >= 0) {
                      setSettings((prev) => ({ ...prev, gramPerDaunJeruk: parsed }));
                    }
                  }}
                  className="acct-input w-full px-3 py-2 text-[13px] acct-num font-bold"
                />
              </div>
            </div>
          </AcctPopupSection>

          {/* Forecast Parameters */}
          <AcctPopupSection title="Cadangan & Proyeksi Ramai">
            <div className="acct-sheet-soft p-3.5 space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold acct-sec mb-1">
                    Buffer (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramDrafts.bufferPct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((d) => ({ ...d, bufferPct: raw }));
                      const parsed = parseDraftNumber(raw);
                      if (parsed !== null) {
                        setSettings((prev) => ({ ...prev, bufferPct: parsed }));
                      }
                    }}
                    className="acct-input w-full px-2.5 py-2 text-[13px] acct-num font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold acct-sec mb-1">
                    Adj Manual (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramDrafts.manualAdjPct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((d) => ({ ...d, manualAdjPct: raw }));
                      const parsed = parseDraftNumber(raw);
                      if (parsed !== null) {
                        setSettings((prev) => ({ ...prev, manualAdjPct: parsed }));
                      }
                    }}
                    className="acct-input w-full px-2.5 py-2 text-[13px] acct-num font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold acct-sec mb-1">
                    Bobot Mgg Baru
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramDrafts.latestWeekWeight}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setParamDrafts((d) => ({ ...d, latestWeekWeight: raw }));
                      const parsed = parseDraftNumber(raw);
                      if (parsed !== null) {
                        setSettings((prev) => ({
                          ...prev,
                          latestWeekWeight: clampLatestWeekWeight(parsed),
                        }));
                      }
                    }}
                    className="acct-input w-full px-2.5 py-2 text-[13px] acct-num font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-[12.5px] font-medium acct-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableTrend}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, enableTrend: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span>Aktifkan penyesuaian tren penjualan mingguan otomatis</span>
              </label>
            </div>
          </AcctPopupSection>
        </div>
      </AcctPopup>

      {/* ================= POPUP 6: SALIN MANUAL WA ================= */}
      <AcctPopup
        open={Boolean(copyFallbackText)}
        onClose={() => setCopyFallbackText(null)}
        eyebrow="Salin Format WA"
        title="Daftar Order PO Bahan"
        size="md"
        footer={
          <button
            type="button"
            onClick={() => setCopyFallbackText(null)}
            className="acct-btn-primary w-full py-2.5 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Selesai</span>
          </button>
        }
      >
        {copyFallbackText && (
          <textarea
            readOnly
            rows={10}
            value={copyFallbackText}
            onFocus={(e) => e.currentTarget.select()}
            className="acct-input w-full p-3 text-[12px] acct-num"
          />
        )}
      </AcctPopup>
    </div>
  );
}
