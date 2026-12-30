import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { MotionSection } from './AnimationPrimitives';
import { Sheet } from './v2/Sheet';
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
  const [selectedItem, setSelectedItem] = useState<PoOtherMaterialSummary | null>(null);
  const [showAllMenus, setShowAllMenus] = useState(false);
  const [menuSearchQuery, setMenuSearchQuery] = useState('');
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

  // Dates displayed newest-first for easy scanning
  const rangeDatesDesc = useMemo(
    () => [...analytics.rangeDates].reverse(),
    [analytics.rangeDates]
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

  // Keep selected item synced if range changes while sheet is open
  const activeDetailItem = useMemo(() => {
    if (!selectedItem) return null;
    return analytics.items.find((i) => i.name === selectedItem.name) ?? selectedItem;
  }, [analytics.items, selectedItem]);

  useEffect(() => {
    setShowAllMenus(false);
    setMenuSearchQuery('');
  }, [selectedItem?.name]);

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
          setUploadNotice({
            tone: 'err',
            text: saved.error,
          });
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

  return (
    <div className="space-y-4">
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
          className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-medium border flex items-center justify-between gap-3 ${
            uploadNotice.tone === 'err'
              ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
          }`}
        >
          <span>{uploadNotice.text}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* EMPTY STATE: No POS data uploaded yet */}
      {isEmptyNoRecap && (
        <MotionSection className="s3-card py-10 px-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] flex items-center justify-center text-[#1D4ED8] dark:text-[#FF3D8B]">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Belum ada data penjualan POS
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Menu ini otomatis membaca data yang diunggah di <b>PO Bahan</b> untuk menampilkan pemakaian harian seluruh bahan seperti Selada, Kubis, Buah Apel, Bungkus Dimsum, Cup, Dry Store, dan WIP.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onGoToPo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#2563EB] dark:bg-[#FF3D8B] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Buka Menu PO Bahan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-[#1D4ED8] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FF3D8B] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              <span>{isUploading ? 'Membaca file...' : 'Upload File POS di Sini'}</span>
            </button>
          </div>
        </MotionSection>
      )}

      {/* LEGACY UPGRADE STATE: Recap exists, but full recipe hasn't been indexed yet */}
      {needsFullRecipeUpload && (
        <MotionSection className="s3-card py-8 px-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-[#EFF6FF] dark:bg-[#1C3066] flex items-center justify-center text-[#1D4ED8] dark:text-[#FF3D8B]">
            <Upload className="w-6 h-6" />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Unggah ulang Sales Menu Material Usage Report sekali lagi
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Data penjualan harian sudah tersimpan ({analytics.allDates.length} hari: {allDateLabel}), tetapi resep yang tersimpan sebelumnya hanya memuat bahan PO utama. Unggah file <b>Sales Menu Material Usage Report</b> (Excel atau CSV) sekali saja agar seluruh bahan seperti Bungkus Dimsum, Bungkus Mie, Cup, dan Dry Store langsung muncul di sini.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#2563EB] dark:bg-[#FF3D8B] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              <span>
                {isUploading
                  ? 'Memproses resep...'
                  : 'Upload Menu Material Usage'}
              </span>
            </button>
            <button
              type="button"
              onClick={onGoToPo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-[#1D4ED8] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FF3D8B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Ke Menu PO Bahan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </MotionSection>
      )}

      {/* POPULATED VIEW */}
      {!isEmptyNoRecap && !needsFullRecipeUpload && (
        <>
          {/* Summary Header + Primary Action */}
          <MotionSection className="s3-card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="s3-eyebrow">Data dari Menu PO Bahan</div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Riwayat Pemakaian Bahan per Hari
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {analytics.items.length} bahan aktif (termasuk sayur, buah, kemasan, dry store, & WIP)
                  {' · '}
                  Data tersimpan {analytics.allDates.length} hari ({allDateLabel})
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  disabled={!filteredItems.length}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-[#2563EB] dark:bg-[#FF3D8B] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Ringkasan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Compact KPI strip */}
            <dl className="grid grid-cols-1 sm:grid-cols-3 border border-[#DBEAFE] dark:border-[#243B7A] rounded-xl overflow-hidden bg-[#F8FAFC] dark:bg-[#13224A] divide-y sm:divide-y-0 sm:divide-x divide-[#DBEAFE] dark:divide-[#243B7A]">
              <div className="px-4 py-3">
                <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Bahan Ditampilkan
                </dt>
                <dd className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {filteredItems.length}
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 ml-1.5">
                    dari {analytics.items.length} bahan
                  </span>
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Periode Tampilan
                </dt>
                <dd className="mt-0.5 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {rangeDateLabel}
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 ml-1.5">
                    ({analytics.rangeDates.length} hari)
                  </span>
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Pemakaian Data Terakhir
                </dt>
                <dd className="mt-0.5 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {analytics.allDates.length > 0
                    ? formatShortDayDateId(
                        analytics.allDates[analytics.allDates.length - 1]
                      )
                    : '-'}
                </dd>
              </div>
            </dl>

            {/* Filter & Search Toolbar */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
                {/* Search input */}
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari bahan, mis. selada, kubis, buah apel, bungkus dimsum, cup..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Range segmented control + Sort select */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div
                    role="group"
                    aria-label="Rentang hari"
                    className="inline-flex items-center p-1 rounded-xl border border-[#DBEAFE] dark:border-[#243B7A] bg-[#F1F5F9] dark:bg-[#101D42]"
                  >
                    {(
                      [
                        { value: 7, label: '7 Hari' },
                        { value: 14, label: '14 Hari' },
                        { value: 'all', label: `Semua (${analytics.allDates.length}h)` },
                      ] as const
                    ).map((opt) => {
                      const active = rangeOption === opt.value;
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          onClick={() => setRangeOption(opt.value)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-[#253D80] text-[#1D4ED8] dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <select
                    aria-label="Urutkan bahan"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="px-3 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B] cursor-pointer"
                  >
                    <option value="usage_desc">Urut: Pemakaian Tertinggi</option>
                    <option value="name_asc">Urut: Nama A–Z</option>
                    <option value="category">Urut: Kategori</option>
                  </select>
                </div>
              </div>

              {/* Category segmented filter bar */}
              <div
                role="tablist"
                aria-label="Filter kategori bahan"
                className="flex items-center gap-1.5 overflow-x-auto pb-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === 'all'}
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    categoryFilter === 'all'
                      ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white border-transparent'
                      : 'bg-white dark:bg-[#162755] text-slate-700 dark:text-slate-200 border-[#DBEAFE] dark:border-[#243B7A] hover:border-[#2563EB] dark:hover:border-[#FF3D8B]'
                  }`}
                >
                  Semua ({groupCounts.all})
                </button>
                {GROUP_ORDER.filter((g) => groupCounts[g] > 0).map((g) => {
                  const active = categoryFilter === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategoryFilter(g)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                        active
                          ? 'bg-[#2563EB] dark:bg-[#FF3D8B] text-white border-transparent'
                          : 'bg-white dark:bg-[#162755] text-slate-700 dark:text-slate-200 border-[#DBEAFE] dark:border-[#243B7A] hover:border-[#2563EB] dark:hover:border-[#FF3D8B]'
                      }`}
                    >
                      {OTHER_MATERIAL_GROUP_LABELS[g]} ({groupCounts[g]})
                    </button>
                  );
                })}
              </div>
            </div>
          </MotionSection>

          {/* DATA SECTION: Desktop Table + Mobile List */}
          <MotionSection className="s3-card p-0 overflow-hidden" delay={0.04}>
            {filteredItems.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Tidak ada bahan yang cocok
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Coba kata kunci lain atau pilih kategori <b>Semua</b>.
                </p>
                {(searchQuery || categoryFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#1D4ED8] dark:text-[#FF3D8B] border border-[#BFDBFE] dark:border-[#2E4A8F] cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP HIGH-DENSITY TABLE */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#DBEAFE] dark:border-[#243B7A] bg-[#F8FAFC] dark:bg-[#101D42] text-slate-600 dark:text-slate-300">
                        <th className="sticky left-0 z-20 bg-[#F8FAFC] dark:bg-[#101D42] text-left px-4 py-3 font-extrabold whitespace-nowrap min-w-[230px] border-r border-[#DBEAFE] dark:border-[#243B7A]">
                          Nama Bahan
                        </th>
                        <th className="text-right px-3 py-3 font-extrabold whitespace-nowrap">
                          Rata-rata / Hari (7h)
                        </th>
                        <th className="text-right px-3 py-3 font-extrabold whitespace-nowrap">
                          Rata-rata ({analytics.rangeDates.length}h)
                        </th>
                        <th className="text-right px-3 py-3 font-extrabold whitespace-nowrap border-r border-[#DBEAFE] dark:border-[#243B7A]">
                          Total ({analytics.rangeDates.length}h)
                        </th>
                        {rangeDatesDesc.map((d) => (
                          <th
                            key={d}
                            className="text-right px-3 py-3 font-bold whitespace-nowrap tabular-nums"
                          >
                            {formatCompactDayDateId(d)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#20346B] bg-white dark:bg-[#13224A]">
                      {filteredItems.map((item) => (
                        <tr
                          key={item.name}
                          onClick={() => setSelectedItem(item)}
                          className="group hover:bg-[#F1F5FF] dark:hover:bg-[#1A2E63] transition-colors cursor-pointer"
                        >
                          <td className="sticky left-0 z-10 bg-white dark:bg-[#13224A] group-hover:bg-[#F1F5FF] dark:group-hover:bg-[#1A2E63] px-4 py-2.5 border-r border-[#E2E8F0] dark:border-[#20346B] transition-colors">
                            <div className="font-bold text-slate-900 dark:text-white leading-snug">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.category}
                              <span aria-hidden="true"> · </span>
                              {item.unit}
                              {item.code ? (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  {item.code}
                                </>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-extrabold text-[#1D4ED8] dark:text-[#FF3D8B] whitespace-nowrap tabular-nums">
                            {formatNativeUnitQty(item.avg7Qty, item.unit)}{' '}
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              {item.unit}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap tabular-nums">
                            {formatNativeUnitQty(item.avgPeriodQty, item.unit)}{' '}
                            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              {item.unit}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums border-r border-[#E2E8F0] dark:border-[#20346B]">
                            {formatNativeUnitQty(item.totalQty, item.unit)}{' '}
                            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              {item.unit}
                            </span>
                          </td>
                          {rangeDatesDesc.map((d) => {
                            const q = item.usageByDate[d] || 0;
                            return (
                              <td
                                key={d}
                                className={`px-3 py-2.5 text-right whitespace-nowrap tabular-nums ${
                                  q > 0
                                    ? 'text-slate-800 dark:text-slate-200 font-medium'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {q > 0 ? formatNativeUnitQty(q, item.unit) : '-'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE CLEAN LIST (Single-Elevation, Zero-Pill Metadata) */}
                <div className="md:hidden divide-y divide-[#E2E8F0] dark:divide-[#20346B]">
                  {filteredItems.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="w-full text-left px-4 py-3.5 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2E63] active:bg-[#EFF6FF] dark:active:bg-[#203670] transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.category}
                            <span aria-hidden="true"> · </span>
                            {item.unit}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-sm font-black text-[#1D4ED8] dark:text-[#FF3D8B]">
                            {formatNativeUnitQty(item.avg7Qty, item.unit)}{' '}
                            <span className="text-[11px] font-semibold">
                              {item.unit}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            rata-rata / hari (7h)
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-[#1E3369] flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        <span className="truncate">
                          Terakhir ({formatCompactDayDateId(item.lastDate)}):{' '}
                          <b className="text-slate-900 dark:text-white">
                            {formatNativeUnitQty(item.lastQty, item.unit)}{' '}
                            {item.unit}
                          </b>
                        </span>
                        <span className="shrink-0">
                          Total ({analytics.rangeDates.length}h):{' '}
                          <b className="text-slate-900 dark:text-white">
                            {formatNativeUnitQty(item.totalQty, item.unit)}{' '}
                            {item.unit}
                          </b>
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {filteredItems.length > 0 && (
              <div className="px-4 py-2.5 border-t border-[#DBEAFE] dark:border-[#243B7A] bg-[#F8FAFC] dark:bg-[#101D42] text-[11px] text-slate-500 dark:text-slate-400">
                Ketuk atau klik nama bahan untuk melihat rincian pemakaian per tanggal dan menu penyumbang terbesarnya. Satuan mengikuti laporan asli POS.
              </div>
            )}
          </MotionSection>
        </>
      )}

      {/* DETAIL SHEET (Desktop & Mobile): Full daily breakdown + Top contributing menus */}
      <Sheet
        open={Boolean(activeDetailItem)}
        onClose={() => setSelectedItem(null)}
        eyebrow={
          activeDetailItem
            ? `${activeDetailItem.category} · ${activeDetailItem.unit}${
                activeDetailItem.code ? ` · ${activeDetailItem.code}` : ''
              }`
            : 'Rincian Pemakaian'
        }
        title={activeDetailItem?.name}
      >
        {activeDetailItem && (
          <div data-no-countup className="space-y-4">
            <dl className="s3-fields">
              <div className="s3-field">
                <dt>Rata-rata / Hari (7h)</dt>
                <dd className="text-[#1D4ED8] dark:text-[#FF3D8B] font-extrabold">
                  {formatNativeUnitQty(activeDetailItem.avg7Qty, activeDetailItem.unit)}{' '}
                  {activeDetailItem.unit}
                </dd>
              </div>
              <div className="s3-field">
                <dt>Rata-rata ({analytics.rangeDates.length} Hari)</dt>
                <dd>
                  {formatNativeUnitQty(
                    activeDetailItem.avgPeriodQty,
                    activeDetailItem.unit
                  )}{' '}
                  {activeDetailItem.unit}
                </dd>
              </div>
              <div className="s3-field">
                <dt>Total Periode</dt>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                  {rangeDateLabel}
                </div>
                <dd>
                  {formatNativeUnitQty(activeDetailItem.totalQty, activeDetailItem.unit)}{' '}
                  {activeDetailItem.unit}
                </dd>
              </div>
              <div className="s3-field">
                <dt>Pemakaian Terakhir</dt>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                  {formatShortDayDateId(activeDetailItem.lastDate)}
                </div>
                <dd>
                  {formatNativeUnitQty(activeDetailItem.lastQty, activeDetailItem.unit)}{' '}
                  {activeDetailItem.unit}
                </dd>
              </div>
              {activeDetailItem.maxDay && (
                <div className="s3-field">
                  <dt>Pemakaian Tertinggi</dt>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                    {formatShortDayDateId(activeDetailItem.maxDay.date)}
                  </div>
                  <dd>
                    {formatNativeUnitQty(
                      activeDetailItem.maxDay.qty,
                      activeDetailItem.unit
                    )}{' '}
                    {activeDetailItem.unit}
                  </dd>
                </div>
              )}
              {activeDetailItem.minDay && (
                <div className="s3-field">
                  <dt>Pemakaian Terendah</dt>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                    {formatShortDayDateId(activeDetailItem.minDay.date)}
                  </div>
                  <dd>
                    {formatNativeUnitQty(
                      activeDetailItem.minDay.qty,
                      activeDetailItem.unit
                    )}{' '}
                    {activeDetailItem.unit}
                  </dd>
                </div>
              )}
            </dl>

            {/* Daily breakdown list */}
            <div className="space-y-2">
              <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Riwayat Harian ({activeDetailItem.dailyEntries.length} Hari)
              </div>
              <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#243B7A] bg-white dark:bg-[#13224A] divide-y divide-slate-100 dark:divide-[#1E3369] max-h-64 overflow-y-auto">
                {[...activeDetailItem.dailyEntries].reverse().map((entry) => (
                  <div
                    key={entry.date}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {entry.dayName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 ml-1.5 tabular-nums">
                        {entry.date}
                      </span>
                    </div>
                    <div className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {formatNativeUnitQty(entry.qty, activeDetailItem.unit)}{' '}
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {activeDetailItem.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* All contributing menus with exact unrounded POS per-portion ratio */}
            {activeDetailItem.topMenus.length > 0 && (() => {
              const allMenus = activeDetailItem.topMenus;
              const qMenu = menuSearchQuery.trim().toLowerCase();
              const matchedMenus = qMenu
                ? allMenus.filter(
                    (m) =>
                      m.menuName.toLowerCase().includes(qMenu) ||
                      m.menuCategory.toLowerCase().includes(qMenu)
                  )
                : allMenus;
              const visibleMenus =
                showAllMenus || qMenu ? matchedMenus : matchedMenus.slice(0, 6);
              const hasMoreMenus = allMenus.length > 6;

              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Menu Pemakai ({allMenus.length} menu · {analytics.rangeDates.length}h)
                    </div>
                    {hasMoreMenus && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAllMenus((prev) => {
                            if (prev) setMenuSearchQuery('');
                            return !prev;
                          });
                        }}
                        className="text-[11px] font-bold text-[#1D4ED8] dark:text-[#FF3D8B] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {showAllMenus
                          ? 'Tampilkan ringkas'
                          : `Lihat semua (${allMenus.length})`}
                      </button>
                    )}
                  </div>

                  {showAllMenus && allMenus.length > 8 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={menuSearchQuery}
                        onChange={(e) => setMenuSearchQuery(e.target.value)}
                        placeholder="Cari menu pemakai..."
                        className="w-full pl-8 pr-8 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#162755] text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] dark:focus:border-[#FF3D8B]"
                      />
                      {menuSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setMenuSearchQuery('')}
                          aria-label="Hapus pencarian menu"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    className={`rounded-2xl border border-[#DBEAFE] dark:border-[#243B7A] bg-white dark:bg-[#13224A] divide-y divide-slate-100 dark:divide-[#1E3369] ${
                      showAllMenus ? 'max-h-80 overflow-y-auto' : ''
                    }`}
                  >
                    {visibleMenus.length === 0 ? (
                      <div className="px-3.5 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        Menu tidak ditemukan.
                      </div>
                    ) : (
                      visibleMenus.map((m) => (
                        <div
                          key={m.menuKey}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {m.menuName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                              {m.menuCategory}
                              <span aria-hidden="true"> · </span>
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {formatExactPosQty(m.qtyPerPortion)}{' '}
                                {activeDetailItem.unit}/porsi
                              </span>
                              <span aria-hidden="true"> · </span>
                              {m.totalMenuQty.toLocaleString('id-ID')} porsi
                            </div>
                          </div>
                          <div className="font-extrabold text-slate-900 dark:text-white shrink-0 tabular-nums">
                            {formatExactPosQty(m.totalMaterialQty)}{' '}
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {activeDetailItem.unit}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </Sheet>

      {/* Fallback copy modal for iframe environments */}
      <Sheet
        open={Boolean(copyFallbackText)}
        onClose={() => setCopyFallbackText(null)}
        eyebrow="Salin Manual"
        title="Ringkasan Pemakaian Bahan"
      >
        {copyFallbackText && (
          <div data-no-countup className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Pilih dan salin ringkasan pemakaian bahan di bawah ini:
            </p>
            <textarea
              readOnly
              rows={9}
              value={copyFallbackText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full p-3 rounded-xl border border-[#BFDBFE] dark:border-[#2E4A8F] bg-white dark:bg-[#0F1B3D] text-xs font-mono text-slate-900 dark:text-white"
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
};
