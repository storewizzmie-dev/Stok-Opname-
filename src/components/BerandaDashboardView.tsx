import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Scale,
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
  StockDataset,
  convertRowWithMeta,
  formatDateId,
  formatRupiah,
} from '../lib/stockOpname';
import { StatCell } from './MindflowVisuals';
import { AreaChart, DayBars, Donut, Sparkline, type ChartPoint, type DonutSlice } from './Charts';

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
  data: StockDataset;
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
  data,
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

  const activeDayStat = useMemo<DailyStat | null>(() => {
    if (!dailyStats.length) return null;
    return (
      dailyStats.find((d) => d.date === selectedDayDate) ??
      dailyStats.reduce((worst, d) => (d.negVal < worst.negVal ? d : worst), dailyStats[0])
    );
  }, [dailyStats, selectedDayDate]);

  const pnlPct = (value: number) =>
    pnlReport && pnlReport.netSales > 0 ? (value / pnlReport.netSales) * 100 : 0;

  const visibleRankedItems = showAllTopItems ? rankedItems : rankedItems.slice(0, 5);
  // Nilai selisih tiap barang per tanggal, untuk garis kecil di daftar.
  const productSeries = useMemo(() => {
    const out = new Map<string, number[]>();
    dailyStats.forEach((d, i) => {
      for (const raw of data[d.date] ?? []) {
        const { row } = convertRowWithMeta(raw);
        let arr = out.get(row[0]);
        if (!arr) out.set(row[0], (arr = new Array(dailyStats.length).fill(0)));
        arr[i] += row[6];
      }
    });
    return out;
  }, [data, dailyStats]);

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

  const signed = (v: number) =>
    `${v < -0.5 ? '−' : v > 0.5 ? '+' : ''}${formatRupiah(Math.abs(v), false)}`;
  const toneClass = (v: number) => (v < -0.5 ? 'acct-neg' : v > 0.5 ? 'acct-pos' : 'acct-ink');

  const pick = (k: 'neg' | 'pos') => (d: DailyStat) => Math.abs(k === 'neg' ? d.negVal : d.posVal);
  const dayPoints = (f: (d: DailyStat) => number): ChartPoint[] =>
    dailyStats.map((d) => ({
      key: d.date,
      label: String(Number(d.date.slice(8, 10))),
      title: formatDateId(d.date),
      value: f(d),
    }));
  const rp = (v: number) => formatRupiah(Math.abs(v), false);

  const donutSlices: DonutSlice[] = (() => {
    const all = categorySlices
      .filter((c) => Math.abs(c.negVal) > 0.5)
      .sort((a, b) => a.negVal - b.negVal)
      .map((c) => ({ key: c.category, label: c.category, value: Math.abs(c.negVal), text: rp(c.negVal) }));
    return all;
  })();

  const segmented = (
    value: 'neg' | 'pos',
    onChange: (v: 'neg' | 'pos') => void,
    label: string
  ) => (
    <div className="acct-seg !flex-nowrap shrink-0" role="group" aria-label={label}>
      {(['neg', 'pos'] as const).map((k) => (
        <button
          key={k}
          type="button"
          data-active={value === k}
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className="acct-seg-btn"
        >
          {k === 'neg' ? 'Kurang' : 'Lebih'}
        </button>
      ))}
    </div>
  );

  return (
    <div className="acct-root space-y-3 lg:space-y-4 pb-4">
      {/* 1. Empat angka utama */}
      <section aria-label="Ringkasan stok" className="stat-strip grid-cols-2 lg:grid-cols-4">
        <StatCell
          icon={<ArrowDown />}
          label="Stok kurang"
          value={signed(-Math.abs(totalNeg))}
          note={`${negProductsCount} barang pernah kurang`}
          tone="neg"
          spark={dailyStats.map(pick('neg'))}
          onClick={() => onOpenKpiPage('neg')}
        />
        <StatCell
          icon={<ArrowUp />}
          label="Stok lebih"
          value={signed(Math.abs(totalPos))}
          note={`${posProductsCount} barang pernah lebih`}
          tone="pos"
          spark={dailyStats.map(pick('pos'))}
          onClick={() => onOpenKpiPage('pos')}
        />
        <StatCell
          icon={<Scale />}
          label="Selisih akhir"
          value={signed(netTotal)}
          note={
            netTotal < -0.5
              ? 'Lebih banyak yang kurang'
              : netTotal > 0.5
              ? 'Lebih banyak yang lebih'
              : 'Kurang dan lebih seimbang'
          }
          spark={dailyStats.map((d) => d.negVal + d.posVal)}
          onClick={() => onOpenKpiPage('net')}
        />
        <StatCell
          icon={<Check />}
          label="Hitungan pas"
          value={`${accExact}%`}
          note={
            typeof totalPasRowsCount === 'number' && typeof totalRowsCount === 'number'
              ? `${totalPasRowsCount.toLocaleString('id-ID')} dari ${totalRowsCount.toLocaleString('id-ID')} hitungan`
              : `${pasProductCount} dari ${totalUniqueProducts} barang`
          }
          tone="ok"
          spark={dailyStats.map((d) => (d.totalCount ? d.pasCount / d.totalCount : 0))}
          onClick={() => onOpenKpiPage('pas')}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-3 lg:gap-4 items-stretch">
        {/* 2. Kapan selisih terjadi */}
        {dailyStats.length > 0 && activeDayStat && (
          <section className="panel p-4 lg:p-5 order-2 lg:order-none flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="panel-title">Nilai selisih per hari</h2>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5">
                  <span
                    className={`text-[26px] lg:text-[30px] font-bold tracking-tight leading-tight tabular-nums ${
                      chartMetric === 'neg' ? 'acct-neg' : 'acct-pos'
                    }`}
                  >
                    {rp(pick(chartMetric)(activeDayStat))}
                  </span>
                  <span className="text-[13px] acct-sec">{formatDateId(activeDayStat.date)}</span>
                </div>
              </div>
              {segmented(chartMetric, setChartMetric, 'Pilih nilai yang ditampilkan')}
            </div>
            <div className="mt-3 flex-1">
              <AreaChart
                data={dayPoints(pick(chartMetric))}
                selectedKey={activeDayStat.date}
                onSelect={setSelectedDayDate}
                tone={chartMetric}
                format={rp}
                ariaLabel={`Nilai ${chartMetric === 'neg' ? 'kurang' : 'lebih'} per hari`}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] acct-sec">
                {activeDayStat.diffCount} barang selisih, {activeDayStat.pasCount} pas. Ketuk grafik untuk ganti tanggal.
              </p>
              {onOpenDayInHarian && (
                <button
                  type="button"
                  onClick={() => onOpenDayInHarian(activeDayStat.date)}
                  className="acct-btn-outline inline-flex items-center justify-center gap-2 px-4 text-[14px] cursor-pointer w-full sm:w-auto"
                >
                  <span>Lihat barang tanggal ini</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* 3. Barang yang perlu dicek dulu */}
        <section className="panel flex flex-col order-1 lg:order-none">
          <div className="panel-head !pb-3">
            <h2 className="panel-title">Perlu dicek dulu</h2>
            {segmented(rankMode, onChangeRankMode, 'Pilih daftar barang')}
          </div>
          {visibleRankedItems.length === 0 ? (
            <p className="px-4 py-10 text-center text-[14px] acct-sec">
              Tidak ada barang {isRankNeg ? 'kurang' : 'lebih'} pada periode ini.
            </p>
          ) : (
            visibleRankedItems.map((item) => {
              const val = isRankNeg ? -Math.abs(item.negVal) : Math.abs(item.posVal);
              const daysHit = isRankNeg ? item.negDays : item.posDays;
              return (
                <button key={item.name} type="button" onClick={() => onOpenPrioritas(item.name)} className="list-row">
                  <span className="state-tile" data-tone={rankMode} aria-hidden="true">
                    {isRankNeg ? <ArrowDown /> : <ArrowUp />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="list-name block">{item.name}</span>
                    <span className="list-meta block">
                      {item.category}
                      {daysHit ? `, ${daysHit} hari` : ''}
                    </span>
                  </span>
                  <Sparkline
                    values={(productSeries.get(item.name) ?? []).map((v) => Math.max(0, isRankNeg ? -v : v))}
                    tone={rankMode}
                    fill={false}
                    className="hidden sm:block w-14 h-7 shrink-0"
                  />
                  <span className={`list-amount w-[92px] text-right ${toneClass(val)}`}>{signed(val)}</span>
                </button>
              );
            })
          )}
          <div className="mt-auto border-t acct-border-subtle px-2 py-1 flex items-center justify-between">
            {rankedItems.length > 5 ? (
              <button
                type="button"
                onClick={() => setShowAllTopItems((prev) => !prev)}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-[14px] font-semibold acct-sec cursor-pointer"
              >
                {showAllTopItems ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>{showAllTopItems ? '5 saja' : `${rankedItems.length} teratas`}</span>
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => onOpenPrioritas(rankedItems[0]?.name || '__ALL__')}
              className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-[14px] font-semibold acct-lime cursor-pointer"
            >
              <span>Semua {totalUniqueProducts} barang</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-3 lg:gap-4 items-stretch">
        {/* 4. Berapa barang yang selisih */}
        {dailyStats.length > 0 && activeDayStat && (
          <section className="panel p-4 lg:p-5">
            <h2 className="panel-title">Jumlah barang selisih per hari</h2>
            <div className="mt-1.5 mb-3 flex flex-wrap items-baseline gap-x-2.5">
              <span className="text-[26px] font-bold tracking-tight leading-tight acct-ink tabular-nums">
                {activeDayStat.diffCount} barang
              </span>
              <span className="text-[13px] acct-sec">
                dari {activeDayStat.totalCount} yang dihitung, {formatDateId(activeDayStat.date)}
              </span>
            </div>
            <DayBars
              data={dayPoints((d) => d.diffCount)}
              selectedKey={activeDayStat.date}
              onSelect={setSelectedDayDate}
              format={(v) => `${v} barang`}
            />
          </section>
        )}

        {/* 5. Kategori */}
        <section className="panel p-4 lg:p-5">
          <h2 className="panel-title mb-4">Nilai kurang per kategori</h2>
          {donutSlices.length === 0 ? (
            <p className="py-10 text-center text-[14px] acct-sec">Tidak ada yang kurang pada periode ini.</p>
          ) : (
            <Donut
              slices={donutSlices}
              centerLabel="Total kurang"
              centerValue={rp(donutSlices.reduce((a, c) => a + c.value, 0))}
              onSelect={onOpenBagian}
            />
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-3 lg:gap-4 items-start">
        {/* 6. Kemungkinan penyebab */}
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Kemungkinan penyebab</h2>
            {segmented(purposeRankMode, onChangePurposeRankMode, 'Pilih jenis selisih')}
          </div>
          {sortedKeperluanBuckets.map((bucket) => {
            const raw = isPurposeNeg ? -Math.abs(bucket.negVal) : Math.abs(bucket.posVal);
            const count = isPurposeNeg ? bucket.negItemsCount : bucket.posItemsCount;
            const pct = totalKeperluanModeAbs > 0 ? (Math.abs(raw) / totalKeperluanModeAbs) * 100 : 0;
            return (
              <button key={bucket.id} type="button" onClick={() => onOpenKeperluan(bucket.id)} className="list-row">
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="list-name">{bucket.title}</span>
                    <span className={`list-amount ${toneClass(raw)}`}>{signed(raw)}</span>
                  </span>
                  <span className="meter my-2" aria-hidden="true">
                    <i style={{ width: `${pct}%`, background: `var(--chart-${purposeRankMode})` }} />
                  </span>
                  <span className="list-meta flex justify-between gap-3 !mt-0">
                    <span>{isPurposeNeg ? bucket.indicationNeg : bucket.indicationPos}</span>
                    <span className="shrink-0">{count} barang</span>
                  </span>
                </span>
              </button>
            );
          })}
        </section>

        {/* 7. Laba rugi */}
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
                className="acct-btn-outline px-3.5 text-[13px] cursor-pointer"
              >
                Lihat rinci
              </button>
            )}
          </div>
          {pnlReport ? (
            pnlRows.map((row) => (
              <button key={row.key} type="button" onClick={() => onOpenPnlMetricDetail(row.key)} className="list-row !min-h-[50px]">
                <span className={`list-name flex-1 ${row.strong ? '!font-bold' : '!font-medium'}`}>{row.label}</span>
                <span className="text-right shrink-0">
                  <span className={`list-amount block ${row.strong ? (row.value < 0 ? 'acct-neg' : 'acct-ok') : 'acct-ink'}`}>
                    {row.strong || row.key === 'grossProfit' ? formatSignedRupiah(row.value) : rp(row.value)}
                  </span>
                  <span className="list-meta block !mt-0">{formatPercentId(pnlPct(row.value))}</span>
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
      </div>
    </div>
  );
};
