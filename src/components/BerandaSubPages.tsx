import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
  ViewScope,
  computeSummary,
  convertRowWithMeta,
  formatCompactRupiah,
  formatDateId,
  formatDateRangeLabel,
  formatMonthId,
  formatPackEquivalent,
  formatQty,
  formatQtyMap,
  formatRupiah,
  getItemPackagingSpec,
} from '../lib/stockOpname';
import {
  PnlMonthReport,
  formatPercentId,
  formatPnlPeriodRange,
  formatSignedRupiah,
} from '../lib/profitLoss';

type SummaryResult = ReturnType<typeof computeSummary>;

interface EnrichedProductItem {
  stat: ProductStat;
  sysByUnit: Record<string, number>;
  opByUnit: Record<string, number>;
  entries: { date: string; meta: ConvertedStockRow }[];
}

/* ============================================================================
   1. BAGIAN DETAIL PAGE (DEPARTMENTAL / STORAGE AREA LEDGER)
   ============================================================================ */
export function BagianDetailPage({
  activeBagian,
  mode,
  onChangeMode,
  onSelectBagian,
  onBackToBeranda,
  onOpenProductInCekBarang,
  onOpenDayInHarian,
  onOpenRangePicker,
  onChangeViewScope,
  summary,
  data,
  activeMonth,
  activeDay,
  viewScope,
}: {
  activeBagian: string;
  mode: 'neg' | 'pos' | 'all';
  onChangeMode: (next: 'neg' | 'pos' | 'all') => void;
  onSelectBagian: (category: string) => void;
  onBackToBeranda: () => void;
  onOpenProductInCekBarang: (productName: string) => void;
  onOpenDayInHarian: (date: string) => void;
  onOpenRangePicker: () => void;
  onChangeViewScope: (scope: ViewScope) => void;
  summary: SummaryResult;
  data: StockDataset;
  activeMonth: string;
  activeDay: string;
  viewScope: ViewScope;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemName, setSelectedItemName] = useState<string | null>(null);

  useEffect(() => {
    setSearchQuery('');
    setSelectedItemName(null);
  }, [activeBagian, mode]);

  const categoryStatsList = useMemo(() => {
    const map: Record<
      string,
      {
        category: string;
        negVal: number;
        posVal: number;
        netVal: number;
        negCount: number;
        posCount: number;
        totalCount: number;
      }
    > = {};

    for (const prod of Object.values(summary.productMap)) {
      const cat = prod.category || 'Lainnya';
      if (!map[cat]) {
        map[cat] = {
          category: cat,
          negVal: 0,
          posVal: 0,
          netVal: 0,
          negCount: 0,
          posCount: 0,
          totalCount: 0,
        };
      }
      const b = map[cat];
      b.totalCount++;
      b.negVal += prod.negVal;
      b.posVal += prod.posVal;
      b.netVal += prod.netVal;
      if (prod.negVal < -0.5) b.negCount++;
      if (prod.posVal > 0.5) b.posCount++;
    }

    const totalNegAbs = Object.values(map).reduce(
      (acc, c) => acc + Math.abs(c.negVal),
      0
    );
    const totalPosAbs = Object.values(map).reduce(
      (acc, c) => acc + Math.abs(c.posVal),
      0
    );

    return Object.values(map)
      .sort((a, b) =>
        mode === 'pos'
          ? b.posVal - a.posVal
          : Math.abs(b.negVal) - Math.abs(a.negVal)
      )
      .map((c) => ({
        ...c,
        negPct:
          totalNegAbs > 0
            ? Math.round((Math.abs(c.negVal) / totalNegAbs) * 100)
            : 0,
        posPct:
          totalPosAbs > 0
            ? Math.round((Math.abs(c.posVal) / totalPosAbs) * 100)
            : 0,
      }));
  }, [summary, mode]);

  const effectiveBagian = useMemo(() => {
    if (
      activeBagian &&
      categoryStatsList.some((c) => c.category === activeBagian)
    ) {
      return activeBagian;
    }
    return categoryStatsList[0]?.category || 'Dry Store';
  }, [activeBagian, categoryStatsList]);

  const activeCategoryStat =
    categoryStatsList.find((c) => c.category === effectiveBagian) ??
    categoryStatsList[0];

  const { productsInBagian, groupNegVal, groupPosVal, groupNetVal } =
    useMemo(() => {
      const enrichedMap: Record<string, EnrichedProductItem> = {};
      let gNeg = 0;
      let gPos = 0;
      let gNet = 0;

      for (const [name, stat] of Object.entries(summary.productMap)) {
        const cat = stat.category || 'Lainnya';
        if (cat !== effectiveBagian) continue;
        enrichedMap[name] = { stat, sysByUnit: {}, opByUnit: {}, entries: [] };
        gNeg += stat.negVal;
        gPos += stat.posVal;
        gNet += stat.netVal;
      }

      for (const date of summary.activeDates) {
        for (const rawRow of data[date] ?? []) {
          const meta = convertRowWithMeta(rawRow);
          const item = enrichedMap[meta.row[0]];
          if (!item) continue;
          const unit = meta.row[1] || 'Unit';
          item.sysByUnit[unit] = (item.sysByUnit[unit] ?? 0) + meta.row[2];
          item.opByUnit[unit] = (item.opByUnit[unit] ?? 0) + meta.row[3];
          item.entries.push({ date, meta });
        }
      }

      return {
        productsInBagian: Object.values(enrichedMap),
        groupNegVal: gNeg,
        groupPosVal: gPos,
        groupNetVal: gNet,
      };
    }, [summary, data, effectiveBagian]);

  const minusProducts = useMemo(
    () =>
      productsInBagian
        .filter((p) => p.stat.negVal < -0.5)
        .sort((a, b) => a.stat.negVal - b.stat.negVal),
    [productsInBagian]
  );

  const plusProducts = useMemo(
    () =>
      productsInBagian
        .filter((p) => p.stat.posVal > 0.5)
        .sort((a, b) => b.stat.posVal - a.stat.posVal),
    [productsInBagian]
  );

  const allProductsSorted = useMemo(
    () =>
      [...productsInBagian].sort(
        (a, b) =>
          Math.abs(b.stat.negVal) +
          b.stat.posVal -
          (Math.abs(a.stat.negVal) + a.stat.posVal)
      ),
    [productsInBagian]
  );

  const activeModeList =
    mode === 'neg'
      ? minusProducts
      : mode === 'pos'
      ? plusProducts
      : allProductsSorted;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeModeList;
    return activeModeList.filter((item) => {
      const s = item.stat;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.subcategory.toLowerCase().includes(q)
      );
    });
  }, [activeModeList, searchQuery]);

  const filteredSum = useMemo(
    () =>
      filteredProducts.reduce(
        (acc, item) =>
          acc +
          (mode === 'neg'
            ? item.stat.negVal
            : mode === 'pos'
            ? item.stat.posVal
            : item.stat.netVal),
        0
      ),
    [filteredProducts, mode]
  );

  const periodLabel =
    viewScope === 'month'
      ? formatMonthId(activeMonth)
      : viewScope === 'range'
      ? formatDateRangeLabel(summary.rangeStart, summary.rangeEnd)
      : formatDateId(activeDay);

  return (
    <div className="acct-root space-y-5 pb-6">
      {/* STICKY TOPBAR */}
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
                <span>Area Gudang</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold acct-sec truncate">
                  {effectiveBagian}
                </span>
              </div>
              <h1 className="font-display font-bold text-sm sm:text-base acct-ink truncate">
                Buku Pembantu Area — {effectiveBagian}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onChangeViewScope('range');
              onOpenRangePicker();
            }}
            className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarRange className="w-3.5 h-3.5 acct-muted" />
            <span>
              {periodLabel} ({summary.activeDates.length} hr)
            </span>
          </button>
        </div>
      </div>

      {/* AREA SELECTOR MATRIX */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-3 border-b acct-border flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold acct-sec">
            Pilih Area Gudang ({categoryStatsList.length} departemen)
          </span>
          <span className="text-xs acct-muted acct-num">
            Total {mode === 'pos' ? 'Surplus' : 'Defisit'} Outlet:{' '}
            <strong className={mode === 'pos' ? 'acct-pos' : 'acct-neg'}>
              {mode === 'pos'
                ? `+${formatRupiah(summary.totalPos, false)}`
                : `−${formatRupiah(Math.abs(summary.totalNeg), false)}`}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y acct-border">
          {categoryStatsList.map((cat) => {
            const isSelected = cat.category === effectiveBagian;
            const displayVal = mode === 'pos' ? cat.posVal : cat.negVal;
            const displayPct = mode === 'pos' ? cat.posPct : cat.negPct;
            const displayCount =
              mode === 'pos'
                ? cat.posCount
                : mode === 'neg'
                ? cat.negCount
                : cat.totalCount;

            return (
              <button
                key={cat.category}
                type="button"
                onClick={() => onSelectBagian(cat.category)}
                className="acct-row-hover text-left p-3.5 cursor-pointer transition-colors"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--acct-surface-active)',
                        boxShadow: 'inset 0 -2px 0 0 var(--acct-cobalt)',
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-1 text-[11px] acct-muted">
                  <span className="acct-num">{displayCount} item</span>
                  <span className="acct-num font-semibold acct-sec">
                    {displayPct}%
                  </span>
                </div>
                <div
                  className={`mt-1 text-xs font-bold truncate ${
                    isSelected ? 'acct-cobalt' : 'acct-ink'
                  }`}
                >
                  {cat.category}
                </div>
                <div
                  className={`mt-1 acct-num text-xs font-bold ${
                    mode === 'pos' ? 'acct-pos' : 'acct-neg'
                  }`}
                >
                  {mode === 'pos'
                    ? `+${formatCompactRupiah(Math.abs(displayVal))}`
                    : `−${formatCompactRupiah(Math.abs(displayVal))}`}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* AREA KPI RECONCILIATION STRIP */}
      <section className="acct-sheet overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x acct-border">
          <div className="p-4">
            <div className="text-xs acct-muted">Defisit Area {effectiveBagian}</div>
            <div className="mt-1 acct-num text-lg font-bold acct-neg">
              −{formatRupiah(Math.abs(groupNegVal), false)}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted acct-num">
              {minusProducts.length} item · {activeCategoryStat?.negPct ?? 0}% total defisit
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs acct-muted">Surplus Area {effectiveBagian}</div>
            <div className="mt-1 acct-num text-lg font-bold acct-pos">
              +{formatRupiah(Math.abs(groupPosVal), false)}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted acct-num">
              {plusProducts.length} item · {activeCategoryStat?.posPct ?? 0}% total surplus
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs acct-muted">Selisih Bersih Area</div>
            <div
              className={`mt-1 acct-num text-lg font-bold ${
                groupNetVal < -0.5
                  ? 'acct-neg'
                  : groupNetVal > 0.5
                  ? 'acct-pos'
                  : 'acct-ink'
              }`}
            >
              {groupNetVal < -0.5 ? '−' : groupNetVal > 0.5 ? '+' : ''}
              {formatRupiah(Math.abs(groupNetVal), false)}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted acct-num">
              {allProductsSorted.length} total item tercatat
            </div>
          </div>
        </div>
      </section>

      {/* MAIN AREA LEDGER TABLE */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b acct-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                Daftar Akun Barang — Area {effectiveBagian}
              </h2>
              <p className="text-xs acct-muted mt-0.5">
                Klik baris barang untuk membuka rincian Sistem ESB, Fisik Gudang,
                dan jurnal opname per tanggal
              </p>
            </div>

            <div className="acct-seg self-start sm:self-auto shrink-0">
              <button
                type="button"
                data-active={mode === 'neg'}
                onClick={() => onChangeMode('neg')}
                className="acct-seg-btn"
              >
                Defisit ({minusProducts.length})
              </button>
              <button
                type="button"
                data-active={mode === 'pos'}
                onClick={() => onChangeMode('pos')}
                className="acct-seg-btn"
              >
                Surplus ({plusProducts.length})
              </button>
              <button
                type="button"
                data-active={mode === 'all'}
                onClick={() => onChangeMode('all')}
                className="acct-seg-btn"
              >
                Semua ({allProductsSorted.length})
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari nama atau kode barang di area ${effectiveBagian}...`}
              className="acct-input w-full pl-9 pr-8 py-2 text-xs sm:text-[13px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 acct-muted hover:acct-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs acct-muted">
            Tidak ada barang yang cocok pada area{' '}
            <strong>{effectiveBagian}</strong>.
          </div>
        ) : (
          <>
            {/* Mobile Compact Tap List — Zero Horizontal Scroll */}
            <div className="md:hidden acct-divide">
              {filteredProducts.map((item, idx) => {
                const s = item.stat;
                const itemMode =
                  mode === 'neg'
                    ? 'neg'
                    : mode === 'pos'
                    ? 'pos'
                    : s.netVal < -0.5
                    ? 'neg'
                    : s.netVal > 0.5
                    ? 'pos'
                    : 'pas';
                const displayVal =
                  mode === 'neg' ? s.negVal : mode === 'pos' ? s.posVal : s.netVal;
                const displayQtyMap =
                  mode === 'neg'
                    ? s.negQtyByUnit
                    : mode === 'pos'
                    ? s.posQtyByUnit
                    : s.qtyByUnit;
                const cleanQtyLabel = formatQtyMap(displayQtyMap, s.name, false)
                  .replace(/^(Kurang|Lebih)\s+/i, '')
                  .replace(/^Pas\s*\((.*)\)$/i, '$1');
                const tone =
                  itemMode === 'neg'
                    ? 'acct-neg'
                    : itemMode === 'pos'
                    ? 'acct-pos'
                    : 'acct-muted';

                const isSelected = selectedItemName === s.name;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setSelectedItemName(isSelected ? null : s.name)}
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
                        {s.negDays}x defisit · {s.posDays}x surplus ·{' '}
                        <span className={`acct-num font-semibold ${tone}`}>
                          {itemMode === 'neg'
                            ? `−${cleanQtyLabel}`
                            : itemMode === 'pos'
                            ? `+${cleanQtyLabel}`
                            : 'Pas'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`acct-num text-[13px] font-bold ${tone}`}>
                        {itemMode === 'neg'
                          ? `−${formatRupiah(Math.abs(displayVal))}`
                          : itemMode === 'pos'
                          ? `+${formatRupiah(Math.abs(displayVal))}`
                          : 'Rp 0'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 acct-lime transition-transform ${
                          isSelected ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>
                );
              })}

              <div
                className="acct-double-rule px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]"
                style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
              >
                <span className="font-bold acct-ink">
                  Total {effectiveBagian} ({filteredProducts.length} item)
                </span>
                <span
                  className={`acct-num font-bold ${
                    filteredSum < -0.5
                      ? 'acct-neg'
                      : filteredSum > 0.5
                      ? 'acct-pos'
                      : 'acct-ink'
                  }`}
                >
                  {filteredSum < -0.5 ? '−' : filteredSum > 0.5 ? '+' : ''}
                  {formatRupiah(Math.abs(filteredSum))}
                </span>
              </div>
            </div>

            {/* Desktop Executive Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="acct-th py-2.5 pl-6 pr-2 w-10">No</th>
                    <th className="acct-th py-2.5 px-2">Nama Barang &amp; Kode</th>
                    <th className="acct-th py-2.5 px-2 text-right">Sistem ESB</th>
                    <th className="acct-th py-2.5 px-2 text-right">Fisik Gudang</th>
                    <th className="acct-th py-2.5 px-2 text-right">Selisih Qty</th>
                    <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                      Nilai (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y acct-border-subtle">
                  {filteredProducts.map((item, idx) => {
                    const s = item.stat;
                    const itemMode =
                      mode === 'neg'
                        ? 'neg'
                        : mode === 'pos'
                        ? 'pos'
                        : s.netVal < -0.5
                        ? 'neg'
                        : s.netVal > 0.5
                        ? 'pos'
                        : 'pas';
                    const displayVal =
                      mode === 'neg'
                        ? s.negVal
                        : mode === 'pos'
                        ? s.posVal
                        : s.netVal;
                    const displayQtyMap =
                      mode === 'neg'
                        ? s.negQtyByUnit
                        : mode === 'pos'
                        ? s.posQtyByUnit
                        : s.qtyByUnit;
                    const cleanQtyLabel = formatQtyMap(displayQtyMap, s.name, false)
                      .replace(/^(Kurang|Lebih)\s+/i, '')
                      .replace(/^Pas\s*\((.*)\)$/i, '$1');
                    const sysLabel = formatQtyMap(item.sysByUnit, s.name);
                    const opLabel = formatQtyMap(item.opByUnit, s.name);
                    const tone =
                      itemMode === 'neg'
                        ? 'acct-neg'
                        : itemMode === 'pos'
                        ? 'acct-pos'
                        : 'acct-muted';

                    return (
                      <tr
                        key={s.name}
                        onClick={() => setSelectedItemName(s.name)}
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
                            <span className="acct-num">
                              {s.negDays}x defisit · {s.posDays}x surplus
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top text-right acct-num text-xs acct-sec whitespace-nowrap">
                          {sysLabel}
                        </td>
                        <td className="py-3 px-2 align-top text-right acct-num text-xs acct-ink font-medium whitespace-nowrap">
                          {opLabel}
                        </td>
                        <td
                          className={`py-3 px-2 align-top text-right acct-num text-xs font-semibold whitespace-nowrap ${tone}`}
                        >
                          {itemMode === 'neg'
                            ? `−${cleanQtyLabel}`
                            : itemMode === 'pos'
                            ? `+${cleanQtyLabel}`
                            : '0 (Pas)'}
                        </td>
                        <td className="py-3 pl-2 pr-6 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <div>
                              <div className={`acct-num text-[13px] font-bold ${tone}`}>
                                {itemMode === 'neg'
                                  ? `−${formatRupiah(Math.abs(displayVal))}`
                                  : itemMode === 'pos'
                                  ? `+${formatRupiah(Math.abs(displayVal))}`
                                  : 'Rp 0'}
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
                      Grand Total Area {effectiveBagian} ({filteredProducts.length}{' '}
                      item)
                    </td>
                    <td
                      className={`py-3 pl-2 pr-6 text-right acct-num text-sm font-bold whitespace-nowrap ${
                        filteredSum < -0.5
                          ? 'acct-neg'
                          : filteredSum > 0.5
                          ? 'acct-pos'
                          : 'acct-ink'
                      }`}
                    >
                      {filteredSum < -0.5 ? '−' : filteredSum > 0.5 ? '+' : ''}
                      {formatRupiah(Math.abs(filteredSum))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </section>

      {/* INLINE BAGIAN ITEM DETAIL CARD (NO POPUP) */}
      {(() => {
        const activeItem = selectedItemName
          ? filteredProducts.find((p) => p.stat.name === selectedItemName) ?? null
          : null;
        if (!activeItem) return null;
        const s = activeItem.stat;
        const displayVal =
          mode === 'neg' ? s.negVal : mode === 'pos' ? s.posVal : s.netVal;
        const packSpec =
          getItemPackagingSpec(s.name)?.specText || 'Sesuai satuan dasar ESB';

        return (
          <section className="mf-card p-4 sm:p-5 space-y-4 border-[var(--acct-lime-border)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-wider acct-lime">
                  Area {effectiveBagian}
                  {s.code ? ` · ${s.code}` : ''}
                </div>
                <h3 className="text-[16px] font-extrabold acct-ink mt-0.5 break-words">
                  {s.name}
                </h3>
                <p className="text-[12px] acct-muted mt-0.5">
                  Konversi: {packSpec}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenProductInCekBarang(s.name)}
                  className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  <span>Buka di All Item</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItemName(null)}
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
                    displayVal < -0.5
                      ? 'acct-neg'
                      : displayVal > 0.5
                      ? 'acct-lime'
                      : 'acct-ink'
                  }`}
                >
                  {displayVal < -0.5
                    ? `−${formatRupiah(Math.abs(displayVal))}`
                    : displayVal > 0.5
                    ? `+${formatRupiah(Math.abs(displayVal))}`
                    : 'Rp 0'}
                </div>
                {s.lastUnitPrice > 0 && (
                  <div className="text-[11px] acct-muted acct-num mt-0.5">
                    Harga @{formatRupiah(s.lastUnitPrice, false)}
                  </div>
                )}
              </div>
              <div className="mf-metric-cell">
                <div className="text-[11px] font-semibold acct-muted">Sistem ESB vs Fisik</div>
                <div className="mt-1 acct-num text-[15px] font-bold acct-ink">
                  Fisik: {formatQtyMap(activeItem.opByUnit, s.name)}
                </div>
                <div className="text-[11.5px] acct-muted acct-num mt-0.5">
                  ESB: {formatQtyMap(activeItem.sysByUnit, s.name)}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11.5px] font-bold uppercase tracking-wider acct-lime">
                Jurnal Opname Harian ({activeItem.entries.length} tanggal)
              </div>
              <div className="rounded-xl border border-[var(--acct-border)] overflow-hidden acct-divide">
                {activeItem.entries.map((entry, eIdx) => {
                  const r = entry.meta.row;
                  const unit = r[1];
                  const packNote = formatPackEquivalent(Math.abs(r[4]), unit, r[0]);
                  const rowState =
                    r[4] < -1e-9 || r[6] < -0.5
                      ? 'neg'
                      : r[4] > 1e-9 || r[6] > 0.5
                      ? 'pos'
                      : 'pas';
                  const rTone =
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
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`acct-num text-[13px] font-bold ${rTone}`}>
                          {rowState === 'neg'
                            ? `−${formatRupiah(Math.abs(r[6]))}`
                            : rowState === 'pos'
                            ? `+${formatRupiah(Math.abs(r[6]))}`
                            : 'Rp 0'}
                        </div>
                        <div className={`acct-num text-[11px] ${rTone}`}>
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
        );
      })()}
    </div>
  );
}

/* ============================================================================
   2. PRIORITAS DETAIL PAGE (ITEM AUDIT DOSSIER + PRIORITY RANKING LEDGER)
   ============================================================================ */
export function PrioritasDetailPage({
  selectedProductName,
  mode,
  onChangeMode,
  onSelectProductName,
  onBackToBeranda,
  onOpenProductInCekBarang,
  onOpenDayInHarian,
  onOpenRangePicker,
  onChangeViewScope,
  summary,
  data,
  activeMonth,
  activeDay,
  viewScope,
}: {
  selectedProductName: string;
  mode: 'neg' | 'pos';
  onChangeMode: (next: 'neg' | 'pos') => void;
  onSelectProductName: (name: string) => void;
  onBackToBeranda: () => void;
  onOpenProductInCekBarang: (productName: string) => void;
  onOpenDayInHarian: (date: string) => void;
  onOpenRangePicker: () => void;
  onChangeViewScope: (scope: ViewScope) => void;
  summary: SummaryResult;
  data: StockDataset;
  activeMonth: string;
  activeDay: string;
  viewScope: ViewScope;
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const enrichedProductsMap = useMemo(() => {
    const map: Record<string, EnrichedProductItem> = {};
    for (const [name, stat] of Object.entries(summary.productMap)) {
      map[name] = { stat, sysByUnit: {}, opByUnit: {}, entries: [] };
    }
    for (const date of summary.activeDates) {
      for (const rawRow of data[date] ?? []) {
        const meta = convertRowWithMeta(rawRow);
        const item = map[meta.row[0]];
        if (!item) continue;
        const unit = meta.row[1] || 'Unit';
        item.sysByUnit[unit] = (item.sysByUnit[unit] ?? 0) + meta.row[2];
        item.opByUnit[unit] = (item.opByUnit[unit] ?? 0) + meta.row[3];
        item.entries.push({ date, meta });
      }
    }
    return map;
  }, [summary, data]);

  const allModeProducts = useMemo(() => {
    const all = Object.values(enrichedProductsMap);
    if (mode === 'neg') {
      return all
        .filter((p) => p.stat.negVal < -0.5)
        .sort((a, b) => a.stat.negVal - b.stat.negVal);
    }
    return all
      .filter((p) => p.stat.posVal > 0.5)
      .sort((a, b) => b.stat.posVal - a.stat.posVal);
  }, [enrichedProductsMap, mode]);

  const selectedProductItem =
    selectedProductName && selectedProductName !== '__ALL__'
      ? enrichedProductsMap[selectedProductName] ?? allModeProducts[0] ?? null
      : null;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allModeProducts;
    return allModeProducts.filter((item) => {
      const s = item.stat;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [allModeProducts, searchQuery]);

  const periodLabel =
    viewScope === 'month'
      ? formatMonthId(activeMonth)
      : viewScope === 'range'
      ? formatDateRangeLabel(summary.rangeStart, summary.rangeEnd)
      : formatDateId(activeDay);

  return (
    <div className="acct-root space-y-5 pb-6">
      {/* STICKY TOPBAR */}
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
                <span>Audit Prioritas</span>
                {selectedProductItem && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="font-semibold acct-sec truncate">
                      {selectedProductItem.stat.name}
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display font-bold text-sm sm:text-base acct-ink truncate">
                {selectedProductItem
                  ? `Kartu Audit Item — ${selectedProductItem.stat.name}`
                  : 'Daftar Peringkat Prioritas Audit'}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onChangeViewScope('range');
              onOpenRangePicker();
            }}
            className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarRange className="w-3.5 h-3.5 acct-muted" />
            <span>
              {periodLabel} ({summary.activeDates.length} hr)
            </span>
          </button>
        </div>
      </div>

      {/* SELECTED ITEM AUDIT DOSSIER */}
      {selectedProductItem && (
        <section className="acct-sheet overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b acct-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2 text-xs acct-muted">
                <span>Kartu Audit Item</span>
                {selectedProductItem.stat.code && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="acct-num font-semibold acct-sec">
                      {selectedProductItem.stat.code}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Area {selectedProductItem.stat.category}</span>
              </div>
              <h2 className="font-display font-bold text-base sm:text-lg acct-ink">
                {selectedProductItem.stat.name}
              </h2>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenProductInCekBarang(selectedProductItem.stat.name)
              }
              className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
            >
              <span>Buka Lengkap di All Item</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 4-Column Item Reconciliation Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x acct-border border-b acct-border">
            <div className="p-4 border-b lg:border-b-0 acct-border">
              <div className="text-xs acct-muted">
                Total Defisit ({selectedProductItem.stat.negDays} hr)
              </div>
              <div className="mt-1 acct-num text-base font-bold acct-neg">
                −{formatRupiah(Math.abs(selectedProductItem.stat.negVal))}
              </div>
              <div className="mt-0.5 acct-num text-[11px] acct-muted">
                {formatQtyMap(
                  selectedProductItem.stat.negQtyByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
            </div>

            <div className="p-4 border-b lg:border-b-0 acct-border">
              <div className="text-xs acct-muted">
                Total Surplus ({selectedProductItem.stat.posDays} hr)
              </div>
              <div className="mt-1 acct-num text-base font-bold acct-pos">
                +{formatRupiah(Math.abs(selectedProductItem.stat.posVal))}
              </div>
              <div className="mt-0.5 acct-num text-[11px] acct-muted">
                {formatQtyMap(
                  selectedProductItem.stat.posQtyByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
            </div>

            <div className="p-4 border-b sm:border-b-0 acct-border">
              <div className="text-xs acct-muted">Selisih Bersih (Net)</div>
              <div
                className={`mt-1 acct-num text-base font-bold ${
                  selectedProductItem.stat.netVal < -0.5
                    ? 'acct-neg'
                    : selectedProductItem.stat.netVal > 0.5
                    ? 'acct-pos'
                    : 'acct-ink'
                }`}
              >
                {selectedProductItem.stat.netVal < -0.5
                  ? `−${formatRupiah(Math.abs(selectedProductItem.stat.netVal))}`
                  : selectedProductItem.stat.netVal > 0.5
                  ? `+${formatRupiah(Math.abs(selectedProductItem.stat.netVal))}`
                  : 'Rp 0'}
              </div>
              <div className="mt-0.5 acct-num text-[11px] acct-muted">
                {formatQtyMap(
                  selectedProductItem.stat.qtyByUnit,
                  selectedProductItem.stat.name,
                  true
                )}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs acct-muted">Akumulasi ESB vs Fisik</div>
              <div className="mt-1 acct-num text-xs font-semibold acct-sec">
                ESB:{' '}
                {formatQtyMap(
                  selectedProductItem.sysByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
              <div className="mt-0.5 acct-num text-xs font-bold acct-ink">
                Fisik:{' '}
                {formatQtyMap(
                  selectedProductItem.opByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
            </div>
          </div>

          {/* Daily Opname Journal for Selected Item — Zero Horizontal Scroll on Mobile */}
          <div className="md:hidden max-h-72 overflow-y-auto acct-divide">
            {selectedProductItem.entries.map((entry, idx) => {
              const r = entry.meta.row;
              const unit = r[1];
              const packNote = formatPackEquivalent(Math.abs(r[4]), unit, r[0]);
              const rowState =
                r[4] < -1e-9 || r[6] < -0.5
                  ? 'neg'
                  : r[4] > 1e-9 || r[6] > 0.5
                  ? 'pos'
                  : 'pas';
              const tone =
                rowState === 'neg'
                  ? 'acct-neg'
                  : rowState === 'pos'
                  ? 'acct-pos'
                  : 'acct-muted';
              return (
                <button
                  key={`${entry.date}-${idx}`}
                  type="button"
                  onClick={() => onOpenDayInHarian(entry.date)}
                  className="acct-tap-row"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold acct-cobalt">
                      {formatDateId(entry.date)}
                    </div>
                    <div className="text-[11px] acct-muted acct-num mt-0.5 truncate">
                      ESB {formatQty(r[2])} → Fisik {formatQty(r[3])} {unit}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`acct-num text-[13px] font-bold ${tone}`}>
                      {rowState === 'neg'
                        ? `−${formatRupiah(Math.abs(r[6]))}`
                        : rowState === 'pos'
                        ? `+${formatRupiah(Math.abs(r[6]))}`
                        : 'Rp 0'}
                    </div>
                    <div className={`acct-num text-[11px] ${tone}`}>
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

          <div className="hidden md:block max-h-80 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="acct-th py-2.5 pl-6 pr-2">
                    Tanggal Opname ({selectedProductItem.entries.length} hr)
                  </th>
                  <th className="acct-th py-2.5 px-2 text-right">Sistem ESB</th>
                  <th className="acct-th py-2.5 px-2 text-right">Fisik Gudang</th>
                  <th className="acct-th py-2.5 px-2 text-right">Selisih Qty</th>
                  <th className="acct-th py-2.5 px-2 text-right">Harga/Unit</th>
                  <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                    Nilai Selisih (Rp)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y acct-border-subtle">
                {selectedProductItem.entries.map((entry, idx) => {
                  const r = entry.meta.row;
                  const unit = r[1];
                  const packNote = formatPackEquivalent(Math.abs(r[4]), unit, r[0]);
                  const rowState =
                    r[4] < -1e-9 || r[6] < -0.5
                      ? 'neg'
                      : r[4] > 1e-9 || r[6] > 0.5
                      ? 'pos'
                      : 'pas';
                  const tone =
                    rowState === 'neg'
                      ? 'acct-neg'
                      : rowState === 'pos'
                      ? 'acct-pos'
                      : 'acct-muted';

                  return (
                    <tr key={`${entry.date}-${idx}`} className="acct-row-hover">
                      <td className="py-2.5 pl-6 pr-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenDayInHarian(entry.date)}
                          className="font-semibold acct-cobalt hover:underline cursor-pointer"
                        >
                          {formatDateId(entry.date)}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-right acct-num acct-sec whitespace-nowrap">
                        {formatQty(r[2])} {unit}
                      </td>
                      <td className="py-2.5 px-2 text-right acct-num acct-ink whitespace-nowrap">
                        {formatQty(r[3])} {unit}
                      </td>
                      <td className={`py-2.5 px-2 text-right acct-num font-semibold whitespace-nowrap ${tone}`}>
                        {rowState === 'neg'
                          ? `−${formatQty(Math.abs(r[4]))} ${unit}`
                          : rowState === 'pos'
                          ? `+${formatQty(Math.abs(r[4]))} ${unit}`
                          : `0 ${unit}`}
                        {packNote ? ` (${packNote})` : ''}
                      </td>
                      <td className="py-2.5 px-2 text-right acct-num acct-muted whitespace-nowrap">
                        {r[5] > 0 ? `${formatRupiah(r[5], false)}/${unit}` : '—'}
                      </td>
                      <td className={`py-2.5 pl-2 pr-6 text-right acct-num font-bold whitespace-nowrap ${tone}`}>
                        {rowState === 'neg'
                          ? `−${formatRupiah(Math.abs(r[6]))}`
                          : rowState === 'pos'
                          ? `+${formatRupiah(Math.abs(r[6]))}`
                          : 'Rp 0'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* FULL RANKED PRIORITY TABLE */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b acct-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                {mode === 'neg'
                  ? 'Peringkat Item Defisit Terbesar'
                  : 'Peringkat Item Surplus Terbesar'}
              </h2>
              <p className="text-xs acct-muted mt-0.5">
                Klik baris item untuk memuat kartu audit lengkapnya di atas
              </p>
            </div>

            <div className="acct-seg self-start sm:self-auto shrink-0">
              <button
                type="button"
                data-active={mode === 'neg'}
                onClick={() => onChangeMode('neg')}
                className="acct-seg-btn"
              >
                Prioritas Defisit
              </button>
              <button
                type="button"
                data-active={mode === 'pos'}
                onClick={() => onChangeMode('pos')}
                className="acct-seg-btn"
              >
                Prioritas Surplus
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari dari ${allModeProducts.length} item...`}
              className="acct-input w-full pl-9 pr-8 py-2 text-xs sm:text-[13px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 acct-muted hover:acct-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Compact Tap List — Zero Horizontal Scroll */}
        <div className="md:hidden acct-divide">
          {filteredList.map((item, idx) => {
            const s = item.stat;
            const isSelected = selectedProductItem?.stat.name === s.name;
            const val = mode === 'neg' ? s.negVal : s.posVal;
            const qtyMap = mode === 'neg' ? s.negQtyByUnit : s.posQtyByUnit;
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => {
                  onSelectProductName(s.name);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="acct-tap-row"
                style={
                  isSelected
                    ? { backgroundColor: 'var(--acct-surface-active)' }
                    : undefined
                }
              >
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[13.5px] font-semibold truncate ${
                      isSelected ? 'acct-cobalt' : 'acct-ink'
                    }`}
                  >
                    <span className="acct-num text-[11px] acct-muted mr-1.5">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                    {s.name}
                  </div>
                  <div className="text-[11px] acct-muted mt-0.5 truncate">
                    {s.category} · {formatQtyMap(qtyMap, s.name)}
                  </div>
                </div>
                <span
                  className={`acct-num text-[13px] font-bold shrink-0 ${
                    mode === 'neg' ? 'acct-neg' : 'acct-pos'
                  }`}
                >
                  {mode === 'neg'
                    ? `−${formatRupiah(Math.abs(val))}`
                    : `+${formatRupiah(Math.abs(val))}`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <th className="acct-th py-2.5 pl-6 pr-2 w-12">Rank</th>
                <th className="acct-th py-2.5 px-2">Nama Barang &amp; Area</th>
                <th className="acct-th py-2.5 px-2 text-right">Frekuensi</th>
                <th className="acct-th py-2.5 px-2 text-right">Selisih Qty</th>
                <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                  Nilai (Rp)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y acct-border-subtle">
              {filteredList.map((item, idx) => {
                const s = item.stat;
                const isSelected = selectedProductItem?.stat.name === s.name;
                const val = mode === 'neg' ? s.negVal : s.posVal;
                const qtyMap = mode === 'neg' ? s.negQtyByUnit : s.posQtyByUnit;

                return (
                  <tr
                    key={s.name}
                    onClick={() => {
                      onSelectProductName(s.name);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="acct-row-hover cursor-pointer"
                    style={
                      isSelected
                        ? { backgroundColor: 'var(--acct-surface-active)' }
                        : undefined
                    }
                  >
                    <td className="py-3 pl-6 pr-2 acct-num text-xs font-semibold acct-muted">
                      #{String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-2">
                      <div
                        className={`text-[13px] font-semibold ${
                          isSelected ? 'acct-cobalt' : 'acct-ink'
                        }`}
                      >
                        {s.name}
                      </div>
                      <div className="text-[11px] acct-muted mt-0.5">
                        {s.code ? `${s.code} · ` : ''}
                        {s.category}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right acct-num text-xs acct-sec whitespace-nowrap">
                      {mode === 'neg'
                        ? `${s.negDays} hr defisit`
                        : `${s.posDays} hr surplus`}
                    </td>
                    <td className="py-3 px-2 text-right acct-num text-xs acct-sec whitespace-nowrap">
                      {formatQtyMap(qtyMap, s.name)}
                    </td>
                    <td
                      className={`py-3 pl-2 pr-6 text-right acct-num text-[13px] font-bold whitespace-nowrap ${
                        mode === 'neg' ? 'acct-neg' : 'acct-pos'
                      }`}
                    >
                      {mode === 'neg'
                        ? `−${formatRupiah(Math.abs(val))}`
                        : `+${formatRupiah(Math.abs(val))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   3. BERANDA P&L DETAIL PAGE (INCOME STATEMENT BREAKDOWN)
   ============================================================================ */
export type BerandaPnlMetricKey =
  | 'netSales'
  | 'totalCogs'
  | 'grossProfit'
  | 'totalOpex'
  | 'netProfit';

export function BerandaPnlDetailPage({
  report,
  activeMetric,
  onSelectMetric,
  onBackToBeranda,
  onOpenFullProfitLoss,
}: {
  report: PnlMonthReport;
  activeMetric: BerandaPnlMetricKey;
  onSelectMetric: (key: BerandaPnlMetricKey) => void;
  onBackToBeranda: () => void;
  onOpenFullProfitLoss: (reportId: string) => void;
}) {
  const pct = (value: number) =>
    report.netSales > 0 ? (value / report.netSales) * 100 : 0;

  const isLoss = report.netProfit < 0;

  const metricTabs: {
    key: BerandaPnlMetricKey;
    code: string;
    label: string;
    value: number;
    pctVal: number;
    description: string;
  }[] = [
    {
      key: 'netSales',
      code: '4000',
      label: 'Penjualan Bersih',
      value: report.netSales,
      pctVal: 100,
      description:
        'Total penjualan bersih (Revenue dikurangi Sales Discount) yang menjadi basis pembagi 100% seluruh pos Laba Rugi.',
    },
    {
      key: 'totalCogs',
      code: '5000',
      label: 'Total COGS (HPP)',
      value: report.totalCogs,
      pctVal: pct(report.totalCogs),
      description:
        'Total Harga Pokok Penjualan bahan baku makanan, minuman, dan kemasan terhadap Net Sales.',
    },
    {
      key: 'grossProfit',
      code: 'SUB',
      label: 'Laba Kotor',
      value: report.grossProfit,
      pctVal: pct(report.grossProfit),
      description:
        'Selisih antara Net Sales dikurangi Total COGS sebelum beban operasional.',
    },
    {
      key: 'totalOpex',
      code: '6000',
      label: 'Beban Operasional',
      value: report.totalOpex,
      pctVal: pct(report.totalOpex),
      description:
        'Seluruh beban operasional harian dan bulanan outlet dibandingkan terhadap Net Sales.',
    },
    {
      key: 'netProfit',
      code: 'NET',
      label: isLoss ? 'Rugi Bersih' : 'Laba Bersih',
      value: report.netProfit,
      pctVal: pct(report.netProfit),
      description:
        'Hasil akhir Laba/Rugi Bersih setelah Gross Profit dikurangi Beban Operasional dan pos lainnya.',
    },
  ];

  const currentTab =
    metricTabs.find((m) => m.key === activeMetric) ?? metricTabs[0];

  const relevantItems = useMemo(() => {
    const items = report.rows ?? [];
    if (activeMetric === 'netSales') {
      return items.filter((it) => it.section === 'revenue');
    }
    if (activeMetric === 'totalCogs') {
      return items.filter((it) => it.section === 'cogs');
    }
    if (activeMetric === 'grossProfit') {
      return items.filter(
        (it) => it.section === 'revenue' || it.section === 'cogs'
      );
    }
    if (activeMetric === 'totalOpex') {
      return items.filter((it) => it.section === 'opex');
    }
    return items;
  }, [report.rows, activeMetric]);

  return (
    <div className="acct-root space-y-5 pb-6">
      {/* STICKY TOPBAR */}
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
                <span>Laba Rugi</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold acct-sec truncate">
                  {currentTab.label}
                </span>
              </div>
              <h1 className="font-display font-bold text-sm sm:text-base acct-ink truncate">
                Rincian Pos Laba Rugi — {formatMonthId(report.monthKey)}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenFullProfitLoss(report.id)}
            className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Buka Laporan Laba Rugi Lengkap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 5-COLUMN INCOME STATEMENT SWITCHER */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-3 border-b acct-border text-xs acct-muted flex flex-wrap items-center justify-between gap-2">
          <span>
            Periode{' '}
            <strong className="acct-ink">{formatPnlPeriodRange(report)}</strong>
            {report.branchName ? ` · ${report.branchName}` : ''}
          </span>
          <span>Basis persentase: Net Sales (100,0%)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x acct-border">
          {metricTabs.map((m) => {
            const isSelected = m.key === activeMetric;
            const isNetRow = m.key === 'netProfit';
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onSelectMetric(m.key)}
                className="acct-row-hover text-left p-4 cursor-pointer transition-colors border-b lg:border-b-0 acct-border"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--acct-surface-active)',
                        boxShadow: 'inset 0 -2px 0 0 var(--acct-cobalt)',
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-2 text-[11px] acct-muted">
                  <span className="acct-num font-semibold">{m.code}</span>
                  <span className="acct-num">{formatPercentId(m.pctVal)}</span>
                </div>
                <div
                  className={`mt-1 text-xs font-bold truncate ${
                    isSelected ? 'acct-cobalt' : 'acct-ink'
                  }`}
                >
                  {m.label}
                </div>
                <div
                  className={`mt-1 acct-num text-sm font-bold truncate ${
                    isNetRow
                      ? m.value < 0
                        ? 'acct-neg'
                        : 'acct-pos'
                      : 'acct-ink'
                  }`}
                >
                  {formatSignedRupiah(m.value)}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* FORMAL INCOME STATEMENT BREAKDOWN TABLE */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b acct-border space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
              {currentTab.code} · {currentTab.label}
            </h2>
            <span className="acct-num text-sm font-bold acct-ink">
              {formatSignedRupiah(currentTab.value)}
            </span>
            <span className="acct-num text-xs acct-cobalt font-semibold">
              ({formatPercentId(currentTab.pctVal)} dari Net Sales)
            </span>
          </div>
          <p className="text-xs acct-muted">{currentTab.description}</p>
        </div>

        {/* Mobile Compact Ledger — Zero Horizontal Scroll */}
        <div className="md:hidden acct-divide">
          {relevantItems.map((row, rIdx) => {
            const rowPct = pct(row.value);
            const isSummaryRow = row.kind === 'summary' || row.kind === 'anchor';
            return (
              <div
                key={`${row.account}-${row.description}-${rIdx}`}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                  row.kind === 'anchor' ? 'acct-double-rule' : ''
                }`}
                style={
                  isSummaryRow
                    ? { backgroundColor: 'var(--acct-surface-subtle)' }
                    : undefined
                }
              >
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[13px] acct-ink truncate ${
                      isSummaryRow ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {row.description}
                  </div>
                  <div className="text-[11px] acct-muted acct-num mt-0.5 truncate">
                    {row.account || (isSummaryRow ? 'TOTAL' : '—')} ·{' '}
                    {formatPercentId(rowPct)} dari Net Sales
                  </div>
                </div>
                <div
                  className={`acct-num text-[13px] shrink-0 text-right ${
                    isSummaryRow
                      ? row.value < 0
                        ? 'font-bold acct-neg'
                        : 'font-bold acct-ink'
                      : 'font-semibold acct-ink'
                  }`}
                >
                  {formatSignedRupiah(row.value)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <th className="acct-th py-2.5 pl-6 pr-2 w-24">Akun</th>
                <th className="acct-th py-2.5 px-2">
                  Keterangan Pos &amp; Rumus Rasio
                </th>
                <th className="acct-th py-2.5 px-2 text-right">% Net Sales</th>
                <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                  Nominal (Rp)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y acct-border-subtle">
              {relevantItems.map((row, rIdx) => {
                const rowPct = pct(row.value);
                const isSummaryRow = row.kind === 'summary' || row.kind === 'anchor';

                return (
                  <tr
                    key={`${row.account}-${row.description}-${rIdx}`}
                    className={
                      row.kind === 'anchor' ? 'acct-double-rule' : 'acct-row-hover'
                    }
                    style={
                      isSummaryRow
                        ? { backgroundColor: 'var(--acct-surface-subtle)' }
                        : undefined
                    }
                  >
                    <td className="py-3 pl-6 pr-2 align-top acct-num text-xs acct-muted whitespace-nowrap">
                      {row.account || (isSummaryRow ? 'TOTAL' : '—')}
                    </td>
                    <td className="py-3 px-2 align-top">
                      <div
                        className={`text-[13px] acct-ink ${
                          isSummaryRow ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {row.description}
                      </div>
                      <div className="mt-0.5 text-[11px] acct-muted acct-num">
                        {formatSignedRupiah(row.value)} ÷{' '}
                        {formatSignedRupiah(report.netSales)} × 100% ={' '}
                        {formatPercentId(rowPct)}
                      </div>
                    </td>
                    <td className="py-3 px-2 align-top text-right acct-num text-xs acct-sec whitespace-nowrap">
                      {formatPercentId(rowPct)}
                    </td>
                    <td
                      className={`py-3 pl-2 pr-6 align-top text-right acct-num text-[13px] whitespace-nowrap ${
                        isSummaryRow
                          ? row.value < 0
                            ? 'font-bold acct-neg'
                            : 'font-bold acct-ink'
                          : 'font-semibold acct-ink'
                      }`}
                    >
                      {formatSignedRupiah(row.value)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
