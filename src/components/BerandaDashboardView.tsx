import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ChevronUp,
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
import { ProgressRingMetric } from './MindflowVisuals';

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

const NEG_SHADES = ['#FF6B6B', '#F87171', '#FB923C', '#FBBF24'];
const POS_SHADES = ['#7EE844', '#4ADE80', '#22C55E', '#86EFAC'];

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
}) => {
  const [showAllTopItems, setShowAllTopItems] = useState(false);
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<'neg' | 'pos'>('neg');

  const isPurposeNeg = purposeRankMode === 'neg';
  const isRankNeg = rankMode === 'neg';
  const barShades = isPurposeNeg ? NEG_SHADES : POS_SHADES;
  const daysCount = activeDaysCount ?? dailyStats.length;

  const { maxDailySide, activeDayStat, worstDayStat, avgDailyNeg, avgDailyPos } = useMemo(() => {
    if (!dailyStats.length) {
      return {
        maxDailySide: 1,
        activeDayStat: null as DailyStat | null,
        worstDayStat: null as DailyStat | null,
        avgDailyNeg: 0,
        avgDailyPos: 0,
      };
    }
    let maxSide = 1;
    let worst = dailyStats[0];
    let sumNeg = 0;
    let sumPos = 0;
    for (const d of dailyStats) {
      const side = chartMetric === 'neg' ? Math.abs(d.negVal) : Math.abs(d.posVal);
      if (side > maxSide) maxSide = side;
      if (d.negVal < worst.negVal) worst = d;
      sumNeg += d.negVal;
      sumPos += d.posVal;
    }
    const picked =
      (selectedDayDate ? dailyStats.find((d) => d.date === selectedDayDate) : null) ??
      worst ??
      dailyStats[dailyStats.length - 1];
    return {
      maxDailySide: maxSide,
      activeDayStat: picked,
      worstDayStat: worst,
      avgDailyNeg: sumNeg / dailyStats.length,
      avgDailyPos: sumPos / dailyStats.length,
    };
  }, [dailyStats, selectedDayDate, chartMetric]);

  const activeKeperluanSegments = sortedKeperluanBuckets
    .map((b, idx) => {
      const val = Math.abs(isPurposeNeg ? b.negVal : b.posVal);
      const rawPct = totalKeperluanModeAbs > 0 ? (val / totalKeperluanModeAbs) * 100 : 0;
      return {
        id: b.id,
        label: KEPERLUAN_SHORT_LABELS[b.id] || b.title,
        val,
        pct: val > 0.5 ? rawPct : 0,
        color: barShades[idx % barShades.length],
      };
    })
    .filter((s) => s.val > 0.5);

  const pnlPct = (value: number) =>
    pnlReport && pnlReport.netSales > 0 ? (value / pnlReport.netSales) * 100 : 0;

  const visibleRankedItems = showAllTopItems ? rankedItems : rankedItems.slice(0, 8);
  const totalKeperluanDisplayVal = isPurposeNeg ? totalNeg : totalPos;
  const totalKeperluanDisplayCount = sortedKeperluanBuckets.reduce(
    (acc, b) => acc + (isPurposeNeg ? b.negItemsCount : b.posItemsCount),
    0
  );

  // Ring metrics (MindFlow signature 3-ring progress overview)
  const itemNegPct =
    totalUniqueProducts > 0 ? (negProductsCount / totalUniqueProducts) * 100 : 0;
  const grossMarginPct = pnlReport ? pnlPct(pnlReport.grossProfit) : 0;
  const netMarginPct = pnlReport ? pnlPct(pnlReport.netProfit) : 0;
  const pasRowPct =
    typeof totalPasRowsCount === 'number' &&
    typeof totalRowsCount === 'number' &&
    totalRowsCount > 0
      ? (totalPasRowsCount / totalRowsCount) * 100
      : accPctNum;

  const pnlStatementRows = pnlReport
    ? ([
        {
          key: 'netSales' as BerandaPnlMetricKey,
          label: 'Penjualan Bersih (Net Sales)',
          note: 'Pendapatan bersih setelah diskon & promo',
          value: pnlReport.netSales,
          pct: 100,
          highlight: false,
          isTotal: false,
        },
        {
          key: 'totalCogs' as BerandaPnlMetricKey,
          label: 'Modal Bahan (HPP / COGS)',
          note: 'Total biaya bahan makanan, minuman & kemasan terpakai',
          value: pnlReport.totalCogs,
          pct: pnlPct(pnlReport.totalCogs),
          highlight: false,
          isTotal: false,
        },
        {
          key: 'grossProfit' as BerandaPnlMetricKey,
          label: 'Laba Kotor (Gross Profit)',
          note: 'Penjualan Bersih dikurangi Modal Bahan',
          value: pnlReport.grossProfit,
          pct: pnlPct(pnlReport.grossProfit),
          highlight: true,
          isTotal: false,
        },
        {
          key: 'totalOpex' as BerandaPnlMetricKey,
          label: 'Biaya Operasional (OPEX)',
          note: 'Gaji, listrik, sewa, perlengkapan & biaya harian outlet',
          value: pnlReport.totalOpex,
          pct: pnlPct(pnlReport.totalOpex),
          highlight: false,
          isTotal: false,
        },
        {
          key: 'netProfit' as BerandaPnlMetricKey,
          label:
            pnlReport.netProfit < 0
              ? 'Rugi Bersih (Net Loss)'
              : 'Laba Bersih (Net Profit)',
          note: 'Hasil akhir bersih setelah seluruh biaya dan pendapatan lain',
          value: pnlReport.netProfit,
          pct: pnlPct(pnlReport.netProfit),
          highlight: true,
          isTotal: true,
        },
      ] as const)
    : [];

  return (
    <div className="acct-root space-y-5 pb-4">
      {/* ================= 1. MINDFLOW HERO DASHBOARD + 3 CIRCULAR PROGRESS RINGS ================= */}
      <section className="mf-hero-card space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="text-[12px] font-semibold acct-lime">
              {branchName?.trim() || 'Ringkasan Outlet'} · {periodLabel}
            </div>
            <h1 className="acct-h1 text-[21px] sm:text-[26px] acct-ink leading-tight">
              Ringkasan Stock Opname &amp; Keuangan
            </h1>
            <p className="text-[12.5px] acct-sec leading-relaxed">
              {daysCount > 0 ? `${daysCount} hari pemeriksaan opname` : 'Periode aktif'} ·{' '}
              <span className="acct-num font-semibold acct-ink">{totalUniqueProducts}</span> barang tercatat
              {typeof totalRowsCount === 'number' && totalRowsCount > 0 && (
                <>
                  {' '}· <span className="acct-num font-semibold acct-ink">{totalRowsCount.toLocaleString('id-ID')}</span> total baris audit
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenDatePicker}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[12.5px] cursor-pointer whitespace-nowrap"
            >
              <CalendarRange className="w-4 h-4 acct-lime" />
              <span>Ubah Periode</span>
            </button>
            <button
              type="button"
              onClick={onUploadClick}
              className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Unggah Excel</span>
            </button>
          </div>
        </div>

        {/* Signature 3 Circular Progress Rings (MindFlow Today's Progress style) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <ProgressRingMetric
            percent={accPctNum}
            centerText={`${accExact}%`}
            centerSub="Akurasi"
            label="Item Pas"
            detail={`${pasProductCount} dari ${totalUniqueProducts} item`}
            tone={accPctNum >= 80 ? 'lime' : accPctNum >= 50 ? 'warn' : 'neg'}
            onClick={() => onOpenKpiPage('pas')}
          />

          <ProgressRingMetric
            percent={pnlReport ? Math.max(0, grossMarginPct) : Math.max(0, 100 - itemNegPct)}
            centerText={
              pnlReport
                ? `${grossMarginPct.toFixed(1).replace('.', ',')}%`
                : `${negProductsCount}`
            }
            centerSub={pnlReport ? 'Laba Kotor' : 'Item Minus'}
            label={pnlReport ? 'Margin Kotor' : 'Barang Minus'}
            detail={
              pnlReport
                ? `HPP ${pnlPct(pnlReport.totalCogs).toFixed(1).replace('.', ',')}%`
                : `${itemNegPct.toFixed(1).replace('.', ',')}% dari total`
            }
            tone={pnlReport ? 'lime' : 'neg'}
            onClick={() =>
              pnlReport ? onOpenPnlMetricDetail('grossProfit') : onOpenKpiPage('neg')
            }
          />

          <ProgressRingMetric
            percent={pnlReport ? Math.max(0, Math.abs(netMarginPct)) : pasRowPct}
            centerText={
              pnlReport
                ? `${netMarginPct.toFixed(1).replace('.', ',')}%`
                : `${pasRowPct.toFixed(0)}%`
            }
            centerSub={pnlReport ? 'Laba Bersih' : 'Baris Pas'}
            label={pnlReport ? 'Margin Bersih' : 'Kesesuaian Baris'}
            detail={
              pnlReport
                ? formatCompactRupiah(pnlReport.netProfit)
                : typeof totalPasRowsCount === 'number' && typeof totalRowsCount === 'number'
                ? `${totalPasRowsCount.toLocaleString('id-ID')}/${totalRowsCount.toLocaleString('id-ID')}`
                : `${daysCount} hari`
            }
            tone={
              pnlReport
                ? pnlReport.netProfit >= 0
                  ? 'lime'
                  : 'neg'
                : pasRowPct >= 80
                ? 'lime'
                : 'warn'
            }
            onClick={() =>
              pnlReport ? onOpenPnlMetricDetail('netProfit') : onOpenKpiPage('net')
            }
          />
        </div>
      </section>

      {/* ================= 2. 4 COMPLETE KPI CARDS (FULL FIGURES, ZERO TRUNCATION) ================= */}
      <section aria-label="Ringkasan Angka Utama" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onOpenKpiPage('neg')}
          className="mf-card text-left flex flex-col justify-between gap-2.5 hover:border-[var(--acct-neg-border)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold acct-sec">Total Selisih Minus</span>
            <ChevronRight className="w-4 h-4 acct-neg shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="acct-num text-[20px] sm:text-[22px] font-extrabold acct-neg leading-tight break-words">
            −{formatRupiah(Math.abs(totalNeg), false)}
          </div>
          <div className="text-[12px] acct-muted leading-snug">
            <strong className="acct-ink acct-num">{negProductsCount}</strong> item stok fisik lebih sedikit dari sistem · Rata-rata{' '}
            <span className="acct-num acct-neg font-semibold">
              −{formatCompactRupiah(Math.abs(avgDailyNeg))}/hari
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenKpiPage('pos')}
          className="mf-card text-left flex flex-col justify-between gap-2.5 hover:border-[var(--acct-lime-border)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold acct-sec">Total Selisih Plus</span>
            <ChevronRight className="w-4 h-4 acct-pos shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="acct-num text-[20px] sm:text-[22px] font-extrabold acct-pos leading-tight break-words">
            +{formatRupiah(Math.abs(totalPos), false)}
          </div>
          <div className="text-[12px] acct-muted leading-snug">
            <strong className="acct-ink acct-num">{posProductsCount}</strong> item stok fisik lebih banyak dari sistem · Rata-rata{' '}
            <span className="acct-num acct-pos font-semibold">
              +{formatCompactRupiah(Math.abs(avgDailyPos))}/hari
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenKpiPage('net')}
          className="mf-card text-left flex flex-col justify-between gap-2.5 hover:border-[var(--acct-lime-border)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold acct-sec">Selisih Bersih (Net)</span>
            <ChevronRight className="w-4 h-4 acct-lime shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div
            className={`acct-num text-[20px] sm:text-[22px] font-extrabold leading-tight break-words ${
              netTotal < -0.5 ? 'acct-neg' : netTotal > 0.5 ? 'acct-pos' : 'acct-ink'
            }`}
          >
            {netTotal < -0.5 ? '−' : netTotal > 0.5 ? '+' : ''}
            {formatRupiah(Math.abs(netTotal), false)}
          </div>
          <div className="text-[12px] acct-muted leading-snug">
            Gabungan Plus dikurangi Minus · Status:{' '}
            <strong className="acct-ink">
              {netTotal < -0.5 ? 'Net Kurang (Defisit)' : netTotal > 0.5 ? 'Net Lebih (Surplus)' : 'Seimbang'}
            </strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenKpiPage('pas')}
          className="mf-card text-left flex flex-col justify-between gap-2.5 hover:border-[var(--acct-lime-border)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold acct-sec">Barang Pas (Sesuai)</span>
            <ChevronRight className="w-4 h-4 acct-lime shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="acct-num text-[20px] sm:text-[22px] font-extrabold acct-lime leading-tight">
            {accExact}%
          </div>
          <div className="text-[12px] acct-muted leading-snug">
            <strong className="acct-ink acct-num">{pasProductCount}</strong> dari{' '}
            <strong className="acct-ink acct-num">{totalUniqueProducts}</strong> item tidak ada selisih pada periode ini
          </div>
        </button>
      </section>

      {/* ================= 3. MINDFLOW ROUNDED VERTICAL BAR ANALYTICS (PERGERAKAN HARIAN) ================= */}
      {dailyStats.length > 0 && (
        <section className="mf-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="acct-h2 text-[15.5px] acct-ink">
                Grafik Pergerakan Harian ({dailyStats.length} Hari)
              </h2>
              <p className="text-[12px] acct-muted mt-0.5">
                Ketuk batang tanggal untuk melihat rincian lengkap hari tersebut langsung di bawah grafik.
              </p>
            </div>
            <div className="acct-seg self-start sm:self-auto">
              <button
                type="button"
                data-active={chartMetric === 'neg'}
                onClick={() => setChartMetric('neg')}
                className="acct-seg-btn"
              >
                Defisit (−)
              </button>
              <button
                type="button"
                data-active={chartMetric === 'pos'}
                onClick={() => setChartMetric('pos')}
                className="acct-seg-btn"
              >
                Surplus (+)
              </button>
            </div>
          </div>

          {/* Rounded Vertical Bar Chart (MindFlow Screen 06 style) */}
          <div className="pt-2">
            <div className="flex items-end gap-1 sm:gap-1.5 h-36 sm:h-44 w-full">
              {dailyStats.map((d, idx) => {
                const raw = chartMetric === 'neg' ? Math.abs(d.negVal) : Math.abs(d.posVal);
                const pct = raw > 0.5 ? Math.max(10, Math.round((raw / maxDailySide) * 100)) : 5;
                const isSelected = activeDayStat?.date === d.date;
                const dayNum = d.date.slice(8, 10);
                const showLabel =
                  dailyStats.length <= 14 ||
                  idx === 0 ||
                  idx === dailyStats.length - 1 ||
                  idx % Math.ceil(dailyStats.length / 8) === 0 ||
                  isSelected;

                const barFill =
                  chartMetric === 'neg'
                    ? isSelected
                      ? 'var(--acct-neg)'
                      : 'linear-gradient(180deg, #FF6B6B 0%, rgba(255, 107, 107, 0.35) 100%)'
                    : isSelected
                    ? 'var(--acct-lime-bright)'
                    : 'linear-gradient(180deg, #7EE844 0%, rgba(126, 232, 68, 0.32) 100%)';

                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDayDate(d.date)}
                    title={`${formatDateId(d.date)}: Defisit −${formatRupiah(Math.abs(d.negVal), false)} | Surplus +${formatRupiah(Math.abs(d.posVal), false)}`}
                    className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer group focus:outline-none"
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      <span
                        className={`w-full max-w-[20px] rounded-full transition-all duration-200 ${
                          isSelected
                            ? 'ring-2 ring-[var(--acct-ink)] ring-offset-1 ring-offset-[var(--acct-surface)]'
                            : 'opacity-85 group-hover:opacity-100'
                        }`}
                        style={{
                          height: `${pct}%`,
                          background: barFill,
                        }}
                      />
                    </div>
                    <span
                      className={`acct-num text-[10px] leading-none ${
                        isSelected ? 'font-bold acct-lime' : 'acct-muted'
                      } ${showLabel ? 'opacity-100' : 'opacity-0 sm:opacity-100'}`}
                    >
                      {dayNum}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Complete Inline Day Readout Box (no popup!) */}
          {activeDayStat && (
            <div className="mf-metric-cell space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-bold acct-ink">
                    Detail Tanggal: {formatDateId(activeDayStat.date)}
                  </div>
                  <div className="text-[11.5px] acct-muted">
                    {activeDayStat.diffCount} item selisih · {activeDayStat.pasCount} item pas · Total {activeDayStat.totalCount} baris diperiksa
                  </div>
                </div>
                {onOpenDayInHarian && (
                  <button
                    type="button"
                    onClick={() => onOpenDayInHarian(activeDayStat.date)}
                    className="acct-btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-[12px] cursor-pointer"
                  >
                    <span>Buka Detail Harian</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-[var(--acct-border-subtle)]">
                <div>
                  <div className="text-[11px] acct-muted">Total Defisit (Minus)</div>
                  <div className="acct-num text-[14.5px] font-bold acct-neg">
                    −{formatRupiah(Math.abs(activeDayStat.negVal), false)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] acct-muted">Total Surplus (Plus)</div>
                  <div className="acct-num text-[14.5px] font-bold acct-pos">
                    +{formatRupiah(Math.abs(activeDayStat.posVal), false)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] acct-muted">Selisih Bersih (Net)</div>
                  <div
                    className={`acct-num text-[14.5px] font-bold ${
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
                    {formatRupiah(Math.abs(activeDayStat.posVal + activeDayStat.negVal), false)}
                  </div>
                </div>
              </div>
              {worstDayStat && worstDayStat.negVal < -0.5 && (
                <div className="text-[11.5px] acct-muted">
                  Hari defisit terbesar bulan ini:{' '}
                  <strong className="acct-ink">{formatDateId(worstDayStat.date)}</strong> (
                  <span className="acct-num acct-neg font-semibold">
                    −{formatRupiah(Math.abs(worstDayStat.negVal), false)}
                  </span>
                  )
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ================= 4. MAIN 2-COLUMN DETAILED WORKSPACE ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
        {/* LEFT COLUMN: TOP PRIORITY ITEMS + KEPERLUAN BREAKDOWN */}
        <div className="space-y-5 min-w-0">
          {/* TOP PRIORITY ITEMS — FULL UN-TRUNCATED INLINE LIST */}
          <section className="mf-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="acct-h2 text-[15.5px] acct-ink">
                  Daftar Barang Prioritas Audit
                </h2>
                <p className="text-[12px] acct-muted mt-0.5">
                  {isRankNeg
                    ? 'Urutan barang dengan nilai minus terbesar — ketuk untuk melihat rincian lengkap per tanggal'
                    : 'Urutan barang dengan nilai plus terbesar — ketuk untuk melihat rincian lengkap per tanggal'}
                </p>
              </div>

              <div className="acct-seg self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  data-active={isRankNeg}
                  onClick={() => onChangeRankMode('neg')}
                  className="acct-seg-btn"
                >
                  Minus (Kurang)
                </button>
                <button
                  type="button"
                  data-active={!isRankNeg}
                  onClick={() => onChangeRankMode('pos')}
                  className="acct-seg-btn"
                >
                  Plus (Lebih)
                </button>
              </div>
            </div>

            {visibleRankedItems.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] acct-muted">
                Tidak ada barang {isRankNeg ? 'minus' : 'plus'} pada periode ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleRankedItems.map((item, idx) => {
                  const val = isRankNeg ? item.negVal : item.posVal;
                  const exactPct = (Math.abs(val) / (totalRankedAbs || 1)) * 100;
                  const daysHit = isRankNeg ? item.negDays : item.posDays;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => onOpenPrioritas(item.name)}
                      className="mf-metric-cell w-full text-left hover:border-[var(--acct-lime-border)] transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-bold acct-ink leading-snug break-words">
                            <span className="acct-num text-[12px] acct-lime mr-2">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {item.name}
                          </div>
                          <div className="text-[12px] acct-muted mt-1 leading-snug">
                            {item.code ? `Kode ${item.code} · ` : ''}
                            Kategori: <span className="acct-sec font-medium">{item.category}</span>
                            {typeof daysHit === 'number' && daysHit > 0
                              ? ` · Terjadi pada ${daysHit} hari`
                              : ''}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`acct-num text-[14.5px] font-extrabold ${
                              isRankNeg ? 'acct-neg' : 'acct-pos'
                            }`}
                          >
                            {isRankNeg ? '−' : '+'}
                            {formatRupiah(Math.abs(val), false)}
                          </div>
                          <div className="acct-num text-[11.5px] acct-muted mt-0.5">
                            {exactPct.toFixed(1).replace('.', ',')}% bobot
                          </div>
                        </div>
                      </div>

                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--acct-track)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(4, Math.round(exactPct)))}%`,
                            backgroundColor: isRankNeg ? 'var(--acct-neg)' : 'var(--acct-pos)',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--acct-border-subtle)] text-[12.5px]">
              {rankedItems.length > 8 ? (
                <button
                  type="button"
                  onClick={() => setShowAllTopItems((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-bold acct-sec hover:acct-ink cursor-pointer"
                >
                  {showAllTopItems ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      <span>Tampilkan 8 teratas</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      <span>Tampilkan semua {rankedItems.length} barang</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="text-[12px] acct-muted">
                  Ketuk barang untuk melihat rincian per tanggal
                </span>
              )}

              <button
                type="button"
                onClick={() => onOpenPrioritas(rankedItems[0]?.name || '__ALL__')}
                className="inline-flex items-center gap-1 font-bold acct-lime hover:underline cursor-pointer"
              >
                <span>Buka semua {totalUniqueProducts} barang</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* KEPERLUAN (COST GROUP ALLOCATION) — FULL UN-TRUNCATED */}
          <section className="mf-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="acct-h2 text-[15.5px] acct-ink">
                  Rekapitulasi per Kelompok Biaya
                </h2>
                <p className="text-[12px] acct-muted mt-0.5">
                  Pembagian selisih stok beserta dugaan penyebab operasional secara lengkap.
                </p>
              </div>
              <div className="acct-seg self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  data-active={isPurposeNeg}
                  onClick={() => onChangePurposeRankMode('neg')}
                  className="acct-seg-btn"
                >
                  Minus
                </button>
                <button
                  type="button"
                  data-active={!isPurposeNeg}
                  onClick={() => onChangePurposeRankMode('pos')}
                  className="acct-seg-btn"
                >
                  Plus
                </button>
              </div>
            </div>

            {activeKeperluanSegments.length > 0 && (
              <div className="space-y-2">
                <div
                  className="h-2.5 w-full rounded-full overflow-hidden flex"
                  style={{ backgroundColor: 'var(--acct-track)' }}
                >
                  {activeKeperluanSegments.map((seg) => (
                    <div
                      key={seg.id}
                      style={{
                        width: `${Math.max(3, seg.pct)}%`,
                        backgroundColor: seg.color,
                      }}
                      className="h-full"
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] acct-muted">
                  {activeKeperluanSegments.map((seg) => (
                    <span key={seg.id} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>
                        {seg.label}{' '}
                        <strong className="acct-num acct-ink">{Math.round(seg.pct)}%</strong>
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {sortedKeperluanBuckets.map((bucket) => {
                const rawVal = isPurposeNeg ? bucket.negVal : bucket.posVal;
                const count = isPurposeNeg ? bucket.negItemsCount : bucket.posItemsCount;
                const hasDiff = count > 0 && Math.abs(rawVal) > 0.5;
                const pct = hasDiff ? (Math.abs(rawVal) / (totalKeperluanModeAbs || 1)) * 100 : 0;
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => onOpenKeperluan(bucket.id)}
                    className="mf-metric-cell w-full text-left hover:border-[var(--acct-lime-border)] transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-bold acct-ink leading-snug">
                          {bucket.title}
                        </div>
                        <div className="text-[12px] acct-sec mt-0.5 leading-relaxed">
                          {isPurposeNeg ? bucket.indicationNeg : bucket.indicationPos}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`acct-num text-[14.5px] font-extrabold ${
                            !hasDiff ? 'acct-muted' : isPurposeNeg ? 'acct-neg' : 'acct-pos'
                          }`}
                        >
                          {!hasDiff
                            ? 'Rp 0'
                            : isPurposeNeg
                            ? `−${formatRupiah(Math.abs(rawVal), false)}`
                            : `+${formatRupiah(Math.abs(rawVal), false)}`}
                        </div>
                        <div className="acct-num text-[11.5px] acct-muted mt-0.5">
                          {count} item · {pct.toFixed(1).replace('.', ',')}%
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}

              <div className="acct-note-cobalt flex items-center justify-between gap-3">
                <span className="text-[13px] font-bold acct-ink">
                  Total Keseluruhan ({totalKeperluanDisplayCount} item)
                </span>
                <span
                  className={`acct-num text-[15px] font-extrabold ${
                    isPurposeNeg ? 'acct-neg' : 'acct-pos'
                  }`}
                >
                  {isPurposeNeg ? '−' : '+'}
                  {formatRupiah(Math.abs(totalKeperluanDisplayVal), false)}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: P&L SUMMARY + CATEGORY DISTRIBUTION */}
        <div className="space-y-5 min-w-0">
          {/* P&L STATEMENT CARD — FULL COMPLETE ACCOUNTS */}
          <section className="mf-card space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="acct-h2 text-[15.5px] acct-ink">
                  Ikhtisar Laba &amp; Rugi
                </h2>
                <p className="text-[12px] acct-muted mt-0.5">
                  {pnlReport
                    ? `${formatMonthId(pnlReport.monthKey)} · ${formatPnlPeriodRange(pnlReport)}`
                    : 'Belum ada file Profit & Loss yang diunggah'}
                </p>
              </div>
              {pnlReport && (
                <button
                  type="button"
                  onClick={() => onOpenProfitLoss(pnlReport.id)}
                  className="text-[12px] font-bold acct-lime hover:underline cursor-pointer shrink-0"
                >
                  Buka P&amp;L ({pnlMonthCount})
                </button>
              )}
            </div>

            {pnlReport ? (
              <div className="space-y-2">
                {pnlStatementRows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => onOpenPnlMetricDetail(row.key)}
                    className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                      row.isTotal
                        ? 'bg-[var(--acct-lime-soft)] border-[var(--acct-lime-border)]'
                        : 'bg-[var(--acct-surface-subtle)] border-[var(--acct-border-subtle)] hover:border-[var(--acct-lime-border)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold acct-ink leading-snug">
                          {row.label}
                        </div>
                        <div className="text-[11.5px] acct-muted mt-0.5 leading-snug">
                          {row.note}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`acct-num text-[14px] font-extrabold ${
                            row.isTotal
                              ? row.value < 0
                                ? 'acct-neg'
                                : 'acct-lime'
                              : 'acct-ink'
                          }`}
                        >
                          {row.isTotal
                            ? formatSignedRupiah(row.value)
                            : formatRupiah(Math.abs(row.value), false)}
                        </div>
                        <div className="acct-num text-[11px] acct-muted mt-0.5">
                          {formatPercentId(row.pct)}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="mf-metric-cell text-center space-y-2.5 py-5">
                <p className="text-[12.5px] acct-muted leading-relaxed">
                  Unggah file Excel Profit &amp; Loss agar ringkasan Penjualan, HPP, Operasional, dan Laba Bersih muncul otomatis di sini.
                </p>
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="acct-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[12.5px] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah Laporan Laba Rugi</span>
                </button>
              </div>
            )}
          </section>

          {/* CATEGORY / AREA BREAKDOWN — FULL UN-TRUNCATED */}
          <section className="mf-card space-y-4">
            <div>
              <h2 className="acct-h2 text-[15.5px] acct-ink">
                Sebaran Selisih per Kategori
              </h2>
              <p className="text-[12px] acct-muted mt-0.5">
                Ketuk kategori untuk membuka daftar barang lengkap pada area tersebut.
              </p>
            </div>

            {categorySlices.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] acct-muted">
                Belum ada data kategori pada periode ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {categorySlices.map((slice) => (
                  <button
                    key={slice.category}
                    type="button"
                    onClick={() => onOpenBagian(slice.category)}
                    className="mf-metric-cell w-full text-left hover:border-[var(--acct-lime-border)] transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[13.5px] font-bold acct-ink leading-snug break-words">
                        {slice.category}
                      </span>
                      <span className="acct-num text-[13.5px] font-bold acct-neg shrink-0">
                        −{formatRupiah(Math.abs(slice.negVal), false)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11.5px] acct-muted">
                      <span>Porsi defisit: <strong className="acct-num acct-ink">{slice.pct.toFixed(1).replace('.', ',')}%</strong></span>
                      <span>
                        Net:{' '}
                        <strong
                          className={`acct-num ${
                            slice.netVal < -0.5 ? 'acct-neg' : slice.netVal > 0.5 ? 'acct-pos' : 'acct-ink'
                          }`}
                        >
                          {slice.netVal < -0.5 ? '−' : slice.netVal > 0.5 ? '+' : ''}
                          {formatRupiah(Math.abs(slice.netVal), false)}
                        </strong>
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--acct-track)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(4, Math.round(slice.pct)))}%`,
                          backgroundColor: 'var(--acct-lime)',
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
