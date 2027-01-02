import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Upload,
} from 'lucide-react';
import type { BerandaKpiPageType } from './BerandaKpiDetailPage';
import type { KeperluanGroupId } from './KeperluanDetailPage';
import type { BerandaPnlMetricKey } from './BerandaSubPages';
import type { InfoGuideKey } from './InfoGuide';
import type { PnlMonthReport } from '../lib/profitLoss';
import {
  formatPercentId,
  formatPnlPeriodRange,
  formatSignedRupiah,
} from '../lib/profitLoss';
import {
  DailyStat,
  formatCompactRupiah,
  formatDateId,
  formatMonthId,
  formatRupiah,
} from '../lib/stockOpname';

export interface BerandaKeperluanBucketItem {
  id: KeperluanGroupId;
  title: string;
  indicationNeg: string;
  indicationPos: string;
  negVal: number;
  posVal: number;
  negItemsCount: number;
  posItemsCount: number;
}

export interface BerandaRankedProductItem {
  name: string;
  code?: string;
  category: string;
  negVal: number;
  posVal: number;
  netVal?: number;
  negDays?: number;
  posDays?: number;
}

export interface BerandaCategorySliceItem {
  category: string;
  pct: number;
  negVal: number;
  netVal: number;
}

interface BerandaDashboardViewProps {
  periodLabel: string;
  branchName?: string;
  activeDaysCount?: number;
  totalRowsCount?: number;
  totalPasRowsCount?: number;
  dailyStats?: DailyStat[];
  totalNeg: number;
  totalPos: number;
  netTotal: number;
  negProductsCount: number;
  posProductsCount: number;
  pasProductCount: number;
  totalUniqueProducts: number;
  accExact: string;
  accPctNum: number;
  purposeRankMode: 'neg' | 'pos';
  onChangePurposeRankMode: (mode: 'neg' | 'pos') => void;
  sortedKeperluanBuckets: BerandaKeperluanBucketItem[];
  totalKeperluanModeAbs: number;
  rankMode: 'neg' | 'pos';
  onChangeRankMode: (mode: 'neg' | 'pos') => void;
  rankedItems: BerandaRankedProductItem[];
  totalRankedAbs: number;
  categorySlices: BerandaCategorySliceItem[];
  pnlReport: PnlMonthReport | null;
  pnlMonthCount: number;
  onOpenDatePicker: () => void;
  onOpenKpiPage: (page: BerandaKpiPageType) => void;
  onOpenKeperluan: (id: KeperluanGroupId) => void;
  onOpenBagian: (category: string) => void;
  onOpenPrioritas: (productName: string) => void;
  onOpenDayInHarian?: (date: string) => void;
  onOpenProfitLoss: (reportId?: string) => void;
  onOpenPnlMetricDetail: (metric: BerandaPnlMetricKey) => void;
  onUploadClick: () => void;
  onOpenInfo: (key: InfoGuideKey) => void;
}

const KEPERLUAN_SHORT_LABELS: Record<KeperluanGroupId, string> = {
  food: 'Bahan Makanan',
  beverage: 'Minuman & Bar',
  packaging: 'Kemasan',
  operational: 'Operasional',
};

const KEPERLUAN_CODES: Record<KeperluanGroupId, string> = {
  food: '5101',
  beverage: '5102',
  packaging: '5103',
  operational: '6101',
};

const NEG_SHADES = ['#991B1B', '#DC2626', '#EF4444', '#FCA5A5'];
const POS_SHADES = ['#166534', '#16A34A', '#4ADE80', '#BBF7D0'];
const AREA_SHADES = ['#0F172A', '#334155', '#475569', '#64748B', '#94A3B8'];

export const BerandaDashboardView: React.FC<BerandaDashboardViewProps> = ({
  periodLabel,
  branchName,
  activeDaysCount,
  totalRowsCount,
  totalPasRowsCount,
  dailyStats = [],
  totalNeg,
  totalPos,
  netTotal,
  negProductsCount,
  posProductsCount,
  pasProductCount,
  totalUniqueProducts,
  accExact,
  accPctNum,
  purposeRankMode,
  onChangePurposeRankMode,
  sortedKeperluanBuckets,
  totalKeperluanModeAbs,
  rankMode,
  onChangeRankMode,
  rankedItems,
  totalRankedAbs,
  categorySlices,
  pnlReport,
  pnlMonthCount,
  onOpenDatePicker,
  onOpenKpiPage,
  onOpenKeperluan,
  onOpenBagian,
  onOpenPrioritas,
  onOpenDayInHarian,
  onOpenProfitLoss,
  onOpenPnlMetricDetail,
  onUploadClick,
  onOpenInfo,
}) => {
  const [showAllTopItems, setShowAllTopItems] = useState(false);
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);

  const isPurposeNeg = purposeRankMode === 'neg';
  const isRankNeg = rankMode === 'neg';
  const barShades = isPurposeNeg ? NEG_SHADES : POS_SHADES;

  const daysCount = activeDaysCount ?? dailyStats.length;

  // Daily chart calculations
  const { maxDailySide, activeDayStat, worstDayStat, avgDailyNeg } =
    useMemo(() => {
      if (!dailyStats.length) {
        return {
          maxDailySide: 1,
          activeDayStat: null as DailyStat | null,
          worstDayStat: null as DailyStat | null,
          avgDailyNeg: 0,
        };
      }
      let maxSide = 1;
      let worst = dailyStats[0];
      let sumNeg = 0;
      for (const d of dailyStats) {
        const side = Math.max(Math.abs(d.negVal), Math.abs(d.posVal));
        if (side > maxSide) maxSide = side;
        if (d.negVal < worst.negVal) worst = d;
        sumNeg += d.negVal;
      }
      const picked =
        (selectedDayDate
          ? dailyStats.find((d) => d.date === selectedDayDate)
          : null) ??
        worst ??
        dailyStats[dailyStats.length - 1];
      return {
        maxDailySide: maxSide,
        activeDayStat: picked,
        worstDayStat: worst,
        avgDailyNeg: sumNeg / dailyStats.length,
      };
    }, [dailyStats, selectedDayDate]);

  const activeKeperluanSegments = sortedKeperluanBuckets
    .map((b, idx) => {
      const val = Math.abs(isPurposeNeg ? b.negVal : b.posVal);
      const rawPct =
        totalKeperluanModeAbs > 0 ? (val / totalKeperluanModeAbs) * 100 : 0;
      return {
        id: b.id,
        label: KEPERLUAN_SHORT_LABELS[b.id] || b.title,
        val,
        pct: val > 0.5 ? rawPct : 0,
        color: barShades[idx % barShades.length],
      };
    })
    .filter((s) => s.val > 0.5);

  const totalBagianPctSum =
    categorySlices.reduce((acc, s) => acc + Math.max(0, s.pct), 0) || 1;

  const pnlPct = (value: number) =>
    pnlReport && pnlReport.netSales > 0
      ? (value / pnlReport.netSales) * 100
      : 0;

  const topNegBucket = sortedKeperluanBuckets.find(
    (b) => b.negItemsCount > 0 && Math.abs(b.negVal) > 0.5
  );
  const topUrgentItem = rankedItems[0] ?? null;
  const visibleRankedItems = showAllTopItems
    ? rankedItems
    : rankedItems.slice(0, 5);

  const accuracyStatus =
    accPctNum >= 80
      ? { label: 'Sangat Akurat', toneClass: 'acct-pos' }
      : accPctNum >= 50
      ? { label: 'Cukup Baik', toneClass: 'acct-warn' }
      : { label: 'Perlu Audit', toneClass: 'acct-neg' };

  const totalKeperluanDisplayVal = isPurposeNeg ? totalNeg : totalPos;
  const totalKeperluanDisplayCount = sortedKeperluanBuckets.reduce(
    (acc, b) => acc + (isPurposeNeg ? b.negItemsCount : b.posItemsCount),
    0
  );

  const pnlStatementRows = pnlReport
    ? ([
        {
          key: 'netSales' as BerandaPnlMetricKey,
          code: '4000',
          label: 'Penjualan Bersih (Net Sales)',
          note: 'Basis 100% pendapatan bersih setelah diskon',
          value: pnlReport.netSales,
          pct: 100,
          isSubtotal: false,
          isGrandTotal: false,
        },
        {
          key: 'totalCogs' as BerandaPnlMetricKey,
          code: '5000',
          label: 'Harga Pokok Penjualan (COGS)',
          note: 'Total beban bahan makanan, minuman & kemasan',
          value: pnlReport.totalCogs,
          pct: pnlPct(pnlReport.totalCogs),
          isSubtotal: false,
          isGrandTotal: false,
        },
        {
          key: 'grossProfit' as BerandaPnlMetricKey,
          code: 'SUB',
          label: 'Laba Kotor (Gross Profit)',
          note: 'Net Sales dikurangi COGS',
          value: pnlReport.grossProfit,
          pct: pnlPct(pnlReport.grossProfit),
          isSubtotal: true,
          isGrandTotal: false,
        },
        {
          key: 'totalOpex' as BerandaPnlMetricKey,
          code: '6000',
          label: 'Beban Operasional (OPEX)',
          note: 'Gaji, utilitas, sewa & biaya operasional outlet',
          value: pnlReport.totalOpex,
          pct: pnlPct(pnlReport.totalOpex),
          isSubtotal: false,
          isGrandTotal: false,
        },
        {
          key: 'netProfit' as BerandaPnlMetricKey,
          code: 'NET',
          label:
            pnlReport.netProfit < 0
              ? 'Rugi Bersih (Net Loss)'
              : 'Laba Bersih (Net Profit)',
          note: 'Hasil akhir periode setelah seluruh beban & pendapatan lain',
          value: pnlReport.netProfit,
          pct: pnlPct(pnlReport.netProfit),
          isSubtotal: false,
          isGrandTotal: true,
        },
      ] as const)
    : [];

  return (
    <div className="acct-root space-y-5 pb-4">
      {/* ================= 1. LEDGER MASTHEAD / STATEMENT HEADER ================= */}
      <header className="acct-sheet px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs acct-muted font-medium">
            <span>Ikhtisar Audit Persediaan</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold acct-ink">{periodLabel}</span>
            {branchName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{branchName}</span>
              </>
            )}
          </div>
          <h1 className="font-display font-bold text-lg sm:text-xl tracking-tight acct-ink leading-snug">
            Ringkasan Selisih Stock Opname &amp; Posisi Keuangan
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs acct-muted">
            <span className="acct-num">
              {daysCount > 0 ? `${daysCount} hari opname` : 'Periode aktif'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="acct-num">{totalUniqueProducts} item tercatat</span>
            {typeof totalRowsCount === 'number' && totalRowsCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="acct-num">
                  {totalRowsCount.toLocaleString('id-ID')} baris pemeriksaan
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDatePicker}
            className="acct-btn-outline inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
          >
            <CalendarRange className="w-3.5 h-3.5 acct-muted" />
            <span>Ubah Periode</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('overview')}
            className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer whitespace-nowrap"
          >
            <HelpCircle className="w-3.5 h-3.5 acct-muted" />
            <span>Panduan</span>
          </button>
          <button
            type="button"
            onClick={onUploadClick}
            className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Unggah Excel</span>
          </button>
        </div>
      </header>

      {/* ================= 2. 4-COLUMN ACCOUNTING KPI STRIP (SINGLE-ELEVATION HAIRLINE GRID) ================= */}
      <section
        aria-label="Ringkasan Angka Utama Audit"
        className="acct-sheet overflow-hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x acct-border">
          {/* KPI 1: DEFISIT (DEBIT / LOSS) */}
          <button
            type="button"
            onClick={() => onOpenKpiPage('neg')}
            className="acct-row-hover text-left p-4 sm:p-5 flex flex-col justify-between gap-3 cursor-pointer group border-b sm:border-b xl:border-b-0 acct-border"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold acct-sec">
                Total Defisit Stok (Minus)
              </span>
              <span className="text-[11px] font-medium acct-neg inline-flex items-center gap-0.5 whitespace-nowrap">
                <span>Rincian</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
            <div>
              <div className="acct-num text-xl sm:text-[22px] font-bold acct-neg leading-tight">
                −{formatRupiah(Math.abs(totalNeg), false)}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] acct-muted">
                <span>Fisik &lt; Sistem ESB</span>
                <span className="acct-num font-semibold acct-sec">
                  {negProductsCount} item
                </span>
              </div>
            </div>
          </button>

          {/* KPI 2: SURPLUS (CREDIT / GAIN) */}
          <button
            type="button"
            onClick={() => onOpenKpiPage('pos')}
            className="acct-row-hover text-left p-4 sm:p-5 flex flex-col justify-between gap-3 cursor-pointer group border-b xl:border-b-0 acct-border"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold acct-sec">
                Total Surplus Stok (Lebih)
              </span>
              <span className="text-[11px] font-medium acct-pos inline-flex items-center gap-0.5 whitespace-nowrap">
                <span>Rincian</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
            <div>
              <div className="acct-num text-xl sm:text-[22px] font-bold acct-pos leading-tight">
                +{formatRupiah(Math.abs(totalPos), false)}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] acct-muted">
                <span>Fisik &gt; Sistem ESB</span>
                <span className="acct-num font-semibold acct-sec">
                  {posProductsCount} item
                </span>
              </div>
            </div>
          </button>

          {/* KPI 3: NET VARIANCE (RECONCILIATION) */}
          <button
            type="button"
            onClick={() => onOpenKpiPage('net')}
            className="acct-row-hover text-left p-4 sm:p-5 flex flex-col justify-between gap-3 cursor-pointer group border-b sm:border-b-0 acct-border"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold acct-sec">
                Selisih Bersih (Net Variance)
              </span>
              <span className="text-[11px] font-medium acct-cobalt inline-flex items-center gap-0.5 whitespace-nowrap">
                <span>Rekonsiliasi</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
            <div>
              <div
                className={`acct-num text-xl sm:text-[22px] font-bold leading-tight ${
                  netTotal < -0.5
                    ? 'acct-neg'
                    : netTotal > 0.5
                    ? 'acct-pos'
                    : 'acct-ink'
                }`}
              >
                {netTotal < -0.5 ? '−' : netTotal > 0.5 ? '+' : ''}
                {formatRupiah(Math.abs(netTotal), false)}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] acct-muted">
                <span>Surplus − Defisit</span>
                <span className="font-semibold acct-sec">
                  {netTotal < -0.5
                    ? 'Net Defisit'
                    : netTotal > 0.5
                    ? 'Net Surplus'
                    : 'Seimbang'}
                </span>
              </div>
            </div>
          </button>

          {/* KPI 4: ACCURACY / COMPLIANCE */}
          <button
            type="button"
            onClick={() => onOpenKpiPage('pas')}
            className="acct-row-hover text-left p-4 sm:p-5 flex flex-col justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold acct-sec">
                Tingkat Akurasi Opname
              </span>
              <span
                className={`text-[11px] font-semibold ${accuracyStatus.toneClass} whitespace-nowrap`}
              >
                {accuracyStatus.label}
              </span>
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="acct-num text-xl sm:text-[22px] font-bold acct-ink leading-tight">
                  {accExact}%
                </span>
                <span className="acct-num text-[11.5px] acct-muted">
                  {pasProductCount}/{totalUniqueProducts} item pas
                </span>
              </div>
              <div
                className="mt-2 h-1.5 w-full rounded-sm overflow-hidden"
                style={{ backgroundColor: 'var(--acct-surface-alt)' }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(3, accPctNum))}%`,
                    backgroundColor:
                      accPctNum >= 80
                        ? 'var(--acct-pos)'
                        : accPctNum >= 50
                        ? 'var(--acct-warn)'
                        : 'var(--acct-neg)',
                  }}
                />
              </div>
              {typeof totalPasRowsCount === 'number' &&
                typeof totalRowsCount === 'number' &&
                totalRowsCount > 0 && (
                  <div className="mt-1.5 text-[11px] acct-muted acct-num">
                    {totalPasRowsCount.toLocaleString('id-ID')} dari{' '}
                    {totalRowsCount.toLocaleString('id-ID')} baris sesuai
                  </div>
                )}
            </div>
          </button>
        </div>
      </section>

      {/* ================= 3. DAILY VARIANCE LEDGER CHART (INTERACTIVE) ================= */}
      {dailyStats.length > 0 && (
        <section className="acct-sheet overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b acct-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                Pergerakan Selisih Harian (Surplus vs Defisit)
              </h2>
              <p className="text-xs acct-muted mt-0.5">
                Pilih batang tanggal untuk memeriksa rincian harian atau buka
                langsung di buku harian
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs shrink-0">
              <span className="acct-muted">
                Rata-rata defisit/hari:{' '}
                <strong className="acct-num acct-neg">
                  −{formatCompactRupiah(Math.abs(avgDailyNeg))}
                </strong>
              </span>
              {worstDayStat && worstDayStat.negVal < -0.5 && (
                <span className="acct-muted">
                  Puncak defisit:{' '}
                  <strong className="acct-num acct-ink">
                    {formatDateId(worstDayStat.date)}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="px-4 sm:px-6 pt-4 pb-3">
            {/* Legend */}
            <div className="flex items-center justify-between gap-3 mb-3 text-[11px] acct-muted">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px]"
                    style={{ backgroundColor: 'var(--acct-pos)' }}
                  />
                  <span>Surplus (+)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px]"
                    style={{ backgroundColor: 'var(--acct-neg)' }}
                  />
                  <span>Defisit (−)</span>
                </span>
              </div>
              <span className="acct-num">
                Skala puncak: ±{formatCompactRupiah(maxDailySide)}
              </span>
            </div>

            {/* Diverging Bars — fits cleanly inside 100% width with zero horizontal scroll */}
            <div className="pb-1">
              <div className="flex items-stretch gap-0.5 sm:gap-1.5 h-36 sm:h-40 w-full">
                {dailyStats.map((d, idx) => {
                  const posPct = Math.min(
                    100,
                    Math.round((Math.abs(d.posVal) / maxDailySide) * 100)
                  );
                  const negPct = Math.min(
                    100,
                    Math.round((Math.abs(d.negVal) / maxDailySide) * 100)
                  );
                  const isSelected = activeDayStat?.date === d.date;
                  const dayNum = d.date.slice(8, 10);
                  const showMobileLabel =
                    dailyStats.length <= 12 ||
                    idx === 0 ||
                    idx === dailyStats.length - 1 ||
                    idx % Math.ceil(dailyStats.length / 7) === 0 ||
                    isSelected;

                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelectedDayDate(d.date)}
                      title={`${formatDateId(d.date)} · Surplus +${formatRupiah(
                        d.posVal,
                        false
                      )} · Defisit −${formatRupiah(Math.abs(d.negVal), false)}`}
                      className="flex-1 min-w-0 flex flex-col items-center cursor-pointer group focus:outline-none rounded-sm px-[1px] sm:px-0.5 py-1 transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--acct-surface-active)'
                          : 'transparent',
                      }}
                    >
                      {/* Upper half: Surplus */}
                      <div
                        className="flex-1 w-full flex items-end justify-center pb-0.5 border-b"
                        style={{ borderColor: 'var(--acct-border-strong)' }}
                      >
                        <span
                          className="w-full max-w-[14px] rounded-t-[2px] transition-opacity"
                          style={{
                            height: `${d.posVal > 0.5 ? Math.max(4, posPct) : 0}%`,
                            backgroundColor: 'var(--acct-pos)',
                            opacity: isSelected ? 1 : 0.72,
                          }}
                        />
                      </div>
                      {/* Lower half: Deficit */}
                      <div className="flex-1 w-full flex items-start justify-center pt-0.5">
                        <span
                          className="w-full max-w-[14px] rounded-b-[2px] transition-opacity"
                          style={{
                            height: `${
                              Math.abs(d.negVal) > 0.5 ? Math.max(4, negPct) : 0
                            }%`,
                            backgroundColor: 'var(--acct-neg)',
                            opacity: isSelected ? 1 : 0.78,
                          }}
                        />
                      </div>
                      {/* Day Number */}
                      <span
                        className={`mt-1.5 acct-num text-[9px] sm:text-[10px] leading-none ${
                          isSelected ? 'font-bold acct-cobalt' : 'acct-muted'
                        } ${showMobileLabel ? 'opacity-100' : 'opacity-0 sm:opacity-100'}`}
                      >
                        {dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Selected Day Readout Strip */}
          {activeDayStat && (
            <div
              className="px-4 sm:px-6 py-3 border-t acct-border flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-bold acct-ink">
                  {formatDateId(activeDayStat.date)}
                </span>
                <span className="acct-muted">
                  Defisit:{' '}
                  <strong className="acct-num acct-neg">
                    −{formatRupiah(Math.abs(activeDayStat.negVal), false)}
                  </strong>
                </span>
                <span className="acct-muted">
                  Surplus:{' '}
                  <strong className="acct-num acct-pos">
                    +{formatRupiah(Math.abs(activeDayStat.posVal), false)}
                  </strong>
                </span>
                <span className="acct-muted">
                  Net:{' '}
                  <strong
                    className={`acct-num ${
                      activeDayStat.posVal + activeDayStat.negVal < -0.5
                        ? 'acct-neg'
                        : activeDayStat.posVal + activeDayStat.negVal > 0.5
                        ? 'acct-pos'
                        : 'acct-ink'
                    }`}
                  >
                    {activeDayStat.posVal + activeDayStat.negVal < -0.5
                      ? '−'
                      : activeDayStat.posVal + activeDayStat.negVal > 0.5
                      ? '+'
                      : ''}
                    {formatRupiah(
                      Math.abs(activeDayStat.posVal + activeDayStat.negVal),
                      false
                    )}
                  </strong>
                </span>
                <span className="acct-muted acct-num">
                  {activeDayStat.diffCount} selisih · {activeDayStat.pasCount} pas
                </span>
              </div>

              {onOpenDayInHarian && (
                <button
                  type="button"
                  onClick={() => onOpenDayInHarian(activeDayStat.date)}
                  className="inline-flex items-center gap-1 font-semibold acct-cobalt hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>Buka Laporan Harian</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ================= 4. MAIN 2-COLUMN ACCOUNTING LEDGER WORKSPACE ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_352px] gap-5 items-start">
        {/* LEFT COLUMN: MATERIAL VARIANCE SCHEDULE + COST GROUP ALLOCATION */}
        <div className="space-y-5 min-w-0">
          {/* TABLE 1: TOP PRIORITY ITEMS (MATERIAL VARIANCES) */}
          <section className="acct-sheet overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b acct-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                  Daftar Item Prioritas Audit
                </h2>
                <p className="text-xs acct-muted mt-0.5">
                  {isRankNeg
                    ? 'Peringkat item dengan nilai defisit terbesar — klik baris untuk audit per tanggal'
                    : 'Peringkat item dengan nilai surplus terbesar — klik baris untuk audit per tanggal'}
                </p>
              </div>

              <div className="acct-seg self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  data-active={isRankNeg}
                  onClick={() => onChangeRankMode('neg')}
                  className="acct-seg-btn"
                >
                  Defisit (Kurang)
                </button>
                <button
                  type="button"
                  data-active={!isRankNeg}
                  onClick={() => onChangeRankMode('pos')}
                  className="acct-seg-btn"
                >
                  Surplus (Lebih)
                </button>
              </div>
            </div>

            {visibleRankedItems.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs acct-muted">
                Tidak ada item {isRankNeg ? 'defisit' : 'surplus'} pada periode
                ini.
              </div>
            ) : (
              <>
                {/* Mobile Compact Tap List (Zero Horizontal Scroll) */}
                <div className="md:hidden acct-divide">
                  {visibleRankedItems.map((item, idx) => {
                    const val = isRankNeg ? item.negVal : item.posVal;
                    const exactPct =
                      (Math.abs(val) / (totalRankedAbs || 1)) * 100;
                    const daysHit = isRankNeg ? item.negDays : item.posDays;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => onOpenPrioritas(item.name)}
                        className="acct-tap-row"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold acct-ink truncate">
                            <span className="acct-num text-[11px] acct-muted mr-1.5">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {item.name}
                          </div>
                          <div className="text-[11px] acct-muted mt-0.5 truncate">
                            {item.category}
                            {typeof daysHit === 'number' && daysHit > 0
                              ? ` · ${daysHit} hari`
                              : ''}
                            {` · ${exactPct.toFixed(1).replace('.', ',')}%`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`acct-num text-[13px] font-semibold ${
                              isRankNeg ? 'acct-neg' : 'acct-pos'
                            }`}
                          >
                            {isRankNeg ? '−' : '+'}
                            {formatRupiah(Math.abs(val), false)}
                          </span>
                          <ChevronRight className="w-4 h-4 acct-muted" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Executive Table */}
                <div className="hidden md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr>
                        <th className="acct-th py-2.5 pl-6 pr-2 w-10">No</th>
                        <th className="acct-th py-2.5 px-2">
                          Nama Barang &amp; Area
                        </th>
                        <th className="acct-th py-2.5 px-2 text-right">Bobot</th>
                        <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                          {isRankNeg ? 'Nilai Defisit (Rp)' : 'Nilai Surplus (Rp)'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y acct-border-subtle">
                      {visibleRankedItems.map((item, idx) => {
                        const val = isRankNeg ? item.negVal : item.posVal;
                        const exactPct =
                          (Math.abs(val) / (totalRankedAbs || 1)) * 100;
                        const sharePct = Math.min(
                          100,
                          Math.max(0.1, exactPct)
                        );
                        const daysHit = isRankNeg ? item.negDays : item.posDays;

                        return (
                          <tr
                            key={item.name}
                            onClick={() => onOpenPrioritas(item.name)}
                            className="acct-row-hover cursor-pointer group"
                          >
                            <td className="py-3 pl-6 pr-2 align-middle acct-num text-xs acct-muted font-medium">
                              {String(idx + 1).padStart(2, '0')}
                            </td>
                            <td className="py-3 px-2 align-middle">
                              <div className="text-[13px] font-semibold acct-ink group-hover:underline truncate max-w-[340px]">
                                {item.name}
                              </div>
                              <div className="text-[11px] acct-muted mt-0.5 flex items-center gap-1.5 truncate">
                                {item.code && (
                                  <>
                                    <span className="acct-num">{item.code}</span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span>{item.category}</span>
                                {typeof daysHit === 'number' && daysHit > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="acct-num">
                                      {daysHit} hari
                                    </span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-2 align-middle w-36">
                              <div className="flex items-center justify-end gap-2">
                                <div
                                  className="w-16 h-1.5 rounded-sm overflow-hidden"
                                  style={{
                                    backgroundColor: 'var(--acct-surface-alt)',
                                  }}
                                >
                                  <div
                                    className="h-full"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(4, Math.round(sharePct))
                                      )}%`,
                                      backgroundColor: isRankNeg
                                        ? 'var(--acct-neg)'
                                        : 'var(--acct-pos)',
                                    }}
                                  />
                                </div>
                                <span className="acct-num text-xs acct-sec w-11 text-right">
                                  {sharePct.toFixed(1).replace('.', ',')}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3 pl-2 pr-6 align-middle text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <span
                                  className={`acct-num text-[13px] font-semibold ${
                                    isRankNeg ? 'acct-neg' : 'acct-pos'
                                  }`}
                                >
                                  {isRankNeg ? '−' : '+'}
                                  {formatRupiah(Math.abs(val), false)}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 acct-muted opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div
              className="px-4 sm:px-6 py-3 border-t acct-border flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
            >
              {rankedItems.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllTopItems((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-semibold acct-sec hover:underline cursor-pointer"
                >
                  {showAllTopItems ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Tampilkan 5 teratas</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Tampilkan {rankedItems.length} teratas</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="acct-muted">
                  Klik baris untuk memeriksa rincian harian
                </span>
              )}

              <button
                type="button"
                onClick={() =>
                  onOpenPrioritas(rankedItems[0]?.name || '__ALL__')
                }
                className="inline-flex items-center gap-1 font-semibold acct-cobalt hover:underline cursor-pointer"
              >
                <span>Lihat seluruh {totalUniqueProducts} item</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {/* TABLE 2: COST GROUP ALLOCATION (KEPERLUAN) */}
          <section className="acct-sheet overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b acct-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                  Rekapitulasi per Kelompok Biaya
                </h2>
                <p className="text-xs acct-muted mt-0.5">
                  Klasifikasi operasional selisih stok beserta dugaan penyebab
                  audit
                </p>
              </div>

              <div className="acct-seg self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  data-active={isPurposeNeg}
                  onClick={() => onChangePurposeRankMode('neg')}
                  className="acct-seg-btn"
                >
                  Defisit (Kurang)
                </button>
                <button
                  type="button"
                  data-active={!isPurposeNeg}
                  onClick={() => onChangePurposeRankMode('pos')}
                  className="acct-seg-btn"
                >
                  Surplus (Lebih)
                </button>
              </div>
            </div>

            {/* Proportion Rule */}
            <div className="px-4 sm:px-6 py-3.5 border-b acct-border-subtle">
              <div
                className="h-2 w-full rounded-sm overflow-hidden flex"
                style={{ backgroundColor: 'var(--acct-surface-alt)' }}
              >
                {activeKeperluanSegments.map((seg) => (
                  <div
                    key={seg.id}
                    style={{
                      width: `${Math.max(2, seg.pct)}%`,
                      backgroundColor: seg.color,
                    }}
                    className="h-full transition-all duration-300"
                  />
                ))}
              </div>
              {activeKeperluanSegments.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] acct-muted">
                  {activeKeperluanSegments.map((seg) => (
                    <span
                      key={seg.id}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>
                        {seg.label}{' '}
                        <strong className="acct-num acct-sec">
                          {Math.round(seg.pct)}%
                        </strong>
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Compact Tap List (Zero Horizontal Scroll) */}
            <div className="md:hidden acct-divide">
              {sortedKeperluanBuckets.map((bucket) => {
                const rawVal = isPurposeNeg ? bucket.negVal : bucket.posVal;
                const count = isPurposeNeg
                  ? bucket.negItemsCount
                  : bucket.posItemsCount;
                const hasDiff = count > 0 && Math.abs(rawVal) > 0.5;
                const pct = hasDiff
                  ? (Math.abs(rawVal) / (totalKeperluanModeAbs || 1)) * 100
                  : 0;
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => onOpenKeperluan(bucket.id)}
                    className="acct-tap-row"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold acct-ink truncate">
                        {bucket.title}
                      </div>
                      <div className="text-[11px] acct-muted mt-0.5 truncate">
                        {count} item · {pct.toFixed(1).replace('.', ',')}% ·{' '}
                        {isPurposeNeg ? bucket.indicationNeg : bucket.indicationPos}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`acct-num text-[13px] font-semibold ${
                          !hasDiff
                            ? 'acct-muted'
                            : isPurposeNeg
                            ? 'acct-neg'
                            : 'acct-pos'
                        }`}
                      >
                        {!hasDiff
                          ? 'Rp 0'
                          : isPurposeNeg
                          ? `−${formatRupiah(Math.abs(rawVal), false)}`
                          : `+${formatRupiah(Math.abs(rawVal), false)}`}
                      </span>
                      <ChevronRight className="w-4 h-4 acct-muted" />
                    </div>
                  </button>
                );
              })}
              <div
                className="acct-double-rule px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]"
                style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
              >
                <span className="font-bold acct-ink">
                  Total ({totalKeperluanDisplayCount} item)
                </span>
                <span
                  className={`acct-num font-bold ${
                    isPurposeNeg ? 'acct-neg' : 'acct-pos'
                  }`}
                >
                  {isPurposeNeg ? '−' : '+'}
                  {formatRupiah(Math.abs(totalKeperluanDisplayVal), false)}
                </span>
              </div>
            </div>

            {/* Desktop Formal Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="acct-th py-2.5 pl-6 pr-2 w-16">Kode</th>
                    <th className="acct-th py-2.5 px-2">
                      Kelompok Biaya &amp; Indikasi
                    </th>
                    <th className="acct-th py-2.5 px-2 text-right">Item</th>
                    <th className="acct-th py-2.5 px-2 text-right">Porsi</th>
                    <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                      Total Nilai (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y acct-border-subtle">
                  {sortedKeperluanBuckets.map((bucket) => {
                    const rawVal = isPurposeNeg ? bucket.negVal : bucket.posVal;
                    const count = isPurposeNeg
                      ? bucket.negItemsCount
                      : bucket.posItemsCount;
                    const hasDiff = count > 0 && Math.abs(rawVal) > 0.5;
                    const pct = hasDiff
                      ? (Math.abs(rawVal) / (totalKeperluanModeAbs || 1)) * 100
                      : 0;

                    return (
                      <tr
                        key={bucket.id}
                        onClick={() => onOpenKeperluan(bucket.id)}
                        className="acct-row-hover cursor-pointer group"
                      >
                        <td className="py-3 pl-6 pr-2 align-middle acct-num text-xs acct-muted">
                          {KEPERLUAN_CODES[bucket.id]}
                        </td>
                        <td className="py-3 px-2 align-middle">
                          <div className="text-[13px] font-semibold acct-ink group-hover:underline">
                            {bucket.title}
                          </div>
                          <div className="text-[11px] acct-muted mt-0.5 truncate max-w-[360px]">
                            {isPurposeNeg
                              ? bucket.indicationNeg
                              : bucket.indicationPos}
                          </div>
                        </td>
                        <td className="py-3 px-2 align-middle text-right acct-num text-xs acct-sec whitespace-nowrap">
                          {hasDiff ? `${count}` : '0'}
                        </td>
                        <td className="py-3 px-2 align-middle text-right acct-num text-xs acct-sec whitespace-nowrap">
                          {hasDiff ? `${pct.toFixed(1).replace('.', ',')}%` : '0,0%'}
                        </td>
                        <td className="py-3 pl-2 pr-6 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <span
                              className={`acct-num text-[13px] font-semibold ${
                                !hasDiff
                                  ? 'acct-muted'
                                  : isPurposeNeg
                                  ? 'acct-neg'
                                  : 'acct-pos'
                              }`}
                            >
                              {!hasDiff
                                ? 'Rp 0'
                                : isPurposeNeg
                                ? `−${formatRupiah(Math.abs(rawVal), false)}`
                                : `+${formatRupiah(Math.abs(rawVal), false)}`}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 acct-muted opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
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
                    <td
                      colSpan={2}
                      className="py-3 pl-6 pr-2 text-xs font-bold acct-ink"
                    >
                      Total {isPurposeNeg ? 'Defisit Stok' : 'Surplus Stok'}
                    </td>
                    <td className="py-3 px-2 text-right acct-num text-xs font-bold acct-ink">
                      {totalKeperluanDisplayCount}
                    </td>
                    <td className="py-3 px-2 text-right acct-num text-xs font-bold acct-ink">
                      100,0%
                    </td>
                    <td
                      className={`py-3 pl-2 pr-6 text-right acct-num text-[13px] font-bold whitespace-nowrap ${
                        isPurposeNeg ? 'acct-neg' : 'acct-pos'
                      }`}
                    >
                      {isPurposeNeg ? '−' : '+'}
                      {formatRupiah(Math.abs(totalKeperluanDisplayVal), false)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div
              className="px-4 sm:px-6 py-3 flex items-center justify-between gap-2 text-xs"
              style={{ backgroundColor: 'var(--acct-surface-subtle)' }}
            >
              <span className="acct-muted">
                Klik kelompok biaya untuk daftar akun bahan
              </span>
              <button
                type="button"
                onClick={() => onOpenKpiPage(purposeRankMode)}
                className="inline-flex items-center gap-1 font-semibold acct-cobalt hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>
                  Buka semua item {isPurposeNeg ? 'defisit' : 'surplus'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT RAIL: EXECUTIVE AUDIT MEMO + DEPARTMENTAL VARIANCE */}
        <aside className="space-y-5 min-w-0">
          {/* EXECUTIVE AUDIT NOTE */}
          <section className="acct-sheet p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b acct-border-subtle">
              <h3 className="font-display font-bold text-sm acct-ink">
                Catatan Eksekutif Audit
              </h3>
              <span className="text-[11px] acct-muted">Ringkasan</span>
            </div>

            {negProductsCount > 0 ? (
              <p className="text-[13px] leading-relaxed acct-sec">
                Tercatat{' '}
                <strong className="acct-ink">{negProductsCount} item defisit</strong>{' '}
                dengan eksposur{' '}
                <strong className="acct-num acct-neg">
                  −{formatRupiah(Math.abs(totalNeg), false)}
                </strong>
                {posProductsCount > 0 && (
                  <>
                    {' '}
                    dan{' '}
                    <strong className="acct-ink">
                      {posProductsCount} item surplus
                    </strong>{' '}
                    senilai{' '}
                    <strong className="acct-num acct-pos">
                      +{formatRupiah(Math.abs(totalPos), false)}
                    </strong>
                  </>
                )}
                .
                {topNegBucket && (
                  <>
                    {' '}
                    Konsentrasi terbesar pada kelompok{' '}
                    <strong className="acct-ink">{topNegBucket.title}</strong>
                    {topUrgentItem && isRankNeg ? (
                      <>
                        , prioritas investigasi pertama:{' '}
                        <strong className="acct-ink">
                          {topUrgentItem.name}
                        </strong>
                        .
                      </>
                    ) : (
                      '.'
                    )}
                  </>
                )}
              </p>
            ) : (
              <p className="text-[13px] leading-relaxed acct-sec">
                Tidak terdapat defisit persediaan pada periode ini. Seluruh item
                terkendali sesuai catatan sistem ESB.
              </p>
            )}

            <div className="pt-1 flex flex-wrap items-center gap-2">
              {topUrgentItem && (
                <button
                  type="button"
                  onClick={() => onOpenPrioritas(topUrgentItem.name)}
                  className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
                >
                  <span>Audit Item #1</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenKpiPage('net')}
                className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer whitespace-nowrap"
              >
                <span>Lihat Rekonsiliasi</span>
              </button>
            </div>
          </section>

          {/* DEPARTMENTAL / STORAGE AREA VARIANCE */}
          <section className="acct-sheet overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b acct-border">
              <h3 className="font-display font-bold text-sm acct-ink">
                Distribusi per Area Gudang
              </h3>
              <p className="text-xs acct-muted mt-0.5">
                Klik area untuk membuka buku besar per departemen
              </p>
            </div>

            <div className="px-4 sm:px-5 pt-3.5 pb-2">
              <div
                className="h-2 w-full rounded-sm overflow-hidden flex"
                style={{ backgroundColor: 'var(--acct-surface-alt)' }}
              >
                {categorySlices.map((slice, idx) => (
                  <div
                    key={slice.category}
                    style={{
                      width: `${(slice.pct / totalBagianPctSum) * 100}%`,
                      backgroundColor: AREA_SHADES[idx % AREA_SHADES.length],
                    }}
                    className="h-full"
                  />
                ))}
              </div>
            </div>

            <div className="divide-y acct-border-subtle">
              {categorySlices.map((slice, idx) => (
                <button
                  key={slice.category}
                  type="button"
                  onClick={() => onOpenBagian(slice.category)}
                  className="acct-row-hover w-full text-left px-4 sm:px-5 py-3 flex items-center justify-between gap-2 cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{
                        backgroundColor: AREA_SHADES[idx % AREA_SHADES.length],
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold acct-ink truncate group-hover:underline">
                        {slice.category}
                      </div>
                      <div className="text-[11px] acct-muted acct-num">
                        Net:{' '}
                        {slice.netVal < -0.5
                          ? `−${formatCompactRupiah(Math.abs(slice.netVal))}`
                          : slice.netVal > 0.5
                          ? `+${formatCompactRupiah(Math.abs(slice.netVal))}`
                          : 'Rp 0'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex items-center gap-2.5">
                    <div>
                      {Math.abs(slice.negVal) > 0.5 && (
                        <div className="acct-num text-xs font-semibold acct-neg">
                          −{formatCompactRupiah(Math.abs(slice.negVal))}
                        </div>
                      )}
                      <div className="acct-num text-[11px] acct-muted">
                        {slice.pct}% bobot
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 acct-muted opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* ================= 5. INCOME STATEMENT SUMMARY (LABA RUGI) ================= */}
      <section className="acct-sheet overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b acct-border flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="font-display font-bold text-sm sm:text-[15px] acct-ink">
                Ikhtisar Laporan Laba Rugi (Income Statement)
              </h2>
              {pnlReport && (
                <span className="text-xs acct-muted">
                  · {formatMonthId(pnlReport.monthKey)}
                  {pnlMonthCount > 1 ? ` (${pnlMonthCount} periode)` : ''}
                </span>
              )}
            </div>
            <p className="text-xs acct-muted mt-0.5">
              {pnlReport
                ? `Periode ${formatPnlPeriodRange(pnlReport)}${
                    pnlReport.branchName ? ` · ${pnlReport.branchName}` : ''
                  } — klik pos akun untuk melihat rincian sub-akun & persentase terhadap Net Sales`
                : 'Belum ada laporan Laba Rugi. Unggah file Excel P&L untuk menampilkan struktur pendapatan, HPP (COGS), beban operasional, dan laba bersih.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenProfitLoss(pnlReport?.id)}
              className="acct-btn-outline px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              Buka Laba Rugi Lengkap
            </button>
            <button
              type="button"
              onClick={onUploadClick}
              className="acct-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah Laba Rugi</span>
            </button>
          </div>
        </div>

        {pnlReport && (
          <>
            {/* Mobile Compact Tap List (Zero Horizontal Scroll) */}
            <div className="md:hidden acct-divide">
              {pnlStatementRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => onOpenPnlMetricDetail(row.key)}
                  className={`acct-tap-row ${
                    row.isGrandTotal ? 'acct-double-rule' : ''
                  }`}
                  style={
                    row.isSubtotal || row.isGrandTotal
                      ? { backgroundColor: 'var(--acct-surface-subtle)' }
                      : undefined
                  }
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[13.5px] acct-ink truncate ${
                        row.isSubtotal || row.isGrandTotal
                          ? 'font-bold'
                          : 'font-semibold'
                      }`}
                    >
                      {row.label}
                    </div>
                    <div className="text-[11px] acct-muted mt-0.5 truncate">
                      {formatPercentId(row.pct)} dari Penjualan · {row.note}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`acct-num text-[13px] ${
                        row.isGrandTotal
                          ? row.value < 0
                            ? 'font-bold acct-neg'
                            : 'font-bold acct-pos'
                          : 'font-semibold acct-ink'
                      }`}
                    >
                      {formatSignedRupiah(row.value)}
                    </span>
                    <ChevronRight className="w-4 h-4 acct-muted" />
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Formal Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="acct-th py-2.5 pl-6 pr-2 w-20">Akun</th>
                    <th className="acct-th py-2.5 px-2">Pos Laporan Laba Rugi</th>
                    <th className="acct-th py-2.5 px-2">Keterangan</th>
                    <th className="acct-th py-2.5 px-2 text-right">
                      % Net Sales
                    </th>
                    <th className="acct-th py-2.5 pl-2 pr-6 text-right">
                      Nominal (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y acct-border-subtle">
                  {pnlStatementRows.map((row) => (
                    <tr
                      key={row.key}
                      onClick={() => onOpenPnlMetricDetail(row.key)}
                      className={`acct-row-hover cursor-pointer group ${
                        row.isGrandTotal ? 'acct-double-rule' : ''
                      }`}
                      style={
                        row.isSubtotal || row.isGrandTotal
                          ? { backgroundColor: 'var(--acct-surface-subtle)' }
                          : undefined
                      }
                    >
                      <td className="py-3 pl-6 pr-2 align-middle acct-num text-xs acct-muted font-medium">
                        {row.code}
                      </td>
                      <td
                        className={`py-3 px-2 align-middle text-[13px] acct-ink group-hover:underline ${
                          row.isSubtotal || row.isGrandTotal
                            ? 'font-bold'
                            : 'font-medium'
                        }`}
                      >
                        {row.label}
                      </td>
                      <td className="py-3 px-2 align-middle text-xs acct-muted">
                        {row.note}
                      </td>
                      <td className="py-3 px-2 align-middle text-right acct-num text-xs acct-sec whitespace-nowrap">
                        {formatPercentId(row.pct)}
                      </td>
                      <td className="py-3 pl-2 pr-6 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`acct-num text-[13px] ${
                              row.isGrandTotal
                                ? row.value < 0
                                  ? 'font-bold acct-neg'
                                  : 'font-bold acct-pos'
                                : row.isSubtotal
                                ? 'font-bold acct-ink'
                                : 'font-semibold acct-ink'
                            }`}
                          >
                            {formatSignedRupiah(row.value)}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 acct-muted opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
