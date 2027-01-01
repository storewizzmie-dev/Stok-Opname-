import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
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
  formatDateId,
  formatDateRangeLabel,
  formatMonthId,
  formatPackEquivalent,
  formatQty,
  formatQtyMap,
  formatRupiah,
  formatSignedQty,
} from '../lib/stockOpname';

export type BerandaModalType = 'neg' | 'pos' | 'net' | null;

type SummaryResult = ReturnType<typeof computeSummary>;

interface EnrichedProductItem {
  stat: ProductStat;
  sysByUnit: Record<string, number>;
  opByUnit: Record<string, number>;
  entries: { date: string; meta: ConvertedStockRow }[];
}

export function BerandaDetailModal({
  modalType,
  onChangeModalType,
  onClose,
  onOpenProductInCekBarang,
  onOpenDayInHarian,
  summary,
  data,
  activeMonth,
  activeDay,
  viewScope,
}: {
  modalType: BerandaModalType;
  onChangeModalType: (next: BerandaModalType) => void;
  onClose: () => void;
  onOpenProductInCekBarang: (productName: string) => void;
  onOpenDayInHarian: (date: string) => void;
  summary: SummaryResult | null;
  data: StockDataset;
  activeMonth: string;
  activeDay: string;
  viewScope: ViewScope;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [listScope, setListScope] = useState<'net' | 'allEvents'>('net');
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);

  useEffect(() => {
    if (!modalType) return;
    setSearch('');
    setCategoryFilter('ALL');
    setListScope('net');
    setExpandedProduct(null);
  }, [modalType]);

  useEffect(() => {
    if (!modalType) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalType, onClose]);

  const enrichedMap = useMemo(() => {
    const map: Record<string, EnrichedProductItem> = {};
    if (!summary) return map;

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

  const countsAndSample = useMemo(() => {
    if (!summary) {
      return { negRowCount: 0, posRowCount: 0, pasRowCount: 0, sample: null as null | { date: string; product: string; unit: string; sys: number; op: number; diffQty: number; valUnit: number; diffVal: number } };
    }
    let negRowCount = 0;
    let posRowCount = 0;
    let pasRowCount = 0;
    let bestSample: null | { date: string; product: string; unit: string; sys: number; op: number; diffQty: number; valUnit: number; diffVal: number } = null;

    for (const date of summary.activeDates) {
      for (const rawRow of data[date] ?? []) {
        const r = convertRowWithMeta(rawRow).row;
        if (r[6] < 0) negRowCount++;
        else if (r[6] > 0) posRowCount++;
        else pasRowCount++;

        if (
          Math.abs(r[6]) > 0.5 &&
          Math.abs(r[4]) > 1e-9 &&
          r[5] > 0 &&
          (!bestSample || Math.abs(r[6]) > Math.abs(bestSample.diffVal))
        ) {
          bestSample = {
            date,
            product: r[0],
            unit: r[1],
            sys: r[2],
            op: r[3],
            diffQty: r[4],
            valUnit: r[5],
            diffVal: r[6],
          };
        }
      }
    }
    return { negRowCount, posRowCount, pasRowCount, sample: bestSample };
  }, [summary, data]);

  const { netList, everList } = useMemo(() => {
    if (!summary || (modalType !== 'neg' && modalType !== 'pos')) {
      return { netList: [] as EnrichedProductItem[], everList: [] as EnrichedProductItem[] };
    }
    const items = Object.values(enrichedMap);
    if (modalType === 'neg') {
      return {
        netList: items.filter((i) => i.stat.netVal < -0.5).sort((a, b) => a.stat.netVal - b.stat.netVal),
        everList: items.filter((i) => i.stat.negVal < -0.5).sort((a, b) => a.stat.negVal - b.stat.negVal),
      };
    }
    return {
      netList: items.filter((i) => i.stat.netVal > 0.5).sort((a, b) => b.stat.netVal - a.stat.netVal),
      everList: items.filter((i) => i.stat.posVal > 0.5).sort((a, b) => b.stat.posVal - a.stat.posVal),
    };
  }, [summary, enrichedMap, modalType]);

  const activeBaseList = listScope === 'allEvents' ? everList : netList;

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const item of activeBaseList) {
      if (item.stat.category) cats.add(item.stat.category);
    }
    return Array.from(cats).sort((a, b) => a.localeCompare(b, 'id'));
  }, [activeBaseList]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeBaseList.filter((item) => {
      const s = item.stat;
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [activeBaseList, search, categoryFilter]);

  const activeDailyRows = useMemo(() => {
    if (!summary) return [];
    const activeSet = new Set(summary.activeDates);
    return summary.dailyStats.filter((d) => activeSet.has(d.date));
  }, [summary]);

  if (!modalType || !summary) return null;

  const periodLabel =
    viewScope === 'month'
      ? `${formatMonthId(activeMonth)} (${summary.activeDates.length} hari)`
      : viewScope === 'range'
      ? `${formatDateRangeLabel(summary.rangeStart, summary.rangeEnd)} (${summary.activeDates.length} hari)`
      : formatDateId(activeDay);

  const absNeg = Math.abs(summary.totalNeg);
  const absPos = Math.abs(summary.totalPos);
  const isNetMinus = summary.netTotal < -0.5;
  const isNetPlus = summary.netTotal > 0.5;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="beranda-detail-modal-title"
      className="acct-root fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="acct-sheet w-full sm:max-w-3xl rounded-t-xl sm:rounded-xl overflow-hidden max-h-[90vh] flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b acct-border flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
        >
          <div className="min-w-0">
            <h2
              id="beranda-detail-modal-title"
              className="font-display text-base font-bold acct-ink truncate"
            >
              {modalType === 'neg'
                ? 'Rincian Defisit Stok (Minus)'
                : modalType === 'pos'
                ? 'Rincian Surplus Stok (Lebih)'
                : 'Rekonsiliasi Selisih Bersih (Net Variance)'}
            </h2>
            <p className="text-xs acct-muted truncate mt-0.5">{periodLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup rincian"
            className="acct-btn-outline p-2 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-[13px]">
          {(modalType === 'neg' || modalType === 'pos') && (
            <>
              <div className="acct-sheet-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs acct-muted font-semibold">
                    {modalType === 'neg' ? 'Total Nilai Defisit' : 'Total Nilai Surplus'}
                  </div>
                  <div
                    className={`acct-num text-xl font-bold mt-0.5 ${
                      modalType === 'neg' ? 'acct-neg' : 'acct-pos'
                    }`}
                  >
                    {modalType === 'neg' ? '−' : '+'}
                    {formatRupiah(modalType === 'neg' ? summary.totalNeg : summary.totalPos)}
                  </div>
                </div>
                {everList.length > netList.length && (
                  <div className="acct-seg self-start sm:self-center">
                    <button
                      type="button"
                      data-active={listScope === 'net'}
                      onClick={() => setListScope('net')}
                      className="acct-seg-btn"
                    >
                      Net ({netList.length})
                    </button>
                    <button
                      type="button"
                      data-active={listScope === 'allEvents'}
                      onClick={() => setListScope('allEvents')}
                      className="acct-seg-btn"
                    >
                      Semua ({everList.length})
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-7 relative">
                  <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama barang atau kode..."
                    className="acct-input w-full pl-9 pr-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-5">
                  <select
                    aria-label="Filter bagian"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="acct-input w-full px-3 py-2 text-xs cursor-pointer"
                  >
                    <option value="ALL">Semua Area ({activeBaseList.length})</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="acct-sheet overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr>
                        <th className="acct-th py-2 px-3">Barang</th>
                        <th className="acct-th py-2 px-2 text-right">Selisih Qty</th>
                        <th className="acct-th py-2 px-3 text-right">Nilai (Rp)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y acct-border-subtle">
                      {filteredList.map((item) => {
                        const s = item.stat;
                        const isNegMode = modalType === 'neg';
                        const isExpanded = expandedProduct === s.name;
                        const displayRupiah =
                          listScope === 'allEvents'
                            ? isNegMode
                              ? s.negVal
                              : s.posVal
                            : s.netVal;
                        const displayQty =
                          listScope === 'allEvents'
                            ? formatQtyMap(isNegMode ? s.negQtyByUnit : s.posQtyByUnit, s.name, true)
                            : formatQtyMap(s.qtyByUnit, s.name, true);
                        return (
                          <React.Fragment key={s.name}>
                            <tr
                              onClick={() => setExpandedProduct(isExpanded ? null : s.name)}
                              className="acct-row-hover cursor-pointer"
                            >
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5 font-semibold acct-ink">
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 acct-cobalt shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 acct-muted shrink-0" />
                                  )}
                                  <span>{s.name}</span>
                                </div>
                                <div className="text-[11px] acct-muted pl-5">
                                  {s.code ? `${s.code} · ` : ''}
                                  {s.category}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right acct-num acct-sec whitespace-nowrap">
                                {displayQty}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right acct-num font-bold whitespace-nowrap ${
                                  displayRupiah < -0.5 ? 'acct-neg' : 'acct-pos'
                                }`}
                              >
                                {displayRupiah < -0.5 ? '−' : '+'}
                                {formatRupiah(Math.abs(displayRupiah))}
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr>
                                <td
                                  colSpan={3}
                                  className="px-4 py-3 border-t acct-border-subtle"
                                  style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-2">
                                    <span className="acct-muted">
                                      ESB: <strong className="acct-num acct-ink">{formatQtyMap(item.sysByUnit, s.name)}</strong> · Fisik:{' '}
                                      <strong className="acct-num acct-ink">{formatQtyMap(item.opByUnit, s.name)}</strong>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onOpenProductInCekBarang(s.name)}
                                      className="inline-flex items-center gap-1 font-semibold acct-cobalt hover:underline cursor-pointer"
                                    >
                                      <span>Buka All Item</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <div className="divide-y acct-border-subtle border acct-border rounded-md" style={{ backgroundColor: 'var(--acct-surface)' }}>
                                    {item.entries.map((entry, idx) => {
                                      const r = entry.meta.row;
                                      const packNote = formatPackEquivalent(Math.abs(r[4]), r[1], r[0]);
                                      return (
                                        <div key={`${entry.date}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                                          <button
                                            type="button"
                                            onClick={() => onOpenDayInHarian(entry.date)}
                                            className="font-semibold acct-cobalt hover:underline cursor-pointer"
                                          >
                                            {formatDateId(entry.date)}
                                          </button>
                                          <span className="acct-num acct-sec">
                                            {formatSignedQty(r[4])} {r[1]}
                                            {packNote ? ` (${packNote})` : ''}
                                          </span>
                                          <span className={`acct-num font-bold ${r[6] < -0.5 ? 'acct-neg' : r[6] > 0.5 ? 'acct-pos' : 'acct-muted'}`}>
                                            {r[6] < -0.5 ? '−' : r[6] > 0.5 ? '+' : ''}
                                            {formatRupiah(Math.abs(r[6]))}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {modalType === 'net' && (
            <div className="space-y-4">
              <div className="acct-sheet overflow-hidden">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody className="divide-y acct-border-subtle">
                    <tr
                      onClick={() => onChangeModalType('pos')}
                      className="acct-row-hover cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold acct-ink">
                        Total Surplus Stok ({countsAndSample.posRowCount} catatan)
                      </td>
                      <td className="py-3 px-4 text-right acct-num font-bold acct-pos whitespace-nowrap">
                        +{formatRupiah(absPos)}
                      </td>
                    </tr>
                    <tr
                      onClick={() => onChangeModalType('neg')}
                      className="acct-row-hover cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold acct-ink">
                        Total Defisit Stok ({countsAndSample.negRowCount} catatan)
                      </td>
                      <td className="py-3 px-4 text-right acct-num font-bold acct-neg whitespace-nowrap">
                        −{formatRupiah(absNeg)}
                      </td>
                    </tr>
                    <tr
                      className="acct-double-rule"
                      style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
                    >
                      <td className="py-3 px-4 font-bold acct-ink">
                        Selisih Bersih (Surplus − Defisit)
                      </td>
                      <td
                        className={`py-3 px-4 text-right acct-num font-bold whitespace-nowrap ${
                          isNetMinus ? 'acct-neg' : isNetPlus ? 'acct-pos' : 'acct-ink'
                        }`}
                      >
                        {isNetMinus ? '−' : isNetPlus ? '+' : ''}
                        {formatRupiah(Math.abs(summary.netTotal))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {countsAndSample.sample && (
                <div className="acct-sheet-subtle p-3.5 text-xs space-y-1">
                  <div className="font-semibold acct-ink">
                    Contoh Perhitungan Baris ({countsAndSample.sample.product} ·{' '}
                    {formatDateId(countsAndSample.sample.date)})
                  </div>
                  <div className="acct-num acct-sec">
                    ({formatQty(countsAndSample.sample.op)} − {formatQty(countsAndSample.sample.sys)}{' '}
                    {countsAndSample.sample.unit}) × {formatRupiah(countsAndSample.sample.valUnit)} ={' '}
                    <strong className={countsAndSample.sample.diffVal < 0 ? 'acct-neg' : 'acct-pos'}>
                      {countsAndSample.sample.diffVal < 0 ? '−' : '+'}
                      {formatRupiah(Math.abs(countsAndSample.sample.diffVal))}
                    </strong>
                  </div>
                </div>
              )}

              {activeDailyRows.length > 0 && (
                <div className="acct-sheet overflow-hidden">
                  <div className="px-4 py-2.5 border-b acct-border font-semibold acct-ink text-xs">
                    Rincian Harian ({activeDailyRows.length} hari)
                  </div>
                  <div className="divide-y acct-border-subtle max-h-56 overflow-y-auto">
                    {activeDailyRows.map((d) => {
                      const net = d.posVal + d.negVal;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onClick={() => onOpenDayInHarian(d.date)}
                          className="acct-row-hover w-full px-4 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <span className="font-semibold acct-ink">{formatDateId(d.date)}</span>
                          <span className="inline-flex items-center gap-2 acct-num">
                            <span className={net < -0.5 ? 'acct-neg font-bold' : net > 0.5 ? 'acct-pos font-bold' : 'acct-muted'}>
                              {net < -0.5 ? '−' : net > 0.5 ? '+' : ''}
                              {formatRupiah(Math.abs(net), false)}
                            </span>
                            <ArrowRight className="w-3 h-3 acct-muted" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
