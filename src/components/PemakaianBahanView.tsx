import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  OTHER_MATERIAL_GROUP_LABELS,
  formatCompactDayDateId,
  formatExactPosQty,
  formatNativeUnitQty,
  formatShortDayDateId,
  loadPoStoreFromStorage,
  mergeIngestResult,
  parsePoExcelBuffer,
  prepareOtherMaterialsAnalytics,
  savePoStoreToStorage,
  type OtherMaterialGroupId,
  type PoFileIngestResult,
  type PoOtherMaterialSummary,
  type PoStoreData,
} from '../lib/poEngine';
import {
  LimeVerticalBarChart,
  ProgressRingMetric,
  type LimeBarDatum,
} from './MindflowVisuals';

interface PemakaianBahanViewProps {
  externalSyncTick?: number;
  onGoToPo: () => void;
  onPoDataUpdated?: () => void;
}

type CategoryFilter = 'all' | OtherMaterialGroupId;
type RangeOption = 7 | 14 | 'all';
type SortOption = 'usage_desc' | 'name_asc' | 'category';

function parseFileInWorker(file: File): Promise<PoFileIngestResult> {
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
            if (msg.type === 'result') {
              worker.terminate();
              resolve(msg.result as PoFileIngestResult);
            } else if (msg.type === 'error') {
              worker.terminate();
              reject(new Error(msg.message || 'Gagal membaca file laporan POS.'));
            }
          };

          worker.onerror = () => {
            worker.terminate();
            try {
              resolve(parsePoExcelBuffer(buffer, file.name));
            } catch (err) {
              reject(err);
            }
          };

          worker.postMessage({ id: reqId, buffer, fileName: file.name }, [buffer]);
        } catch {
          try {
            resolve(parsePoExcelBuffer(buffer, file.name));
          } catch (err) {
            reject(err);
          }
        }
      })
      .catch(reject);
  });
}

const GROUP_ORDER: OtherMaterialGroupId[] = [
  'fresh',
  'packaging',
  'dry',
  'wip',
  'meat_dbl',
  'other',
];

const MaterialDetailInlineCard: React.FC<{
  item: PoOtherMaterialSummary;
  rangeDaysCount: number;
  expanded: boolean;
  onToggleExpand: () => void;
}> = ({ item, rangeDaysCount, expanded, onToggleExpand }) => {
  const [menuQuery, setMenuQuery] = useState('');
  const [showAllMenus, setShowAllMenus] = useState(false);

  const dailyBars = useMemo<LimeBarDatum[]>(() => {
    const slice = item.dailyEntries.slice(-10);
    return slice.map((e) => ({
      key: e.date,
      label: e.date.slice(8, 10),
      value: e.qty,
      displayValue: `${formatNativeUnitQty(e.qty, item.unit)} ${item.unit}`,
      tone: 'lime',
    }));
  }, [item.dailyEntries, item.unit]);

  const matchedMenus = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return item.topMenus;
    return item.topMenus.filter(
      (m) =>
        m.menuName.toLowerCase().includes(q) ||
        m.menuCategory.toLowerCase().includes(q)
    );
  }, [item.topMenus, menuQuery]);

  const visibleMenus =
    showAllMenus || menuQuery.trim().length > 0
      ? matchedMenus
      : matchedMenus.slice(0, 8);

  return (
    <article className="mf-card overflow-hidden">
      <div className="p-4 space-y-3">
        {/* Header — Full Un-truncated Name, Code, Category & Unit */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-[14.5px] font-extrabold acct-ink leading-snug break-words">
              {item.name}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] acct-muted">
              <span className="font-semibold acct-sec break-words">{item.category}</span>
              <span>·</span>
              <span className="acct-num font-semibold acct-lime">Satuan: {item.unit}</span>
              {item.code && (
                <>
                  <span>·</span>
                  <span className="acct-num">Kode: {item.code}</span>
                </>
              )}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10.5px] font-semibold acct-muted">Rata-rata / hari (7h)</div>
            <div className="acct-num text-[16px] font-extrabold acct-lime leading-tight mt-0.5">
              {formatNativeUnitQty(item.avg7Qty, item.unit)}{' '}
              <span className="text-[11.5px] font-semibold">{item.unit}</span>
            </div>
          </div>
        </div>

        {/* 4 Complete Metric Cells Visible Directly */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="mf-metric-cell">
            <div className="text-[10.5px] font-semibold acct-muted">Rata-rata 7 Hari</div>
            <div className="mt-0.5 acct-num text-[13.5px] font-extrabold acct-lime">
              {formatNativeUnitQty(item.avg7Qty, item.unit)} {item.unit}
            </div>
          </div>
          <div className="mf-metric-cell">
            <div className="text-[10.5px] font-semibold acct-muted">
              Total ({rangeDaysCount} Hari)
            </div>
            <div className="mt-0.5 acct-num text-[13.5px] font-extrabold acct-ink">
              {formatNativeUnitQty(item.totalQty, item.unit)} {item.unit}
            </div>
          </div>
          <div className="mf-metric-cell">
            <div className="text-[10.5px] font-semibold acct-muted">Pemakaian Terakhir</div>
            <div className="mt-0.5 acct-num text-[13.5px] font-bold acct-ink">
              {formatNativeUnitQty(item.lastQty, item.unit)} {item.unit}
            </div>
            <div className="text-[10.5px] acct-muted mt-0.5">
              {formatShortDayDateId(item.lastDate)}
            </div>
          </div>
          <div className="mf-metric-cell">
            <div className="text-[10.5px] font-semibold acct-muted">Tertinggi / Hari</div>
            <div className="mt-0.5 acct-num text-[13.5px] font-bold acct-warn">
              {item.maxDay
                ? `${formatNativeUnitQty(item.maxDay.qty, item.unit)} ${item.unit}`
                : '-'}
            </div>
            {item.maxDay && (
              <div className="text-[10.5px] acct-muted mt-0.5">
                {formatShortDayDateId(item.maxDay.date)}
              </div>
            )}
          </div>
        </div>

        {/* Inline Expand Toggle for Daily Chart, History & Menu Contributors */}
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          className="w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--acct-border)] bg-[var(--acct-surface-subtle)] hover:border-[var(--acct-lime-border)] px-3.5 py-2.5 text-[12px] font-bold acct-ink cursor-pointer transition-colors"
        >
          <span className="text-left break-words">
            {expanded ? 'Sembunyikan' : 'Lihat'} Grafik Harian ({item.dailyEntries.length} hari) &amp; Menu Pemakai ({item.topMenus.length} menu)
          </span>
          <ChevronDown
            className={`w-4 h-4 acct-lime shrink-0 transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* FULL INLINE EXPANDED BREAKDOWN (Zero Popups) */}
      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[var(--acct-hairline)] bg-[var(--acct-bg-subtle)]/50 space-y-4">
          {/* Daily Trend Bar Chart */}
          {dailyBars.length > 0 && (
            <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-surface)] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-bold acct-ink">
                  Grafik Pemakaian {dailyBars.length} Hari Terakhir ({item.unit})
                </span>
                <span className="text-[11px] acct-muted acct-num">
                  Puncak: {item.maxDay ? `${formatNativeUnitQty(item.maxDay.qty, item.unit)} ${item.unit}` : '-'}
                </span>
              </div>
              <LimeVerticalBarChart data={dailyBars} height={110} />
            </div>
          )}

          {/* Complete Daily History List */}
          <div className="space-y-2">
            <div className="text-[11.5px] font-bold uppercase tracking-wider acct-lime">
              Riwayat Pemakaian Harian ({item.dailyEntries.length} Hari)
            </div>
            <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-surface)] overflow-hidden acct-divide">
              {[...item.dailyEntries].reverse().map((entry) => (
                <div
                  key={entry.date}
                  className="flex items-center justify-between gap-2 px-3.5 py-2 text-[12.5px]"
                >
                  <div>
                    <span className="font-bold acct-ink">{entry.dayName}</span>
                    <span className="acct-muted acct-num ml-2 text-[11.5px]">
                      {entry.date}
                    </span>
                  </div>
                  <div className="acct-num font-bold acct-ink">
                    {formatNativeUnitQty(entry.qty, item.unit)}{' '}
                    <span className="text-[11px] font-medium acct-muted">
                      {item.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Complete Menu Contributors List */}
          {item.topMenus.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11.5px] font-bold uppercase tracking-wider acct-lime">
                  Menu Pemakai Bahan Ini ({item.topMenus.length} Menu · {rangeDaysCount} Hari)
                </div>
                {item.topMenus.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllMenus((v) => !v)}
                    className="text-[11.5px] font-bold acct-lime hover:underline cursor-pointer"
                  >
                    {showAllMenus ? 'Ringkas (8 teratas)' : `Tampilkan semua (${item.topMenus.length})`}
                  </button>
                )}
              </div>

              {item.topMenus.length > 8 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={menuQuery}
                    onChange={(e) => setMenuQuery(e.target.value)}
                    placeholder="Cari nama menu pemakai..."
                    className="acct-input w-full pl-8 pr-8 py-2 text-[12px]"
                  />
                  {menuQuery && (
                    <button
                      type="button"
                      onClick={() => setMenuQuery('')}
                      aria-label="Hapus pencarian menu"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 acct-muted hover:text-[var(--acct-ink)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-[var(--acct-border)] bg-[var(--acct-surface)] overflow-hidden acct-divide">
                {visibleMenus.length === 0 ? (
                  <div className="px-3.5 py-4 text-center text-[12px] acct-muted">
                    Menu tidak ditemukan.
                  </div>
                ) : (
                  visibleMenus.map((m) => (
                    <div
                      key={m.menuKey}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold acct-ink break-words leading-snug">
                          {m.menuName}
                        </div>
                        <div className="text-[11.5px] acct-muted acct-num mt-0.5 break-words leading-snug">
                          {m.menuCategory} ·{' '}
                          <span className="font-semibold acct-sec">
                            {formatExactPosQty(m.qtyPerPortion)} {item.unit}/porsi
                          </span>{' '}
                          × {m.totalMenuQty.toLocaleString('id-ID')} porsi terjual
                        </div>
                      </div>
                      <div className="acct-num font-extrabold acct-lime shrink-0 text-right">
                        {formatExactPosQty(m.totalMaterialQty)}{' '}
                        <span className="text-[11px] font-medium acct-muted">
                          {item.unit}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
};

export const PemakaianBahanView: React.FC<PemakaianBahanViewProps> = ({
  externalSyncTick = 0,
  onGoToPo,
  onPoDataUpdated,
}) => {
  const [store, setStore] = useState<PoStoreData>(() => loadPoStoreFromStorage());
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [rangeOption, setRangeOption] = useState<RangeOption>(7);
  const [sortBy, setSortBy] = useState<SortOption>('usage_desc');
  const [expandedNames, setExpandedNames] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStore(loadPoStoreFromStorage());
  }, [externalSyncTick]);

  const analytics = useMemo(
    () => prepareOtherMaterialsAnalytics(store, rangeOption),
    [store, rangeOption]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: analytics.items.length,
      fresh: 0,
      packaging: 0,
      dry: 0,
      wip: 0,
      meat_dbl: 0,
      other: 0,
    };
    for (const item of analytics.items) {
      counts[item.groupId] = (counts[item.groupId] || 0) + 1;
    }
    return counts;
  }, [analytics.items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = analytics.items.filter((it) => {
      if (categoryFilter !== 'all' && it.groupId !== categoryFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.code.toLowerCase().includes(q) ||
        it.unit.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    } else if (sortBy === 'category') {
      sorted.sort((a, b) => {
        const ga = GROUP_ORDER.indexOf(a.groupId);
        const gb = GROUP_ORDER.indexOf(b.groupId);
        if (ga !== gb) return ga - gb;
        return b.avg7Qty - a.avg7Qty;
      });
    } else {
      sorted.sort((a, b) => {
        if (b.avg7Qty !== a.avg7Qty) return b.avg7Qty - a.avg7Qty;
        return b.totalQty - a.totalQty;
      });
    }
    return sorted;
  }, [analytics.items, categoryFilter, searchQuery, sortBy]);

  const categoryChartData = useMemo<LimeBarDatum[]>(() => {
    return GROUP_ORDER.filter((g) => groupCounts[g] > 0).map((g) => ({
      key: g,
      label: OTHER_MATERIAL_GROUP_LABELS[g].split(' ')[0],
      value: groupCounts[g],
      displayValue: `${groupCounts[g]} bahan`,
      tone: 'lime',
      active: categoryFilter === g,
    }));
  }, [groupCounts, categoryFilter]);

  const handleQuickUpload = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) =>
        /\.(xlsx?|csv)$/i.test(f.name)
      );
      if (!files.length) {
        setUploadNotice({
          tone: 'err',
          text: 'Pilih file Excel (.xlsx/.xls) atau CSV (.csv) laporan POS terlebih dahulu.',
        });
        return;
      }

      setIsUploading(true);
      setUploadNotice(null);
      let working = loadPoStoreFromStorage();
      const summaries: string[] = [];

      try {
        for (const file of files) {
          const res = await parseFileInWorker(file);
          working = mergeIngestResult(working, res);
          summaries.push(res.summary);
        }
        const saved = savePoStoreToStorage(working);
        setStore(working);
        onPoDataUpdated?.();
        if (!saved.ok && saved.error) {
          setUploadNotice({ tone: 'err', text: saved.error });
        } else {
          setUploadNotice({
            tone: 'ok',
            text: `Data berhasil dimuat: ${summaries.join(' · ')}.`,
          });
        }
      } catch (err) {
        setUploadNotice({
          tone: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'Gagal membaca file laporan POS.',
        });
      } finally {
        setIsUploading(false);
      }
    },
    [onPoDataUpdated]
  );

  const handleCopySummary = async () => {
    if (!filteredItems.length) return;
    const firstDate = analytics.rangeDates[0] ?? '';
    const lastDate = analytics.rangeDates[analytics.rangeDates.length - 1] ?? '';
    const periodLabel =
      firstDate && lastDate
        ? firstDate === lastDate
          ? formatShortDayDateId(firstDate)
          : `${formatShortDayDateId(firstDate)} – ${formatShortDayDateId(lastDate)} (${analytics.rangeDates.length} hari)`
        : '-';
    const catLabel =
      categoryFilter === 'all'
        ? 'Semua Kategori'
        : OTHER_MATERIAL_GROUP_LABELS[categoryFilter];

    const lines = filteredItems.map(
      (it) =>
        `- ${it.name}: rata-rata ${formatNativeUnitQty(it.avg7Qty, it.unit)} ${it.unit}/hari (7h) | total ${formatNativeUnitQty(it.totalQty, it.unit)} ${it.unit}`
    );
    const text = `Pemakaian Bahan Harian (${catLabel})\nPeriode: ${periodLabel}\n${lines.join('\n')}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyFallbackText(text);
    }
  };

  const rangeDateLabel = useMemo(() => {
    if (!analytics.rangeDates.length) return '-';
    const first = analytics.rangeDates[0];
    const last = analytics.rangeDates[analytics.rangeDates.length - 1];
    if (first === last) return formatShortDayDateId(first);
    return `${formatCompactDayDateId(first)} – ${formatCompactDayDateId(last)}`;
  }, [analytics.rangeDates]);

  const allDateLabel = useMemo(() => {
    if (!analytics.allDates.length) return '-';
    const first = analytics.allDates[0];
    const last = analytics.allDates[analytics.allDates.length - 1];
    if (first === last) return formatShortDayDateId(first);
    return `${formatCompactDayDateId(first)} – ${formatCompactDayDateId(last)}`;
  }, [analytics.allDates]);

  const isEmptyNoRecap = !analytics.hasRecap;
  const needsFullRecipeUpload = analytics.hasRecap && !analytics.hasAllRecipe;

  const filteredPct =
    analytics.items.length > 0
      ? Math.round((filteredItems.length / analytics.items.length) * 100)
      : 0;
  const rangePct =
    analytics.allDates.length > 0
      ? Math.round((analytics.rangeDates.length / analytics.allDates.length) * 100)
      : 0;

  return (
    <div data-no-countup className="acct-root space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleQuickUpload(e.target.files);
          e.target.value = '';
        }}
      />

      {uploadNotice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-[12.5px] font-semibold flex items-center justify-between gap-3 ${
            uploadNotice.tone === 'err' ? 'acct-note-neg' : 'acct-note-pos'
          }`}
        >
          <span className="break-words">{uploadNotice.text}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-[12px] font-bold opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Inline Fallback Copy Box (No Popup) */}
      {copyFallbackText && (
        <section className="mf-card p-4 space-y-2.5 border-[var(--acct-lime-border)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[13.5px] font-bold acct-ink">
              Ringkasan Pemakaian Bahan (Salin Manual)
            </div>
            <button
              type="button"
              onClick={() => setCopyFallbackText(null)}
              className="acct-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-[12px] font-bold cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Selesai</span>
            </button>
          </div>
          <textarea
            readOnly
            rows={8}
            value={copyFallbackText}
            onFocus={(e) => e.currentTarget.select()}
            className="acct-input w-full p-3 text-[12px] acct-num"
          />
        </section>
      )}

      {/* EMPTY STATE */}
      {isEmptyNoRecap && (
        <section className="mf-card p-7 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--acct-lime-soft)] border border-[var(--acct-lime-border)] flex items-center justify-center acct-lime">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h1 className="acct-h1 text-[19px] sm:text-[21px] acct-ink">
              Belum Ada Data Penjualan POS
            </h1>
            <p className="text-[13px] acct-muted leading-relaxed">
              Menu ini otomatis membaca data POS yang diunggah di <strong>PO Bahan</strong> untuk menghitung pemakaian harian seluruh bahan (sayur, buah, kemasan, dry store, WIP, dan daging).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onGoToPo}
              className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-bold cursor-pointer"
            >
              <span>Buka Menu PO Bahan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              <span>{isUploading ? 'Membaca file...' : 'Upload File POS'}</span>
            </button>
          </div>
        </section>
      )}

      {/* LEGACY UPGRADE STATE */}
      {needsFullRecipeUpload && (
        <section className="mf-card p-7 sm:p-9 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--acct-lime-soft)] border border-[var(--acct-lime-border)] flex items-center justify-center acct-lime">
            <Upload className="w-6 h-6" />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h1 className="acct-h1 text-[19px] acct-ink">
              Unggah File Resep Menu Material Usage Sekali Lagi
            </h1>
            <p className="text-[13px] acct-muted leading-relaxed">
              Data penjualan harian sudah tersimpan ({analytics.allDates.length} hari: {allDateLabel}), tetapi resep yang tersimpan sebelumnya hanya memuat bahan PO utama. Unggah file <strong>Sales Menu Material Usage Report</strong> sekali saja agar seluruh bahan (kemasan, dry store, sayur, buah, WIP) muncul lengkap di sini.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-bold cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              <span>{isUploading ? 'Memproses resep...' : 'Upload Menu Material Usage'}</span>
            </button>
            <button
              type="button"
              onClick={onGoToPo}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer"
            >
              <span>Ke Menu PO Bahan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* POPULATED VIEW */}
      {!isEmptyNoRecap && !needsFullRecipeUpload && (
        <>
          {/* MindFlow Hero Card + 3 Circular Progress Rings */}
          <section className="mf-hero-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider acct-lime">
                  Analitik Pemakaian POS
                </div>
                <h1 className="acct-h1 text-[20px] sm:text-[23px] acct-ink mt-0.5 break-words">
                  Pemakaian Bahan Harian
                </h1>
                <p className="text-[12.5px] acct-muted mt-1 leading-relaxed">
                  Menampilkan pemakaian lengkap {analytics.items.length} bahan aktif dari resep POS, termasuk rata-rata 7 hari, total periode, riwayat per tanggal, dan menu pemakai langsung di bawah.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 acct-lime" />
                  <span>{isUploading ? 'Memproses...' : 'Upload POS'}</span>
                </button>

                <button
                  type="button"
                  disabled={!filteredItems.length}
                  onClick={() => void handleCopySummary()}
                  className="acct-btn-primary flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-bold min-h-[40px] cursor-pointer disabled:opacity-50"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Tersalin' : 'Salin Ringkasan'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <ProgressRingMetric
                percent={filteredPct}
                centerText={`${filteredItems.length}`}
                centerSub={`/${analytics.items.length}`}
                label="Bahan Ditampilkan"
                detail="Sesuai filter aktif"
                tone="lime"
                size={84}
              />
              <ProgressRingMetric
                percent={rangePct}
                centerText={`${analytics.rangeDates.length}`}
                centerSub="hari"
                label="Rentang Aktif"
                detail={rangeDateLabel}
                tone="lime"
                size={84}
              />
              <ProgressRingMetric
                percent={100}
                centerText={`${analytics.allDates.length}`}
                centerSub="hari"
                label="Total Data POS"
                detail={allDateLabel}
                tone="lime"
                size={84}
              />
            </div>
          </section>

          {/* MindFlow Analytics Bar Chart by Category */}
          {categoryChartData.length > 0 && (
            <section className="mf-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-bold acct-ink">
                    Sebaran Bahan per Kelompok Kategori
                  </h2>
                  <p className="text-[11.5px] acct-muted mt-0.5">
                    Ketuk batang kategori untuk menyaring daftar bahan di bawah
                  </p>
                </div>
                {categoryFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className="acct-btn-outline px-2.5 py-1 text-[11.5px] font-semibold acct-lime cursor-pointer"
                  >
                    Tampilkan Semua Kategori
                  </button>
                )}
              </div>
              <LimeVerticalBarChart
                data={categoryChartData}
                height={120}
                onSelect={(key) =>
                  setCategoryFilter((prev) =>
                    prev === key ? 'all' : (key as CategoryFilter)
                  )
                }
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
                {GROUP_ORDER.filter((g) => groupCounts[g] > 0).map((g) => {
                  const active = categoryFilter === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() =>
                        setCategoryFilter((prev) => (prev === g ? 'all' : g))
                      }
                      className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#7EE844] border-[#7EE844] text-[#081209]'
                          : 'border-[var(--acct-border)] bg-[var(--acct-surface-subtle)] hover:border-[var(--acct-lime-border)]'
                      }`}
                    >
                      <div className="text-[11.5px] font-bold leading-snug break-words">
                        {OTHER_MATERIAL_GROUP_LABELS[g]}
                      </div>
                      <div
                        className={`acct-num text-[11px] mt-0.5 ${
                          active ? 'text-[#081209]/80 font-bold' : 'acct-muted'
                        }`}
                      >
                        {groupCounts[g]} bahan
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filters Toolbar */}
          <section className="mf-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="acct-seg grid grid-cols-3 w-full sm:w-auto sm:inline-grid">
                {(
                  [
                    [7, '7 Hari'],
                    [14, '14 Hari'],
                    ['all', `Semua (${analytics.allDates.length})`],
                  ] as const
                ).map(([opt, label]) => (
                  <button
                    key={String(opt)}
                    type="button"
                    data-active={rangeOption === opt}
                    onClick={() => setRangeOption(opt)}
                    className="acct-seg-btn justify-center"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                aria-label="Filter kategori bahan"
                className="acct-select w-full sm:w-auto px-3 py-2 text-[12.5px] font-medium min-h-[40px]"
              >
                <option value="all">Semua Kategori ({groupCounts.all})</option>
                {GROUP_ORDER.filter((g) => groupCounts[g] > 0).map((g) => (
                  <option key={g} value={g}>
                    {OTHER_MATERIAL_GROUP_LABELS[g]} ({groupCounts[g]})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="relative sm:col-span-8">
                <Search className="w-3.5 h-3.5 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama bahan, kemasan, tisu, cup, kode, atau kategori..."
                  className="acct-input w-full pl-8 pr-8 py-2 text-[12.5px] min-h-[40px]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 acct-muted hover:text-[var(--acct-ink)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="sm:col-span-4">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Urutkan bahan"
                  className="acct-select w-full px-3 py-2 text-[12.5px] font-medium min-h-[40px]"
                >
                  <option value="usage_desc">Pemakaian Terbesar</option>
                  <option value="name_asc">Nama A–Z</option>
                  <option value="category">Per Kategori</option>
                </select>
              </div>
            </div>
          </section>

          {/* FULL INLINE MATERIAL CARDS (Zero Popups, Zero Truncation) */}
          {filteredItems.length === 0 ? (
            <section className="mf-card py-10 px-4 text-center text-[13px] acct-muted">
              Tidak ada bahan yang cocok dengan pencarian Anda.
            </section>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => (
                <MaterialDetailInlineCard
                  key={item.name}
                  item={item}
                  rangeDaysCount={analytics.rangeDates.length}
                  expanded={Boolean(expandedNames[item.name])}
                  onToggleExpand={() =>
                    setExpandedNames((prev) => ({
                      ...prev,
                      [item.name]: !prev[item.name],
                    }))
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
