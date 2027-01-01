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

export type KeperluanGroupId = 'food' | 'packaging' | 'beverage' | 'operational';

export interface KeperluanGroupDefinition {
  id: KeperluanGroupId;
  title: string;
  shortLabel: string;
  description: string;
  indicationNeg: string;
  indicationPos: string;
  barColor: string;
  badgeClass: string;
}

export const KEPERLUAN_GROUP_LIST: KeperluanGroupDefinition[] = [
  {
    id: 'food',
    title: 'Bahan Makanan & Masakan',
    shortLabel: 'Bahan Makanan',
    description:
      'Bahan baku utama makanan, mie, dimsum, daging/ayam, sayuran, bumbu masakan, saus, dan minyak.',
    indicationNeg: 'Potensi waste / takaran porsi berlebih',
    indicationPos: 'Potensi porsi kurang / belum terpotong di sistem',
    barColor: '#991B1B',
    badgeClass: '',
  },
  {
    id: 'packaging',
    title: 'Kemasan & Plastik (Packaging)',
    shortLabel: 'Kemasan & Plastik',
    description:
      'Paper bowl, lunch box, cup, tutup (lid), sedotan, sumpit, sendok, kantong plastik, dan stiker kemasan.',
    indicationNeg: 'Potensi salah input / tercecer / hilang',
    indicationPos: 'Potensi salah hitung pack/pcs atau take-away belum tercatat',
    barColor: '#B45309',
    badgeClass: '',
  },
  {
    id: 'beverage',
    title: 'Bahan Minuman & Bar',
    shortLabel: 'Bahan Minuman',
    description:
      'Susu, sirup, bubuk minuman (powder), teh, kopi, krimer, topping minuman, jelly, boba, dan gelato.',
    indicationNeg: 'Potensi takaran resep berlebih / tumpah di bar',
    indicationPos: 'Potensi takaran minuman kurang / selisih konversi botol-ml',
    barColor: '#1D4ED8',
    badgeClass: '',
  },
  {
    id: 'operational',
    title: 'Perlengkapan & Operasional',
    shortLabel: 'Operasional',
    description:
      'Tisu, sabun cuci, cairan pembersih (chemical), sanitizer, gas LPG, ATK, dan perlengkapan operasional harian.',
    indicationNeg: 'Pemakaian kebersihan harian / selisih pencatatan',
    indicationPos: 'Stok gudang operasional belum diinput pemakaian',
    barColor: '#475569',
    badgeClass: '',
  },
];

const KEPERLUAN_CODES: Record<KeperluanGroupId, string> = {
  food: '5101',
  beverage: '5102',
  packaging: '5103',
  operational: '6101',
};

export function classifyKeperluanGroup(
  name: string,
  category: string,
  subcategory: string
): KeperluanGroupId {
  const combined = `${name} ${category} ${subcategory}`.toLowerCase();
  if (
    /\b(packaging|kemasan|cup|lid|straw|sedotan|paper|papper|bowl|lunch\s*box|box|plastik|kresek|tas|spunbond|sumpit|sendok|spoons|garpu|tutup|seal|wrap|mika|kantong|chopstick|sticker|kertas)\b/i.test(
      combined
    )
  ) {
    return 'packaging';
  }
  if (
    /\b(tissue|tisu|sabun|cleaner|soap|sanitizer|nobla|suma|portex|gas|lpg|topi|undangan|balon|birthday|chemical|atk|operasional|kebersihan|general)\b/i.test(
      combined
    )
  ) {
    return 'operational';
  }
  if (
    /\b(beverage|drink|minuman|bar|milk|susu|sirup|syrup|powder|tea|teh|coffee|kopi|sunquick|frappe|matcha|taro|redvelvet|skm|gelato|whipping|air\s*mineral|yakult|jelly|boba|toping\s*(caramel|coklat)|leci|rozen|hazelnut|vanila)\b/i.test(
      combined
    )
  ) {
    return 'beverage';
  }
  return 'food';
}

type SummaryResult = ReturnType<typeof computeSummary>;

interface EnrichedKeperluanProduct {
  stat: ProductStat;
  sysByUnit: Record<string, number>;
  opByUnit: Record<string, number>;
  entries: { date: string; meta: ConvertedStockRow }[];
}

export function KeperluanDetailPage({
  activeKeperluanId,
  mode,
  onChangeMode,
  onSelectKeperluanId,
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
  activeKeperluanId: KeperluanGroupId;
  mode: 'neg' | 'pos';
  onChangeMode: (next: 'neg' | 'pos') => void;
  onSelectKeperluanId: (id: KeperluanGroupId) => void;
  onBackToBeranda: () => void;
  onOpenProductInCekBarang: (productName: string) => void;
  onOpenDayInHarian: (date: string) => void;
  onOpenRangePicker: () => void;
  onChangeViewScope: (scope: ViewScope) => void;
  onSelectDay: (date: string) => void;
  summary: SummaryResult;
  data: StockDataset;
  activeMonth: string;
  activeDay: string;
  activeMonthDates: string[];
  viewScope: ViewScope;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [bagianFilter, setBagianFilter] = useState('ALL');
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    setSearchQuery('');
    setBagianFilter('ALL');
    setExpandedItems({});
  }, [activeKeperluanId, mode]);

  const activeGroupDef =
    KEPERLUAN_GROUP_LIST.find((g) => g.id === activeKeperluanId) ??
    KEPERLUAN_GROUP_LIST[0];

  const allBucketsSummary = useMemo(() => {
    const map: Record<
      KeperluanGroupId,
      {
        negVal: number;
        posVal: number;
        netVal: number;
        negItemCount: number;
        posItemCount: number;
        totalCount: number;
      }
    > = {
      food: { negVal: 0, posVal: 0, netVal: 0, negItemCount: 0, posItemCount: 0, totalCount: 0 },
      packaging: { negVal: 0, posVal: 0, netVal: 0, negItemCount: 0, posItemCount: 0, totalCount: 0 },
      beverage: { negVal: 0, posVal: 0, netVal: 0, negItemCount: 0, posItemCount: 0, totalCount: 0 },
      operational: { negVal: 0, posVal: 0, netVal: 0, negItemCount: 0, posItemCount: 0, totalCount: 0 },
    };

    for (const prod of Object.values(summary.productMap)) {
      const gid = classifyKeperluanGroup(
        prod.name,
        prod.category,
        prod.subcategory
      );
      const b = map[gid];
      b.totalCount++;
      b.negVal += prod.negVal;
      b.posVal += prod.posVal;
      b.netVal += prod.netVal;
      if (prod.negVal < -0.5) b.negItemCount++;
      if (prod.posVal > 0.5) b.posItemCount++;
    }
    return map;
  }, [summary]);

  const { productsInGroup, groupNegVal, groupPosVal } = useMemo(() => {
    const enrichedMap: Record<string, EnrichedKeperluanProduct> = {};
    let gNeg = 0;
    let gPos = 0;

    for (const [name, stat] of Object.entries(summary.productMap)) {
      const gid = classifyKeperluanGroup(
        stat.name,
        stat.category,
        stat.subcategory
      );
      if (gid !== activeKeperluanId) continue;

      enrichedMap[name] = { stat, sysByUnit: {}, opByUnit: {}, entries: [] };
      gNeg += stat.negVal;
      gPos += stat.posVal;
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
      productsInGroup: Object.values(enrichedMap),
      groupNegVal: gNeg,
      groupPosVal: gPos,
    };
  }, [summary, data, activeKeperluanId]);

  const minusProducts = useMemo(
    () =>
      productsInGroup
        .filter((p) => p.stat.negVal < -0.5)
        .sort((a, b) => a.stat.negVal - b.stat.negVal),
    [productsInGroup]
  );

  const plusProducts = useMemo(
    () =>
      productsInGroup
        .filter((p) => p.stat.posVal > 0.5)
        .sort((a, b) => b.stat.posVal - a.stat.posVal),
    [productsInGroup]
  );

  const activeModeList = mode === 'neg' ? minusProducts : plusProducts;
  const activeModeTotalVal = mode === 'neg' ? groupNegVal : groupPosVal;

  const availableBagianList = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of activeModeList) {
      const cat = item.stat.category || 'Lainnya';
      map[cat] = (map[cat] ?? 0) + 1;
    }
    return Object.entries(map)
      .map(([bagian, count]) => ({ bagian, count }))
      .sort((a, b) => b.count - a.count);
  }, [activeModeList]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeModeList.filter((item) => {
      const s = item.stat;
      if (bagianFilter !== 'ALL' && s.category !== bagianFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.subcategory.toLowerCase().includes(q)
      );
    });
  }, [activeModeList, searchQuery, bagianFilter]);

  const filteredTotal = useMemo(
    () =>
      filteredProducts.reduce(
        (acc, item) => acc + (mode === 'neg' ? item.stat.negVal : item.stat.posVal),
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
      {/* STICKY ACCOUNTING TOPBAR */}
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
                <span>Kelompok Biaya</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold acct-sec truncate">
                  {activeGroupDef.shortLabel}
                </span>
              </div>
              <h1 className="font-display font-bold text-sm sm:text-base acct-ink truncate">
                {KEPERLUAN_CODES[activeGroupDef.id]} · {activeGroupDef.title}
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

      {/* 4 COST GROUP SWITCHER STRIP */}
      <section className="acct-sheet overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x acct-border">
          {KEPERLUAN_GROUP_LIST.map((g) => {
            const isSelected = g.id === activeKeperluanId;
            const bStat = allBucketsSummary[g.id];
            const modeCount =
              mode === 'neg' ? bStat.negItemCount : bStat.posItemCount;
            const modeVal = mode === 'neg' ? bStat.negVal : bStat.posVal;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectKeperluanId(g.id)}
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
                  <span className="acct-num font-semibold">
                    {KEPERLUAN_CODES[g.id]}
                  </span>
                  <span className="acct-num">{modeCount} item</span>
                </div>
                <div
                  className={`mt-1 text-xs font-bold truncate ${
                    isSelected ? 'acct-cobalt' : 'acct-ink'
                  }`}
                >
                  {g.shortLabel}
                </div>
                <div
                  className={`mt-1 acct-num text-sm font-bold ${
                    Math.abs(modeVal) <= 0.5
                      ? 'acct-muted'
                      : mode === 'neg'
                      ? 'acct-neg'
                      : 'acct-pos'
                  }`}
                >
                  {Math.abs(modeVal) <= 0.5
                    ? 'Rp 0'
                    : mode === 'neg'
                    ? `−${formatCompactRupiah(Math.abs(modeVal))}`
                    : `+${formatCompactRupiah(Math.abs(modeVal))}`}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* MAIN ACCOUNTING LEDGER TABLE */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b acct-border space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                  {activeGroupDef.title}
                </h2>
                <span
                  className={`acct-num text-sm font-bold ${
                    mode === 'neg' ? 'acct-neg' : 'acct-pos'
                  }`}
                >
                  {mode === 'neg'
                    ? `−${formatRupiah(Math.abs(activeModeTotalVal))}`
                    : `+${formatRupiah(Math.abs(activeModeTotalVal))}`}
                </span>
                <span className="text-xs acct-muted acct-num">
                  · {activeModeList.length} item{' '}
                  {mode === 'neg' ? 'defisit' : 'surplus'}
                </span>
              </div>
              <p className="text-xs acct-muted">
                Indikasi audit:{' '}
                <strong className="acct-sec">
                  {mode === 'neg'
                    ? activeGroupDef.indicationNeg
                    : activeGroupDef.indicationPos}
                </strong>
                . Klik baris barang untuk membuka jurnal opname per tanggal.
              </p>
            </div>

            <div className="acct-seg self-start lg:self-center shrink-0">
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
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-8 relative">
              <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari dari ${activeModeList.length} item di ${activeGroupDef.shortLabel}...`}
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

            <div className="sm:col-span-4">
              <select
                aria-label="Filter bagian"
                value={bagianFilter}
                onChange={(e) => setBagianFilter(e.target.value)}
                className="acct-input w-full px-3 py-2 text-xs sm:text-[13px] font-medium cursor-pointer"
              >
                <option value="ALL">
                  Semua Area ({activeModeList.length} item)
                </option>
                {availableBagianList.map((b) => (
                  <option key={b.bagian} value={b.bagian}>
                    {b.bagian} ({b.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(searchQuery.trim() !== '' || bagianFilter !== 'ALL') && (
            <div className="flex items-center justify-between text-xs acct-muted">
              <span>
                Menampilkan{' '}
                <strong className="acct-num acct-ink">
                  {filteredProducts.length}
                </strong>{' '}
                dari{' '}
                <strong className="acct-num acct-ink">
                  {activeModeList.length}
                </strong>{' '}
                item
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setBagianFilter('ALL');
                }}
                className="font-semibold acct-cobalt hover:underline cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          )}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs acct-muted">
            Tidak ada item {mode === 'neg' ? 'defisit' : 'surplus'} yang cocok
            dengan filter pada kelompok <strong>{activeGroupDef.title}</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  <th className="acct-th py-2.5 pl-4 sm:pl-6 pr-2 w-10">No</th>
                  <th className="acct-th py-2.5 px-2">Nama Barang &amp; Area</th>
                  <th className="acct-th py-2.5 px-2 text-right hidden md:table-cell">
                    Sistem ESB
                  </th>
                  <th className="acct-th py-2.5 px-2 text-right hidden md:table-cell">
                    Fisik Gudang
                  </th>
                  <th className="acct-th py-2.5 px-2 text-right">Selisih Qty</th>
                  <th className="acct-th py-2.5 pl-2 pr-4 sm:pr-6 text-right">
                    Nilai (Rp)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y acct-border-subtle">
                {filteredProducts.map((item, idx) => {
                  const s = item.stat;
                  const isExpanded = !!expandedItems[s.name];
                  const displayVal = mode === 'neg' ? s.negVal : s.posVal;
                  const displayQtyMap =
                    mode === 'neg' ? s.negQtyByUnit : s.posQtyByUnit;
                  const cleanQtyLabel = formatQtyMap(
                    displayQtyMap,
                    s.name,
                    false
                  )
                    .replace(/^(Kurang|Lebih)\s+/i, '')
                    .replace(/^Pas\s*\((.*)\)$/i, '$1');
                  const sysLabel = formatQtyMap(item.sysByUnit, s.name);
                  const opLabel = formatQtyMap(item.opByUnit, s.name);
                  const packSpec =
                    getItemPackagingSpec(s.name)?.specText ||
                    'Sesuai satuan dasar ESB';

                  return (
                    <React.Fragment key={s.name}>
                      <tr
                        onClick={() =>
                          setExpandedItems((prev) => ({
                            ...prev,
                            [s.name]: !prev[s.name],
                          }))
                        }
                        className="acct-row-hover cursor-pointer"
                        style={
                          isExpanded
                            ? { backgroundColor: 'var(--acct-surface-subtle)' }
                            : undefined
                        }
                      >
                        <td className="py-3 pl-4 sm:pl-6 pr-2 align-top acct-num text-xs acct-muted">
                          <span className="inline-flex items-center gap-1">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 acct-cobalt" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 acct-muted" />
                            )}
                            <span>{String(idx + 1).padStart(2, '0')}</span>
                          </span>
                        </td>
                        <td className="py-3 px-2 align-top min-w-[190px]">
                          <div className="text-[13px] font-semibold acct-ink leading-snug">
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
                              {mode === 'neg'
                                ? `${s.negDays} hr defisit`
                                : `${s.posDays} hr surplus`}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top text-right acct-num text-xs acct-sec hidden md:table-cell whitespace-nowrap">
                          {sysLabel}
                        </td>
                        <td className="py-3 px-2 align-top text-right acct-num text-xs acct-ink font-medium hidden md:table-cell whitespace-nowrap">
                          {opLabel}
                        </td>
                        <td
                          className={`py-3 px-2 align-top text-right acct-num text-xs font-semibold whitespace-nowrap ${
                            mode === 'neg' ? 'acct-neg' : 'acct-pos'
                          }`}
                        >
                          {mode === 'neg' ? '−' : '+'}
                          {cleanQtyLabel}
                        </td>
                        <td className="py-3 pl-2 pr-4 sm:pr-6 align-top text-right whitespace-nowrap">
                          <div
                            className={`acct-num text-[13px] font-bold ${
                              mode === 'neg' ? 'acct-neg' : 'acct-pos'
                            }`}
                          >
                            {mode === 'neg'
                              ? `−${formatRupiah(Math.abs(displayVal))}`
                              : `+${formatRupiah(Math.abs(displayVal))}`}
                          </div>
                          {s.lastUnitPrice > 0 && (
                            <div className="acct-num text-[10.5px] acct-muted mt-0.5">
                              @{formatRupiah(s.lastUnitPrice, false)}
                            </div>
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td
                            colSpan={6}
                            className="p-0"
                            style={{
                              backgroundColor: 'var(--acct-surface-subtle)',
                            }}
                          >
                            <div className="px-4 sm:px-6 py-3.5 border-t acct-border-subtle space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 acct-muted">
                                  <span>
                                    Konversi:{' '}
                                    <strong className="acct-ink">
                                      {packSpec}
                                    </strong>
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Net Periode:{' '}
                                    <strong
                                      className={`acct-num ${
                                        s.netVal < -0.5
                                          ? 'acct-neg'
                                          : s.netVal > 0.5
                                          ? 'acct-pos'
                                          : 'acct-ink'
                                      }`}
                                    >
                                      {s.netVal < -0.5
                                        ? `−${formatRupiah(Math.abs(s.netVal))}`
                                        : s.netVal > 0.5
                                        ? `+${formatRupiah(Math.abs(s.netVal))}`
                                        : 'Rp 0'}
                                    </strong>
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenProductInCekBarang(s.name);
                                  }}
                                  className="inline-flex items-center gap-1 font-semibold acct-cobalt hover:underline cursor-pointer"
                                >
                                  <span>Buka di All Item</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div
                                className="overflow-x-auto border acct-border rounded-md"
                                style={{ backgroundColor: 'var(--acct-surface)' }}
                              >
                                <table className="w-full border-collapse text-left text-xs">
                                  <thead>
                                    <tr>
                                      <th className="acct-th py-2 px-3">
                                        Tanggal
                                      </th>
                                      <th className="acct-th py-2 px-2 text-right">
                                        Sistem ESB
                                      </th>
                                      <th className="acct-th py-2 px-2 text-right">
                                        Fisik
                                      </th>
                                      <th className="acct-th py-2 px-2 text-right">
                                        Selisih Qty
                                      </th>
                                      <th className="acct-th py-2 px-3 text-right">
                                        Nilai (Rp)
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y acct-border-subtle">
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
                                      const tone =
                                        rowState === 'neg'
                                          ? 'acct-neg'
                                          : rowState === 'pos'
                                          ? 'acct-pos'
                                          : 'acct-muted';
                                      return (
                                        <tr
                                          key={`${entry.date}-${eIdx}`}
                                          className="acct-row-hover"
                                        >
                                          <td className="py-2 px-3 whitespace-nowrap">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onOpenDayInHarian(entry.date);
                                              }}
                                              className="font-semibold acct-cobalt hover:underline cursor-pointer"
                                            >
                                              {formatDateId(entry.date)}
                                            </button>
                                          </td>
                                          <td className="py-2 px-2 text-right acct-num acct-sec whitespace-nowrap">
                                            {formatQty(r[2])} {unit}
                                          </td>
                                          <td className="py-2 px-2 text-right acct-num acct-ink whitespace-nowrap">
                                            {formatQty(r[3])} {unit}
                                          </td>
                                          <td
                                            className={`py-2 px-2 text-right acct-num font-semibold whitespace-nowrap ${tone}`}
                                          >
                                            {rowState === 'neg'
                                              ? `−${formatQty(
                                                  Math.abs(r[4])
                                                )} ${unit}`
                                              : rowState === 'pos'
                                              ? `+${formatQty(
                                                  Math.abs(r[4])
                                                )} ${unit}`
                                              : `0 ${unit}`}
                                            {packNote ? ` (${packNote})` : ''}
                                          </td>
                                          <td
                                            className={`py-2 px-3 text-right acct-num font-bold whitespace-nowrap ${tone}`}
                                          >
                                            {rowState === 'neg'
                                              ? `−${formatRupiah(
                                                  Math.abs(r[6])
                                                )}`
                                              : rowState === 'pos'
                                              ? `+${formatRupiah(
                                                  Math.abs(r[6])
                                                )}`
                                              : 'Rp 0'}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr
                  className="acct-double-rule"
                  style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
                >
                  <td
                    colSpan={5}
                    className="py-3 pl-4 sm:pl-6 pr-2 text-xs font-bold acct-ink"
                  >
                    Grand Total ({filteredProducts.length} item)
                  </td>
                  <td
                    className={`py-3 pl-2 pr-4 sm:pr-6 text-right acct-num text-sm font-bold whitespace-nowrap ${
                      mode === 'neg' ? 'acct-neg' : 'acct-pos'
                    }`}
                  >
                    {mode === 'neg'
                      ? `−${formatRupiah(Math.abs(filteredTotal))}`
                      : `+${formatRupiah(Math.abs(filteredTotal))}`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
