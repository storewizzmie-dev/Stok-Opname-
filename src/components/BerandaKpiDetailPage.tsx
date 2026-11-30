// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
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
      <div className="sticky top-2 sm:top-3 z-30 rounded-2xl bg-white/95 dark:bg-[#18130F]/95 backdrop-blur-md border border-slate-200/90 dark:border-[#352E28] shadow-md overflow-hidden">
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
                  : 'Hasil Gabungan'}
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

          {/* Row 2: Big Real Number + Count on Left, Period & Ubah Tanggal on Right */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
              <div
                className={`text-lg sm:text-2xl font-black font-mono tabular-nums leading-tight break-words ${
                  pageType === 'neg'
                    ? 'text-rose-600 dark:text-rose-400'
                    : pageType === 'pos'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : pageType === 'pas'
                    ? 'text-purple-600 dark:text-purple-400'
                    : summary.netTotal < -0.5
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {pageType === 'neg'
                  ? `−${formatRupiah(Math.abs(summary.totalNeg))}`
                  : pageType === 'pos'
                  ? `+${formatRupiah(Math.abs(summary.totalPos))}`
                  : pageType === 'pas'
                  ? `${exactRowAccPct}% (${summary.pasProductCount} Barang Pas)`
                  : `${sign(summary.netTotal)}${formatRupiah(
                      Math.abs(summary.netTotal)
                    )}`}
              </div>

              <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300">
                {itemsForPage.length} barang{' '}
                {pageType === 'neg'
                  ? 'minus'
                  : pageType === 'pos'
                  ? 'lebih'
                  : pageType === 'pas'
                  ? 'pas'
                  : ''}
              </span>
            </div>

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

          {/* Compact Formula Strip when viewing Hasil Gabungan */}
          {pageType === 'net' && (
            <div className="mt-2.5 pt-2 border-t border-pink-200/70 dark:border-pink-900/40 grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs font-mono tabular-nums">
              <div className="rounded-xl bg-white/90 dark:bg-[#130E0B] px-2.5 py-1.5 border border-emerald-200 dark:border-emerald-900/50 flex sm:block items-center justify-between gap-2">
                <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                  1. Stok Lebih
                </div>
                <div className="font-black text-emerald-600 dark:text-emerald-400">
                  +{formatRupiah(Math.abs(summary.totalPos))}
                </div>
              </div>
              <div className="rounded-xl bg-white/90 dark:bg-[#130E0B] px-2.5 py-1.5 border border-rose-200 dark:border-rose-900/50 flex sm:block items-center justify-between gap-2">
                <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                  2. Stok Minus
                </div>
                <div className="font-black text-rose-600 dark:text-rose-400">
                  −{formatRupiah(Math.abs(summary.totalNeg))}
                </div>
              </div>
              <div className="rounded-xl bg-white/90 dark:bg-[#130E0B] px-2.5 py-1.5 border border-pink-300 dark:border-pink-500/40 flex sm:block items-center justify-between gap-2">
                <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                  3. Hasil Gabungan
                </div>
                <div
                  className={`font-black ${
                    summary.netTotal < -0.5
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {sign(summary.netTotal)}
                  {formatRupiah(Math.abs(summary.netTotal))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Filter & Search Toolbar (Kolom Pencarian, Semua Bagian, Minus Terbesar) */}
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
                    ? 'text-rose-600 dark:text-rose-400'
                    : pageType === 'pos'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : pageType === 'pas'
                    ? 'text-purple-600 dark:text-purple-400'
                    : filteredTotalVal < -0.5
                    ? 'text-rose-600 dark:text-rose-400'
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
      </div>

      {/* Product List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-slate-200 dark:border-[#352E28] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Tidak ada barang yang cocok dengan pencarian atau filter ini.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item, idx) => {
            const s = item.stat;
            const isExpanded = Boolean(expandedProducts[s.name]);
            const sysLabel = formatQtyMap(item.sysByUnit, s.name);
            const opLabel = formatQtyMap(item.opByUnit, s.name);
            const diffQtyLabel =
              pageType === 'pas'
                ? 'Pas 0'
                : formatQtyMap(item.diffByUnit, s.name, true);
            const priceLabel =
              pageType === 'pas'
                ? 'Pas Rp 0'
                : `${sign(item.displayVal)}${formatRupiah(
                    Math.abs(item.displayVal)
                  )}`;

            return (
              <div
                key={s.name}
                className="rounded-2xl bg-white dark:bg-[#18130F] border border-slate-200 dark:border-[#352E28] overflow-hidden shadow-2xs"
              >
                <div className="p-3.5 sm:p-4 space-y-3">
                  {/* Top Row: Rank + Name on Left, Minusan/Selisih Barang (Kuantitas) on Right */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-mono font-extrabold text-[11px] sm:text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug break-words">
                          {s.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {s.code && (
                            <span className="font-mono font-bold text-pink-600 dark:text-pink-400">
                              {s.code}
                            </span>
                          )}
                          <span>Bagian: {s.category}</span>
                        </div>
                      </div>
                    </div>

                    {/* Top Right (or full visible badge on mobile): Minusan / Selisih Barang */}
                    <div className="pl-8 sm:pl-0 sm:text-right font-mono tabular-nums">
                      <div
                        className={`text-xs sm:text-base font-black break-words ${
                          pageType === 'neg'
                            ? 'text-rose-600 dark:text-rose-400'
                            : pageType === 'pos'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pageType === 'pas'
                            ? 'text-purple-600 dark:text-purple-400'
                            : item.displayVal < -0.5
                            ? 'text-rose-600 dark:text-rose-400'
                            : item.displayVal > 0.5
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {diffQtyLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.entries.length} tanggal{' '}
                        {pageType === 'neg'
                          ? 'minus'
                          : pageType === 'pos'
                          ? 'lebih'
                          : pageType === 'pas'
                          ? 'pas'
                          : 'tercatat'}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Metrics Grid: Sistem ESB, Hitungan Gudang, dan Minusan Harga di Bawah (Zero Truncation on Mobile) */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-[#130E0B] border border-slate-200/80 dark:border-[#312A25] px-3 py-2 min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                        Sistem ESB
                      </div>
                      <div className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums break-words">
                        {sysLabel}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-[#130E0B] border border-slate-200/80 dark:border-[#312A25] px-3 py-2 min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                        Hitungan Gudang
                      </div>
                      <div className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums break-words">
                        {opLabel}
                      </div>
                    </div>

                    {/* Minusan Harga di Bawah (Full width on mobile so never cut off, 3rd col on desktop) */}
                    <div
                      className={`col-span-2 sm:col-span-1 rounded-xl border px-3 py-2 min-w-0 flex sm:block items-center justify-between gap-2 ${
                        pageType === 'neg'
                          ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/50'
                          : pageType === 'pos'
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/50'
                          : pageType === 'pas'
                          ? 'bg-purple-50/70 dark:bg-purple-950/25 border-purple-200 dark:border-purple-900/50'
                          : 'bg-pink-50/70 dark:bg-pink-950/25 border-pink-200 dark:border-pink-900/50'
                      }`}
                    >
                      <div className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300 font-bold">
                        {pageType === 'neg'
                          ? 'Minusan Harga'
                          : pageType === 'pos'
                          ? 'Kelebihan Harga'
                          : pageType === 'pas'
                          ? 'Status Harga'
                          : 'Selisih Harga'}
                      </div>
                      <div
                        className={`font-mono font-black text-sm sm:text-base sm:mt-0.5 tabular-nums break-words ${
                          pageType === 'neg'
                            ? 'text-rose-600 dark:text-rose-400'
                            : pageType === 'pos'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pageType === 'pas'
                            ? 'text-purple-600 dark:text-purple-400'
                            : item.displayVal < -0.5
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {priceLabel}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProducts((prev) => ({
                          ...prev,
                          [s.name]: !prev[s.name],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-pink-50 dark:bg-white/5 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0" />
                      <span>
                        Lihat Tanggal{' '}
                        {pageType === 'neg'
                          ? 'Minus'
                          : pageType === 'pos'
                          ? 'Lebih'
                          : pageType === 'pas'
                          ? 'Pas'
                          : ''}{' '}
                        ({item.entries.length} hari)
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenProductInCekBarang(s.name)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-pink-600 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-500/10 transition-colors cursor-pointer"
                    >
                      <span>Buka di Cek Barang</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </button>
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
