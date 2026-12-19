import React from 'react';
import {
  ArrowRight,
  ArrowUp,
  CalendarRange,
  ChevronRight,
  FileText,
  Info,
  Package,
  Upload,
} from 'lucide-react';
import type { BerandaKpiPageType } from './BerandaKpiDetailPage';
import type { KeperluanGroupId } from './KeperluanDetailPage';
import type { BerandaPnlMetricKey } from './BerandaSubPages';
import type { InfoGuideKey } from './InfoGuide';
import type { PnlMonthReport } from '../lib/profitLoss';
import { formatPercentId, formatPnlPeriodRange, formatSignedRupiah } from '../lib/profitLoss';
import { formatMonthId, formatRupiah } from '../lib/stockOpname';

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
  category: string;
  negVal: number;
  posVal: number;
}

export interface BerandaCategorySliceItem {
  category: string;
  pct: number;
  negVal: number;
  netVal: number;
}

interface BerandaDashboardViewProps {
  periodLabel: string;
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
  onOpenProfitLoss: (reportId?: string) => void;
  onOpenPnlMetricDetail: (metric: BerandaPnlMetricKey) => void;
  onUploadClick: () => void;
  onOpenInfo: (key: InfoGuideKey) => void;
}

const KEPERLUAN_SHORT_LABELS: Record<KeperluanGroupId, string> = {
  food: 'Makanan',
  beverage: 'Minuman & Bar',
  packaging: 'Kemasan',
  operational: 'Operasional',
};

const NEG_BAR_SHADES = ['#C93622', '#E89288', '#F2BCB5', '#F7D7D2'];
const POS_BAR_SHADES = ['#28794F', '#6CB88F', '#A7D7BC', '#D4EDE0'];

export const BerandaDashboardView: React.FC<BerandaDashboardViewProps> = ({
  periodLabel,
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
  onOpenProfitLoss,
  onOpenPnlMetricDetail,
  onUploadClick,
  onOpenInfo,
}) => {
  const isPurposeNeg = purposeRankMode === 'neg';
  const isRankNeg = rankMode === 'neg';
  const barShades = isPurposeNeg ? NEG_BAR_SHADES : POS_BAR_SHADES;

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

  const totalBagianPctSum =
    categorySlices.reduce((acc, s) => acc + Math.max(0, s.pct), 0) || 1;

  const pnlPct = (value: number) =>
    pnlReport && pnlReport.netSales > 0 ? (value / pnlReport.netSales) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Mobile-only compact header bar (PC uses the sticky Stokku topbar above) */}
      <div className="flex lg:hidden items-center justify-between gap-2.5 pt-0.5">
        <div className="min-w-0">
          <h1 className="font-display font-extrabold text-xl tracking-tight text-[#211F1C] dark:text-[#F8F5EF]">
            Beranda
          </h1>
          <p className="text-xs text-[#77736D] dark:text-[#A8A29E] truncate">
            {periodLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDatePicker}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#211E1B] dark:bg-[#C93622] text-white text-xs font-semibold shadow-xs cursor-pointer shrink-0 active:scale-95 transition-transform"
        >
          <CalendarRange className="w-3.5 h-3.5" />
          <span>Ubah Tanggal</span>
        </button>
      </div>

      {/* Main 2-Column Editorial Grid: Left (1fr) + Right Summary Rail (316px on lg+) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_316px] xl:grid-cols-[minmax(0,1fr)_332px] gap-5 items-start">
        {/* ================= LEFT COLUMN: RINCIAN PER KEPERLUAN + BARANG PRIORITAS ================= */}
        <div className="space-y-5 min-w-0">
          {/* PANEL 1: RINCIAN PER KEPERLUAN */}
          <section className="stokku-panel overflow-hidden">
            {/* Panel Header */}
            <div className="px-4 sm:px-6 pt-5 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE4DB] dark:border-[#2C2723]">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                    isPurposeNeg
                      ? 'bg-[#FCE9E6] text-[#C93622] dark:bg-[#3A1A17] dark:text-[#F87171]'
                      : 'bg-[#E8F4EC] text-[#28794F] dark:bg-[#143023] dark:text-[#4ADE80]'
                  }`}
                >
                  <Package className="w-5 h-5 stroke-[2]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display font-extrabold text-[16px] sm:text-[17px] text-[#211F1C] dark:text-[#F8F5EF] leading-tight">
                      Rincian per Keperluan
                    </h2>
                    <button
                      type="button"
                      onClick={() => onOpenInfo('overview')}
                      className="text-[#9B958C] hover:text-[#211F1C] dark:hover:text-white transition-colors cursor-pointer p-0.5"
                      aria-label="Info Rincian per Keperluan"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[#77736D] dark:text-[#A8A29E] mt-0.5">
                    {isPurposeNeg
                      ? 'Dari mana stok minus berasal, diurutkan dari terbesar'
                      : 'Dari mana stok lebih berasal, diurutkan dari terbesar'}
                  </p>
                </div>
              </div>

              {/* Minus / Lebih Segmented Tabs */}
              <div className="inline-flex items-center rounded-[10px] bg-[#F1EDE5] dark:bg-[#26221F] p-1 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onChangePurposeRankMode('neg')}
                  className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition-all cursor-pointer ${
                    isPurposeNeg
                      ? 'bg-[#C93622] text-white shadow-xs'
                      : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white'
                  }`}
                >
                  Minus
                </button>
                <button
                  type="button"
                  onClick={() => onChangePurposeRankMode('pos')}
                  className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition-all cursor-pointer ${
                    !isPurposeNeg
                      ? 'bg-[#28794F] text-white shadow-xs'
                      : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white'
                  }`}
                >
                  Lebih
                </button>
              </div>
            </div>

            {/* Proportion Bar + Legend */}
            <div className="px-4 sm:px-6 pt-4 pb-2">
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#F3E5E1] dark:bg-[#2A2420]">
                {activeKeperluanSegments.length === 0 ? (
                  <div className="w-full h-full bg-[#E8E3DA] dark:bg-[#2F2A25]" />
                ) : (
                  activeKeperluanSegments.map((seg, idx) => (
                    <div
                      key={seg.id}
                      style={{
                        width: `${Math.max(2, seg.pct)}%`,
                        backgroundColor: seg.color,
                      }}
                      className={`h-full transition-all duration-300 ${
                        idx === 0 ? 'rounded-l-full' : ''
                      } ${
                        idx === activeKeperluanSegments.length - 1
                          ? 'rounded-r-full'
                          : ''
                      }`}
                    />
                  ))
                )}
              </div>

              {activeKeperluanSegments.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-[11.5px] font-medium text-[#69635C] dark:text-[#B5AFA6]">
                  {activeKeperluanSegments.map((seg) => (
                    <span key={seg.id} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>{seg.label}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Table Column Header */}
            <div className="grid grid-cols-[32px_minmax(0,1fr)_52px_52px_112px_18px] sm:grid-cols-[36px_minmax(0,1fr)_64px_64px_138px_20px] items-center gap-2 px-4 sm:px-6 pt-3 pb-2 text-[11px] font-semibold text-[#7A746B] dark:text-[#9E9890]">
              <span>#</span>
              <span>Keperluan</span>
              <span className="text-center">Barang</span>
              <span className="text-center">Porsi</span>
              <span className="text-right">Nilai</span>
              <span />
            </div>

            {/* 4 Keperluan Rows */}
            <div className="divide-y divide-[#EAE4DB] dark:divide-[#2C2723]">
              {sortedKeperluanBuckets.map((bucket, idx) => {
                const rawVal = isPurposeNeg ? bucket.negVal : bucket.posVal;
                const count = isPurposeNeg
                  ? bucket.negItemsCount
                  : bucket.posItemsCount;
                const hasDiff = count > 0 && Math.abs(rawVal) > 0.5;
                const pct = hasDiff
                  ? Math.min(
                      100,
                      Math.max(
                        1,
                        Math.round(
                          (Math.abs(rawVal) / totalKeperluanModeAbs) * 100
                        )
                      )
                    )
                  : 0;
                const isFirstHighlight = idx === 0 && hasDiff;

                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => onOpenKeperluan(bucket.id)}
                    className={`w-full text-left grid grid-cols-[32px_minmax(0,1fr)_52px_52px_112px_18px] sm:grid-cols-[36px_minmax(0,1fr)_64px_64px_138px_20px] items-center gap-2 px-4 sm:px-6 py-3.5 min-h-[70px] transition-colors cursor-pointer group ${
                      isFirstHighlight
                        ? isPurposeNeg
                          ? 'bg-[#FFF3EF] hover:bg-[#FFEAE3] dark:bg-[#2B1715] dark:hover:bg-[#341B19]'
                          : 'bg-[#EFFAF3] hover:bg-[#E4F6EB] dark:bg-[#13291E] dark:hover:bg-[#173225]'
                        : 'hover:bg-[#FAF7F2] dark:hover:bg-[#24201C]'
                    }`}
                  >
                    {/* Rank Circle */}
                    <span
                      className={`w-7 h-7 rounded-full grid place-items-center text-xs font-extrabold shrink-0 ${
                        isFirstHighlight
                          ? isPurposeNeg
                            ? 'bg-[#C93622] text-white'
                            : 'bg-[#28794F] text-white'
                          : idx === 1 && hasDiff
                          ? isPurposeNeg
                            ? 'bg-[#F6DDD8] text-[#9A2F22] dark:bg-[#3A221F] dark:text-[#FCA5A5]'
                            : 'bg-[#D6F0E1] text-[#1F6A44] dark:bg-[#193828] dark:text-[#86EFAC]'
                          : 'bg-[#F0EAE0] text-[#5B554E] dark:bg-[#2B2622] dark:text-[#D6D0C7]'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    {/* Title + Indication */}
                    <div className="min-w-0 pr-1">
                      <div className="text-[13px] sm:text-[13.5px] font-bold text-[#211F1C] dark:text-[#F8F5EF] truncate group-hover:text-[#C93622] dark:group-hover:text-white transition-colors">
                        {bucket.title}
                      </div>
                      <div className="text-[11px] text-[#7A746B] dark:text-[#9E9890] truncate mt-0.5">
                        {isPurposeNeg ? bucket.indicationNeg : bucket.indicationPos}
                      </div>
                    </div>

                    {/* Barang & Porsi OR 'Tidak ada selisih' pill */}
                    {hasDiff ? (
                      <>
                        <span className="text-center font-mono tabular-nums text-[13px] font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                          {count}
                        </span>
                        <span className="text-center font-mono tabular-nums text-[13px] font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                          {pct}%
                        </span>
                      </>
                    ) : (
                      <span className="col-span-2 justify-self-center inline-flex items-center px-2.5 py-1 rounded-full bg-[#E8F4EC] dark:bg-[#173224] text-[#28794F] dark:text-[#4ADE80] text-[10.5px] font-bold whitespace-nowrap">
                        Tidak ada selisih
                      </span>
                    )}

                    {/* Value */}
                    <span
                      className={`text-right font-mono tabular-nums text-[13px] sm:text-[14.5px] font-extrabold whitespace-nowrap ${
                        !hasDiff
                          ? 'text-[#7A746B] dark:text-[#8C867E] font-bold'
                          : isPurposeNeg
                          ? 'text-[#B4301E] dark:text-[#F87171]'
                          : 'text-[#28794F] dark:text-[#4ADE80]'
                      }`}
                    >
                      {!hasDiff
                        ? 'Rp 0'
                        : isPurposeNeg
                        ? `-${formatRupiah(Math.abs(rawVal), false)}`
                        : `+${formatRupiah(Math.abs(rawVal), false)}`}
                    </span>

                    <ChevronRight className="w-4 h-4 text-[#9B958C] group-hover:translate-x-0.5 transition-transform justify-self-end" />
                  </button>
                );
              })}
            </div>

            {/* Panel Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-[#EAE4DB] dark:border-[#2C2723] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#7A746B] dark:text-[#A8A29E] bg-[#FCFBF8] dark:bg-[#191614]">
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                <span>Klik keperluan untuk melihat daftar barangnya</span>
              </span>
              <button
                type="button"
                onClick={() => onOpenKpiPage(purposeRankMode)}
                className="inline-flex items-center gap-1 font-bold text-[#211F1C] dark:text-[#F8F5EF] underline underline-offset-4 hover:text-[#C93622] dark:hover:text-[#F87171] transition-colors cursor-pointer"
              >
                <span>
                  Lihat semua barang {isPurposeNeg ? 'minus' : 'lebih'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {/* PANEL 2: BARANG PRIORITAS DICEK (TOP 10) */}
          <section className="stokku-panel overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-6 pt-5 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE4DB] dark:border-[#2C2723]">
              <div className="min-w-0">
                <h2 className="font-display font-extrabold text-[16px] sm:text-[17px] text-[#211F1C] dark:text-[#F8F5EF] leading-tight">
                  Barang Prioritas Dicek
                </h2>
                <p className="text-xs text-[#77736D] dark:text-[#A8A29E] mt-0.5">
                  Top 10 barang dengan selisih terbesar untuk cek stok lebih dulu
                </p>
              </div>

              <div className="inline-flex items-center rounded-[10px] bg-[#F1EDE5] dark:bg-[#26221F] p-1 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeRankMode('neg')}
                  className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition-all cursor-pointer ${
                    isRankNeg
                      ? 'bg-[#211E1B] text-white dark:bg-[#C93622] shadow-xs'
                      : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white'
                  }`}
                >
                  Minus
                </button>
                <button
                  type="button"
                  onClick={() => onChangeRankMode('pos')}
                  className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition-all cursor-pointer ${
                    !isRankNeg
                      ? 'bg-[#28794F] text-white shadow-xs'
                      : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white'
                  }`}
                >
                  Lebih
                </button>
              </div>
            </div>

            {/* Table Column Header */}
            <div className="grid grid-cols-[26px_minmax(0,1fr)_96px_104px] sm:grid-cols-[32px_minmax(0,1fr)_165px_132px] items-center gap-2.5 px-4 sm:px-6 pt-3 pb-2 text-[11px] font-semibold text-[#7A746B] dark:text-[#9E9890]">
              <span>#</span>
              <span>Barang</span>
              <span>Porsi &amp; Keterangan</span>
              <span className="text-right">Nilai</span>
            </div>

            {/* Top 10 Compact Rows */}
            {rankedItems.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-[#7A746B] dark:text-[#9E9890]">
                Tidak ada barang selisih pada kategori ini.
              </div>
            ) : (
              <div className="divide-y divide-[#F0EBE2] dark:divide-[#292420]">
                {rankedItems.map((item, idx) => {
                  const val = isRankNeg ? item.negVal : item.posVal;
                  const exactPct = (Math.abs(val) / totalRankedAbs) * 100;
                  const sharePct = Math.min(100, Math.max(1, Math.round(exactPct)));
                  const barPct = Math.min(100, Math.max(5, Math.round(exactPct)));

                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => onOpenPrioritas(item.name)}
                      className="w-full text-left grid grid-cols-[26px_minmax(0,1fr)_96px_104px] sm:grid-cols-[32px_minmax(0,1fr)_165px_132px] items-center gap-2.5 px-4 sm:px-6 py-2.5 hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] transition-colors cursor-pointer group"
                    >
                      <span className="text-xs font-mono font-semibold text-[#7A746B] dark:text-[#9E9890] tabular-nums">
                        {idx + 1}
                      </span>

                      <span className="text-[13px] font-semibold text-[#211F1C] dark:text-[#F8F5EF] truncate group-hover:text-[#C93622] dark:group-hover:text-white transition-colors">
                        {item.name}
                      </span>

                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex-1 h-1.5 rounded-full bg-[#ECE7DF] dark:bg-[#2E2925] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isRankNeg ? 'bg-[#C93622]' : 'bg-[#28794F]'
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-[#7A746B] dark:text-[#A8A29E] shrink-0 w-9 text-right">
                          {isRankNeg ? '-' : '+'}
                          {sharePct}%
                        </span>
                      </div>

                      <span
                        className={`text-right font-mono tabular-nums text-[13px] font-extrabold whitespace-nowrap ${
                          isRankNeg
                            ? 'text-[#B4301E] dark:text-[#F87171]'
                            : 'text-[#28794F] dark:text-[#4ADE80]'
                        }`}
                      >
                        {isRankNeg ? '-' : '+'}
                        {formatRupiah(Math.abs(val), false)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-[#EAE4DB] dark:border-[#2C2723] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#7A746B] dark:text-[#A8A29E] bg-[#FCFBF8] dark:bg-[#191614]">
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#7A746B] shrink-0" />
                <span>Klik barang untuk melihat detail stok barangnya</span>
              </span>
              <button
                type="button"
                onClick={() => onOpenPrioritas(rankedItems[0]?.name || '__ALL__')}
                className="inline-flex items-center gap-1 font-bold text-[#211F1C] dark:text-[#F8F5EF] underline underline-offset-4 hover:text-[#C93622] dark:hover:text-[#F87171] transition-colors cursor-pointer"
              >
                <span>Lihat semua {totalUniqueProducts} barang</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>

        {/* ================= RIGHT SUMMARY RAIL ================= */}
        <aside className="space-y-4 min-w-0">
          {/* CARD R1: STOK MINUS & STOK LEBIH COMBINED */}
          <section className="stokku-panel p-5">
            <button
              type="button"
              onClick={() => onOpenKpiPage('neg')}
              className="w-full text-left group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#6D675F] dark:text-[#A8A29E] group-hover:text-[#211F1C] dark:group-hover:text-white transition-colors">
                  Stok Minus
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#F9E4DF] dark:bg-[#3A1C19] text-[#B4301E] dark:text-[#FCA5A5] text-[11px] font-bold">
                  {negProductsCount} barang
                </span>
              </div>
              <div className="mt-1.5 font-display font-extrabold font-mono tabular-nums text-[25px] leading-tight tracking-tight text-[#B4301E] dark:text-[#F87171]">
                -{formatRupiah(Math.abs(totalNeg), false)}
              </div>
            </button>

            <div className="h-px bg-[#EAE4DB] dark:bg-[#2C2723] my-4" />

            <button
              type="button"
              onClick={() => onOpenKpiPage('pos')}
              className="w-full text-left group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#6D675F] dark:text-[#A8A29E] group-hover:text-[#211F1C] dark:group-hover:text-white transition-colors">
                  Stok Lebih
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#E6F4EB] dark:bg-[#163324] text-[#28794F] dark:text-[#86EFAC] text-[11px] font-bold">
                  {posProductsCount} barang
                </span>
              </div>
              <div className="mt-1.5 font-display font-extrabold font-mono tabular-nums text-[25px] leading-tight tracking-tight text-[#28794F] dark:text-[#4ADE80]">
                +{formatRupiah(Math.abs(totalPos), false)}
              </div>
            </button>
          </section>

          {/* CARD R2: SELISIH BERSIH (DARK CHARCOAL-CRIMSON HERO CARD) */}
          <button
            type="button"
            onClick={() => onOpenKpiPage('net')}
            className="stokku-net-card w-full text-left p-5 relative overflow-hidden cursor-pointer group transition-transform hover:-translate-y-0.5"
          >
            {/* Subtle decorative rising trend bars matching reference */}
            <svg
              aria-hidden="true"
              className="absolute right-4 top-4 w-16 h-16 opacity-35 pointer-events-none"
              viewBox="0 0 64 64"
              fill="none"
            >
              <rect x="10" y="38" width="8" height="18" rx="3" fill="#EF4444" fillOpacity="0.45" />
              <rect x="24" y="28" width="8" height="28" rx="3" fill="#EF4444" fillOpacity="0.65" />
              <rect x="38" y="18" width="8" height="38" rx="3" fill="#EF4444" fillOpacity="0.9" />
              <path
                d="M14 32L28 20L46 10M46 10H37M46 10V19"
                stroke="#F87171"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            <div className="relative z-10">
              <div className="text-xs font-semibold text-[#E5DFD8]">
                Selisih bersih
              </div>
              <div className="mt-1.5 font-display font-extrabold font-mono tabular-nums text-[27px] leading-tight tracking-tight text-white">
                {netTotal < -0.5 ? '-' : netTotal > 0.5 ? '+' : ''}
                {formatRupiah(Math.abs(netTotal), false)}
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#E2DBD3]/90 max-w-[240px]">
                {netTotal >= 0
                  ? 'Stok lebih menutupi kerugian, bukan berarti untung'
                  : 'Total stok minus melebihi stok lebih pada periode ini'}
              </p>
            </div>
          </button>

          {/* CARD R3: AKURASI STOK PAS */}
          <button
            type="button"
            onClick={() => onOpenKpiPage('pas')}
            className="stokku-panel w-full text-left p-5 cursor-pointer group hover:border-[#D4CCC0] dark:hover:border-[#3F3934] transition-colors"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                Akurasi stok pas
              </span>
              <span className="font-display font-extrabold font-mono tabular-nums text-[21px] text-[#211F1C] dark:text-[#F8F5EF]">
                {accExact}%
              </span>
            </div>

            <div className="mt-3.5 h-3 w-full rounded-full bg-[#EAE5DC] dark:bg-[#2C2723] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1E6A42] to-[#34A86B] transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(4, accPctNum))}%` }}
              />
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-[11.5px] font-medium text-[#6D675F] dark:text-[#A8A29E]">
              <ArrowUp className="w-3.5 h-3.5 text-[#28794F] dark:text-[#4ADE80] shrink-0" />
              <span>
                {pasProductCount} dari {totalUniqueProducts} barang pas
              </span>
            </div>
          </button>

          {/* CARD R4: RINCIAN PER BAGIAN */}
          <section className="stokku-panel p-5">
            <div>
              <h3 className="font-display font-extrabold text-[15px] text-[#211F1C] dark:text-[#F8F5EF]">
                Rincian per Bagian
              </h3>
              <p className="text-[11.5px] text-[#7A746B] dark:text-[#9E9890] mt-0.5">
                Sebaran selisih stok di setiap divisi/bagian
              </p>
            </div>

            {/* Segmented Crimson Bar */}
            <div className="mt-3.5 h-2.5 w-full rounded-full overflow-hidden flex bg-[#F3E5E1] dark:bg-[#2A2420]">
              {categorySlices.map((slice, idx) => (
                <div
                  key={slice.category}
                  style={{
                    width: `${(slice.pct / totalBagianPctSum) * 100}%`,
                    backgroundColor: NEG_BAR_SHADES[idx % NEG_BAR_SHADES.length],
                  }}
                  className="h-full"
                />
              ))}
            </div>

            {/* Division List */}
            <div className="mt-4 space-y-1">
              {categorySlices.map((slice, idx) => (
                <button
                  key={slice.category}
                  type="button"
                  onClick={() => onOpenBagian(slice.category)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] transition-colors cursor-pointer group"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{
                        backgroundColor:
                          NEG_BAR_SHADES[idx % NEG_BAR_SHADES.length],
                      }}
                    />
                    <span className="text-[13px] font-semibold text-[#211F1C] dark:text-[#F8F5EF] truncate group-hover:text-[#C93622] dark:group-hover:text-white transition-colors">
                      {slice.category}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[13px] font-extrabold text-[#211F1C] dark:text-[#F8F5EF] shrink-0">
                    {slice.pct}%
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3.5 pt-3 border-t border-[#EAE4DB] dark:border-[#2C2723] flex items-center gap-1.5 text-[11px] text-[#7A746B] dark:text-[#9E9890]">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Klik bagian untuk melihat detail barangnya</span>
            </div>
          </section>
        </aside>
      </div>

      {/* ================= BOTTOM FULL-WIDTH BANNER: LAPORAN LABA RUGI BULANAN ================= */}
      <section className="stokku-panel p-4 sm:px-6 sm:py-4.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-[11px] bg-[#211E1B] dark:bg-[#2C2622] text-white flex items-center justify-center shrink-0 shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-extrabold text-[15px] text-[#211F1C] dark:text-[#F8F5EF]">
                  Laporan Laba Rugi bulanan
                </h2>
                {pnlReport && (
                  <span className="px-2 py-0.5 rounded-md bg-[#F1EDE5] dark:bg-[#2A2521] text-[11px] font-bold text-[#5C564E] dark:text-[#D6D0C7]">
                    {formatMonthId(pnlReport.monthKey)}
                    {pnlMonthCount > 1 ? ` · ${pnlMonthCount} periode` : ''}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#77736D] dark:text-[#A8A29E] mt-0.5 leading-relaxed">
                {pnlReport
                  ? `Periode ${formatPnlPeriodRange(pnlReport)}${
                      pnlReport.branchName ? ` · ${pnlReport.branchName}` : ''
                    } — Net Sales, COGS, Gross Profit, Biaya Operasional, dan Net Profit siap dicek.`
                  : 'Dapatkan laporan laba rugi bulanan secara otomatis dari data transaksi Anda. Total COGS, Gross Profit, Biaya Operasional, dan Net Profit tersedia dalam satu laporan.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenProfitLoss(pnlReport?.id)}
              className="px-4 py-2.5 rounded-[10px] border border-[#DDD6CA] dark:border-[#3A342F] bg-white dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] text-xs font-bold hover:bg-[#FAF7F2] dark:hover:bg-[#2E2925] transition-colors cursor-pointer"
            >
              Lihat Laba Rugi
            </button>
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#C93622] hover:bg-[#B22D1B] text-white text-xs font-bold shadow-[0_6px_16px_-4px_rgba(201,54,34,0.45)] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah File</span>
            </button>
          </div>
        </div>

        {/* If a P&L report is loaded, keep quick clickable metric summary strip cleanly integrated */}
        {pnlReport && (
          <div className="mt-4 pt-4 border-t border-[#EAE4DB] dark:border-[#2C2723] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {(
              [
                {
                  key: 'netSales',
                  label: 'Net Sales',
                  value: formatSignedRupiah(pnlReport.netSales),
                  sub: 'Acuan 100%',
                  tone: 'text-[#211F1C] dark:text-[#F8F5EF]',
                },
                {
                  key: 'totalCogs',
                  label: 'Total COGS',
                  value: formatSignedRupiah(pnlReport.totalCogs),
                  sub: `${formatPercentId(pnlPct(pnlReport.totalCogs))} Net Sales`,
                  tone: 'text-[#211F1C] dark:text-[#F8F5EF]',
                },
                {
                  key: 'grossProfit',
                  label: 'Gross Profit',
                  value: formatSignedRupiah(pnlReport.grossProfit),
                  sub: `${formatPercentId(pnlPct(pnlReport.grossProfit))} Net Sales`,
                  tone: 'text-[#211F1C] dark:text-[#F8F5EF]',
                },
                {
                  key: 'totalOpex',
                  label: 'Biaya Operasional',
                  value: formatSignedRupiah(pnlReport.totalOpex),
                  sub: `${formatPercentId(pnlPct(pnlReport.totalOpex))} Net Sales`,
                  tone: 'text-[#211F1C] dark:text-[#F8F5EF]',
                },
                {
                  key: 'netProfit',
                  label: pnlReport.netProfit < 0 ? 'Net Loss' : 'Net Profit',
                  value: formatSignedRupiah(pnlReport.netProfit),
                  sub: `${formatPercentId(pnlPct(pnlReport.netProfit))} Net Sales`,
                  tone:
                    pnlReport.netProfit < 0
                      ? 'text-[#B4301E] dark:text-[#F87171]'
                      : 'text-[#28794F] dark:text-[#4ADE80]',
                },
              ] as const
            ).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => onOpenPnlMetricDetail(m.key)}
                className="text-left rounded-xl border border-[#ECE6DC] dark:border-[#2E2925] bg-[#FAF8F4] dark:bg-[#231F1C] hover:border-[#C93622]/45 px-3 py-2.5 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#7A746B] dark:text-[#A8A29E]">
                  <span className="truncate">{m.label}</span>
                  <ChevronRight className="w-3 h-3 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
                <div
                  className={`mt-1 font-mono tabular-nums text-xs sm:text-[13.5px] font-extrabold truncate ${m.tone}`}
                >
                  {m.value}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[#7A746B] dark:text-[#9E9890] truncate">
                  {m.sub}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
