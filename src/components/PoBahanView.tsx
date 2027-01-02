import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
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
  type PoSettings,
  type PoStoreData,
} from '../lib/poEngine';
import {
  InlineExpandBox,
  LimeVerticalBarChart,
  ProgressRingMetric,
  type LimeBarDatum,
} from './MindflowVisuals';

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
  const [showWaPreview, setShowWaPreview] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);

  // Inline Expandable Panels (ZERO POPUPS!)
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [avgPanelOpen, setAvgPanelOpen] = useState(true);
  const [expandedResultSamples, setExpandedResultSamples] = useState<Record<string, boolean>>({});
  const [expandedHistoryDates, setExpandedHistoryDates] = useState<Record<string, boolean>>({});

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
      setUploadPanelOpen(true);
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

  const waCopyText = useMemo(
    () => (calcResult ? buildCopyPoText(calcResult) : ''),
    [calcResult]
  );

  const handleCopyPo = async () => {
    if (!waCopyText) return;
    try {
      await navigator.clipboard.writeText(waCopyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowWaPreview(true);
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

  const filledStockCount = useMemo(
    () =>
      itemDefs.filter(
        (def) => parseWeightKg(settings.stockInputs[def.name] ?? '', 'g', def.packSizeKg) > 0
      ).length,
    [itemDefs, settings.stockInputs]
  );

  const poChartData = useMemo<LimeBarDatum[]>(() => {
    if (!calcResult) return [];
    const ordered = calcResult.items.filter((i) => i.poKg > 0);
    return ordered.slice(0, 8).map((i) => ({
      key: i.name,
      label: i.name.split(' ')[0].slice(0, 6),
      value: i.poKg,
      displayValue: `${formatKg1(i.poKg)} kg`,
      tone: 'lime',
    }));
  }, [calcResult]);

  const historyBarData = useMemo<LimeBarDatum[]>(() => {
    const recent = [...displayedHistoryDates].slice(0, 10).reverse();
    return recent.map((d) => {
      const rowUsage = analytics.usageByDate[d] ?? {};
      const totalKgDay = itemDefs.reduce((acc, def) => {
        const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
        const mult = 1 + (def.shrinkagePct ?? 0) / 100;
        return acc + posKg * mult;
      }, 0);
      return {
        key: d,
        label: d.slice(8, 10),
        value: totalKgDay,
        displayValue: `${formatKg1(totalKgDay)} kg`,
        tone: analytics.outliers.has(d) ? 'warn' : 'lime',
        active: Boolean(expandedHistoryDates[d]),
      };
    });
  }, [displayedHistoryDates, analytics.usageByDate, analytics.outliers, itemDefs, expandedHistoryDates]);

  const orderedPct =
    calcResult && calcResult.items.length > 0
      ? Math.round((calcResult.orderedItemCount / calcResult.items.length) * 100)
      : 0;
  const filledPct =
    itemDefs.length > 0 ? Math.round((filledStockCount / itemDefs.length) * 100) : 0;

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

      {/* MindFlow Hero Card + 3 Circular Progress Rings */}
      <section className="mf-hero-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider acct-lime">
              Kalkulator Belanja &amp; Proyeksi Stok
            </div>
            <h1 className="acct-h1 text-[20px] sm:text-[23px] acct-ink mt-0.5 break-words">
              PO Bahan Harian
            </h1>
            <p className="text-[12.5px] acct-muted mt-1 leading-relaxed">
              {hasData
                ? `Target PO ${formatShortDayDateId(settings.targetDate)} · ${itemDefs.length} bahan aktif (termasuk 4 komponen Sambal Matah & Es Tube/Es Serut dengan faktor susut).`
                : 'Upload laporan POS di panel bawah untuk menghitung saran belanja otomatis lengkap dengan rumus & rincian per bahan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setUploadPanelOpen((v) => !v)}
              className={`acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer ${
                uploadPanelOpen ? 'border-[var(--acct-lime-border)] acct-lime' : ''
              }`}
            >
              <Upload className="w-3.5 h-3.5 acct-lime" />
              <span>Upload POS</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsPanelOpen((v) => !v)}
              className={`acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer ${
                settingsPanelOpen ? 'border-[var(--acct-lime-border)] acct-lime' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 acct-lime" />
              <span>Resep &amp; Es</span>
            </button>

            <button
              type="button"
              onClick={handleCalculate}
              className="acct-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-bold min-h-[40px] cursor-pointer shrink-0"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Hitung PO</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <ProgressRingMetric
            percent={hasData ? Math.min(100, Math.round((usageDatesDesc.length / 30) * 100)) : 0}
            centerText={`${usageDatesDesc.length}`}
            centerSub="hari POS"
            label="Data Penjualan"
            detail={`${recipeMenuCount} menu resep`}
            tone="lime"
            size={84}
            onClick={() => setUploadPanelOpen((v) => !v)}
          />
          <ProgressRingMetric
            percent={filledPct}
            centerText={`${filledStockCount}/${itemDefs.length}`}
            centerSub="terisi"
            label="Input Sisa Stok"
            detail={`Target ${formatCompactDayDateId(settings.targetDate)}`}
            tone="lime"
            size={84}
            onClick={() => setActiveSubTab('input')}
          />
          <ProgressRingMetric
            percent={calcResult ? Math.max(15, orderedPct) : 0}
            centerText={calcResult ? `${formatKg1(calcResult.totalPoKg)}` : '—'}
            centerSub={calcResult ? 'kg PO' : 'belum'}
            label="Total Saran PO"
            detail={
              calcResult
                ? `${calcResult.orderedItemCount} dari ${calcResult.items.length} bahan`
                : 'Tekan Hitung PO'
            }
            tone={calcResult && calcResult.orderedItemCount > 0 ? 'lime' : 'neutral'}
            size={84}
            onClick={() => setActiveSubTab('hasil')}
          />
        </div>
      </section>

      {/* Inline Notice Banner */}
      {inlineNotice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-[12.5px] font-semibold flex items-center justify-between gap-3 ${
            inlineNotice.tone === 'ok'
              ? 'acct-note-pos'
              : inlineNotice.tone === 'warn'
              ? 'acct-note-warn'
              : 'acct-note-neg'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {inlineNotice.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 acct-lime shrink-0" />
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

      {/* INLINE PANEL A: UPLOAD & STATUS DATA POS (Zero Popup) */}
      <InlineExpandBox
        title="Upload & Status Data Laporan POS (.xlsx / .csv)"
        subtitle={`Tersimpan: ${recapDates.length} hr Recap · ${dailyDates.length} hr Daily Sales · ${recipeMenuCount} menu Resep`}
        open={uploadPanelOpen || !hasData}
        onToggle={() => setUploadPanelOpen((v) => !v)}
        rightBadge={
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--acct-lime-soft)] acct-lime">
            {weeklyStatus.isComplete7Days
              ? 'Lengkap 7 hr'
              : hasData
              ? `${usageDatesDesc.length} hari`
              : 'Belum ada'}
          </span>
        }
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
            className={`rounded-2xl border-2 border-dashed p-5 text-center space-y-2.5 transition-colors ${
              isDragging
                ? 'border-[var(--acct-lime)] bg-[var(--acct-lime-soft)]'
                : 'border-[var(--acct-border-strong)] bg-[var(--acct-bg-subtle)]'
            }`}
          >
            <Upload className="w-6 h-6 mx-auto acct-lime" />
            <div className="text-[13.5px] font-bold acct-ink">
              Tarik file Excel/CSV ke sini atau pilih dari perangkat
            </div>
            <p className="text-[12px] acct-muted leading-relaxed">
              Mendukung upload harian (1–30 file sekaligus) maupun rekap bulanan: Sales Menu Recapitulation, Daily Sales Summary, dan Sales Menu Material Usage.
            </p>
            <button
              type="button"
              disabled={isParsingBatch}
              onClick={() => fileInputRef.current?.click()}
              className="acct-btn-primary px-4 py-2 text-[12.5px] font-bold cursor-pointer disabled:opacity-60"
            >
              {isParsingBatch ? 'Membaca file...' : 'Pilih File POS'}
            </button>
          </div>

          {uploadStatuses.length > 0 && (
            <div className="rounded-xl border border-[var(--acct-border)] overflow-hidden acct-divide">
              {uploadStatuses.map((st) => (
                <div key={st.id} className="px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="font-bold acct-ink break-words">{st.fileName}</span>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        st.state === 'done'
                          ? 'acct-lime'
                          : st.state === 'error'
                          ? 'acct-neg'
                          : 'acct-warn'
                      }`}
                    >
                      {st.state === 'done'
                        ? 'Selesai'
                        : st.state === 'error'
                        ? 'Gagal'
                        : `${st.pct}%`}
                    </span>
                  </div>
                  <p className="text-[11.5px] acct-muted break-words">{st.message}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="mf-metric-cell">
              <div className="text-[10.5px] font-semibold acct-muted">Menu Recapitulation</div>
              <div className="mt-0.5 acct-num text-[14px] font-extrabold acct-ink">
                {recapDates.length} hari
              </div>
            </div>
            <div className="mf-metric-cell">
              <div className="text-[10.5px] font-semibold acct-muted">Daily Sales</div>
              <div className="mt-0.5 acct-num text-[14px] font-extrabold acct-ink">
                {dailyDates.length} hari
              </div>
            </div>
            <div className="mf-metric-cell">
              <div className="text-[10.5px] font-semibold acct-muted">Resep Menu</div>
              <div className="mt-0.5 acct-num text-[14px] font-extrabold acct-lime">
                {recipeMenuCount} menu
              </div>
            </div>
            <div className="mf-metric-cell">
              <div className="text-[10.5px] font-semibold acct-muted">Status Mingguan</div>
              <div className="mt-0.5 text-[12.5px] font-bold acct-ink">
                {weeklyStatus.isComplete7Days
                  ? 'Lengkap 7 hari'
                  : weeklyStatus.hasData
                  ? `${weeklyStatus.dayCount} hari tersimpan`
                  : 'Belum ada'}
              </div>
            </div>
          </div>

          {(recapDates.length > 0 || dailyDates.length > 0 || recipeMenuCount > 0) && (
            <div className="pt-2 border-t border-[var(--acct-hairline)] flex flex-wrap items-center justify-between gap-2">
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
                <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                  <span className="text-[12px] font-semibold acct-neg">
                    Yakin hapus seluruh data POS yang tersimpan?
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
                      className="px-3.5 py-1.5 rounded-xl bg-[#FF6B6B] text-[#081209] text-[12px] font-bold cursor-pointer"
                    >
                      Ya, Hapus Semua
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </InlineExpandBox>

      {/* INLINE PANEL B: PENGATURAN RESEP SAMBAL MATAH, SUSUT ES & PARAMETER (Zero Popup) */}
      <InlineExpandBox
        title="Pengaturan Resep Sambal Matah, Susut Es & Parameter PO"
        subtitle={`Susut Es Tube +${settings.esTubeShrinkagePct}% · Es Serut +${settings.esSerutShrinkagePct}% · Hasil Sambal ${settings.sambalYieldKg} kg · Buffer ${settings.bufferPct}%`}
        open={settingsPanelOpen}
        onToggle={() => setSettingsPanelOpen((v) => !v)}
        rightBadge={
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--acct-surface-subtle)] acct-lime">
            Otomatis Tersimpan
          </span>
        }
      >
        <div className="space-y-4">
          {/* Es Tube & Es Serut Shrinkage */}
          <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-bg-subtle)] p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-[13px] font-bold acct-ink">
              <Snowflake className="w-4 h-4 acct-lime shrink-0" />
              <span>Faktor Susut / Mencair Es (Box Lapangan)</span>
            </div>
            <p className="text-[12px] acct-muted leading-relaxed">
              Karena es di dalam box mencair sepanjang operasional, tambahkan persentase susut agar perhitungan pemakaian &amp; saran PO sesuai fakta lapangan. Semua angka bisa dihapus/dikosongkan lalu ketik angka baru.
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
                className="w-4 h-4 accent-[#7EE844]"
              />
              <span>Bulatkan PO Es ke kelipatan pack (10 kg / pack)</span>
            </label>

            {hasIceSoEstimate && (
              <div className="acct-note-info rounded-xl p-3 space-y-2">
                <div className="text-[12px] font-bold acct-lime flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Estimasi Susut Aktual dari Data Stock Opname</span>
                </div>
                <div className="text-[12px] acct-sec acct-num space-y-0.5">
                  {estTube.overlapDays > 0 && (
                    <div>
                      Es Tube ({estTube.overlapDays} hari cocok): saran susut{' '}
                      <strong className="acct-lime">+{estTube.recommendedPct}%</strong>
                    </div>
                  )}
                  {estSerut.overlapDays > 0 && (
                    <div>
                      Es Serut ({estSerut.overlapDays} hari cocok): saran susut{' '}
                      <strong className="acct-lime">+{estSerut.recommendedPct}%</strong>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleApplyIceShrinkageFromSo}
                  className="acct-btn-primary px-3.5 py-1.5 text-[12px] font-bold cursor-pointer"
                >
                  Terapkan Susut Aktual SO
                </button>
              </div>
            )}
          </div>

          {/* Resep Sambal Matah */}
          <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-bg-subtle)] p-3.5 space-y-3">
            <div className="text-[13px] font-bold acct-ink">
              Resep Sambal Matah (4 Bahan Turunan Otomatis)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold acct-sec mb-1">
                  Hasil 1 Resep (kg)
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
                  Sereh / Resep (g)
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
                  Jeruk Limau / Resep (g)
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
                  Daun Jeruk / Resep (g)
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
          </div>

          {/* Forecast Parameters */}
          <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-bg-subtle)] p-3.5 space-y-3">
            <div className="text-[13px] font-bold acct-ink">
              Cadangan &amp; Proyeksi Hari Ramai
            </div>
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-[12.5px] font-medium acct-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableTrend}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, enableTrend: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#7EE844]"
                />
                <span>Aktifkan penyesuaian tren penjualan mingguan otomatis</span>
              </label>

              <button
                type="button"
                onClick={handleResetDefaultSettings}
                className="acct-btn-outline px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
              >
                Reset Standar
              </button>
            </div>
          </div>
        </div>
      </InlineExpandBox>

      {/* 3-Tab MindFlow Electric Lime Switcher */}
      <div className="acct-seg grid grid-cols-3 w-full">
        <button
          type="button"
          data-active={activeSubTab === 'input'}
          onClick={() => setActiveSubTab('input')}
          className="acct-seg-btn justify-center"
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Input Stok</span>
        </button>
        <button
          type="button"
          data-active={activeSubTab === 'hasil'}
          onClick={() => setActiveSubTab('hasil')}
          className="acct-seg-btn justify-center"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>Saran PO{calcResult ? ` (${calcResult.orderedItemCount})` : ''}</span>
        </button>
        <button
          type="button"
          data-active={activeSubTab === 'riwayat'}
          onClick={() => setActiveSubTab('riwayat')}
          className="acct-seg-btn justify-center"
        >
          <History className="w-3.5 h-3.5" />
          <span>Riwayat</span>
        </button>
      </div>

      {/* ================= TAB 1: INPUT STOK & TARGET PO ================= */}
      {activeSubTab === 'input' && (
        <div className="space-y-4">
          {/* Date Config Card */}
          <section className="mf-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="acct-h2 text-[15px] acct-ink">Jadwal PO &amp; Sisa Stok</h2>
                <p className="text-[12px] acct-muted mt-0.5">
                  Tentukan tanggal sisa stok di gudang dan tanggal barang PO dipakai.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPoDatePreset(1)}
                  className="acct-btn-outline px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
                >
                  PO Besok
                </button>
                <button
                  type="button"
                  onClick={() => applyPoDatePreset(2)}
                  className="acct-btn-outline px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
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

          {/* Complete Vertical Stock & Incoming Form */}
          <section className="mf-card overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--acct-hairline)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="acct-h2 text-[15px] acct-ink">
                  Stok Sisa &amp; Kiriman Masuk ({itemDefs.length} Bahan)
                </h2>
                <p className="text-[12px] acct-muted mt-0.5">
                  Tulis dalam <strong>gram</strong> (misal 2500) atau pakai satuan <strong>kg / pack</strong> (misal 2,5kg atau 3 pack).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsPanelOpen((v) => !v)}
                className="text-[12px] font-bold acct-lime hover:underline cursor-pointer"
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
                  <div key={def.name} className="p-3.5 sm:px-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                        {isIce && <Snowflake className="w-4 h-4 acct-lime shrink-0" />}
                        <span className="text-[14px] font-bold acct-ink break-words">
                          {def.name}
                        </span>
                        {def.isDerivedFromSambal && (
                          <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--acct-surface-subtle)] acct-muted">
                            Resep Sambal Matah
                          </span>
                        )}
                        {def.shrinkagePct ? (
                          <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--acct-lime-soft)] acct-lime">
                            Susut +{def.shrinkagePct}%
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[11.5px] acct-num font-semibold acct-lime shrink-0">
                        {parsedStockKg > 0
                          ? `= ${formatKgSmart(parsedStockKg)} kg`
                          : def.packSizeKg
                          ? `1 pack = ${def.packSizeKg} kg`
                          : 'gram / kg'}
                      </span>
                    </div>

                    <div
                      className={`grid gap-2.5 ${
                        usePerDateIncoming && midDates.length > 1
                          ? 'grid-cols-1 sm:grid-cols-3'
                          : 'grid-cols-2'
                      }`}
                    >
                      <div>
                        <label className="block text-[11px] font-semibold acct-muted mb-1">
                          Sisa {formatCompactDayDateId(settings.stockDate)}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={stockVal}
                          onChange={(e) => updateStockInput(def.name, e.target.value)}
                          placeholder={isIce ? '0 pack / kg' : '0 g'}
                          className="acct-input w-full px-3 py-2 text-[13px] acct-num font-semibold min-h-[40px]"
                        />
                      </div>

                      {usePerDateIncoming ? (
                        midDates.map((md) => (
                          <div key={md}>
                            <label className="block text-[11px] font-semibold acct-muted mb-1">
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
                              className="acct-input w-full px-3 py-2 text-[13px] acct-num font-semibold min-h-[40px]"
                            />
                          </div>
                        ))
                      ) : (
                        <div>
                          <label className="block text-[11px] font-semibold acct-muted mb-1">
                            Kiriman Masuk (kg)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={settings.incomingInputs[def.name] ?? ''}
                            onChange={(e) => updateIncomingInput(def.name, e.target.value)}
                            placeholder={isIce ? '0 kg / pack' : '0 kg'}
                            className="acct-input w-full px-3 py-2 text-[13px] acct-num font-semibold min-h-[40px]"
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

      {/* ================= TAB 2: HASIL SARAN PO (FULL INLINE DETAIL, ZERO POPUP) ================= */}
      {activeSubTab === 'hasil' && (
        <div className="space-y-4">
          {!calcResult ? (
            <section className="mf-card p-8 text-center space-y-3">
              <ShoppingCart className="w-7 h-7 mx-auto acct-lime" />
              <h2 className="acct-h2 text-[16px] acct-ink">Belum Ada Hasil Perhitungan PO</h2>
              <p className="text-[12.5px] acct-muted max-w-md mx-auto leading-relaxed">
                Isi sisa stok &amp; kiriman masuk pada tab <strong>Input Stok</strong>, lalu tekan <strong>Hitung PO</strong> untuk melihat saran belanja lengkap beserta rumus &amp; histori pembanding hari sama.
              </p>
              <button
                type="button"
                onClick={handleCalculate}
                className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-bold cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                <span>Hitung PO Sekarang</span>
              </button>
            </section>
          ) : (
            <>
              {/* Header + Copy WA + Inline Bar Chart */}
              <section className="mf-card p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider acct-lime">
                      Saran Belanja · {calcResult.targetDayName}
                    </div>
                    <h2 className="acct-h2 text-[17px] acct-ink mt-0.5">
                      PO untuk {formatShortDayDateId(calcResult.targetDate)}
                    </h2>
                    <p className="text-[12px] acct-muted mt-0.5 leading-relaxed">
                      Total rekomendasi <strong className="acct-lime">{formatKg1(calcResult.totalPoKg)} kg</strong> ({calcResult.orderedItemCount} bahan perlu dipesan dari {calcResult.items.length} bahan). Seluruh rumus &amp; rincian akuntansi tampil lengkap di setiap kartu bahan.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleCalculate}
                      className="acct-btn-outline inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Hitung Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowWaPreview((v) => !v)}
                      className="acct-btn-outline inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>{showWaPreview ? 'Tutup Teks WA' : 'Lihat Teks WA'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyPo()}
                      className="acct-btn-primary flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-bold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Tersalin WA' : 'Salin Format WA'}</span>
                    </button>
                  </div>
                </div>

                {/* Inline WhatsApp Preview Textarea (No Popup) */}
                {showWaPreview && (
                  <div className="rounded-xl border border-[var(--acct-lime-border)] bg-[var(--acct-bg-subtle)] p-3 space-y-2">
                    <div className="text-[11.5px] font-bold acct-lime">
                      Pratinjau Format Order WhatsApp (Siap Salin)
                    </div>
                    <textarea
                      readOnly
                      rows={9}
                      value={waCopyText}
                      onFocus={(e) => e.currentTarget.select()}
                      className="acct-input w-full p-3 text-[12px] acct-num"
                    />
                  </div>
                )}

                {poChartData.length > 0 && (
                  <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-bg-subtle)] p-3.5 space-y-2">
                    <div className="text-[12px] font-bold acct-ink">
                      Grafik Saran Belanja Bahan Terbesar (kg)
                    </div>
                    <LimeVerticalBarChart data={poChartData} height={115} />
                  </div>
                )}
              </section>

              {/* COMPLETE INLINE PO ITEM CARDS (ZERO POPUPS, ZERO TRUNCATION) */}
              <div className="space-y-3">
                {calcResult.items.map((item) => {
                  const hasOrder = item.poKg > 0;
                  const packStr = formatPackEquiv(item.poKg, item.packSizeKg);
                  const samplesOpen = Boolean(expandedResultSamples[item.name]);

                  return (
                    <article
                      key={item.name}
                      className={`mf-card overflow-hidden ${
                        hasOrder ? 'border-[var(--acct-lime-border)]' : ''
                      }`}
                    >
                      <div className="p-4 space-y-3">
                        {/* Top row: Name + Badges + Prominent Order Recommendation */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.packSizeKg && (
                                <Snowflake className="w-4 h-4 acct-lime shrink-0" />
                              )}
                              <h3 className="text-[15px] font-extrabold acct-ink break-words leading-snug">
                                {item.name}
                              </h3>
                              {item.isDerivedFromSambal && (
                                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--acct-surface-subtle)] acct-muted">
                                  Turunan Sambal Matah
                                </span>
                              )}
                              {item.shrinkagePct > 0 && (
                                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--acct-lime-soft)] acct-lime">
                                  Susut +{item.shrinkagePct}%
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[12px] acct-sec leading-relaxed break-words">
                              {item.reason}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider acct-muted">
                              Saran Order
                            </div>
                            <div
                              className={`acct-num text-[18px] sm:text-[20px] font-extrabold leading-tight mt-0.5 ${
                                hasOrder ? 'acct-lime' : 'acct-ink'
                              }`}
                            >
                              {hasOrder ? `${formatKg1(item.poKg)} kg` : 'Cukup'}
                            </div>
                            {packStr && (
                              <div className="text-[11.5px] acct-num font-bold acct-ink mt-0.5">
                                Setara {packStr} ({item.packSizeKg} kg/pack)
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 4-Cell Complete Stock Flow Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="mf-metric-cell">
                            <div className="text-[10.5px] font-semibold acct-muted">Sisa + Kiriman</div>
                            <div className="mt-0.5 acct-num text-[13.5px] font-bold acct-ink">
                              {formatKgSmart(item.totalAvailableTodayKg)} kg
                            </div>
                            <div className="text-[10.5px] acct-muted acct-num">
                              Sisa {formatKgSmart(item.stockKg)} + Masuk {formatKgSmart(item.incomingKg)}
                            </div>
                          </div>
                          <div className="mf-metric-cell">
                            <div className="text-[10.5px] font-semibold acct-muted">Terpakai Jeda</div>
                            <div className="mt-0.5 acct-num text-[13.5px] font-bold acct-warn">
                              {formatKgSmart(item.usedBetweenKg)} kg
                            </div>
                            <div className="text-[10.5px] acct-muted">
                              Sebelum target PO
                            </div>
                          </div>
                          <div className="mf-metric-cell">
                            <div className="text-[10.5px] font-semibold acct-muted">Sisa Awal Target</div>
                            <div className="mt-0.5 acct-num text-[13.5px] font-bold acct-ink">
                              {formatKgSmart(item.initialRemainingKg)} kg
                            </div>
                            <div className="text-[10.5px] acct-muted">
                              Cukup s/d: {item.enoughUntil}
                            </div>
                          </div>
                          <div className="mf-metric-cell">
                            <div className="text-[10.5px] font-semibold acct-muted">Kebutuhan Target</div>
                            <div className="mt-0.5 acct-num text-[13.5px] font-extrabold acct-lime">
                              {formatKgSmart(item.targetNeedKg)} kg
                            </div>
                            <div className="text-[10.5px] acct-muted acct-num">
                              Avg 7h: {formatKgSmart(item.avg7UsageKg)} kg/hr
                            </div>
                          </div>
                        </div>

                        {/* Es Tube / Es Serut POS vs Shrinkage Formula Callout */}
                        {item.shrinkagePct > 0 && (
                          <div className="acct-note-info rounded-xl px-3.5 py-2.5 text-[12px] acct-sec acct-num leading-relaxed">
                            <strong className="acct-lime">Faktor Susut / Mencair (+{item.shrinkagePct}%):</strong>{' '}
                            Proyeksi POS murni {formatKgSmart(item.posRawForecastTargetKg)} kg → disesuaikan lapangan menjadi{' '}
                            <strong className="acct-ink">{formatKgSmart(item.rawForecastTargetKg)} kg</strong> sebelum buffer.
                          </div>
                        )}

                        {/* Inline Expandable Same-Weekday Reference Samples */}
                        {item.samples.length > 0 && (
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedResultSamples((prev) => ({
                                  ...prev,
                                  [item.name]: !prev[item.name],
                                }))
                              }
                              className="w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--acct-border)] bg-[var(--acct-surface-subtle)] hover:border-[var(--acct-lime-border)] px-3 py-2 text-[12px] font-bold acct-ink cursor-pointer transition-colors"
                            >
                              <span>
                                Referensi Hari {calcResult.targetDayName} Sebelumnya ({item.samples.length} sampel)
                              </span>
                              <ChevronDown
                                className={`w-4 h-4 acct-lime transition-transform duration-200 ${
                                  samplesOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>

                            {samplesOpen && (
                              <div className="mt-2 rounded-xl border border-[var(--acct-border)] bg-[var(--acct-bg-subtle)] overflow-hidden acct-divide">
                                {item.samples.map((sp) => (
                                  <div
                                    key={sp.date}
                                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-[12.5px]"
                                  >
                                    <div>
                                      <span className="font-bold acct-ink">
                                        {formatShortDayDateId(sp.date)}
                                      </span>
                                      {sp.isLatest && (
                                        <span className="ml-2 text-[11px] font-bold acct-lime">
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
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================= TAB 3: RIWAYAT PEMAKAIAN HARIAN (FULL INLINE, ZERO POPUP) ================= */}
      {activeSubTab === 'riwayat' && (
        <div className="space-y-4">
          {!hasData ? (
            <section className="mf-card p-8 text-center space-y-3">
              <FileSpreadsheet className="w-7 h-7 mx-auto acct-lime" />
              <h2 className="acct-h2 text-[16px] acct-ink">Belum Ada Riwayat Pemakaian</h2>
              <p className="text-[12.5px] acct-muted">
                Upload laporan penjualan POS untuk melihat riwayat pemakaian bahan harian.
              </p>
              <button
                type="button"
                onClick={() => setUploadPanelOpen(true)}
                className="acct-btn-primary px-4 py-2 text-[12.5px] font-bold cursor-pointer"
              >
                Buka Panel Upload POS
              </button>
            </section>
          ) : (
            <>
              {/* Filter & Bar Chart Card */}
              <section className="mf-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="acct-h2 text-[15px] acct-ink">
                      Riwayat Pemakaian Bahan PO
                    </h2>
                    <p className="text-[12px] acct-muted mt-0.5">
                      Menampilkan {displayedHistoryDates.length} hari — klik tanggal atau batang grafik untuk rincian lengkap {itemDefs.length} bahan.
                    </p>
                  </div>
                  <div className="acct-seg inline-grid grid-cols-2">
                    <button
                      type="button"
                      data-active={historyLimit === 14}
                      onClick={() => setHistoryLimit(14)}
                      className="acct-seg-btn"
                    >
                      14 Hari
                    </button>
                    <button
                      type="button"
                      data-active={historyLimit > 14}
                      onClick={() => setHistoryLimit(9999)}
                      className="acct-seg-btn"
                    >
                      Semua ({filteredHistoryDates.length})
                    </button>
                  </div>
                </div>

                {/* Weekday Filter — Electric Lime Active State */}
                <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryDayFilter('all')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[12px] font-bold border cursor-pointer transition-colors ${
                      historyDayFilter === 'all'
                        ? 'bg-[#7EE844] border-[#7EE844] text-[#081209]'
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
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[12px] font-bold border cursor-pointer transition-colors ${
                        historyDayFilter === dowIdx
                          ? 'bg-[#7EE844] border-[#7EE844] text-[#081209]'
                          : 'acct-btn-outline'
                      }`}
                    >
                      {WEEKDAY_SHORT[dowIdx]}
                    </button>
                  ))}
                </div>

                {historyBarData.length > 0 && (
                  <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-bg-subtle)] p-3.5 space-y-2">
                    <div className="text-[12px] font-bold acct-ink">
                      Grafik Total Pemakaian Harian (kg · {historyBarData.length} Hari Terakhir)
                    </div>
                    <LimeVerticalBarChart
                      data={historyBarData}
                      height={115}
                      onSelect={(dateKey) =>
                        setExpandedHistoryDates((prev) => ({
                          ...prev,
                          [dateKey]: !prev[dateKey],
                        }))
                      }
                    />
                  </div>
                )}
              </section>

              {/* INLINE RATA-RATA PEMAKAIAN (Zero Popup) */}
              <InlineExpandBox
                title={`Rata-rata Pemakaian per Hari (${displayedHistoryDates.length} hari)`}
                subtitle={
                  historyDayFilter === 'all'
                    ? 'Semua hari pada filter aktif'
                    : `Khusus hari ${DAYS_ID[historyDayFilter]}`
                }
                open={avgPanelOpen}
                onToggle={() => setAvgPanelOpen((v) => !v)}
                rightBadge={
                  historySummary.avgSales > 0 ? (
                    <span className="acct-num text-[11.5px] font-bold acct-lime">
                      Sales Rp {Math.round(historySummary.avgSales).toLocaleString('id-ID')}
                    </span>
                  ) : undefined
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {itemDefs.map((def) => {
                    const avgKg = historySummary.avgByItem[def.name] || 0;
                    const posAvgKg = historySummary.posAvgByItem[def.name] || 0;
                    const packStr = formatPackEquiv(avgKg, def.packSizeKg);
                    return (
                      <div
                        key={def.name}
                        className="mf-metric-cell flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-bold acct-ink break-words flex items-center gap-1.5">
                            {def.packSizeKg && <Snowflake className="w-3.5 h-3.5 acct-lime shrink-0" />}
                            <span>{def.name}</span>
                          </div>
                          {def.shrinkagePct ? (
                            <div className="text-[10.5px] acct-muted acct-num mt-0.5">
                              POS {formatKgSmart(posAvgKg)} kg + susut {def.shrinkagePct}%
                            </div>
                          ) : null}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="acct-num text-[13px] font-extrabold acct-lime">
                            {formatKgSmart(avgKg)} kg/hr
                          </div>
                          {packStr && (
                            <div className="text-[10.5px] acct-muted acct-num">
                              {packStr}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </InlineExpandBox>

              {/* COMPLETE INLINE DAILY HISTORY CARDS (Zero Popup) */}
              {displayedHistoryDates.length === 0 ? (
                <section className="mf-card py-10 px-4 text-center text-[13px] acct-muted">
                  Tidak ada data untuk hari yang dipilih.
                </section>
              ) : (
                <div className="space-y-2.5">
                  {displayedHistoryDates.map((d) => {
                    const rowUsage = analytics.usageByDate[d] ?? {};
                    const isOutlier = analytics.outliers.has(d);
                    const sales = store.daily[d];
                    const totalKgDay = itemDefs.reduce((acc, def) => {
                      const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
                      const mult = 1 + (def.shrinkagePct ?? 0) / 100;
                      return acc + posKg * mult;
                    }, 0);
                    const isExpanded = Boolean(expandedHistoryDates[d]);

                    return (
                      <section key={d} className="mf-card overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryDates((prev) => ({
                              ...prev,
                              [d]: !prev[d],
                            }))
                          }
                          aria-expanded={isExpanded}
                          className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--acct-surface-hover)] transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[14px] font-extrabold acct-ink">
                                {formatShortDayDateId(d)}
                              </span>
                              {isOutlier && (
                                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--acct-warn-soft)] acct-warn">
                                  Hari Ramai
                                </span>
                              )}
                            </div>
                            <div className="text-[12px] acct-muted acct-num mt-0.5 break-words">
                              {sales && sales > 0
                                ? `Net Sales Rp ${Math.round(sales).toLocaleString('id-ID')}`
                                : d}{' '}
                              · {itemDefs.length} bahan PO
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right">
                              <div className="text-[14.5px] acct-num font-extrabold acct-lime">
                                {formatKg1(totalKgDay)} kg
                              </div>
                              <div className="text-[10.5px] acct-muted">
                                {isExpanded ? 'Tutup rincian' : 'Buka rincian'}
                              </div>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 acct-lime transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-2 border-t border-[var(--acct-hairline)] bg-[var(--acct-bg-subtle)]/50">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                              {itemDefs.map((def) => {
                                const posKg = (rowUsage[def.sourceKey] || 0) * def.factor;
                                const shrinkPct = def.shrinkagePct ?? 0;
                                const actualKg = posKg * (1 + shrinkPct / 100);
                                const packStr = formatPackEquiv(actualKg, def.packSizeKg);
                                return (
                                  <div
                                    key={def.name}
                                    className="mf-metric-cell flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-[12.5px] font-bold acct-ink break-words flex items-center gap-1.5">
                                        {def.packSizeKg && (
                                          <Snowflake className="w-3.5 h-3.5 acct-lime shrink-0" />
                                        )}
                                        <span>{def.name}</span>
                                      </div>
                                      {shrinkPct > 0 && (
                                        <div className="text-[10.5px] acct-muted acct-num mt-0.5">
                                          POS {formatKgSmart(posKg)} kg + susut {shrinkPct}%
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-right shrink-0">
                                      <div className="text-[13px] acct-num font-bold acct-ink">
                                        {formatKgSmart(actualKg)} kg
                                      </div>
                                      {packStr && (
                                        <div className="text-[10.5px] acct-lime font-semibold acct-num">
                                          {packStr}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
