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
  PageBar,
  type LimeBarDatum,
} from './MindflowVisuals';
import { Sparkline } from './Charts';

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
    <article className="stock-item" data-open={expanded}>
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="list-row !border-t-0 cursor-pointer"
      >
        <span className="min-w-0 flex-1">
          <span className="list-name block">{item.name}</span>
          <span className="list-meta block">{item.category}</span>
        </span>
        <span className="hidden md:block w-40 text-right text-[14px] acct-sec tabular-nums">
          {formatNativeUnitQty(item.totalQty, item.unit)} {item.unit}
        </span>
        <Sparkline
          values={item.dailyEntries.map((e) => e.qty)}
          fill={false}
          className="w-14 md:w-28 h-7 shrink-0"
        />
        <span className="text-right md:w-40 shrink-0">
          <span className="list-amount block acct-ink">
            {formatNativeUnitQty(item.avg7Qty, item.unit)} {item.unit}
          </span>
          <span className="list-meta block md:hidden">per hari</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-[18px] h-[18px] acct-muted shrink-0 transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      
      {expanded && (
        <div className="stock-detail space-y-4">
          <dl className="fact-grid">
            {(
              [
                ['Rata-rata per hari (7 hari)', `${formatNativeUnitQty(item.avg7Qty, item.unit)} ${item.unit}`, ''],
                [`Total ${rangeDaysCount} hari`, `${formatNativeUnitQty(item.totalQty, item.unit)} ${item.unit}`, ''],
                ['Terakhir dipakai', `${formatNativeUnitQty(item.lastQty, item.unit)} ${item.unit}`, formatShortDayDateId(item.lastDate)],
                [
                  'Paling banyak',
                  item.maxDay ? `${formatNativeUnitQty(item.maxDay.qty, item.unit)} ${item.unit}` : '-',
                  item.maxDay ? formatShortDayDateId(item.maxDay.date) : '',
                ],
              ] as const
            ).map(([k, v, note]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
                {note && <dd className="!text-[12px] !font-normal !acct-muted">{note}</dd>}
              </div>
            ))}
          </dl>
          {item.code && <div className="list-meta">Kode barang {item.code}</div>}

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

  const [limit, setLimit] = useState(40);
  useEffect(() => setLimit(40), [categoryFilter, searchQuery, sortBy]);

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
          <PageBar
            actions={
              <>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="acct-btn-outline inline-flex items-center justify-center gap-2 px-4 text-[14px] cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>{isUploading ? 'Membaca file…' : 'Upload data POS'}</span>
                </button>
                <button
                  type="button"
                  disabled={!filteredItems.length}
                  onClick={() => void handleCopySummary()}
                  className="acct-btn-outline inline-flex items-center justify-center gap-2 px-4 text-[14px] cursor-pointer disabled:opacity-50"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Tersalin' : 'Salin daftar'}</span>
                </button>
              </>
            }
          >
            Pemakaian <strong className="acct-ink">{rangeDateLabel}</strong>, dihitung dari penjualan POS dan resep menu.
          </PageBar>

          <section className="panel">
            <div className="p-3 sm:px-5 sm:py-4 space-y-2">
              <div className="flex flex-col md:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-[18px] h-[18px] acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Cari bahan"
                    placeholder="Cari nama atau kode bahan"
                    className="acct-input w-full pl-10 pr-3 text-[14px]"
                  />
                </div>
                <div className="acct-seg !grid grid-cols-3" role="group" aria-label="Rentang waktu">
                  {(
                    [
                      [7, '7 hari'],
                      [14, '14 hari'],
                      ['all', `Semua (${analytics.allDates.length})`],
                    ] as const
                  ).map(([opt, label]) => (
                    <button
                      key={String(opt)}
                      type="button"
                      data-active={rangeOption === opt}
                      aria-pressed={rangeOption === opt}
                      onClick={() => setRangeOption(opt)}
                      className="acct-seg-btn"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                  aria-label="Saring kelompok bahan"
                  className="acct-select flex-1 md:flex-initial min-w-0"
                >
                  <option value="all">Semua bahan ({groupCounts.all})</option>
                  {GROUP_ORDER.filter((g) => groupCounts[g] > 0).map((g) => (
                    <option key={g} value={g}>
                      {OTHER_MATERIAL_GROUP_LABELS[g]} ({groupCounts[g]})
                    </option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Urutkan bahan"
                  className="acct-select flex-1 md:flex-initial min-w-0"
                >
                  <option value="usage_desc">Paling banyak</option>
                  <option value="name_asc">Nama A–Z</option>
                  <option value="category">Per kelompok</option>
                </select>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <p className="border-t acct-border-subtle py-12 px-4 text-center text-[14px] acct-sec">
                Tidak ada bahan yang cocok. Coba kata lain atau pilih semua kelompok.
              </p>
            ) : (
              <>
                <div className="hidden md:flex gap-3 px-4 py-2.5 border-t acct-border bg-[var(--acct-surface-subtle)] text-[12px] font-semibold acct-muted" aria-hidden="true">
                  <span className="flex-1">Bahan</span>
                  <span className="w-40 text-right">Total {analytics.rangeDates.length} hari</span>
                  <span className="w-28 text-center">Naik turun</span>
                  <span className="w-40 text-right">Rata-rata per hari</span>
                  <span className="w-[18px]" />
                </div>
                {filteredItems.slice(0, limit).map((item) => (
                  <MaterialDetailInlineCard
                    key={item.name}
                    item={item}
                    rangeDaysCount={analytics.rangeDates.length}
                    expanded={Boolean(expandedNames[item.name])}
                    onToggleExpand={() =>
                      setExpandedNames((prev) => ({ ...prev, [item.name]: !prev[item.name] }))
                    }
                  />
                ))}
                {filteredItems.length > limit && (
                  <div className="p-3 border-t acct-border-subtle">
                    <button
                      type="button"
                      onClick={() => setLimit((n) => n + 40)}
                      className="acct-btn-outline w-full text-[14px] cursor-pointer"
                    >
                      Tampilkan {Math.min(40, filteredItems.length - limit)} bahan lagi ({filteredItems.length - limit} tersisa)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
};
