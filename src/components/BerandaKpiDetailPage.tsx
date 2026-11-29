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
    <div className="space-y-4">
      {/* Sticky Top Navigation & Period Bar (Stays fixed in position when scrolling) */}
      <div className="sticky top-[3.75rem] md:top-[3.25rem] z-30 rounded-2xl bg-white/95 dark:bg-[#18130F]/95 backdrop-blur-md border border-slate-200 dark:border-[#352E28] p-3 sm:p-4 flex items-center justify-between gap-2 shadow-sm">
        <button
          type="button"
          onClick={onBackToBeranda}
          className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-pink-50 dark:bg-white/5 dark:hover:bg-white/10 text-xs sm:text-sm font-extrabold text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />
          <span>Kembali ke Beranda</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
            Periode:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {periodLabel}
            </strong>
          </span>
          <button
            type="button"
            onClick={onOpenRangePicker}
            className="v2-ghost shrink-0"
          >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>Ubah Tanggal</span>
          </button>
        </div>
      </div>

      {/* Main Hero Banner for Selected KPI Page */}
      <div
        className={`rounded-2xl p-4 sm:p-5 border shadow-xs ${
          pageType === 'neg'
            ? 'bg-rose-50/80 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/50'
            : pageType === 'pos'
            ? 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/50'
            : pageType === 'pas'
            ? 'bg-purple-50/80 dark:bg-purple-950/25 border-purple-200 dark:border-purple-900/50'
            : 'bg-pink-50/80 dark:bg-pink-950/25 border-pink-200 dark:border-pink-900/50'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {pageType === 'neg' && (
                <ArrowDown className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              {pageType === 'pos' && (
                <ArrowUp className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              {pageType === 'net' && (
                <Scale className="w-4 h-4 text-pink-600 shrink-0" />
              )}
              {pageType === 'pas' && (
                <Check className="w-4 h-4 text-purple-600 shrink-0" />
              )}
              <span>
                {pageType === 'neg'
                  ? 'Halaman Khusus Data Barang Kekurangan Stok (Minus Saja)'
                  : pageType === 'pos'
                  ? 'Halaman Khusus Data Barang Kelebihan Stok (Lebih Saja)'
                  : pageType === 'pas'
                  ? 'Halaman Khusus Data Barang Stok Pas (Selisih Rp 0 Saja)'
                  : 'Halaman Rincian Hasil Gabungan (Lebih + Minus)'}
              </span>
            </div>

            <div
              className={`text-xl sm:text-3xl font-black font-mono tabular-nums ${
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
                ? `${exactRowAccPct}% (${summary.pasProductCount} Barang Pas · Rp 0)`
                : `${sign(summary.netTotal)}${formatRupiah(
                    Math.abs(summary.netTotal)
                  )}`}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {pageType === 'neg' &&
                `Menampilkan khusus ${itemsForPage.length} barang yang mengalami minus (${totalMatchingRowsCount} catatan tanggal minus).`}
              {pageType === 'pos' &&
                `Menampilkan khusus ${itemsForPage.length} barang yang mengalami kelebihan stok (${totalMatchingRowsCount} catatan tanggal lebih).`}
              {pageType === 'pas' &&
                `Menampilkan khusus barang yang stoknya pas (Hitungan Gudang = Sistem ESB, Selisih Rp 0). Akurasi pengecekan: ${summary.totalPasRowsCount} dari ${summary.totalRowsCount} catatan (${exactRowAccPct}%), atau ${summary.pasProductCount} dari ${totalUniqueProducts} barang pas bersih (${exactProdAccPct}%).`}
              {pageType === 'net' &&
                `Total Kelebihan (+${formatRupiah(
                  Math.abs(summary.totalPos)
                )}) dikurangi Total Kekurangan (−${formatRupiah(
                  Math.abs(summary.totalNeg)
                )}) = ${sign(summary.netTotal)}${formatRupiah(
                  Math.abs(summary.netTotal)
                )}.`}
            </p>
          </div>

          {pageType === 'pas' && (
            <div className="inline-flex rounded-xl p-1 bg-white dark:bg-[#130E0B] border border-slate-200 dark:border-[#352E28] shrink-0 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setPasScope('pasProducts')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  pasScope === 'allPasEvents'
                    ? 'wizzmie-pink-pill text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Semua Tanggal Pas ({everPasProductTotalCount})
              </button>
            </div>
          )}
        </div>

        {/* Formula box when viewing Hasil Gabungan */}
        {pageType === 'net' && (
          <div className="mt-4 pt-3.5 border-t border-pink-200/70 dark:border-pink-900/40 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
            <div className="rounded-xl bg-white dark:bg-[#130E0B] p-3 border border-emerald-200 dark:border-emerald-900/50">
              <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                1. Total Kelebihan Stok
              </div>
              <div className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                +{formatRupiah(Math.abs(summary.totalPos))}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#130E0B] p-3 border border-rose-200 dark:border-rose-900/50">
              <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                2. Total Kekurangan Stok
              </div>
              <div className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">
                −{formatRupiah(Math.abs(summary.totalNeg))}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#130E0B] p-3 border border-pink-300 dark:border-pink-500/40">
              <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                3. Hasil Gabungan Bersih
              </div>
              <div
                className={`text-sm sm:text-base font-black mt-0.5 ${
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

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-slate-200 dark:border-[#352E28] p-3.5 sm:p-4 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang, kode, atau bagian..."
              className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter bagian"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 cursor-pointer"
            >
              <option value="ALL">Semua Bagian ({itemsForPage.length})</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Urutkan"
              value={sortOrder}
              onChange={(e) =>
                setSortOrder(e.target.value as 'largest' | 'name')
              }
              className="w-full px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 cursor-pointer"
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

        {/* Live Total Verification Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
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
                ? '0 (Pas)'
                : formatQtyMap(item.diffByUnit, s.name, true);

            return (
              <div
                key={s.name}
                className="rounded-2xl bg-white dark:bg-[#18130F] border border-slate-200 dark:border-[#352E28] overflow-hidden shadow-2xs"
              >
                <div className="p-3 sm:p-4 space-y-2.5">
                  {/* Top Row: Rank + Name + Exact Value */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-mono font-extrabold text-[11px] sm:text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-xs sm:text-base text-slate-900 dark:text-white leading-snug break-words">
                          {s.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                          {s.code && (
                            <span className="font-mono font-bold text-pink-600 dark:text-pink-400">
                              {s.code}
                            </span>
                          )}
                          <span>Bagian: {s.category}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 font-mono tabular-nums whitespace-nowrap">
                      <div
                        className={`text-xs sm:text-base font-black ${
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
                        {pageType === 'pas'
                          ? 'Pas Rp 0'
                          : `${sign(item.displayVal)}${formatRupiah(
                              Math.abs(item.displayVal)
                            )}`}
                      </div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.entries.length} tanggal{' '}
                        {pageType === 'neg'
                          ? 'minus'
                          : pageType === 'pos'
                          ? 'lebih'
                          : pageType === 'pas'
                          ? 'pas'
                          : 'catat'}
                      </div>
                    </div>
                  </div>

                  {/* Precision 3-Column Metrics Grid (Fits cleanly on mobile & desktop) */}
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-[#130E0B] border border-slate-200/80 dark:border-[#312A25] px-2.5 sm:px-3 py-2 min-w-0">
                      <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold truncate">
                        Sistem ESB
                      </div>
                      <div className="font-mono font-bold text-[11px] sm:text-xs text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                        {sysLabel}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-[#130E0B] border border-slate-200/80 dark:border-[#312A25] px-2.5 sm:px-3 py-2 min-w-0">
                      <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold truncate">
                        Hitungan Gudang
                      </div>
                      <div className="font-mono font-bold text-[11px] sm:text-xs text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                        {opLabel}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-[#130E0B] border border-slate-200/80 dark:border-[#312A25] px-2.5 sm:px-3 py-2 min-w-0 text-right">
                      <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold truncate">
                        {pageType === 'neg'
                          ? 'Total Minus'
                          : pageType === 'pos'
                          ? 'Total Lebih'
                          : pageType === 'pas'
                          ? 'Selisih'
                          : 'Selisih Bersih'}
                      </div>
                      <div
                        className={`font-mono font-bold text-[11px] sm:text-xs mt-0.5 tabular-nums truncate ${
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
                        {diffQtyLabel}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProducts((prev) => ({
                          ...prev,
                          [s.name]: !prev[s.name],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-pink-50 dark:bg-white/5 dark:hover:bg-white/10 text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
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
                        ({item.entries.length} catatan)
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
                      className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-pink-600 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-500/10 transition-colors cursor-pointer shrink-0"
                    >
                      <span>Buka di Cek Barang</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </div>

                {/* Expanded Per-Date Rows (Strictly filtered & precision-aligned for mobile) */}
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
                          {/* Row Header: Date + Unit Price on left, Rupiah Diff on right */}
                          <div className="flex items-center justify-between gap-2">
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
                              className={`font-mono font-black text-xs sm:text-sm tabular-nums whitespace-nowrap shrink-0 ${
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

                          {/* Row 3-Column Aligned Numbers: Sistem ESB | Hitungan Gudang | Selisih */}
                          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 rounded-xl bg-white dark:bg-[#1A1410] border border-slate-200/70 dark:border-[#2C2520] px-2.5 sm:px-3 py-2 font-mono tabular-nums">
                            <div className="min-w-0">
                              <div className="text-[9px] sm:text-[10px] font-sans font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Sistem ESB
                              </div>
                              <div className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                                {formatQty(r[2])} {unit}
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="text-[9px] sm:text-[10px] font-sans font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Hitungan Gudang
                              </div>
                              <div className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                                {formatQty(r[3])} {unit}
                              </div>
                            </div>

                            <div className="min-w-0 text-right">
                              <div className="text-[9px] sm:text-[10px] font-sans font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Selisih
                              </div>
                              <div
                                className={`text-[11px] sm:text-xs font-extrabold mt-0.5 truncate ${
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
                              </div>
                              {packNote && (
                                <div className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400 truncate">
                                  ({packNote})
                                </div>
                              )}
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
