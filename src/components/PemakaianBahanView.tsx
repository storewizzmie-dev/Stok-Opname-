import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronRight,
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
  AcctPopup,
  AcctPopupSection,
  AcctPopupStatGrid,
} from './AcctPopup';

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
          className={`rounded-xl px-4 py-3 text-[12.5px] font-semibold flex items-center justify-between gap-3 ${
            uploadNotice.tone === 'err' ? 'acct-note-neg' : 'acct-note-pos'
          }`}
        >
          <span>{uploadNotice.text}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-[12px] font-bold opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* EMPTY STATE */}
      {isEmptyNoRecap && (
        <section className="acct-sheet p-7 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-xl acct-sheet-soft flex items-center justify-center acct-cobalt">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h1 className="acct-h1 text-[18px] sm:text-[20px] acct-ink">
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
              className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer"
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
        <section className="acct-sheet p-7 sm:p-9 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-xl acct-sheet-soft flex items-center justify-center acct-cobalt">
            <Upload className="w-5 h-5" />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h1 className="acct-h1 text-[18px] acct-ink">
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
              className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer disabled:opacity-60"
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
          {/* Compact Executive Header */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h1 className="acct-h1 text-[19px] sm:text-[21px] acct-ink truncate">
                Pemakaian Bahan Harian
              </h1>
              <p className="text-[12px] acct-muted truncate mt-0.5">
                {analytics.items.length} bahan aktif · ketuk bahan untuk riwayat harian & menu pemakai
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="acct-btn-outline flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5 acct-cobalt" />
                <span>{isUploading ? 'Memproses...' : 'Upload POS'}</span>
              </button>

              <button
                type="button"
                disabled={!filteredItems.length}
                onClick={() => void handleCopySummary()}
                className="acct-btn-primary flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold min-h-[40px] cursor-pointer disabled:opacity-50"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin Ringkasan'}</span>
              </button>
            </div>
          </div>

          {/* Executive Summary Strip */}
          <section className="acct-sheet overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-[var(--acct-hairline)]">
              <div className="p-3.5 sm:p-4 min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
                  Total Bahan
                </div>
                <div className="mt-1 acct-num text-[17px] sm:text-[19px] font-bold acct-ink">
                  {analytics.items.length}
                </div>
                <div className="mt-0.5 text-[11px] acct-muted truncate">
                  {filteredItems.length} ditampilkan
                </div>
              </div>

              <div className="p-3.5 sm:p-4 min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
                  Rentang Aktif
                </div>
                <div className="mt-1 acct-num text-[17px] sm:text-[19px] font-bold acct-cobalt">
                  {analytics.rangeDates.length} hr
                </div>
                <div className="mt-0.5 text-[11px] acct-muted truncate">
                  {rangeDateLabel}
                </div>
              </div>

              <div className="p-3.5 sm:p-4 min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
                  Data POS
                </div>
                <div className="mt-1 acct-num text-[17px] sm:text-[19px] font-bold acct-ink">
                  {analytics.allDates.length} hr
                </div>
                <div className="mt-0.5 text-[11px] acct-muted truncate">
                  {allDateLabel}
                </div>
              </div>
            </div>
          </section>

          {/* Main Ledger Sheet */}
          <section className="acct-sheet overflow-hidden">
            {/* Filters Toolbar — Zero Horizontal Scroll */}
            <div className="p-3.5 sm:p-4 border-b border-[var(--acct-hairline)] space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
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
                      onClick={() => setRangeOption(opt)}
                      className={`acct-seg-btn justify-center ${
                        rangeOption === opt ? 'is-active' : ''
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                  aria-label="Filter kategori bahan"
                  className="acct-select w-full sm:w-auto px-3 py-2 text-[12.5px] font-medium min-h-[38px]"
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
                    placeholder="Cari bahan, kemasan, tisu, cup, kategori..."
                    className="acct-input w-full pl-8 pr-8 py-2 text-[12.5px] min-h-[38px]"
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
                    className="acct-select w-full px-3 py-2 text-[12.5px] font-medium min-h-[38px]"
                  >
                    <option value="usage_desc">Pemakaian Terbesar</option>
                    <option value="name_asc">Nama A–Z</option>
                    <option value="category">Per Kategori</option>
                  </select>
                </div>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-10 px-4 text-center text-[13px] acct-muted">
                Tidak ada bahan yang cocok dengan pencarian Anda.
              </div>
            ) : (
              <>
                {/* MOBILE VIEW (< md): Compact Tap List, ZERO Horizontal Scroll */}
                <div className="md:hidden acct-divide">
                  {filteredItems.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="acct-tap-row"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-bold acct-ink truncate">
                          {item.name}
                        </div>
                        <div className="text-[11.5px] acct-muted truncate mt-0.5">
                          {item.category} · Total {formatNativeUnitQty(item.totalQty, item.unit)} {item.unit}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[13px] acct-num font-bold acct-cobalt">
                          {formatNativeUnitQty(item.avg7Qty, item.unit)}{' '}
                          <span className="text-[11px] font-semibold">{item.unit}</span>
                        </div>
                        <div className="text-[10.5px] acct-muted">rata-rata / hari</div>
                      </div>
                      <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                    </button>
                  ))}
                </div>

                {/* DESKTOP VIEW (>= md): Crisp Executive Usage Ledger Table (No Horizontal Scroll Needed) */}
                <div className="hidden md:block">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--acct-hairline)]">
                        <th className="acct-th px-4 py-2.5 text-left">Nama Bahan</th>
                        <th className="acct-th px-3 py-2.5 text-left">Kategori</th>
                        <th className="acct-th px-3 py-2.5 text-right">Terakhir ({analytics.allDates.length ? formatCompactDayDateId(analytics.allDates[analytics.allDates.length - 1]) : '-'})</th>
                        <th className="acct-th px-3 py-2.5 text-right">Rata-rata / Hari (7h)</th>
                        <th className="acct-th px-4 py-2.5 text-right">Total ({analytics.rangeDates.length}h)</th>
                        <th className="acct-th w-8 pr-3 py-2.5" aria-label="Detail" />
                      </tr>
                    </thead>
                    <tbody className="acct-divide text-[13px]">
                      {filteredItems.map((item) => (
                        <tr
                          key={item.name}
                          onClick={() => setSelectedItem(item)}
                          className="acct-row-hover cursor-pointer"
                        >
                          <td className="px-4 py-3 max-w-[260px]">
                            <div className="font-bold acct-ink truncate">{item.name}</div>
                            {item.code && (
                              <div className="text-[11px] acct-num acct-muted">{item.code}</div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-[12px] acct-sec max-w-[160px] truncate">
                            {item.category}
                          </td>
                          <td className="px-3 py-3 text-right acct-num text-[12.5px] acct-sec whitespace-nowrap">
                            {formatNativeUnitQty(item.lastQty, item.unit)}{' '}
                            <span className="text-[11px] acct-muted">{item.unit}</span>
                          </td>
                          <td className="px-3 py-3 text-right acct-num font-bold acct-cobalt whitespace-nowrap">
                            {formatNativeUnitQty(item.avg7Qty, item.unit)}{' '}
                            <span className="text-[11px] font-medium">{item.unit}</span>
                          </td>
                          <td className="px-4 py-3 text-right acct-num font-bold acct-ink whitespace-nowrap">
                            {formatNativeUnitQty(item.totalQty, item.unit)}{' '}
                            <span className="text-[11px] font-normal acct-muted">{item.unit}</span>
                          </td>
                          <td className="pr-3 py-3 text-right">
                            <ChevronRight className="w-4 h-4 acct-muted inline-block" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}

      {/* DETAIL POPUP: Full daily breakdown + Top contributing menus */}
      <AcctPopup
        open={Boolean(activeDetailItem)}
        onClose={() => setSelectedItem(null)}
        eyebrow={
          activeDetailItem
            ? `${activeDetailItem.category} · ${activeDetailItem.unit}${
                activeDetailItem.code ? ` · ${activeDetailItem.code}` : ''
              }`
            : 'Rincian Pemakaian'
        }
        title={activeDetailItem?.name ?? ''}
        subtitle={`Periode aktif: ${rangeDateLabel} (${analytics.rangeDates.length} hari)`}
        size="lg"
      >
        {activeDetailItem && (
          <div className="space-y-4">
            <AcctPopupStatGrid
              items={[
                {
                  label: 'Rata-rata / Hari (7h)',
                  value: `${formatNativeUnitQty(activeDetailItem.avg7Qty, activeDetailItem.unit)} ${activeDetailItem.unit}`,
                  tone: 'cobalt',
                },
                {
                  label: `Total (${analytics.rangeDates.length} Hari)`,
                  value: `${formatNativeUnitQty(activeDetailItem.totalQty, activeDetailItem.unit)} ${activeDetailItem.unit}`,
                },
                {
                  label: 'Pemakaian Terakhir',
                  value: `${formatNativeUnitQty(activeDetailItem.lastQty, activeDetailItem.unit)} ${activeDetailItem.unit}`,
                  hint: formatShortDayDateId(activeDetailItem.lastDate),
                },
                ...(activeDetailItem.maxDay
                  ? [
                      {
                        label: 'Tertinggi / Hari',
                        value: `${formatNativeUnitQty(activeDetailItem.maxDay.qty, activeDetailItem.unit)} ${activeDetailItem.unit}`,
                        hint: formatShortDayDateId(activeDetailItem.maxDay.date),
                      },
                    ]
                  : []),
              ]}
            />

            {/* Daily breakdown list */}
            <AcctPopupSection title={`Riwayat Harian (${activeDetailItem.dailyEntries.length} Hari)`}>
              <div className="acct-sheet overflow-hidden acct-divide max-h-64 overflow-y-auto">
                {[...activeDetailItem.dailyEntries].reverse().map((entry) => (
                  <div
                    key={entry.date}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px]"
                  >
                    <div>
                      <span className="font-bold acct-ink">{entry.dayName}</span>
                      <span className="acct-muted acct-num ml-1.5 text-[11.5px]">
                        {entry.date}
                      </span>
                    </div>
                    <div className="acct-num font-bold acct-ink">
                      {formatNativeUnitQty(entry.qty, activeDetailItem.unit)}{' '}
                      <span className="text-[11px] font-normal acct-muted">
                        {activeDetailItem.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </AcctPopupSection>

            {/* Menu Contributors */}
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
                <AcctPopupSection
                  title={`Menu Pemakai (${allMenus.length} menu · ${analytics.rangeDates.length}h)`}
                  right={
                    hasMoreMenus ? (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAllMenus((prev) => {
                            if (prev) setMenuSearchQuery('');
                            return !prev;
                          });
                        }}
                        className="text-[11.5px] font-bold acct-cobalt hover:underline cursor-pointer"
                      >
                        {showAllMenus ? 'Ringkas' : `Lihat semua (${allMenus.length})`}
                      </button>
                    ) : undefined
                  }
                >
                  <div className="space-y-2">
                    {showAllMenus && allMenus.length > 8 && (
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={menuSearchQuery}
                          onChange={(e) => setMenuSearchQuery(e.target.value)}
                          placeholder="Cari menu pemakai..."
                          className="acct-input w-full pl-8 pr-8 py-2 text-[12px]"
                        />
                        {menuSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setMenuSearchQuery('')}
                            aria-label="Hapus pencarian menu"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 acct-muted hover:text-[var(--acct-ink)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    <div
                      className={`acct-sheet overflow-hidden acct-divide ${
                        showAllMenus ? 'max-h-72 overflow-y-auto' : ''
                      }`}
                    >
                      {visibleMenus.length === 0 ? (
                        <div className="px-3.5 py-4 text-center text-[12px] acct-muted">
                          Menu tidak ditemukan.
                        </div>
                      ) : (
                        visibleMenus.map((m) => (
                          <div
                            key={m.menuKey}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                          >
                            <div className="min-w-0">
                              <div className="font-bold acct-ink truncate">
                                {m.menuName}
                              </div>
                              <div className="text-[11px] acct-muted truncate acct-num">
                                {m.menuCategory} ·{' '}
                                <span className="font-semibold acct-sec">
                                  {formatExactPosQty(m.qtyPerPortion)}{' '}
                                  {activeDetailItem.unit}/porsi
                                </span>{' '}
                                · {m.totalMenuQty.toLocaleString('id-ID')} porsi
                              </div>
                            </div>
                            <div className="acct-num font-bold acct-ink shrink-0">
                              {formatExactPosQty(m.totalMaterialQty)}{' '}
                              <span className="text-[11px] font-normal acct-muted">
                                {activeDetailItem.unit}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </AcctPopupSection>
              );
            })()}
          </div>
        )}
      </AcctPopup>

      {/* Fallback copy popup */}
      <AcctPopup
        open={Boolean(copyFallbackText)}
        onClose={() => setCopyFallbackText(null)}
        eyebrow="Salin Manual"
        title="Ringkasan Pemakaian Bahan"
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
          <div className="space-y-2.5">
            <p className="text-[12.5px] acct-sec">
              Pilih dan salin ringkasan pemakaian bahan di bawah ini:
            </p>
            <textarea
              readOnly
              rows={9}
              value={copyFallbackText}
              onFocus={(e) => e.currentTarget.select()}
              className="acct-input w-full p-3 text-[12px] acct-num"
            />
          </div>
        )}
      </AcctPopup>
    </div>
  );
};
