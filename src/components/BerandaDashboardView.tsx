import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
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
  formatDateId,
  formatRupiah,
} from '../lib/stockOpname';
import { StatCell } from './MindflowVisuals';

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
  purposeRankMode: 'neg' | 'pos';
  onChangePurposeRankMode: (mode: 'neg' | 'pos') => void;
  sortedKeperluanBuckets: BerandaKeperluanBucketItem[];
  totalKeperluanModeAbs: number;
  rankMode: 'neg' | 'pos';
  onChangeRankMode: (mode: 'neg' | 'pos') => void;
  rankedItems: BerandaRankedProductItem[];
  categorySlices: BerandaCategorySliceItem[];
  pnlReport: PnlMonthReport | null;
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

export const BerandaDashboardView: React.FC<BerandaDashboardViewProps> = ({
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
  purposeRankMode,
  onChangePurposeRankMode,
  sortedKeperluanBuckets,
  totalKeperluanModeAbs,
  rankMode,
  onChangeRankMode,
  rankedItems,
  categorySlices,
  pnlReport,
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

  const { maxDailySide, activeDayStat } = useMemo(() => {
    if (!dailyStats.length) {
      return {
        maxDailySide: 1,
        activeDayStat: null as DailyStat | null,
      };
    }
    let maxSide = 1;
    let worst = dailyStats[0];
    for (const d of dailyStats) {
      const side = chartMetric === 'neg' ? Math.abs(d.negVal) : Math.abs(d.posVal);
      if (side > maxSide) maxSide = side;
      if (d.negVal < worst.negVal) worst = d;
    }
    const picked =
      (selectedDayDate ? dailyStats.find((d) => d.date === selectedDayDate) : null) ??
      worst ??
      dailyStats[dailyStats.length - 1];
    return {
      maxDailySide: maxSide,
      activeDayStat: picked,
    };
  }, [dailyStats, selectedDayDate, chartMetric]);

  const pnlPct = (value: number) =>
    pnlReport && pnlReport.netSales > 0 ? (value / pnlReport.netSales) * 100 : 0;

  const visibleRankedItems = showAllTopItems ? rankedItems : rankedItems.slice(0, 5);
  const topRankedAbs = Math.max(
    1,
    ...rankedItems.map((it) => Math.abs(isRankNeg ? it.negVal : it.posVal))
  );

  const pnlRows: {
    key: BerandaPnlMetricKey;
    label: string;
    note: string;
    value: number;
    strong?: boolean;
  }[] = pnlReport
    ? [
        { key: 'netSales', label: 'Penjualan bersih', note: 'Setelah diskon dan promo', value: pnlReport.netSales },
        { key: 'totalCogs', label: 'Modal bahan (HPP)', note: 'Makanan, minuman, kemasan', value: pnlReport.totalCogs },
        { key: 'grossProfit', label: 'Laba kotor', note: 'Penjualan dikurangi modal bahan', value: pnlReport.grossProfit },
        { key: 'totalOpex', label: 'Biaya operasional', note: 'Gaji, listrik, sewa, dan lainnya', value: pnlReport.totalOpex },
        {
          key: 'netProfit',
          label: pnlReport.netProfit < 0 ? 'Rugi bersih' : 'Laba bersih',
          note: 'Hasil akhir setelah semua biaya',
          value: pnlReport.netProfit,
          strong: true,
        },
      ]
    : [];

  const netTone = netTotal < -0.5 ? 'neg' : netTotal > 0.5 ? 'pos' : 'neutral';
  const signed = (v: number) =>
    `${v < -0.5 ? '−' : v > 0.5 ? '+' : ''}${formatRupiah(Math.abs(v), false)}`;
  const toneClass = (v: number) => (v < -0.5 ? 'acct-neg' : v > 0.5 ? 'acct-pos' : 'acct-ink');

  return (
    <div className="acct-root space-y-4 lg:space-y-5 pb-4">
      {/* 1. Jawaban utama: berapa kurang, berapa lebih, hasil akhirnya */}
      <section aria-label="Ringkasan stok" className="stat-strip grid-cols-2 lg:grid-cols-4">
        <StatCell
          label="Stok kurang"
          value={signed(-Math.abs(totalNeg))}
          note={`${negProductsCount} barang pernah kurang`}
          tone="neg"
          onClick={() => onOpenKpiPage('neg')}
        />
        <StatCell
          label="Stok lebih"
          value={signed(Math.abs(totalPos))}
          note={`${posProductsCount} barang pernah lebih`}
          tone="pos"
          onClick={() => onOpenKpiPage('pos')}
        />
        <StatCell
          label="Selisih akhir"
          value={signed(netTotal)}
          note={
            netTone === 'neg'
              ? 'Lebih banyak yang kurang'
              : netTone === 'pos'
              ? 'Lebih banyak yang lebih'
              : 'Kurang dan lebih seimbang'
          }
          tone={netTone}
          onClick={() => onOpenKpiPage('net')}
        />
        <StatCell
          label="Hitungan yang pas"
          value={`${accExact}%`}
          note={
            typeof totalPasRowsCount === 'number' && typeof totalRowsCount === 'number'
              ? `${totalPasRowsCount.toLocaleString('id-ID')} dari ${totalRowsCount.toLocaleString('id-ID')} hitungan`
              : `${pasProductCount} dari ${totalUniqueProducts} barang`
          }
          tone="lime"
          onClick={() => onOpenKpiPage('pas')}
        />
      </section>

      {/* 2. Kapan selisih terjadi */}
      {dailyStats.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Selisih per hari</h2>
              <p className="panel-sub">Ketuk batang untuk melihat angkanya</p>
            </div>
            <div className="acct-seg">
              <button
                type="button"
                data-active={chartMetric === 'neg'}
                aria-pressed={chartMetric === 'neg'}
                onClick={() => setChartMetric('neg')}
                className="acct-seg-btn"
              >
                Kurang
              </button>
              <button
                type="button"
                data-active={chartMetric === 'pos'}
                aria-pressed={chartMetric === 'pos'}
                onClick={() => setChartMetric('pos')}
                className="acct-seg-btn"
              >
                Lebih
              </button>
            </div>
          </div>

          <div className="px-4 pb-3">
            <div
              className="bars"
              style={{ '--bar': chartMetric === 'neg' ? 'var(--acct-neg)' : 'var(--acct-pos)' } as React.CSSProperties}
            >
              {dailyStats.map((d, idx) => {
                const raw = Math.abs(chartMetric === 'neg' ? d.negVal : d.posVal);
                const isSelected = activeDayStat?.date === d.date;
                const showLabel = dailyStats.length <= 12 || idx % 5 === 0 || isSelected;
                return (
                  <button
                    key={d.date}
                    type="button"
                    data-active={isSelected}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDayDate(d.date)}
                    aria-label={`${formatDateId(d.date)}: kurang ${formatRupiah(Math.abs(d.negVal), false)}, lebih ${formatRupiah(Math.abs(d.posVal), false)}`}
                    className="bar-col"
                  >
                    <i style={{ height: `${(raw / maxDailySide) * 100}%` }} />
                    <span className={showLabel ? '' : 'invisible sm:visible'}>{Number(d.date.slice(8, 10))}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeDayStat && (
            <div className="border-t acct-border-subtle px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-x-8 gap-y-2">
                <div>
                  <div className="text-[15px] font-bold acct-ink">{formatDateId(activeDayStat.date)}</div>
                  <div className="list-meta">
                    {activeDayStat.diffCount} barang selisih, {activeDayStat.pasCount} pas
                  </div>
                </div>
                <dl className="flex gap-x-6">
                  {(
                    [
                      ['Kurang', -Math.abs(activeDayStat.negVal)],
                      ['Lebih', Math.abs(activeDayStat.posVal)],
                      ['Selisih akhir', activeDayStat.posVal + activeDayStat.negVal],
                    ] as const
                  ).map(([label, v]) => (
                    <div key={label}>
                      <dt className="list-meta !mt-0">{label}</dt>
                      <dd className={`list-amount ${toneClass(v)}`}>{signed(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              {onOpenDayInHarian && (
                <button
                  type="button"
                  onClick={() => onOpenDayInHarian(activeDayStat.date)}
                  className="acct-btn-outline inline-flex items-center justify-center gap-2 px-4 text-[14px] cursor-pointer shrink-0"
                >
                  <span>Lihat barang tanggal ini</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] gap-4 lg:gap-5 items-start">
        <div className="space-y-4 lg:space-y-5 min-w-0">
          {/* 3. Barang yang perlu dicek dulu */}
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Barang yang perlu dicek dulu</h2>
                <p className="panel-sub">Diurutkan dari nilai {isRankNeg ? 'kurang' : 'lebih'} terbesar</p>
              </div>
              <div className="acct-seg">
                <button
                  type="button"
                  data-active={isRankNeg}
                  aria-pressed={isRankNeg}
                  onClick={() => onChangeRankMode('neg')}
                  className="acct-seg-btn"
                >
                  Kurang
                </button>
                <button
                  type="button"
                  data-active={!isRankNeg}
                  aria-pressed={!isRankNeg}
                  onClick={() => onChangeRankMode('pos')}
                  className="acct-seg-btn"
                >
                  Lebih
                </button>
              </div>
            </div>

            {visibleRankedItems.length === 0 ? (
              <p className="px-4 py-8 text-center text-[14px] acct-muted border-t acct-border-subtle">
                Tidak ada barang {isRankNeg ? 'kurang' : 'lebih'} pada periode ini.
              </p>
            ) : (
              visibleRankedItems.map((item, idx) => {
                const val = isRankNeg ? -Math.abs(item.negVal) : Math.abs(item.posVal);
                const daysHit = isRankNeg ? item.negDays : item.posDays;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => onOpenPrioritas(item.name)}
                    className="list-row"
                  >
                    <span className="w-5 text-[13px] font-semibold acct-muted tabular-nums shrink-0">{idx + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="list-name block">{item.name}</span>
                      <span className="list-meta block">
                        {item.category}
                        {daysHit ? ` · ${daysHit} hari` : ''}
                      </span>
                    </span>
                    <span
                      className="hidden sm:block w-24 h-1.5 rounded-full overflow-hidden shrink-0 bg-[var(--acct-track)]"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${(Math.abs(val) / topRankedAbs) * 100}%`,
                          backgroundColor: isRankNeg ? 'var(--acct-neg)' : 'var(--acct-pos)',
                        }}
                      />
                    </span>
                    <span className={`list-amount sm:w-28 text-right ${toneClass(val)}`}>{signed(val)}</span>
                    <ChevronRight className="w-4 h-4 acct-muted shrink-0" aria-hidden="true" />
                  </button>
                );
              })
            )}

            <div className="border-t acct-border-subtle px-2 py-1.5 flex flex-wrap items-center justify-between">
              {rankedItems.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllTopItems((prev) => !prev)}
                  className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-[14px] font-semibold acct-sec cursor-pointer"
                >
                  {showAllTopItems ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  <span>{showAllTopItems ? 'Tampilkan 5 saja' : `Tampilkan ${rankedItems.length} teratas`}</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => onOpenPrioritas(rankedItems[0]?.name || '__ALL__')}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-[14px] font-semibold acct-lime cursor-pointer"
              >
                <span>Lihat semua {totalUniqueProducts} barang</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* 4. Selisih menurut kegunaan barang */}
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Menurut kegunaan barang</h2>
                <p className="panel-sub">Beserta kemungkinan penyebabnya</p>
              </div>
              <div className="acct-seg">
                <button
                  type="button"
                  data-active={isPurposeNeg}
                  aria-pressed={isPurposeNeg}
                  onClick={() => onChangePurposeRankMode('neg')}
                  className="acct-seg-btn"
                >
                  Kurang
                </button>
                <button
                  type="button"
                  data-active={!isPurposeNeg}
                  aria-pressed={!isPurposeNeg}
                  onClick={() => onChangePurposeRankMode('pos')}
                  className="acct-seg-btn"
                >
                  Lebih
                </button>
              </div>
            </div>
            {sortedKeperluanBuckets.map((bucket) => {
              const raw = isPurposeNeg ? -Math.abs(bucket.negVal) : Math.abs(bucket.posVal);
              const count = isPurposeNeg ? bucket.negItemsCount : bucket.posItemsCount;
              const pct = totalKeperluanModeAbs > 0 ? (Math.abs(raw) / totalKeperluanModeAbs) * 100 : 0;
              return (
                <button key={bucket.id} type="button" onClick={() => onOpenKeperluan(bucket.id)} className="list-row">
                  <span className="min-w-0 flex-1">
                    <span className="list-name block">{bucket.title}</span>
                    <span className="list-meta block">{isPurposeNeg ? bucket.indicationNeg : bucket.indicationPos}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className={`list-amount block ${toneClass(raw)}`}>{signed(raw)}</span>
                    <span className="list-meta block">
                      {count} barang · {Math.round(pct)}%
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 acct-muted shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </section>
        </div>

        <div className="space-y-4 lg:space-y-5 min-w-0">
          {/* 5. Laba rugi */}
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Laba rugi</h2>
                <p className="panel-sub">{pnlReport ? formatPnlPeriodRange(pnlReport) : 'Belum ada file laba rugi'}</p>
              </div>
              {pnlReport && (
                <button
                  type="button"
                  onClick={() => onOpenProfitLoss(pnlReport.id)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 text-[14px] font-semibold acct-lime cursor-pointer"
                >
                  <span>Lihat rinci</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {pnlReport ? (
              pnlRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => onOpenPnlMetricDetail(row.key)}
                  className="list-row"
                >
                  <span className="min-w-0 flex-1">
                    <span className={`list-name block ${row.strong ? '!font-bold' : ''}`}>{row.label}</span>
                    <span className="list-meta block">{row.note}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span
                      className={`list-amount block ${
                        row.strong ? (row.value < 0 ? 'acct-neg' : 'acct-lime') : 'acct-ink'
                      }`}
                    >
                      {row.strong || row.key === 'grossProfit'
                        ? formatSignedRupiah(row.value)
                        : formatRupiah(Math.abs(row.value), false)}
                    </span>
                    <span className="list-meta block">{formatPercentId(pnlPct(row.value))}</span>
                  </span>
                </button>
              ))
            ) : (
              <div className="px-4 pb-5 pt-4 border-t acct-border-subtle space-y-3">
                <p className="text-[14px] acct-sec leading-relaxed">
                  Upload file Profit &amp; Loss dari ESB untuk melihat penjualan, biaya, dan laba di sini.
                </p>
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="acct-btn-outline inline-flex items-center gap-2 px-4 text-[14px] cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Upload file laba rugi</span>
                </button>
              </div>
            )}
          </section>

          {/* 6. Kategori */}
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Kurang per kategori</h2>
                <p className="panel-sub">Ketuk untuk melihat barangnya</p>
              </div>
            </div>
            {categorySlices.length === 0 ? (
              <p className="px-4 py-8 text-center text-[14px] acct-muted border-t acct-border-subtle">
                Belum ada kategori pada periode ini.
              </p>
            ) : (
              categorySlices.map((slice) => (
                <button
                  key={slice.category}
                  type="button"
                  onClick={() => onOpenBagian(slice.category)}
                  className="list-row"
                >
                  <span className="min-w-0 flex-1">
                    <span className="list-name block">{slice.category}</span>
                    <span className="list-meta block">Selisih akhir {signed(slice.netVal)}</span>
                  </span>
                  <span className={`list-amount ${toneClass(-Math.abs(slice.negVal))}`}>
                    {signed(-Math.abs(slice.negVal))}
                  </span>
                  <ChevronRight className="w-4 h-4 acct-muted shrink-0" aria-hidden="true" />
                </button>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
