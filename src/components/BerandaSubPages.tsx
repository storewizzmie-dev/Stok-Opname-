import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Coins,
  ExternalLink,
  Layers,
  PieChart as PieChartIcon,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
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

const BAGIAN_COLORS = [
  '#9333EA',
  '#2563EB',
  '#10B981',
  '#F97316',
  '#EC4899',
  '#0284C7',
  '#14B8A6',
  '#6366F1',
];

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
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    setSearchQuery('');
    setExpandedItems({});
  }, [activeBagian, mode]);

  // Compute all categories summary matching Rincian Per Bagian on Beranda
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
      .sort((a, b) => {
        if (mode === 'pos') return b.posVal - a.posVal;
        return Math.abs(b.negVal) - Math.abs(a.negVal);
      })
      .map((c, idx) => ({
        ...c,
        color: BAGIAN_COLORS[idx % BAGIAN_COLORS.length],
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

        enrichedMap[name] = {
          stat,
          sysByUnit: {},
          opByUnit: {},
          entries: [],
        };
        gNeg += stat.negVal;
        gPos += stat.posVal;
        gNet += stat.netVal;
      }

      for (const date of summary.activeDates) {
        const rows = data[date] ?? [];
        for (const rawRow of rows) {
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

  const periodLabel =
    viewScope === 'month'
      ? formatMonthId(activeMonth)
      : viewScope === 'range'
      ? formatDateRangeLabel(summary.rangeStart, summary.rangeEnd)
      : formatDateId(activeDay);

  return (
    <div className="space-y-4">
      {/* STICKY TOP BAR: TOMBOL KEMBALI KE BERANDA + PERIODE */}
      <div className="sticky top-0 z-30 -mt-4 sm:-mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-2 bg-[#FFFDFB] dark:bg-[#120D0A]">
        <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-3 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBackToBeranda}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F9F5F0] hover:bg-[#FEE7DE] dark:bg-[#26201B] dark:hover:bg-[#342D27] border border-[#F8C8B6] dark:border-[#48413B] text-xs sm:text-sm font-extrabold text-[#A33D05] dark:text-amber-300 transition-all cursor-pointer shadow-2xs shrink-0"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Kembali ke Beranda</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#814730] dark:text-[#BEB6AC] hidden sm:inline mr-1">
              Periode:{' '}
              <strong className="text-[#451300] dark:text-white">
                {periodLabel}
              </strong>{' '}
              ({summary.activeDates.length} hari)
            </span>

            <div className="inline-flex items-center rounded-full border border-[#F8C8B6] dark:border-[#3E3731] bg-[#FBF6F1] dark:bg-[#17120E] p-0.5">
              <button
                type="button"
                onClick={() => {
                  onChangeViewScope('range');
                  onOpenRangePicker();
                }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                  viewScope === 'range'
                    ? 'wizzmie-pink-pill text-white'
                    : 'text-[#451300] dark:text-slate-300 hover:text-[#BE490C]'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Ubah Tanggal</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Pilihan Semua Bagian (Dry Store, Amenities, WIP, Vegetable, DBL, dll) */}
      <section className="rounded-3xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-3.5 sm:p-5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#924D32] dark:text-[#BEB6AC] flex items-center gap-1.5">
            <PieChartIcon className="w-3.5 h-3.5 text-[#D65106]" />
            <span>Pilih Bagian Gudang ({categoryStatsList.length} Bagian)</span>
          </span>
          <span className="text-[11px] font-mono font-bold text-[#814730] dark:text-[#BEB6AC]">
            Total {mode === 'pos' ? 'Lebih' : 'Kurang'}:{' '}
            <strong
              className={
                mode === 'pos'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {mode === 'pos'
                ? `+${formatRupiah(summary.totalPos)}`
                : `-${formatRupiah(summary.totalNeg)}`}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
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
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-br from-[#F9F5F0] to-[#FEE6DD] dark:from-[#2E2722] dark:to-[#241D18] border-[#D65106] dark:border-amber-400 shadow-xs'
                    : 'bg-[#FBF6F1]/70 hover:bg-[#F9F5F0] dark:bg-[#1E1813] dark:hover:bg-[#27201B] border-[#F8C8B6] dark:border-[#362F29]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span
                      className={`text-xs font-extrabold truncate ${
                        isSelected
                          ? 'text-[#BE490C] dark:text-amber-300'
                          : 'text-[#451300] dark:text-slate-200'
                      }`}
                    >
                      {cat.category}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-black/30 text-[#814730] dark:text-amber-300 shrink-0">
                    {displayPct}%
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono font-bold tabular-nums">
                  <span
                    className={
                      mode === 'pos'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {mode === 'pos'
                      ? `+${formatCompactRupiah(displayVal)}`
                      : `-${formatCompactRupiah(displayVal)}`}
                  </span>
                  <span className="text-[10px] text-[#814730] dark:text-[#BEB6AC]">
                    {displayCount} brg
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* MAIN BAGIAN DETAIL SECTION */}
      <section className="surface-3d rounded-3xl p-4 sm:p-6 border border-[#F8C8B6] dark:border-[#3E3731] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-3.5 border-b border-[#F9D9CD] dark:border-[#362F29]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{
                  backgroundColor: activeCategoryStat?.color || '#D65106',
                }}
              />
              <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#BE490C] dark:text-[#ACE25B]">
                RINCIAN PER BAGIAN · BAGIAN {effectiveBagian.toUpperCase()}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h1 className="text-base sm:text-lg font-extrabold text-[#451300] dark:text-white">
                Bagian {effectiveBagian}
              </h1>
              <span
                className={`px-3 py-0.5 rounded-full text-xs sm:text-sm font-extrabold font-mono tabular-nums ${
                  mode === 'neg'
                    ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35'
                    : mode === 'pos'
                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35'
                    : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35'
                }`}
              >
                {mode === 'neg'
                  ? `${minusProducts.length} Barang Minus (-${formatRupiah(
                      groupNegVal
                    )} · ${activeCategoryStat?.negPct ?? 0}%)`
                  : mode === 'pos'
                  ? `${plusProducts.length} Barang Lebih (+${formatRupiah(
                      groupPosVal
                    )} · ${activeCategoryStat?.posPct ?? 0}%)`
                  : `${allProductsSorted.length} Total Barang (Selisih Bersih ${
                      groupNetVal < 0 ? '-' : '+'
                    }${formatRupiah(groupNetVal)})`}
              </span>
            </div>

            <p className="text-xs text-[#924D32] dark:text-[#BEB6AC]">
              Menampilkan rincian barang pada bagian{' '}
              <strong className="text-[#451300] dark:text-slate-200">
                {effectiveBagian}
              </strong>
              . Klik <strong>Lihat Detail</strong> pada barang untuk memunculkan{' '}
              <strong>Di Sistem ESB</strong>, <strong>Hitungan Gudang</strong>,
              dan riwayat tanggalnya.
            </p>
          </div>

          {/* Toggle Minus vs Lebih vs Semua */}
          <div className="inline-flex flex-wrap items-center rounded-full border border-[#F8C8B6] dark:border-[#3E3731] bg-white dark:bg-[#17120E] p-1 shrink-0 self-start lg:self-center shadow-2xs">
            <button
              type="button"
              onClick={() => onChangeMode('neg')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'neg'
                  ? 'wizzmie-pink-pill text-white'
                  : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Minus ({minusProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('pos')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'pos'
                  ? 'wizzmie-pink-pill text-white'
                  : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Lebih ({plusProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('all')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'all'
                  ? 'wizzmie-pink-pill text-white'
                  : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Semua ({allProductsSorted.length})</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#924D32] dark:text-[#FE8F63] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Cari nama atau kode barang di bagian ${effectiveBagian}...`}
            className="w-full pl-11 pr-10 py-2.5 text-xs sm:text-sm rounded-full border border-[#F8C8B6] dark:border-[#3E3731] bg-white dark:bg-[#17120E] text-[#451300] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#D65106]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-6 h-6 rounded-full bg-[#F8D4C6] dark:bg-[#322B26] text-[#521900] dark:text-slate-200 flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Product List */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-8 text-center text-sm text-[#924D32] dark:text-[#BEB6AC]">
            Tidak ada barang yang cocok dengan filter ini pada bagian{' '}
            <strong>{effectiveBagian}</strong>.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredProducts.map((item, idx) => {
              const s = item.stat;
              const isExpanded = !!expandedItems[s.name];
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
              const packSpec =
                getItemPackagingSpec(s.name)?.specText ||
                'Sesuai satuan dasar ESB';

              return (
                <article
                  key={s.name}
                  className="bg-white dark:bg-[#241E19] border border-[#F8C8B6] dark:border-[#3E3731] rounded-2xl overflow-hidden shadow-xs transition-all"
                >
                  <div className="p-3.5 sm:p-4">
                    <div
                      className={`flex justify-between items-start gap-2.5 ${
                        isExpanded ? 'mb-3' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[#F9F5F0] dark:bg-[#312A25] border border-[#F8C8B6] dark:border-[#49423C] text-[#BE490C] dark:text-amber-300 font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-[15px] font-bold text-[#451300] dark:text-[#FBF6F1] leading-snug break-words">
                            {s.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-[#924D32] dark:text-[#BEB6AC] mt-0.5">
                            {s.code && (
                              <span className="font-mono font-semibold text-[#BE490C] dark:text-amber-300">
                                Kode: {s.code}
                              </span>
                            )}
                            <span>
                              Bagian: <strong>{s.category}</strong>
                              {s.subcategory && s.subcategory !== s.category
                                ? ` / ${s.subcategory}`
                                : ''}
                            </span>
                            <span>
                              ·{' '}
                              <strong className="text-rose-600 dark:text-rose-400">
                                {s.negDays}x minus
                              </strong>{' '}
                              ·{' '}
                              <strong className="text-emerald-600 dark:text-emerald-400">
                                {s.posDays}x lebih
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="flex items-center justify-end space-x-1.5">
                          <span
                            className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full leading-none tracking-wide ${
                              itemMode === 'neg'
                                ? 'bg-rose-500 text-white'
                                : itemMode === 'pos'
                                ? 'bg-emerald-500 text-white'
                                : 'bg-slate-400 text-white'
                            }`}
                          >
                            {itemMode === 'neg'
                              ? 'MINUS'
                              : itemMode === 'pos'
                              ? 'LEBIH'
                              : 'PAS'}
                          </span>
                          <span
                            className={`text-xs sm:text-sm font-bold ${
                              itemMode === 'neg'
                                ? 'text-rose-600 dark:text-[#FF5B62]'
                                : itemMode === 'pos'
                                ? 'text-emerald-600 dark:text-[#16D6A0]'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {cleanQtyLabel}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] sm:text-xs font-semibold mt-0.5 tracking-tight font-mono ${
                            itemMode === 'neg'
                              ? 'text-rose-600 dark:text-[#FF5B62]'
                              : itemMode === 'pos'
                              ? 'text-emerald-600 dark:text-[#16D6A0]'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {itemMode === 'neg'
                            ? `- ${formatRupiah(displayVal)}`
                            : itemMode === 'pos'
                            ? `+ ${formatRupiah(displayVal)}`
                            : 'Rp 0'}
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="space-y-3 pt-2.5 border-t border-[#F6D8CC] dark:border-[#3E3731]/60">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FBF6F1] dark:bg-[#1C1611] p-2.5 rounded-xl border border-[#F6D6C9] dark:border-[#3E3731]/60 text-xs tabular-nums">
                          <div>
                            <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC]">
                              Di Sistem ESB
                            </p>
                            <p className="font-bold text-[#451300] dark:text-[#FBF6F1] font-mono mt-0.5">
                              {sysLabel}
                            </p>
                          </div>

                          <div className="border-l border-[#F6CFC0] dark:border-[#3E3731]/50 pl-2.5">
                            <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC]">
                              Hitungan Gudang
                            </p>
                            <p className="font-bold text-[#451300] dark:text-[#FBF6F1] font-mono mt-0.5">
                              {opLabel}
                            </p>
                          </div>

                          <div className="sm:border-l border-t sm:border-t-0 border-[#F6CFC0] dark:border-[#3E3731]/50 pt-2 sm:pt-0 sm:pl-2.5">
                            <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC]">
                              Harga / Unit
                            </p>
                            <p className="font-bold text-[#451300] dark:text-[#FBF6F1] font-mono mt-0.5">
                              {s.lastUnitPrice > 0
                                ? formatRupiah(s.lastUnitPrice, false)
                                : '-'}
                            </p>
                          </div>

                          <div className="border-l border-t sm:border-t-0 border-[#F6CFC0] dark:border-[#3E3731]/50 pt-2 sm:pt-0 pl-2.5">
                            <p className="text-[10px] text-[#924D32] dark:text-[#BEB6AC]">
                              Hasil Akhir Periode
                            </p>
                            <p
                              className={`font-bold font-mono mt-0.5 ${
                                s.netVal < -0.5
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : s.netVal > 0.5
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[#451300] dark:text-white'
                              }`}
                            >
                              {s.netVal < -0.5
                                ? `-${formatRupiah(s.netVal)}`
                                : s.netVal > 0.5
                                ? `+${formatRupiah(s.netVal)}`
                                : 'Pas Rp 0'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FDF8F3] dark:bg-[#312A25]/50 px-3 py-2 rounded-xl border border-[#F6D8CC] dark:border-[#3E3731]">
                          <div>
                            <span className="text-[10px] text-[#924D32] dark:text-[#BEB6AC] mr-1.5">
                              Kemasan / Konversi:
                            </span>
                            <strong className="text-[#451300] dark:text-white">
                              {packSpec}
                            </strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenProductInCekBarang(s.name)}
                            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#BE490C] dark:text-amber-300 hover:underline cursor-pointer"
                          >
                            <span>Buka di Cek Barang</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#924D32] dark:text-[#BEB6AC]">
                            Rincian Per Tanggal ({item.entries.length} hari
                            tercatat):
                          </div>
                          <div className="divide-y divide-[#ECE7E2] dark:divide-[#322B25] rounded-xl border border-[#F6D8CC] dark:border-[#3E3731] bg-white dark:bg-[#18130F] overflow-hidden">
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
                                  className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                                >
                                  <div className="space-y-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenDayInHarian(entry.date)
                                      }
                                      className="font-bold text-[#451300] dark:text-white hover:text-[#BE490C] dark:hover:text-amber-300 cursor-pointer"
                                    >
                                      {formatDateId(entry.date)}
                                    </button>
                                    <div className="text-[11px] font-mono text-[#814730] dark:text-[#BEB6AC] tabular-nums">
                                      Di Sistem ESB: {formatQty(r[2])} {unit} ·
                                      Hitungan Gudang: {formatQty(r[3])} {unit}
                                    </div>
                                  </div>

                                  <div className="sm:text-right font-mono tabular-nums">
                                    <div
                                      className={`font-bold ${
                                        rowState === 'neg'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : rowState === 'pos'
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-[#814730] dark:text-[#BEB6AC]'
                                      }`}
                                    >
                                      {rowState === 'neg'
                                        ? `Kurang ${formatQty(
                                            Math.abs(r[4])
                                          )} ${unit}`
                                        : rowState === 'pos'
                                        ? `Lebih ${formatQty(
                                            Math.abs(r[4])
                                          )} ${unit}`
                                        : 'Pas (0)'}
                                      {packNote ? ` (${packNote})` : ''}
                                    </div>
                                    <div
                                      className={`text-[11px] font-bold ${
                                        rowState === 'neg'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : rowState === 'pos'
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-[#814730] dark:text-[#BEB6AC]'
                                      }`}
                                    >
                                      {rowState === 'neg'
                                        ? `- ${formatRupiah(r[6])}`
                                        : rowState === 'pos'
                                        ? `+ ${formatRupiah(r[6])}`
                                        : 'Rp 0'}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedItems((prev) => ({
                        ...prev,
                        [s.name]: !prev[s.name],
                      }))
                    }
                    className="w-full py-2 bg-[#FBF6F1] hover:bg-[#F1ECE7] dark:bg-[#312A25]/40 dark:hover:bg-[#312A25]/80 text-[11px] font-bold text-[#924D32] dark:text-[#BEB6AC] flex items-center justify-center space-x-1 border-t border-[#F6D8CC] dark:border-[#3E3731]/60 transition-colors cursor-pointer"
                  >
                    <span>{isExpanded ? 'Tutup Detail' : 'Lihat Detail'}</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M19 9l-7 7-7-7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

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
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {}
  );

  // Auto-expand the clicked priority product
  useEffect(() => {
    if (selectedProductName && selectedProductName !== '__ALL__') {
      setExpandedItems({ [selectedProductName]: true });
    }
  }, [selectedProductName]);

  const enrichedProductsMap = useMemo(() => {
    const map: Record<string, EnrichedProductItem> = {};
    for (const [name, stat] of Object.entries(summary.productMap)) {
      map[name] = {
        stat,
        sysByUnit: {},
        opByUnit: {},
        entries: [],
      };
    }

    for (const date of summary.activeDates) {
      const rows = data[date] ?? [];
      for (const rawRow of rows) {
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

  const top10List = useMemo(
    () => allModeProducts.slice(0, 10),
    [allModeProducts]
  );

  const selectedProductItem =
    selectedProductName && selectedProductName !== '__ALL__'
      ? enrichedProductsMap[selectedProductName] ?? top10List[0] ?? null
      : null;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q ? allModeProducts : top10List;
    if (!q) return base;
    return base.filter((item: EnrichedProductItem) => {
      const s = item.stat;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [allModeProducts, top10List, searchQuery]);

  const periodLabel =
    viewScope === 'month'
      ? formatMonthId(activeMonth)
      : viewScope === 'range'
      ? formatDateRangeLabel(summary.rangeStart, summary.rangeEnd)
      : formatDateId(activeDay);

  return (
    <div className="space-y-4">
      {/* STICKY TOP BAR */}
      <div className="sticky top-0 z-30 -mt-4 sm:-mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-2 bg-[#FFFDFB] dark:bg-[#120D0A]">
        <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-3 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBackToBeranda}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F9F5F0] hover:bg-[#FEE7DE] dark:bg-[#26201B] dark:hover:bg-[#342D27] border border-[#F8C8B6] dark:border-[#48413B] text-xs sm:text-sm font-extrabold text-[#A33D05] dark:text-amber-300 transition-all cursor-pointer shadow-2xs shrink-0"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Kembali ke Beranda</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#814730] dark:text-[#BEB6AC] hidden sm:inline mr-1">
              Periode:{' '}
              <strong className="text-[#451300] dark:text-white">
                {periodLabel}
              </strong>{' '}
              ({summary.activeDates.length} hari)
            </span>

            <div className="inline-flex items-center rounded-full border border-[#F8C8B6] dark:border-[#3E3731] bg-[#FBF6F1] dark:bg-[#17120E] p-0.5">
              <button
                type="button"
                onClick={() => {
                  onChangeViewScope('range');
                  onOpenRangePicker();
                }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                  viewScope === 'range'
                    ? 'wizzmie-pink-pill text-white'
                    : 'text-[#451300] dark:text-slate-300 hover:text-[#BE490C]'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Ubah Tanggal</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Highlighted Selected Priority Product Card (when user clicked a specific item in Top 10) */}
      {selectedProductItem && (
        <section className="rounded-3xl bg-white dark:bg-[#18130F] border-2 border-[#D65106] dark:border-amber-400 p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#F9D9CD] dark:border-[#362F29]">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#FEE7DE] dark:bg-amber-500/20 text-[#BE490C] dark:text-amber-300">
                  Barang Prioritas Dipilih
                </span>
                {selectedProductItem.stat.code && (
                  <span className="text-xs font-mono font-bold text-[#814730] dark:text-[#BEB6AC]">
                    Kode: {selectedProductItem.stat.code}
                  </span>
                )}
                <span className="text-xs font-semibold text-[#814730] dark:text-[#BEB6AC]">
                  · Bagian: <strong>{selectedProductItem.stat.category}</strong>
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#451300] dark:text-white">
                {selectedProductItem.stat.name}
              </h2>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenProductInCekBarang(selectedProductItem.stat.name)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D65106] hover:bg-[#B84304] text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0 self-start"
            >
              <span>Buka Lengkap di Menu Barang</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 4 Summary Metrics for Selected Product */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="p-3 rounded-2xl bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/25">
              <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                Total Stok Minus ({selectedProductItem.stat.negDays} hari)
              </div>
              <div className="text-sm sm:text-base font-black font-mono text-rose-600 dark:text-rose-400 mt-1">
                -{formatRupiah(selectedProductItem.stat.negVal)}
              </div>
              <div className="text-[11px] text-rose-700/80 dark:text-rose-300/80 font-mono mt-0.5">
                {formatQtyMap(
                  selectedProductItem.stat.negQtyByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25">
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Total Stok Lebih ({selectedProductItem.stat.posDays} hari)
              </div>
              <div className="text-sm sm:text-base font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                +{formatRupiah(selectedProductItem.stat.posVal)}
              </div>
              <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 font-mono mt-0.5">
                {formatQtyMap(
                  selectedProductItem.stat.posQtyByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FBF6F1] dark:bg-[#1E1813] border border-[#F8C8B6] dark:border-[#362F29]">
              <div className="text-[11px] font-bold text-[#814730] dark:text-[#BEB6AC]">
                Hasil Gabungan (Bersih)
              </div>
              <div
                className={`text-sm sm:text-base font-black font-mono mt-1 ${
                  selectedProductItem.stat.netVal < -0.5
                    ? 'text-rose-600 dark:text-rose-400'
                    : selectedProductItem.stat.netVal > 0.5
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[#451300] dark:text-white'
                }`}
              >
                {selectedProductItem.stat.netVal < -0.5
                  ? `-${formatRupiah(selectedProductItem.stat.netVal)}`
                  : selectedProductItem.stat.netVal > 0.5
                  ? `+${formatRupiah(selectedProductItem.stat.netVal)}`
                  : 'Pas Rp 0'}
              </div>
              <div className="text-[11px] text-[#814730] dark:text-[#BEB6AC] font-mono mt-0.5">
                {formatQtyMap(
                  selectedProductItem.stat.qtyByUnit,
                  selectedProductItem.stat.name,
                  true
                )}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FBF6F1] dark:bg-[#1E1813] border border-[#F8C8B6] dark:border-[#362F29]">
              <div className="text-[11px] font-bold text-[#814730] dark:text-[#BEB6AC]">
                Total Sistem vs Fisik Gudang
              </div>
              <div className="text-xs font-bold font-mono text-[#451300] dark:text-white mt-1">
                ESB:{' '}
                {formatQtyMap(
                  selectedProductItem.sysByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
              <div className="text-xs font-bold font-mono text-[#BE490C] dark:text-amber-300 mt-0.5">
                Fisik:{' '}
                {formatQtyMap(
                  selectedProductItem.opByUnit,
                  selectedProductItem.stat.name
                )}
              </div>
            </div>
          </div>

          {/* Daily Breakdown for Selected Priority Product */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#924D32] dark:text-[#BEB6AC]">
              Riwayat Opname Harian ({selectedProductItem.entries.length} Hari):
            </div>
            <div className="divide-y divide-[#ECE7E2] dark:divide-[#322B25] rounded-2xl border border-[#F6D8CC] dark:border-[#3E3731] bg-[#FBF6F1]/50 dark:bg-[#140F0B] overflow-hidden max-h-80 overflow-y-auto">
              {selectedProductItem.entries.map((entry, idx) => {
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
                    key={`${entry.date}-${idx}`}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenDayInHarian(entry.date)}
                        className="font-extrabold text-[#451300] dark:text-white hover:text-[#BE490C] dark:hover:text-amber-300 cursor-pointer"
                      >
                        {formatDateId(entry.date)}
                      </button>
                      <div className="text-[11px] font-mono text-[#814730] dark:text-[#BEB6AC] tabular-nums">
                        Di Sistem ESB: {formatQty(r[2])} {unit} · Hitungan
                        Gudang: {formatQty(r[3])} {unit}
                      </div>
                    </div>

                    <div className="sm:text-right font-mono tabular-nums">
                      <div
                        className={`font-bold ${
                          rowState === 'neg'
                            ? 'text-rose-600 dark:text-rose-400'
                            : rowState === 'pos'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#814730] dark:text-[#BEB6AC]'
                        }`}
                      >
                        {rowState === 'neg'
                          ? `Kurang ${formatQty(Math.abs(r[4]))} ${unit}`
                          : rowState === 'pos'
                          ? `Lebih ${formatQty(Math.abs(r[4]))} ${unit}`
                          : 'Pas (0)'}
                        {packNote ? ` (${packNote})` : ''}
                      </div>
                      <div
                        className={`text-[11px] font-bold ${
                          rowState === 'neg'
                            ? 'text-rose-600 dark:text-rose-400'
                            : rowState === 'pos'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#814730] dark:text-[#BEB6AC]'
                        }`}
                      >
                        {rowState === 'neg'
                          ? `- ${formatRupiah(r[6])}`
                          : rowState === 'pos'
                          ? `+ ${formatRupiah(r[6])}`
                          : 'Rp 0'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* TOP 10 & ALL PRIORITY ITEMS LIST */}
      <section className="surface-3d rounded-3xl p-4 sm:p-6 border border-[#F8C8B6] dark:border-[#3E3731] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-3.5 border-b border-[#F9D9CD] dark:border-[#362F29]">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#BE490C] dark:text-[#ACE25B]">
              BARANG PRIORITAS DICEK · PERINGKAT SELISIH TERBESAR
            </span>
            <h1 className="text-base sm:text-lg font-extrabold text-[#451300] dark:text-white">
              {mode === 'neg'
                ? 'Top Barang Prioritas Stok Minus (Kurang)'
                : 'Top Barang Prioritas Stok Lebih'}
            </h1>
            <p className="text-xs text-[#924D32] dark:text-[#BEB6AC]">
              Ketuk salah satu barang di bawah untuk melihat rincian harian
              lengkapnya di halaman ini.
            </p>
          </div>

          <div className="inline-flex items-center rounded-full border border-[#F8C8B6] dark:border-[#3E3731] bg-white dark:bg-[#17120E] p-1 shrink-0 self-start lg:self-center shadow-2xs">
            <button
              type="button"
              onClick={() => onChangeMode('neg')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'neg'
                  ? 'wizzmie-pink-pill text-white'
                  : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Prioritas Minus</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('pos')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'pos'
                  ? 'wizzmie-pink-pill text-white'
                  : 'text-[#814730] dark:text-slate-300 hover:text-[#BE490C]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Prioritas Lebih</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#924D32] dark:text-[#FE8F63] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari barang prioritas lainnya..."
            className="w-full pl-11 pr-10 py-2.5 text-xs sm:text-sm rounded-full border border-[#F8C8B6] dark:border-[#3E3731] bg-white dark:bg-[#17120E] text-[#451300] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#D65106]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-6 h-6 rounded-full bg-[#F8D4C6] dark:bg-[#322B26] text-[#521900] dark:text-slate-200 flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {filteredList.map((item, idx) => {
            const s = item.stat;
            const isSelected = selectedProductItem?.stat.name === s.name;
            const isExpanded = !!expandedItems[s.name];
            const val = mode === 'neg' ? s.negVal : s.posVal;
            const qtyMap = mode === 'neg' ? s.negQtyByUnit : s.posQtyByUnit;

            return (
              <article
                key={s.name}
                className={`bg-white dark:bg-[#241E19] border rounded-2xl overflow-hidden shadow-xs transition-all ${
                  isSelected
                    ? 'border-[#D65106] dark:border-amber-400 ring-1 ring-[#D65106]/30'
                    : 'border-[#F8C8B6] dark:border-[#3E3731]'
                }`}
              >
                <div
                  onClick={() => {
                    onSelectProductName(s.name);
                    setExpandedItems((prev) => ({
                      ...prev,
                      [s.name]: !prev[s.name],
                    }));
                  }}
                  className="p-3.5 sm:p-4 flex justify-between items-start gap-2.5 cursor-pointer hover:bg-[#FBF6F1]/60 dark:hover:bg-[#2D251F]/50 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#F9F5F0] dark:bg-[#312A25] border border-[#F8C8B6] dark:border-[#49423C] text-[#BE490C] dark:text-amber-300 font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-[15px] font-bold text-[#451300] dark:text-[#FBF6F1] leading-snug break-words">
                        {s.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-[#924D32] dark:text-[#BEB6AC] mt-0.5">
                        {s.code && (
                          <span className="font-mono font-semibold text-[#BE490C] dark:text-amber-300">
                            Kode: {s.code}
                          </span>
                        )}
                        <span>
                          Bagian: <strong>{s.category}</strong>
                        </span>
                        <span>
                          ·{' '}
                          {mode === 'neg'
                            ? `${s.negDays}x hari minus`
                            : `${s.posDays}x hari lebih`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div
                      className={`text-xs sm:text-sm font-extrabold font-mono ${
                        mode === 'neg'
                          ? 'text-rose-600 dark:text-[#FF5B62]'
                          : 'text-emerald-600 dark:text-[#16D6A0]'
                      }`}
                    >
                      {mode === 'neg'
                        ? `-${formatRupiah(val)}`
                        : `+${formatRupiah(val)}`}
                    </div>
                    <div className="text-[11px] text-[#814730] dark:text-[#BEB6AC] font-mono">
                      {formatQtyMap(qtyMap, s.name)}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-[#F6D8CC] dark:border-[#3E3731]/60 bg-[#FBF6F1]/50 dark:bg-[#1C1611] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#814730] dark:text-[#BEB6AC]">
                        Di Sistem ESB:{' '}
                        <strong>{formatQtyMap(item.sysByUnit, s.name)}</strong>{' '}
                        · Hitungan Gudang:{' '}
                        <strong>{formatQtyMap(item.opByUnit, s.name)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenProductInCekBarang(s.name)}
                        className="inline-flex items-center gap-1 font-extrabold text-[#BE490C] dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        <span>Buka di Cek Barang</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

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
    label: string;
    value: number;
    pctVal: number;
    description: string;
  }[] = [
    {
      key: 'netSales',
      label: 'Net Sales',
      value: report.netSales,
      pctVal: 100,
      description:
        'Total penjualan bersih (Revenue dikurangi Sales Discount) yang menjadi acuan pembagi 100% untuk seluruh pos Laba Rugi.',
    },
    {
      key: 'totalCogs',
      label: 'Total COGS (HPP)',
      value: report.totalCogs,
      pctVal: pct(report.totalCogs),
      description:
        'Total Harga Pokok Penjualan (Cost of Goods Sold) bahan baku makanan, minuman, dan kemasan terhadap Net Sales.',
    },
    {
      key: 'grossProfit',
      label: 'Gross Profit (Laba Kotor)',
      value: report.grossProfit,
      pctVal: pct(report.grossProfit),
      description:
        'Selisih antara Net Sales dikurangi Total COGS sebelum dikurangi biaya operasional.',
    },
    {
      key: 'totalOpex',
      label: 'Biaya Operasional',
      value: report.totalOpex,
      pctVal: pct(report.totalOpex),
      description:
        'Seluruh beban operasional harian dan bulanan dibandingkan terhadap Net Sales.',
    },
    {
      key: 'netProfit',
      label: isLoss ? 'Net Loss (Rugi Bersih)' : 'Net Profit (Laba Bersih)',
      value: report.netProfit,
      pctVal: pct(report.netProfit),
      description:
        'Hasil akhir Laba/Rugi Bersih setelah Gross Profit dikurangi Biaya Operasional dan beban/pendapatan lainnya.',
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
    <div className="space-y-4">
      {/* STICKY TOP BAR */}
      <div className="sticky top-0 z-30 -mt-4 sm:-mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-2 bg-[#FFFDFB] dark:bg-[#120D0A]">
        <div className="rounded-2xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-3 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBackToBeranda}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F9F5F0] hover:bg-[#FEE7DE] dark:bg-[#26201B] dark:hover:bg-[#342D27] border border-[#F8C8B6] dark:border-[#48413B] text-xs sm:text-sm font-extrabold text-[#A33D05] dark:text-amber-300 transition-all cursor-pointer shadow-2xs shrink-0"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Kembali ke Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenFullProfitLoss(report.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <span>Buka Menu Laba Rugi Lengkap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 5 Metric Switcher Cards */}
      <section className="rounded-3xl bg-white dark:bg-[#18130F] border border-[#F8C8B6] dark:border-[#3E3731] p-3.5 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#924D32] dark:text-[#BEB6AC]">
              Ringkasan Laba Rugi · {formatMonthId(report.monthKey)} (Periode{' '}
              {formatPnlPeriodRange(report)})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {metricTabs.map((m) => {
            const isSelected = m.key === activeMetric;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onSelectMetric(m.key)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-br from-[#F9F5F0] to-[#FEE6DD] dark:from-[#2E2722] dark:to-[#241D18] border-[#D65106] dark:border-amber-400 shadow-xs'
                    : 'bg-[#FBF6F1]/70 hover:bg-[#F9F5F0] dark:bg-[#1E1813] dark:hover:bg-[#27201B] border-[#F8C8B6] dark:border-[#362F29]'
                }`}
              >
                <div className="text-[11px] font-bold text-[#814730] dark:text-[#BEB6AC] truncate">
                  {m.label}
                </div>
                <div className="text-sm font-black font-mono text-[#451300] dark:text-white mt-1 tabular-nums">
                  {formatSignedRupiah(m.value)}
                </div>
                <div className="text-[11px] font-mono font-semibold text-[#BE490C] dark:text-amber-300 mt-0.5 tabular-nums">
                  {formatPercentId(m.pctVal)} dari Net Sales
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Breakdown Rows for Selected Metric */}
      <section className="surface-3d rounded-3xl p-4 sm:p-6 border border-[#F8C8B6] dark:border-[#3E3731] space-y-4">
        <div className="pb-3 border-b border-[#F9D9CD] dark:border-[#362F29] space-y-1">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#BE490C] dark:text-[#ACE25B]">
            RINCIAN POS LABA RUGI
          </span>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-base sm:text-lg font-extrabold text-[#451300] dark:text-white">
              {currentTab.label}
            </h1>
            <span className="px-3 py-0.5 rounded-full text-xs sm:text-sm font-extrabold font-mono bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 tabular-nums">
              {formatSignedRupiah(currentTab.value)} (
              {formatPercentId(currentTab.pctVal)})
            </span>
          </div>
          <p className="text-xs text-[#924D32] dark:text-[#BEB6AC]">
            {currentTab.description}
          </p>
        </div>

        <div className="space-y-2.5">
          {relevantItems.map((row, rIdx) => {
            const rowPct = pct(row.value);
            const isSummaryRow =
              row.kind === 'summary' || row.kind === 'anchor';
            return (
              <div
                key={`${row.account}-${row.description}-${rIdx}`}
                className={`p-3.5 sm:p-4 rounded-2xl border ${
                  isSummaryRow
                    ? 'bg-[#FEE7DE]/70 dark:bg-[#2E251F] border-[#D65106]/50 dark:border-amber-400/40 font-bold'
                    : 'bg-white dark:bg-[#241E19] border-[#F8C8B6] dark:border-[#3E3731]'
                } space-y-2`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#451300] dark:text-white">
                      {row.description}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-sm font-extrabold text-[#451300] dark:text-white">
                      {formatSignedRupiah(row.value)}
                    </div>
                    <div className="text-xs font-bold text-[#BE490C] dark:text-amber-300">
                      {formatPercentId(rowPct)}
                    </div>
                  </div>
                </div>

                {/* Rumus Persentase (÷ Net Sales) */}
                <div className="rounded-xl bg-[#FBF6F1] dark:bg-[#18130F] border border-[#F6D8CC] dark:border-[#3E3731] px-3 py-2 text-[11px] font-mono text-[#814730] dark:text-[#BEB6AC] tabular-nums">
                  Rumus Persentase (÷ Net Sales):{' '}
                  <strong className="text-[#451300] dark:text-white">
                    {formatSignedRupiah(row.value)} ÷{' '}
                    {formatSignedRupiah(report.netSales)} × 100% ={' '}
                    {formatPercentId(rowPct)}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
