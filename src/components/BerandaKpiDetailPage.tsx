import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Search,
  X,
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
  onChangePageType,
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
  const [selectedItem, setSelectedItem] = useState<FilteredProductEntry | null>(
    null
  );

  useEffect(() => {
    setSearch('');
    setCategoryFilter('ALL');
    setSortOrder(pageType === 'pas' ? 'name' : 'largest');
    setSelectedItem(null);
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

  const { itemsForPage, totalMatchingRowsCount } = useMemo(() => {
    const map: Record<string, FilteredProductEntry> = {};
    let rowCount = 0;

    for (const [name, stat] of Object.entries(summary.productMap)) {
      if (pageType === 'neg' && stat.negVal >= -0.5) continue;
      if (pageType === 'pos' && stat.posVal <= 0.5) continue;
      if (pageType === 'pas') {
        if (pasScope === 'pasProducts') {
          if (Math.abs(stat.netVal) > 0.5) continue;
        } else if (stat.pasDays <= 0) {
          continue;
        }
      }
      if (pageType === 'net' && Math.abs(stat.netVal) <= 0.5) continue;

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
        const target = map[r[0]];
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

    return {
      itemsForPage: Object.values(map),
      totalMatchingRowsCount: rowCount,
    };
  }, [summary, data, pageType, pasScope]);

  const activeDailyRows = useMemo(() => {
    const activeSet = new Set(summary.activeDates);
    return summary.dailyStats.filter((d) => activeSet.has(d.date));
  }, [summary]);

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
      if (pageType === 'neg') return a.displayVal - b.displayVal;
      if (pageType === 'pos') return b.displayVal - a.displayVal;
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

  const pageTitle =
    pageType === 'neg'
      ? 'Buku Pembantu Defisit Stok (Minus)'
      : pageType === 'pos'
      ? 'Buku Pembantu Surplus Stok (Lebih)'
      : pageType === 'pas'
      ? 'Daftar Item Sesuai Opname (Pas)'
      : 'Laporan Rekonsiliasi Selisih Bersih';

  const pageTabs: { id: BerandaKpiPageType; label: string; count: number }[] = [
    { id: 'neg', label: 'Defisit', count: summary.negProductCount },
    { id: 'pos', label: 'Surplus', count: summary.posProductCount },
    { id: 'net', label: 'Rekonsiliasi', count: summary.activeDates.length },
    { id: 'pas', label: 'Sesuai (Pas)', count: summary.pasProductCount },
  ];

  return (
    <div className="acct-root space-y-5 pb-6">
      {/* ================= STICKY ACCOUNTING TOPBAR ================= */}
      <div className="acct-sticky-bar sticky top-0 z-30 -mt-4 sm:-mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToBeranda}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] acct-muted truncate">
                <span>Beranda</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold acct-sec truncate">
                  {pageTitle}
                </span>
              </div>
              <h1 className="font-display font-bold text-sm sm:text-base acct-ink truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenRangePicker}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap"
            >
              <CalendarRange className="w-3.5 h-3.5 acct-muted" />
              <span>{periodLabel}</span>
            </button>
          </div>
        </div>

        {/* 4-Tab Accounting Schedule Switcher — 2x2 grid on mobile, inline on desktop */}
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="grid grid-cols-2 sm:inline-flex gap-1 p-1 rounded-lg bg-[var(--acct-surface-alt)] border acct-border">
            {pageTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                data-active={pageType === t.id}
                onClick={() => onChangePageType(t.id)}
                className="acct-seg-btn text-center"
              >
                {t.label}{' '}
                <span className="acct-num opacity-75">({t.count})</span>
              </button>
            ))}
          </div>

          <div className="text-xs acct-muted acct-num">
            {pageType === 'neg' && (
              <>
                Total Defisit:{' '}
                <strong className="acct-neg">
                  −{formatRupiah(Math.abs(summary.totalNeg))}
                </strong>
              </>
            )}
            {pageType === 'pos' && (
              <>
                Total Surplus:{' '}
                <strong className="acct-pos">
                  +{formatRupiah(Math.abs(summary.totalPos))}
                </strong>
              </>
            )}
            {pageType === 'net' && (
              <>
                Selisih Bersih:{' '}
                <strong
                  className={
                    summary.netTotal < -0.5
                      ? 'acct-neg'
                      : summary.netTotal > 0.5
                      ? 'acct-pos'
                      : 'acct-ink'
                  }
                >
                  {sign(summary.netTotal)}
                  {formatRupiah(Math.abs(summary.netTotal))}
                </strong>
              </>
            )}
            {pageType === 'pas' && (
              <>
                Akurasi Baris:{' '}
                <strong className="acct-ink">
                  {exactRowAccPct}% ({summary.pasProductCount}/
                  {totalUniqueProducts} item pas)
                </strong>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ================= RECONCILIATION STATEMENT (WHEN pageType === 'net') ================= */}
      {pageType === 'net' && (
        <div className="space-y-5">
          {/* Formal Accounting Reconciliation Statement */}
          <section className="acct-sheet overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b acct-border">
              <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                Ikhtisar Rekonsiliasi Persediaan (Surplus vs Defisit)
              </h2>
              <p className="text-xs acct-muted mt-0.5">
                Perbandingan posisi kredit (kelebihan fisik) terhadap debit
                (kekurangan fisik) untuk menentukan selisih bersih periode
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="acct-th py-2.5 pl-4 sm:pl-6 pr-2 w-24">
                      Pos
                    </th>
                    <th className="acct-th py-2.5 px-2">Keterangan</th>
                    <th className="acct-th py-2.5 px-2 text-right">
                      Jml Item
                    </th>
                    <th className="acct-th py-2.5 pl-2 pr-4 sm:pr-6 text-right">
                      Nilai (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y acct-border-subtle">
                  <tr
                    onClick={() => onChangePageType('pos')}
                    className="acct-row-hover cursor-pointer group"
                  >
                    <td className="py-3.5 pl-4 sm:pl-6 pr-2 acct-num text-xs acct-pos font-semibold">
                      KREDIT (+)
                    </td>
                    <td className="py-3.5 px-2">
                      <div className="text-[13px] font-semibold acct-ink group-hover:underline">
                        Total Surplus Stok (Hitungan Gudang &gt; Sistem ESB)
                      </div>
                      <div className="text-xs acct-muted mt-0.5">
                        Klik untuk membuka daftar rincian barang surplus
                      </div>
                    </td>
                    <td className="py-3.5 px-2 text-right acct-num text-xs acct-sec">
                      {summary.posProductCount} item
                    </td>
                    <td className="py-3.5 pl-2 pr-4 sm:pr-6 text-right acct-num text-sm font-bold acct-pos whitespace-nowrap">
                      +{formatRupiah(Math.abs(summary.totalPos))}
                    </td>
                  </tr>

                  <tr
                    onClick={() => onChangePageType('neg')}
                    className="acct-row-hover cursor-pointer group"
                  >
                    <td className="py-3.5 pl-4 sm:pl-6 pr-2 acct-num text-xs acct-neg font-semibold">
                      DEBIT (−)
                    </td>
                    <td className="py-3.5 px-2">
                      <div className="text-[13px] font-semibold acct-ink group-hover:underline">
                        Total Defisit Stok (Hitungan Gudang &lt; Sistem ESB)
                      </div>
                      <div className="text-xs acct-muted mt-0.5">
                        Klik untuk membuka daftar rincian barang defisit
                      </div>
                    </td>
                    <td className="py-3.5 px-2 text-right acct-num text-xs acct-sec">
                      {summary.negProductCount} item
                    </td>
                    <td className="py-3.5 pl-2 pr-4 sm:pr-6 text-right acct-num text-sm font-bold acct-neg whitespace-nowrap">
                      −{formatRupiah(Math.abs(summary.totalNeg))}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr
                    className="acct-double-rule"
                    style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
                  >
                    <td className="py-3.5 pl-4 sm:pl-6 pr-2 acct-num text-xs font-bold acct-ink">
                      NET
                    </td>
                    <td className="py-3.5 px-2">
                      <div className="text-[13px] font-bold acct-ink">
                        Selisih Bersih Periode (Surplus − Defisit)
                      </div>
                      <div className="text-xs acct-muted mt-0.5">
                        {summary.netTotal < -0.5
                          ? 'Posisi net defisit — total kekurangan lebih besar daripada surplus'
                          : summary.netTotal > 0.5
                          ? 'Posisi net surplus — surplus menutup defisit, namun item defisit tetap perlu diaudit'
                          : 'Seimbang tepat Rp 0'}
                      </div>
                    </td>
                    <td className="py-3.5 px-2 text-right acct-num text-xs font-bold acct-ink">
                      {totalUniqueProducts} item
                    </td>
                    <td
                      className={`py-3.5 pl-2 pr-4 sm:pr-6 text-right acct-num text-base font-bold whitespace-nowrap ${
                        summary.netTotal < -0.5
                          ? 'acct-neg'
                          : summary.netTotal > 0.5
                          ? 'acct-pos'
                          : 'acct-ink'
                      }`}
                    >
                      {sign(summary.netTotal)}
                      {formatRupiah(Math.abs(summary.netTotal))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Daily Reconciliation Ledger */}
          <section className="acct-sheet overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b acct-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                  Rekapitulasi Rekonsiliasi per Tanggal
                </h2>
                <p className="text-xs acct-muted mt-0.5">
                  Klik tanggal untuk memeriksa detail seluruh item pada laporan
                  harian
                </p>
              </div>
              <span className="acct-num text-xs acct-muted">
                {activeDailyRows.length} hari opname
              </span>
            </div>

            {/* Mobile Zero-Horizontal-Scroll Daily List */}
            <div className="md:hidden acct-divide">
              {activeDailyRows.map((d) => {
                const dailyNet = d.posVal + d.negVal;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => onOpenDayInHarian(d.date)}
                    className="acct-tap-row"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold acct-ink truncate">
                        {formatDateId(d.date)}
                      </div>
                      <div className="text-[11px] acct-muted mt-0.5 acct-num truncate">
                        {d.diffCount} selisih · {d.pasCount} pas
                        {Math.abs(d.negVal) > 0.5
                          ? ` · Kurang −${formatRupiah(Math.abs(d.negVal), false)}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`acct-num text-[13px] font-bold ${
                          dailyNet < -0.5
                            ? 'acct-neg'
                            : dailyNet > 0.5
                            ? 'acct-pos'
                            : 'acct-ink'
                        }`}
                      >
                        {sign(dailyNet)}
                        {formatRupiah(Math.abs(dailyNet), false)}
                      </span>
                      <ChevronRight className="w-4 h-4 acct-muted" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Daily Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="acct-th py-2.5 pl-6 pr-2">Tanggal Opname</th>
                    <th className="acct-th py-2.5 px-2 text-right">Selisih</th>
                    <th className="acct-th py-2.5 px-2 text-right">Pas</th>
                    <th className="acct-th py-2.5 px-2 text-right">Surplus (+)</th>
                    <th className="acct-th py-2.5 px-2 text-right">Defisit (−)</th>
                    <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                      Net Harian (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y acct-border-subtle">
                  {activeDailyRows.map((d) => {
                    const dailyNet = d.posVal + d.negVal;
                    return (
                      <tr
                        key={d.date}
                        onClick={() => onOpenDayInHarian(d.date)}
                        className="acct-row-hover cursor-pointer group"
                      >
                        <td className="py-2.5 pl-6 pr-2 text-xs font-semibold acct-ink group-hover:underline whitespace-nowrap">
                          {formatDateId(d.date)}
                        </td>
                        <td className="py-2.5 px-2 text-right acct-num text-xs acct-sec">
                          {d.diffCount}
                        </td>
                        <td className="py-2.5 px-2 text-right acct-num text-xs acct-muted">
                          {d.pasCount}
                        </td>
                        <td className="py-2.5 px-2 text-right acct-num text-xs acct-pos whitespace-nowrap">
                          {d.posVal > 0.5
                            ? `+${formatRupiah(d.posVal, false)}`
                            : 'Rp 0'}
                        </td>
                        <td className="py-2.5 px-2 text-right acct-num text-xs acct-neg whitespace-nowrap">
                          {Math.abs(d.negVal) > 0.5
                            ? `−${formatRupiah(Math.abs(d.negVal), false)}`
                            : 'Rp 0'}
                        </td>
                        <td
                          className={`py-2.5 pl-2 pr-6 text-right acct-num text-xs font-bold whitespace-nowrap ${
                            dailyNet < -0.5
                              ? 'acct-neg'
                              : dailyNet > 0.5
                              ? 'acct-pos'
                              : 'acct-ink'
                          }`}
                        >
                          {sign(dailyNet)}
                          {formatRupiah(Math.abs(dailyNet), false)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= FILTER TOOLBAR & ACCOUNTING LEDGER TABLE (ALL MODES) ================= */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b acct-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                {pageType === 'net'
                  ? 'Rincian Item dengan Selisih Bersih'
                  : 'Buku Pembantu Rincian Barang'}
              </h2>
              <p className="text-xs acct-muted mt-0.5">
                Klik baris barang untuk membuka jurnal opname per tanggal
              </p>
            </div>

            {pageType === 'pas' && (
              <div className="acct-seg">
                <button
                  type="button"
                  data-active={pasScope === 'pasProducts'}
                  onClick={() => setPasScope('pasProducts')}
                  className="acct-seg-btn"
                >
                  Item Pas ({summary.pasProductCount})
                </button>
                <button
                  type="button"
                  data-active={pasScope === 'allPasEvents'}
                  onClick={() => setPasScope('allPasEvents')}
                  className="acct-seg-btn"
                >
                  Semua Tgl Pas ({everPasProductTotalCount})
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama barang, kode SKU, atau area..."
                className="acct-input w-full pl-9 pr-8 py-2 text-xs sm:text-[13px]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 acct-muted hover:acct-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="sm:col-span-3">
              <select
                aria-label="Filter bagian"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="acct-input w-full px-3 py-2 text-xs sm:text-[13px] font-medium cursor-pointer"
              >
                <option value="ALL">
                  Semua Area ({itemsForPage.length})
                </option>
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
                className="acct-input w-full px-3 py-2 text-xs sm:text-[13px] font-medium cursor-pointer"
              >
                <option value="largest">
                  {pageType === 'neg'
                    ? 'Defisit Terbesar'
                    : pageType === 'pos'
                    ? 'Surplus Terbesar'
                    : pageType === 'pas'
                    ? 'Hari Pas Terbanyak'
                    : 'Dampak Net Terbesar'}
                </option>
                <option value="name">Nama Barang (A–Z)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs acct-muted">
            <span>
              Menampilkan{' '}
              <strong className="acct-num acct-ink">
                {filteredItems.length}
              </strong>{' '}
              dari{' '}
              <strong className="acct-num acct-ink">
                {itemsForPage.length}
              </strong>{' '}
              item ·{' '}
              <span className="acct-num">
                {totalMatchingRowsCount.toLocaleString('id-ID')} catatan harian
              </span>
            </span>
            <span className="acct-num">
              Subtotal Terfilter:{' '}
              <strong
                className={
                  pageType === 'pas'
                    ? 'acct-ink'
                    : filteredTotalVal < -0.5
                    ? 'acct-neg'
                    : filteredTotalVal > 0.5
                    ? 'acct-pos'
                    : 'acct-ink'
                }
              >
                {pageType === 'pas'
                  ? 'Rp 0 (Sesuai)'
                  : `${sign(filteredTotalVal)}${formatRupiah(
                      Math.abs(filteredTotalVal)
                    )}`}
              </strong>
            </span>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs acct-muted">
            Tidak ada barang yang cocok dengan kriteria pencarian atau filter.
          </div>
        ) : (
          <>
            {/* Mobile Compact Tap List — Zero Horizontal Scroll */}
            <div className="md:hidden acct-divide">
              {filteredItems.map((item, idx) => {
                const s = item.stat;
                const diffEntries = Object.entries(item.diffByUnit).filter(
                  ([, val]) => Math.abs(val) > 1e-9
                );
                const diffShort =
                  pageType === 'pas' || !diffEntries.length
                    ? '0 (Pas)'
                    : diffEntries
                        .map(
                          ([u, val]) =>
                            `${val < -1e-9 ? '−' : '+'}${formatQty(Math.abs(val))} ${u}`
                        )
                        .join(', ');
                const diffTone =
                  pageType === 'pas'
                    ? 'acct-muted'
                    : item.displayVal < -0.5
                    ? 'acct-neg'
                    : item.displayVal > 0.5
                    ? 'acct-pos'
                    : 'acct-sec';

                const isSelected = selectedItem?.stat.name === s.name;
                return (
                  <div key={s.name}>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedItem(isSelected ? null : item)
                      }
                      className="acct-tap-row"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-bold acct-ink break-words leading-snug">
                          <span className="acct-num text-[11px] acct-muted mr-1.5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {s.name}
                        </div>
                        <div className="text-[11.5px] acct-muted mt-0.5 break-words leading-snug">
                          {s.category} · {item.entries.length} hr ·{' '}
                          <span className={`acct-num font-semibold ${diffTone}`}>
                            {diffShort}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`acct-num text-[13px] font-bold ${diffTone}`}>
                          {pageType === 'pas'
                            ? 'Rp 0'
                            : `${sign(item.displayVal)}${formatRupiah(
                                Math.abs(item.displayVal)
                              )}`}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 acct-lime transition-transform ${
                            isSelected ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>
                  </div>
                );
              })}

              <div
                className="acct-double-rule px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]"
                style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
              >
                <span className="font-bold acct-ink">
                  Grand Total ({filteredItems.length} item)
                </span>
                <span
                  className={`acct-num font-bold ${
                    pageType === 'pas'
                      ? 'acct-ink'
                      : filteredTotalVal < -0.5
                      ? 'acct-neg'
                      : filteredTotalVal > 0.5
                      ? 'acct-pos'
                      : 'acct-ink'
                  }`}
                >
                  {pageType === 'pas'
                    ? 'Rp 0'
                    : `${sign(filteredTotalVal)}${formatRupiah(
                        Math.abs(filteredTotalVal)
                      )}`}
                </span>
              </div>
            </div>

            {/* Desktop Executive Table — Click Any Row for Detail Popup */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="acct-th py-2.5 pl-6 pr-2 w-10">No</th>
                    <th className="acct-th py-2.5 px-2">Barang &amp; Kode SKU</th>
                    <th className="acct-th py-2.5 px-2 text-right">Sistem ESB</th>
                    <th className="acct-th py-2.5 px-2 text-right">Fisik Gudang</th>
                    <th className="acct-th py-2.5 px-2 text-right">Selisih Qty</th>
                    <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                      Nilai Selisih (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y acct-border-subtle">
                  {filteredItems.map((item, idx) => {
                    const s = item.stat;
                    const sysLabel = formatQtyMap(item.sysByUnit, s.name);
                    const opLabel = formatQtyMap(item.opByUnit, s.name);
                    const diffEntries = Object.entries(item.diffByUnit).filter(
                      ([, val]) => Math.abs(val) > 1e-9
                    );
                    const diffPrimaryLines: string[] = [];
                    const diffSecondaryLines: string[] = [];

                    if (pageType === 'pas' || !diffEntries.length) {
                      diffPrimaryLines.push('0 (Pas)');
                    } else {
                      for (const [unit, val] of diffEntries) {
                        const signToken = val < -1e-9 ? '−' : '+';
                        diffPrimaryLines.push(
                          `${signToken}${formatQty(Math.abs(val))} ${unit}`
                        );
                        const compactEquiv = formatCompactContainerDiff(
                          val,
                          unit,
                          s.name
                        ).replace(/^[-+]\s*/, '');
                        if (compactEquiv) diffSecondaryLines.push(compactEquiv);
                      }
                    }

                    const diffTone =
                      pageType === 'pas'
                        ? 'acct-muted'
                        : item.displayVal < -0.5
                        ? 'acct-neg'
                        : item.displayVal > 0.5
                        ? 'acct-pos'
                        : 'acct-sec';

                    return (
                      <tr
                        key={s.name}
                        onClick={() => setSelectedItem(item)}
                        className="acct-row-hover cursor-pointer group"
                      >
                        <td className="py-3 pl-6 pr-2 align-top acct-num text-xs acct-muted">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-2 align-top">
                          <div className="text-[13px] font-semibold acct-ink group-hover:underline leading-snug">
                            {s.name}
                          </div>
                          <div className="mt-0.5 text-[11px] acct-muted flex flex-wrap items-center gap-x-1.5">
                            {s.code && (
                              <>
                                <span className="acct-num">{s.code}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{s.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="acct-num">
                              {item.entries.length} hari
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top text-right acct-num text-xs acct-sec whitespace-nowrap">
                          {sysLabel}
                        </td>
                        <td className="py-3 px-2 align-top text-right acct-num text-xs acct-ink font-medium whitespace-nowrap">
                          {opLabel}
                        </td>
                        <td className="py-3 px-2 align-top text-right whitespace-nowrap">
                          <div className={`acct-num text-xs font-semibold ${diffTone}`}>
                            {diffPrimaryLines.join(', ')}
                          </div>
                          {diffSecondaryLines.length > 0 && (
                            <div className="acct-num text-[10.5px] acct-muted mt-0.5">
                              ≈ {diffSecondaryLines.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pl-2 pr-6 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <div>
                              <div className={`acct-num text-[13px] font-bold ${diffTone}`}>
                                {pageType === 'pas'
                                  ? 'Rp 0'
                                  : `${sign(item.displayVal)}${formatRupiah(
                                      Math.abs(item.displayVal)
                                    )}`}
                              </div>
                              {s.lastUnitPrice > 0 && (
                                <div className="acct-num text-[10.5px] acct-muted mt-0.5">
                                  @{formatRupiah(s.lastUnitPrice, false)}
                                </div>
                              )}
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 acct-muted opacity-60 group-hover:opacity-100" />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr
                    className="acct-double-rule"
                    style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
                  >
                    <td colSpan={5} className="py-3 pl-6 pr-2 text-xs font-bold acct-ink">
                      Grand Total ({filteredItems.length} item)
                    </td>
                    <td
                      className={`py-3 pl-2 pr-6 text-right acct-num text-sm font-bold whitespace-nowrap ${
                        pageType === 'pas'
                          ? 'acct-ink'
                          : filteredTotalVal < -0.5
                          ? 'acct-neg'
                          : filteredTotalVal > 0.5
                          ? 'acct-pos'
                          : 'acct-ink'
                      }`}
                    >
                      {pageType === 'pas'
                        ? 'Rp 0'
                        : `${sign(filteredTotalVal)}${formatRupiah(
                            Math.abs(filteredTotalVal)
                          )}`}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </section>

      {/* INLINE ITEM DETAIL & DAILY JOURNAL CARD (NO POPUP) */}
      {selectedItem && (
        <section className="mf-card p-4 sm:p-5 space-y-4 border-[var(--acct-lime-border)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider acct-lime">
                {selectedItem.stat.category}
                {selectedItem.stat.code ? ` · ${selectedItem.stat.code}` : ''}
              </div>
              <h3 className="text-[16px] font-extrabold acct-ink mt-0.5 break-words">
                {selectedItem.stat.name}
              </h3>
              <p className="text-[12px] acct-muted mt-0.5">
                {selectedItem.entries.length} catatan opname pada {periodLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenProductInCekBarang(selectedItem.stat.name)}
                className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <span>Buka Lengkap di All Item</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="acct-btn-outline px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="mf-metric-cell">
              <div className="text-[11px] font-semibold acct-muted">Nilai Selisih</div>
              <div
                className={`mt-1 acct-num text-[17px] font-extrabold ${
                  pageType === 'pas'
                    ? 'acct-ink'
                    : selectedItem.displayVal < -0.5
                    ? 'acct-neg'
                    : selectedItem.displayVal > 0.5
                    ? 'acct-lime'
                    : 'acct-ink'
                }`}
              >
                {pageType === 'pas'
                  ? 'Rp 0 (Pas)'
                  : `${sign(selectedItem.displayVal)}${formatRupiah(
                      Math.abs(selectedItem.displayVal)
                    )}`}
              </div>
              {selectedItem.stat.lastUnitPrice > 0 && (
                <div className="text-[11px] acct-muted acct-num mt-0.5">
                  Harga @{formatRupiah(selectedItem.stat.lastUnitPrice, false)}
                </div>
              )}
            </div>
            <div className="mf-metric-cell">
              <div className="text-[11px] font-semibold acct-muted">Sistem ESB vs Fisik</div>
              <div className="mt-1 acct-num text-[15px] font-bold acct-ink">
                Fisik: {formatQtyMap(selectedItem.opByUnit, selectedItem.stat.name)}
              </div>
              <div className="text-[11.5px] acct-muted acct-num mt-0.5">
                ESB: {formatQtyMap(selectedItem.sysByUnit, selectedItem.stat.name)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11.5px] font-bold uppercase tracking-wider acct-lime">
              Jurnal Opname Harian ({selectedItem.entries.length} tanggal)
            </div>
            <div className="rounded-xl border border-[var(--acct-border)] overflow-hidden acct-divide">
              {selectedItem.entries.map((entry, eIdx) => {
                const r = entry.meta.row;
                const unit = r[1];
                const packNote = formatPackEquivalent(Math.abs(r[4]), unit, r[0]);
                const rowState =
                  r[4] < -1e-9 || r[6] < -0.5
                    ? 'neg'
                    : r[4] > 1e-9 || r[6] > 0.5
                    ? 'pos'
                    : 'pas';
                const rowTone =
                  rowState === 'neg'
                    ? 'acct-neg'
                    : rowState === 'pos'
                    ? 'acct-lime'
                    : 'acct-muted';

                return (
                  <button
                    key={`${entry.date}-${eIdx}`}
                    type="button"
                    onClick={() => onOpenDayInHarian(entry.date)}
                    className="acct-tap-row"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold acct-lime">
                        {formatDateId(entry.date)}
                      </div>
                      <div className="text-[11.5px] acct-muted acct-num mt-0.5 break-words">
                        ESB {formatQty(r[2])} → Fisik {formatQty(r[3])} {unit}
                        {r[10] ? ` · ${r[10]}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`acct-num text-[13px] font-bold ${rowTone}`}>
                        {rowState === 'neg'
                          ? `−${formatRupiah(Math.abs(r[6]))}`
                          : rowState === 'pos'
                          ? `+${formatRupiah(Math.abs(r[6]))}`
                          : 'Rp 0'}
                      </div>
                      <div className={`acct-num text-[11px] ${rowTone}`}>
                        {rowState === 'neg'
                          ? `−${formatQty(Math.abs(r[4]))} ${unit}`
                          : rowState === 'pos'
                          ? `+${formatQty(Math.abs(r[4]))} ${unit}`
                          : `0 ${unit}`}
                        {packNote ? ` (${packNote})` : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
