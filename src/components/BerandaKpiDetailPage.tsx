// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  Scale,
  Search,
} from 'lucide-react';
import {
  ConvertedStockRow,
  ProductStat,
  StockDataset,
  SummaryResult,
  ViewScope,
  convertRowWithMeta,
  formatCompactContainerDiff,
  formatDateFullId,
  formatDateId,
  formatDateRangeFullLabel,
  formatMonthId,
  formatPackEquivalent,
  formatQty,
  formatQtyMap,
  formatRupiah,
} from '../lib/stockOpname';

export type BerandaKpiPageType = 'neg' | 'pos' | 'net' | 'pas';

interface FilteredProductEntry {
  stat: ProductStat;
  displayVal: number;
  sysByUnit: Record<string, number>;
  opByUnit: Record<string, number>;
  diffByUnit: Record<string, number>;
  entries: { date: string; meta: ConvertedStockRow }[];
}

export function BerandaKpiDetailPage({
  pageType,
  onChangePageType: _onChangePageType,
  onBackToBeranda,
  onOpenProductInCekBarang,
  onOpenDayInHarian,
  onOpenRangePicker,
  summary,
  data,
  activeMonth,
  activeDay,
  activeRange,
  viewScope,
}: {
  pageType: BerandaKpiPageType;
  onChangePageType: (next: BerandaKpiPageType) => void;
  onBackToBeranda: () => void;
  onOpenProductInCekBarang: (productName: string) => void;
  onOpenDayInHarian: (date: string) => void;
  onOpenRangePicker: () => void;
  summary: SummaryResult;
  data: StockDataset;
  activeMonth: string;
  activeDay: string;
  activeRange: { start: string; end: string };
  viewScope: ViewScope;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'largest' | 'name'>('largest');
  const [pasScope, setPasScope] = useState<'pasProducts' | 'allPasEvents'>(
    'pasProducts'
  );
  const [expandedProducts, setExpandedProducts] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    setSearch('');
    setCategoryFilter('ALL');
    setSortOrder(pageType === 'pas' ? 'name' : 'largest');
    setExpandedProducts({});
  }, [pageType]);

  const totalUniqueProducts = Math.max(
    1,
    Object.keys(summary.productMap).length
  );
  const exactRowAccPct = summary.totalRowsCount
    ? Number(
        (
          (summary.totalPasRowsCount / summary.totalRowsCount) *
          100
        ).toFixed(2)
      ).toLocaleString('id-ID')
    : '0';
  const exactProdAccPct = Number(
    ((summary.pasProductCount / totalUniqueProducts) * 100).toFixed(2)
  ).toLocaleString('id-ID');

  // Build strict per-mode product list so:
  // - 'neg' ONLY includes minus rows (r[6] < -0.5 || r[4] < -1e-9) and sums to summary.totalNeg
  // - 'pos' ONLY includes plus rows (r[6] > 0.5 || r[4] > 1e-9) and sums to summary.totalPos
  // - 'pas' ONLY includes pas rows (Math.abs(r[4]) <= 1e-9 && Math.abs(r[6]) <= 0.5) with Rp 0
  // - 'net' includes all products with their combined net result summing to summary.netTotal
  const { itemsForPage, totalMatchingRowsCount } = useMemo(() => {
    const map: Record<string, FilteredProductEntry> = {};
    let rowCount = 0;

    for (const [name, stat] of Object.entries(summary.productMap)) {
      if (pageType === 'neg' && stat.negVal >= -0.5) continue;
      if (pageType === 'pos' && stat.posVal <= 0.5) continue;
      if (pageType === 'pas') {
        if (pasScope === 'pasProducts') {
          if (Math.abs(stat.netVal) > 0.5) continue;
        } else {
          if (stat.pasDays <= 0) continue;
        }
      }

      map[name] = {
        stat,
        displayVal:
          pageType === 'neg'
            ? stat.negVal
            : pageType === 'pos'
            ? stat.posVal
            : pageType === 'pas'
            ? 0
            : stat.netVal,
        sysByUnit: {},
        opByUnit: {},
        diffByUnit: {},
        entries: [],
      };
    }

    for (const date of summary.activeDates) {
      const rows = data[date] ?? [];
      for (const rawRow of rows) {
        const meta = convertRowWithMeta(rawRow);
        const r = meta.row;
        const name = r[0];
        const target = map[name];
        if (!target) continue;

        const isNegRow = r[6] < -0.5 || r[4] < -1e-9;
        const isPosRow = !isNegRow && (r[6] > 0.5 || r[4] > 1e-9);
        const isPasRow = !isNegRow && !isPosRow;

        if (pageType === 'neg' && !isNegRow) continue;
        if (pageType === 'pos' && !isPosRow) continue;
        if (pageType === 'pas' && !isPasRow) continue;

        rowCount++;
        const unit = r[1] || 'Unit';
        target.sysByUnit[unit] = (target.sysByUnit[unit] ?? 0) + r[2];
        target.opByUnit[unit] = (target.opByUnit[unit] ?? 0) + r[3];
        target.diffByUnit[unit] = (target.diffByUnit[unit] ?? 0) + r[4];
        target.entries.push({ date, meta });
      }
    }

    const list = Object.values(map);
    return {
      itemsForPage: list,
      totalMatchingRowsCount: rowCount,
    };
  }, [summary, data, pageType, pasScope]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of itemsForPage) {
      if (item.stat.category) set.add(item.stat.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [itemsForPage]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = itemsForPage.filter((item) => {
      const s = item.stat;
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.subcategory.toLowerCase().includes(q) ||
        s.purposes.some((p) => p.toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      if (sortOrder === 'name') {
        return a.stat.name.localeCompare(b.stat.name, 'id');
      }
      if (pageType === 'neg') {
        return a.displayVal - b.displayVal; // most negative first
      }
      if (pageType === 'pos') {
        return b.displayVal - a.displayVal; // most positive first
      }
      if (pageType === 'net') {
        return Math.abs(b.displayVal) - Math.abs(a.displayVal);
      }
      return (
        b.stat.pasDays - a.stat.pasDays ||
        a.stat.name.localeCompare(b.stat.name, 'id')
      );
    });

    return list;
  }, [itemsForPage, search, categoryFilter, sortOrder, pageType]);

  const filteredTotalVal = useMemo(
    () => filteredItems.reduce((acc, item) => acc + item.displayVal, 0),
    [filteredItems]
  );

  const periodLabel =
    viewScope === 'day'
      ? formatDateFullId(activeDay)
      : viewScope === 'range'
      ? `${formatDateRangeFullLabel(activeRange.start, activeRange.end)} (${
          summary.activeDates.length
        } hari)`
      : `${formatMonthId(activeMonth)} (${summary.activeDates.length} hari)`;

  const everPasProductTotalCount = useMemo(
    () => Object.values(summary.productMap).filter((p) => p.pasDays > 0).length,
    [summary.productMap]
  );

  const sign = (v: number) => (v < -0.5 ? '−' : v > 0.5 ? '+' : '');

  return (
    <div className="space-y-3.5">
      {/* Unified Sticky Top Header & Filter Controls (Stays fixed in position when scrolling on HP & Laptop) */}
      <div className="sticky top-0 z-30 -mt-4 sm:-mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-2 bg-[#FFFDFB] dark:bg-[#120D0A]">
      <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-slate-200/90 dark:border-[#352E28] shadow-md overflow-hidden">
        {/* Top Summary & Navigation Row */}
        <div
          className={`p-3 sm:px-4 sm:py-3.5 ${
            pageType === 'neg'
              ? 'bg-gradient-to-r from-rose-50/90 via-white to-rose-50/40 dark:from-rose-950/30 dark:via-[#18130F] dark:to-[#18130F]'
              : pageType === 'pos'
              ? 'bg-gradient-to-r from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-950/30 dark:via-[#18130F] dark:to-[#18130F]'
              : pageType === 'pas'
              ? 'bg-gradient-to-r from-purple-50/90 via-white to-purple-50/40 dark:from-purple-950/30 dark:via-[#18130F] dark:to-[#18130F]'
              : 'bg-gradient-to-r from-pink-50/90 via-white to-pink-50/40 dark:from-pink-950/30 dark:via-[#18130F] dark:to-[#18130F]'
          }`}
        >
          {/* Row 1: Category Badge on Left, Back Button at Pojok Kanan */}
          <div className="flex items-center justify-between gap-2">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-extrabold uppercase tracking-wider border min-w-0 ${
                pageType === 'neg'
                  ? 'bg-rose-100/80 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                  : pageType === 'pos'
                  ? 'bg-emerald-100/80 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : pageType === 'pas'
                  ? 'bg-purple-100/80 dark:bg-purple-500/15 border-purple-200 dark:border-purple-500/30 text-purple-700 dark:text-purple-300'
                  : 'bg-pink-100/80 dark:bg-pink-500/15 border-pink-200 dark:border-pink-500/30 text-pink-700 dark:text-pink-300'
              }`}
            >
              {pageType === 'neg' && (
                <ArrowDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              {pageType === 'pos' && (
                <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}
              {pageType === 'net' && (
                <Scale className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0" />
              )}
              {pageType === 'pas' && (
                <Check className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
              )}
              <span>
                {pageType === 'neg'
                  ? 'Kumpulan Stok Minus'
                  : pageType === 'pos'
                  ? 'Kumpulan Stok Lebih'
                  : pageType === 'pas'
                  ? 'Kumpulan Stok Pas'
                  : 'TOTAL'}
              </span>
            </div>

            {/* Tombol Halaman Kembali di Pojok Kanan Atas */}
            <button
              type="button"
              onClick={onBackToBeranda}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-slate-900 hover:bg-pink-600 dark:bg-white dark:hover:bg-pink-500 text-white dark:text-slate-900 dark:hover:text-white text-xs font-extrabold transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Kembali</span>
              <span className="hidden sm:inline">ke Beranda</span>
            </button>
          </div>

          {/* Row 2: Big Real Number + Count on Left (for neg/pos/pas), Period & Ubah Tanggal on Right */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {pageType !== 'net' ? (
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
                <div
                  className={`text-lg sm:text-2xl font-black font-mono tabular-nums leading-tight break-words ${
                    pageType === 'neg'
                      ? 'text-red-700 dark:text-red-500'
                      : pageType === 'pos'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-purple-600 dark:text-purple-400'
                  }`}
                >
                  {pageType === 'neg'
                    ? `−${formatRupiah(Math.abs(summary.totalNeg))}`
                    : pageType === 'pos'
                    ? `+${formatRupiah(Math.abs(summary.totalPos))}`
                    : `${exactRowAccPct}% (${summary.pasProductCount} Barang Pas)`}
                </div>

                <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {itemsForPage.length} barang{' '}
                  {pageType === 'neg'
                    ? 'minus'
                    : pageType === 'pos'
                    ? 'lebih'
                    : 'pas'}
                </span>
              </div>
            ) : (
              <div className="text-xs sm:text-sm font-bold text-slate-600 dark:text-[#96ACC0]">
                Ringkasan Selisih Stok Lebih &amp; Stok Minus
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {pageType === 'pas' && (
                <div className="inline-flex rounded-xl p-0.5 bg-white dark:bg-[#130E0B] border border-slate-200 dark:border-[#352E28]">
                  <button
                    type="button"
                    onClick={() => setPasScope('pasProducts')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      pasScope === 'pasProducts'
                        ? 'wizzmie-pink-pill text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Barang Pas ({summary.pasProductCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasScope('allPasEvents')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      pasScope === 'allPasEvents'
                        ? 'wizzmie-pink-pill text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Semua Tgl Pas ({everPasProductTotalCount})
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onOpenRangePicker}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-pink-50 dark:bg-[#130E0B] dark:hover:bg-white/10 border border-slate-200 dark:border-[#352E28] text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <CalendarRange className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0" />
                <span>{periodLabel}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Filter & Search Toolbar (Hanya untuk Stok Minus, Stok Lebih, dan Stok Pas) */}
        {pageType !== 'net' && (
          <div className="bg-slate-50/90 dark:bg-[#130E0B]/95 border-t border-slate-200/80 dark:border-[#2E2722] px-3 py-2.5 sm:px-4 sm:py-3 space-y-2">
            <div className="grid grid-cols-2 lg:grid-cols-12 gap-2">
              {/* Search Box: Full width on HP (col-span-2), 6 cols on Laptop */}
              <div className="col-span-2 lg:col-span-6 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama barang, kode, atau bagian..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-[#37302A] bg-white dark:bg-[#18130F] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500"
                />
              </div>

              {/* Semua Bagian: Left col on HP (col-span-1), 3 cols on Laptop */}
              <div className="col-span-1 lg:col-span-3">
                <select
                  aria-label="Filter bagian"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-2 sm:px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-[#37302A] bg-white dark:bg-[#18130F] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 cursor-pointer"
                >
                  <option value="ALL">
                    Semua Bagian ({itemsForPage.length})
                  </option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Minus Terbesar: Right col on HP (col-span-1), 3 cols on Laptop */}
              <div className="col-span-1 lg:col-span-3">
                <select
                  aria-label="Urutkan"
                  value={sortOrder}
                  onChange={(e) =>
                    setSortOrder(e.target.value as 'largest' | 'name')
                  }
                  className="w-full px-2 sm:px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-[#37302A] bg-white dark:bg-[#18130F] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 cursor-pointer"
                >
                  <option value="largest">
                    {pageType === 'neg'
                      ? 'Minus Terbesar'
                      : pageType === 'pos'
                      ? 'Lebih Terbesar'
                      : pageType === 'pas'
                      ? 'Hari Pas Terbanyak'
                      : 'Selisih Terbesar'}
                  </option>
                  <option value="name">Nama Barang (A–Z)</option>
                </select>
              </div>
            </div>

            {/* Slim Live Total Verification Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
              <span>
                Menampilkan <strong>{filteredItems.length}</strong> dari{' '}
                <strong>{itemsForPage.length} barang</strong>
              </span>
              <span className="font-mono font-bold tabular-nums">
                Total Daftar Ini:{' '}
                <strong
                  className={
                    pageType === 'neg'
                      ? 'text-red-700 dark:text-red-500'
                      : pageType === 'pos'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : pageType === 'pas'
                      ? 'text-purple-600 dark:text-purple-400'
                      : filteredTotalVal < -0.5
                      ? 'text-red-700 dark:text-red-500'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                >
                  {pageType === 'pas'
                    ? 'Pas Rp 0'
                    : `${sign(filteredTotalVal)}${formatRupiah(
                        Math.abs(filteredTotalVal)
                      )}`}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>
      </div>

      {/* Isi Halaman: Untuk TOTAL (pageType === 'net') hanya menampilkan Total Angka Lebih, Minus, dan TOTAL tanpa daftar barang */}
      {pageType === 'net' ? (
        <div className="rounded-[22px] bg-white dark:bg-[#1A1417] border border-slate-200/90 dark:border-[#3A2E35] p-4 sm:p-6 shadow-xs space-y-4">
          {/* Baris Atas: Stok Lebih & Stok Minus */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {/* Kartu Stok Lebih */}
            <div className="rounded-2xl border border-emerald-200/90 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-950/15 p-4 sm:p-5 flex items-stretch gap-3">
              <span
                aria-hidden="true"
                className="w-1.5 sm:w-2 rounded-full bg-emerald-500 shrink-0 my-0.5"
              />
              <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#96ACC0]">
                    Stok Lebih
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-500/15 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    <ArrowUp className="w-3 h-3 shrink-0" />
                    {summary.posProductCount} barang lebih
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 leading-tight break-words">
                  +{formatRupiah(Math.abs(summary.totalPos))}
                </div>
              </div>
            </div>

            {/* Kartu Stok Minus */}
            <div className="rounded-2xl border border-red-200/90 dark:border-red-500/25 bg-red-50/40 dark:bg-red-950/15 p-4 sm:p-5 flex items-stretch gap-3">
              <span
                aria-hidden="true"
                className="w-1.5 sm:w-2 rounded-full bg-red-700 dark:bg-red-500 shrink-0 my-0.5"
              />
              <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#96ACC0]">
                    Stok Minus
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100/80 dark:bg-red-500/15 text-[11px] font-bold text-red-700 dark:text-red-400">
                    <ArrowDown className="w-3 h-3 shrink-0" />
                    {summary.negProductCount} barang minus
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-red-700 dark:text-red-500 leading-tight break-words">
                  −{formatRupiah(Math.abs(summary.totalNeg))}
                </div>
              </div>
            </div>
          </div>

          {/* Kotak Bawah: TOTAL */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50/80 dark:bg-white/[0.03] p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
              <div className="flex items-stretch gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-1.5 sm:w-2 rounded-full bg-gradient-to-b from-purple-600 to-fuchsia-600 shrink-0 my-0.5"
                />
                <div className="min-w-0">
                  <div className="text-base sm:text-lg font-extrabold uppercase tracking-wider text-slate-900 dark:text-white leading-tight">
                    TOTAL
                  </div>
                  <div className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-500 dark:text-[#96ACC0]">
                    Stok Lebih dikurangi Stok Minus
                  </div>
                </div>
              </div>

              <div
                className={`text-2xl sm:text-3xl font-black font-mono tabular-nums leading-tight break-words sm:text-right ${
                  summary.netTotal < -0.5
                    ? 'text-red-700 dark:text-red-500'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {sign(summary.netTotal)}
                {formatRupiah(Math.abs(summary.netTotal))}
              </div>
            </div>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-slate-200 dark:border-[#352E28] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Tidak ada barang yang cocok dengan pencarian atau filter ini.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const s = item.stat;
            const isExpanded = Boolean(expandedProducts[s.name]);
            const sysLabel = formatQtyMap(item.sysByUnit, s.name);
            const opLabel = formatQtyMap(item.opByUnit, s.name);
            const diffEntries = Object.entries(item.diffByUnit).filter(
              ([, val]) => Math.abs(val) > 1e-9
            );
            const diffPrimaryLines: string[] = [];
            const diffSecondaryLines: string[] = [];

            if (pageType === 'pas' || !diffEntries.length) {
              diffPrimaryLines.push('Pas 0');
            } else {
              for (const [unit, val] of diffEntries) {
                const isNeg = val < -1e-9;
                const wordPrefix = isNeg ? 'Minus -' : 'Lebih +';
                const signToken = isNeg ? '- ' : '+ ';
                diffPrimaryLines.push(`${wordPrefix}${formatQty(val)} ${unit}`);

                const compactEquiv = formatCompactContainerDiff(
                  val,
                  unit,
                  s.name
                ).replace(/^[-+]\s*/, '');
                if (compactEquiv) {
                  const signedParts = compactEquiv
                    .split(' / ')
                    .map((part) => `${signToken}${part.trim()}`)
                    .join(' / ');
                  diffSecondaryLines.push(`(${signedParts})`);
                }
              }
            }

            const diffPrimaryText = diffPrimaryLines.join(', ');
            const diffSecondaryText = diffSecondaryLines.join(', ');
            const diffColorClass =
              pageType === 'neg'
                ? 'text-red-700 dark:text-red-500'
                : pageType === 'pos'
                ? 'text-emerald-600 dark:text-emerald-400'
                : pageType === 'pas'
                ? 'text-purple-600 dark:text-purple-400'
                : item.displayVal < -0.5
                ? 'text-red-700 dark:text-red-500'
                : item.displayVal > 0.5
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500';
            const priceSign =
              item.displayVal < -0.5 ? '-' : item.displayVal > 0.5 ? '+' : '';
            const priceLabel =
              pageType === 'pas'
                ? 'Pas Rp 0'
                : `${priceSign}${formatRupiah(Math.abs(item.displayVal))}`;

            return (
              <div
                key={s.name}
                className="rounded-[22px] bg-white dark:bg-[#1A1417] border border-slate-200/90 dark:border-[#3A2E35] overflow-hidden shadow-xs"
              >
                <div className="p-4 sm:p-5 space-y-3">
                  {/* Top Header: Left (Purple Bar + Name on Top, Code | Category Below) & Top Right (Minus -14,3 KG on Top, (- 1,19 Dus / - 7,15 Pack) Below) */}
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: Vertical Purple Accent Bar + Product Name + Code | Category */}
                    <div className="flex items-stretch gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <span
                        aria-hidden="true"
                        className="w-1.5 sm:w-2 rounded-full bg-gradient-to-b from-purple-600 to-fuchsia-600 shrink-0 my-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-base sm:text-xl text-slate-900 dark:text-white leading-tight break-words">
                          {s.name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-base font-semibold text-slate-500 dark:text-[#96ACC0] leading-snug">
                          {s.code && (
                            <>
                              <span>{s.code}</span>
                              <span
                                aria-hidden="true"
                                className="text-slate-400 dark:text-white/40 select-none"
                              >
                                |
                              </span>
                            </>
                          )}
                          <span>{s.category}</span>
                        </div>
                      </div>
                    </div>

                    {/* Top Right (Pojok Kanan Atas): Primary Diff Qty on Top, Container Conversion Below */}
                    <div className="text-right shrink-0 max-w-[54%] sm:max-w-none">
                      <div
                        className={`font-extrabold text-base sm:text-xl leading-tight tabular-nums break-words ${diffColorClass}`}
                      >
                        {diffPrimaryText}
                      </div>
                      {diffSecondaryText && (
                        <div
                          className={`mt-1 font-extrabold text-xs sm:text-sm leading-snug tabular-nums break-words ${diffColorClass}`}
                        >
                          {diffSecondaryText}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Line 3: Inner Framed Box (SISTEM ESB | HITUNGAN GUDANG + Divider + Lihat tanggal pill & MINUSAN HARGA) */}
                  <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.02] p-3.5 sm:p-4">
                    <div className="grid grid-cols-2 gap-3 sm:gap-6 items-start">
                      <div className="min-w-0">
                        <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#96ACC0]">
                          SISTEM ESB
                        </div>
                        <div className="mt-1 text-xs sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                          {sysLabel}
                        </div>
                      </div>

                      <div className="min-w-0 border-l border-slate-300 dark:border-white/20 pl-3.5 sm:pl-6">
                        <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#96ACC0]">
                          HITUNGAN GUDANG
                        </div>
                        <div className="mt-1 text-xs sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                          {opLabel}
                        </div>
                      </div>
                    </div>

                    <div className="my-3 border-t border-slate-200 dark:border-white/15" />

                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedProducts((prev) => ({
                            ...prev,
                            [s.name]: !prev[s.name],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-slate-800 dark:text-slate-100 hover:text-pink-600 dark:hover:text-pink-400 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        <span>
                          Lihat tanggal{' '}
                          {pageType === 'neg'
                            ? 'minus'
                            : pageType === 'pos'
                            ? 'lebih'
                            : pageType === 'pas'
                            ? 'pas'
                            : ''}{' '}
                          ( {item.entries.length} hari )
                        </span>
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        )}
                      </button>

                      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-6 flex-1 min-w-[180px]">
                        <span className="text-[11px] sm:text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-[#96ACC0]">
                          {pageType === 'neg'
                            ? 'MINUSAN HARGA'
                            : pageType === 'pos'
                            ? 'KELEBIHAN HARGA'
                            : pageType === 'pas'
                            ? 'STATUS HARGA'
                            : 'SELISIH HARGA'}
                        </span>
                        <span
                          className={`text-sm sm:text-xl font-extrabold tabular-nums break-words ${
                            pageType === 'neg'
                              ? 'text-red-700 dark:text-red-500'
                              : pageType === 'pos'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : pageType === 'pas'
                              ? 'text-purple-600 dark:text-purple-400'
                              : item.displayVal < -0.5
                              ? 'text-red-700 dark:text-red-500'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {priceLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expanded Per-Date Rows (Minusan Barang on Top, Minusan Harga at Bottom, Zero Truncation on Mobile) */}
                {isExpanded && (
                  <div className="border-t border-slate-200 dark:border-[#352E28] bg-slate-50/80 dark:bg-[#130E0B] divide-y divide-slate-200/80 dark:divide-[#29221D]">
                    {item.entries.map((entry, eIdx) => {
                      const r = entry.meta.row;
                      const unit = r[1];
                      const packNote = formatPackEquivalent(
                        Math.abs(r[4]),
                        unit,
                        r[0]
                      );
                      const rowState =
                        r[4] < -1e-9 || r[6] < -0.5
                          ? 'neg'
                          : r[4] > 1e-9 || r[6] > 0.5
                          ? 'pos'
                          : 'pas';

                      return (
                        <div
                          key={`${entry.date}-${eIdx}`}
                          className="p-3 sm:px-4 sm:py-3 space-y-2 text-xs"
                        >
                          {/* Row Header: Date + Unit Price on left, Minusan/Selisih Barang on right */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={() => onOpenDayInHarian(entry.date)}
                                className="inline-flex items-center gap-1 font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white hover:text-pink-600 underline decoration-dotted cursor-pointer"
                              >
                                <span>{formatDateId(entry.date)}</span>
                              </button>
                              {r[5] > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1E1813] border border-slate-200/80 dark:border-[#352E28] text-[10px] sm:text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                  Harga {formatRupiah(r[5])}/{unit}
                                </span>
                              )}
                            </div>

                            <div
                              className={`font-mono font-black text-xs sm:text-sm tabular-nums break-words ${
                                rowState === 'neg'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : rowState === 'pos'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-purple-600 dark:text-purple-400'
                              }`}
                            >
                              {rowState === 'neg'
                                ? `Minus ${formatQty(r[4])} ${unit}`
                                : rowState === 'pos'
                                ? `Lebih ${formatQty(r[4])} ${unit}`
                                : `Pas 0 ${unit}`}
                              {packNote ? ` (${packNote})` : ''}
                            </div>
                          </div>

                          {/* Row Bottom Grid: Sistem ESB | Hitungan Gudang | Minusan Harga di Bawah */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 rounded-xl bg-white dark:bg-[#1A1410] border border-slate-200/70 dark:border-[#2C2520] p-2.5 font-mono tabular-nums">
                            <div className="min-w-0">
                              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Sistem ESB
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                                {formatQty(r[2])} {unit}
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Hitungan Gudang
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                                {formatQty(r[3])} {unit}
                              </div>
                            </div>

                            <div className="col-span-2 sm:col-span-1 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-[#2C2520] flex sm:block items-center justify-between gap-2 sm:text-right">
                              <div className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                {rowState === 'neg'
                                  ? 'Minusan Harga'
                                  : rowState === 'pos'
                                  ? 'Kelebihan Harga'
                                  : 'Status Harga'}
                              </div>
                              <div
                                className={`text-xs sm:text-sm font-black sm:mt-0.5 break-words ${
                                  rowState === 'neg'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : rowState === 'pos'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-purple-600 dark:text-purple-400'
                                }`}
                              >
                                {rowState === 'neg'
                                  ? `−${formatRupiah(Math.abs(r[6]))}`
                                  : rowState === 'pos'
                                  ? `+${formatRupiah(Math.abs(r[6]))}`
                                  : 'Rp 0'}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
