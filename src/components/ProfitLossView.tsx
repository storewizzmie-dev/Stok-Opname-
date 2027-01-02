import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Package,
  Percent,
  Receipt,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import type { InfoGuideKey } from './InfoGuide';
import {
  PnlDataset,
  PnlRow,
  PnlSection,
  describePnlRow,
  formatPercentId,
  formatPnlPeriodRange,
  formatSignedRupiah,
} from '../lib/profitLoss';
import { LimeVerticalBarChart, PageBar, StatCell } from './MindflowVisuals';
import { Donut } from './Charts';

/** Rp 412.500.000 menjadi "412,5 jt" untuk label grafik. */
const formatJuta = (v: number) =>
  Math.abs(v) >= 1e6
    ? `${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
    : formatSignedRupiah(v);

type SectionFilter = 'all' | PnlSection;

const SECTION_LABELS: Record<PnlSection, string> = {
  revenue: 'Pendapatan & Potongan',
  cogs: 'Modal Bahan / HPP (COGS)',
  opex: 'Biaya Operasional',
  other: 'Lain-lain & Laba Bersih',
};

const SECTION_SHORT: Record<SectionFilter, string> = {
  all: 'Semua',
  revenue: 'Penjualan',
  cogs: 'HPP / Bahan',
  opex: 'Operasional',
  other: 'Laba & Lain',
};

export function ProfitLossView({
  pnlData,
  activeMonth,
  onSelectMonth,
  onDeleteMonth,
}: {
  pnlData: PnlDataset;
  activeMonth: string;
  onSelectMonth: (reportId: string) => void;
  onDeleteMonth: (reportId: string) => void;
  onOpenInfo: (key: InfoGuideKey) => void;
}) {
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hideZero, setHideZero] = useState(false);
  const [showAllNotes, setShowAllNotes] = useState(false);
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteInline, setConfirmDeleteInline] = useState(false);

  const allReportKeys = useMemo(() => {
    const latestKeyByMonth = new Map<string, string>();
    const sortedRawKeys = Object.keys(pnlData).sort((a, b) => {
      const ra = pnlData[a];
      const rb = pnlData[b];
      if (!ra || !rb) return a.localeCompare(b);
      if (ra.periodEnd !== rb.periodEnd) {
        return ra.periodEnd.localeCompare(rb.periodEnd);
      }
      return (ra.updatedAt || '').localeCompare(rb.updatedAt || '');
    });
    for (const k of sortedRawKeys) {
      const r = pnlData[k];
      if (!r) continue;
      const mKey = r.monthKey || k.slice(0, 7);
      latestKeyByMonth.set(mKey, k);
    }
    return Array.from(latestKeyByMonth.entries())
      .sort(([mA], [mB]) => mA.localeCompare(mB))
      .map(([, k]) => k);
  }, [pnlData]);

  const resolvedKey = useMemo(() => {
    if (!allReportKeys.length) return '';
    if (allReportKeys.includes(activeMonth)) return activeMonth;
    const byMonth = allReportKeys.filter(
      (k) => pnlData[k]?.monthKey === activeMonth
    );
    if (byMonth.length > 0) return byMonth[byMonth.length - 1];
    return allReportKeys[allReportKeys.length - 1];
  }, [allReportKeys, activeMonth, pnlData]);

  const report = resolvedKey ? pnlData[resolvedKey] : null;

  const prevReport = useMemo(() => {
    if (!resolvedKey) return null;
    const idx = allReportKeys.indexOf(resolvedKey);
    if (idx <= 0) return null;
    return pnlData[allReportKeys[idx - 1]] ?? null;
  }, [allReportKeys, pnlData, resolvedKey]);

  const prevRowMap = useMemo(() => {
    const map = new Map<string, PnlRow>();
    if (!prevReport) return map;
    for (const r of prevReport.rows) {
      map.set(r.description.trim().toLowerCase(), r);
    }
    return map;
  }, [prevReport]);

  const filteredRows = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.rows.filter((row) => {
      if (sectionFilter !== 'all' && row.section !== sectionFilter) {
        return false;
      }
      if (hideZero && Math.abs(row.value) < 0.01 && row.kind === 'item') {
        return false;
      }
      if (!q) return true;
      return (
        row.description.toLowerCase().includes(q) ||
        row.account.toLowerCase().includes(q)
      );
    });
  }, [report, sectionFilter, hideZero, searchQuery]);

  if (!report) {
    return (
      <div className="acct-root">
        <section className="panel px-6 py-12 text-center">
          <h2 className="text-[18px] font-bold acct-ink">Belum ada data laba rugi</h2>
          <p className="text-[14px] acct-sec mt-2 mx-auto max-w-md leading-relaxed">
            Tekan Upload di kanan atas, lalu pilih file <strong>Profit Loss Consolidation Report</strong> dari ESB. Periodenya terbaca otomatis.
          </p>
        </section>
      </div>
    );
  }

  const netSales = report.netSales || 0;
  const pctOfSales = (v: number) => (netSales > 0 ? (v / netSales) * 100 : 0);
  const cogsPct = pctOfSales(report.totalCogs);
  const opexPct = pctOfSales(report.totalOpex);
  const netPct = pctOfSales(report.netProfit);
  const otherCost = report.netSales - Math.abs(report.totalCogs) - Math.abs(report.totalOpex) - report.netProfit;

  const barChartData = [
    {
      key: 'sales',
      label: 'Penjualan',
      value: Math.abs(report.netSales),
      displayValue: formatJuta(report.netSales),
      tone: 'lime' as const,
      active: sectionFilter === 'revenue',
    },
    {
      key: 'cogs',
      label: 'HPP',
      value: Math.abs(report.totalCogs),
      displayValue: formatJuta(report.totalCogs),
      tone: 'neutral' as const,
      active: sectionFilter === 'cogs',
    },
    {
      key: 'gross',
      label: 'Laba kotor',
      value: Math.abs(report.grossProfit),
      displayValue: formatJuta(report.grossProfit),
      tone: report.grossProfit >= 0 ? ('lime' as const) : ('neg' as const),
    },
    {
      key: 'opex',
      label: 'Biaya',
      value: Math.abs(report.totalOpex),
      displayValue: formatJuta(report.totalOpex),
      tone: 'neutral' as const,
      active: sectionFilter === 'opex',
    },
    {
      key: 'net',
      label: 'Laba bersih',
      value: Math.abs(report.netProfit),
      displayValue: formatJuta(report.netProfit),
      tone: report.netProfit >= 0 ? ('lime' as const) : ('neg' as const),
      active: sectionFilter === 'other',
    },
  ];

  const toggleRow = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="acct-root space-y-4">
      <PageBar
        actions={
          <>
            {allReportKeys.length > 1 && (
              <select
                value={resolvedKey}
                onChange={(e) => {
                  onSelectMonth(e.target.value);
                  setConfirmDeleteInline(false);
                }}
                aria-label="Pilih periode Laba Rugi"
                className="acct-select"
              >
                {allReportKeys.map((k) => {
                  const r = pnlData[k];
                  return (
                    <option key={k} value={k}>
                      {r ? formatPnlPeriodRange(r) : k}
                    </option>
                  );
                })}
              </select>
            )}
            <button
              type="button"
              onClick={() => setConfirmDeleteInline((prev) => !prev)}
              className="acct-btn-outline inline-flex items-center gap-1.5 justify-center px-4 text-[14px] cursor-pointer"
              title="Hapus periode ini"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus periode ini</span>
            </button>
          </>
        }
      >
        Periode <strong className="acct-ink">{formatPnlPeriodRange(report)}</strong>. Persen dihitung dari penjualan bersih.
      </PageBar>

        {/* Inline Delete Confirmation (No Popup!) */}
        {confirmDeleteInline && (
          <div className="acct-note-neg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[12.5px] acct-ink leading-snug">
              Hapus data Laba Rugi periode{' '}
              <strong>{formatPnlPeriodRange(report)}</strong> dari perangkat ini?
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteInline(false)}
                className="acct-btn-outline px-3 py-1.5 text-[12px] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteInline(false);
                  onDeleteMonth(resolvedKey);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--acct-neg)] text-white text-[12px] font-bold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        )}

      <section aria-label="Ringkasan laba rugi" className="stat-strip grid-cols-2 lg:grid-cols-4">
        <StatCell icon={<Coins />} label="Penjualan bersih" value={formatSignedRupiah(report.netSales)} note="Setelah diskon dan promo" />
        <StatCell
          icon={<Package />} label="Modal bahan (HPP)"
          value={formatSignedRupiah(report.totalCogs)}
          note={`${formatPercentId(cogsPct)} dari penjualan`}
        />
        <StatCell
          icon={<Receipt />} label="Biaya operasional"
          value={formatSignedRupiah(report.totalOpex)}
          note={`${formatPercentId(opexPct)} dari penjualan`}
        />
        <StatCell
          icon={<Scale />}
          label={report.netProfit < 0 ? 'Rugi bersih' : 'Laba bersih'}
          value={formatSignedRupiah(report.netProfit)}
          note={`${formatPercentId(netPct)} dari penjualan`}
          tone={report.netProfit < 0 ? 'neg' : 'lime'}
        />
      </section>

      {/* ================= 2. MINDFLOW VERTICAL BAR CHART (STRUKTUR LABA RUGI) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3 lg:gap-4">
      <section className="mf-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="acct-h2 text-[15px] acct-ink">
              Dari penjualan ke laba
            </h2>
            <p className="text-[12px] acct-muted">
              Ketuk batang untuk menyaring rinciannya di bawah.
            </p>
          </div>
          {prevReport && (
            <div className="text-[11.5px] acct-muted">
              Pembanding bulan lalu:{' '}
              <strong className="acct-ink">
                {formatPnlPeriodRange(prevReport)}
              </strong>
            </div>
          )}
        </div>
        <LimeVerticalBarChart
          data={barChartData}
          onSelect={(key) => {
            if (key === 'sales') setSectionFilter('revenue');
            else if (key === 'cogs') setSectionFilter('cogs');
            else if (key === 'opex') setSectionFilter('opex');
            else if (key === 'net') setSectionFilter('other');
            else setSectionFilter('all');
          }}
          height={168}
        />
      </section>
        {report.netProfit > 0 && report.netSales > 0 && (
          <section className="mf-card">
            <h2 className="panel-title mb-4">Ke mana uang penjualan</h2>
            <Donut
              centerLabel="Penjualan"
              centerValue={formatJuta(report.netSales)}
              slices={[
                { key: '1', label: 'Modal bahan', value: Math.abs(report.totalCogs), text: formatSignedRupiah(report.totalCogs) },
                { key: '2', label: 'Operasional', value: Math.abs(report.totalOpex), text: formatSignedRupiah(report.totalOpex) },
                { key: '3', label: 'Laba bersih', value: report.netProfit, text: formatSignedRupiah(report.netProfit) },
                ...(otherCost > 1
                  ? [{ key: '4', label: 'Biaya lain', value: otherCost, text: formatSignedRupiah(otherCost) }]
                  : []),
              ]}
            />
          </section>
        )}
      </div>

      {/* ================= 3. FILTER TOOLBAR ================= */}
      <section className="mf-card space-y-3">
        <div className="acct-seg w-full">
          {(['all', 'revenue', 'cogs', 'opex', 'other'] as SectionFilter[]).map((sec) => (
            <button
              key={sec}
              type="button"
              data-active={sectionFilter === sec}
              onClick={() => setSectionFilter(sec)}
              className="acct-seg-btn flex-1"
            >
              {SECTION_SHORT[sec]}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari, misalnya gaji atau listrik"
              className="acct-input w-full h-10 pl-9 pr-3 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex gap-2">
          <button
            type="button"
            onClick={() => setHideZero((prev) => !prev)}
            className={`px-3.5 h-10 text-[12px] font-bold cursor-pointer whitespace-nowrap ${
              'acct-btn-outline'
            }`}
          >
            {hideZero ? 'Tampilkan Rp 0' : 'Sembunyikan Rp 0'}
          </button>

          <button
            type="button"
            onClick={() => setShowAllNotes((prev) => !prev)}
            className={`px-3.5 h-10 text-[12px] font-bold cursor-pointer whitespace-nowrap ${
              'acct-btn-outline'
            }`}
          >
            {showAllNotes ? 'Tutup penjelasan' : 'Buka penjelasan'}
          </button>
          </div>
        </div>
      </section>

      {/* ================= 4. COMPLETE UN-TRUNCATED INLINE INCOME STATEMENT CARDS ================= */}
      {filteredRows.length === 0 ? (
        <section className="mf-card py-10 text-center text-[13px] acct-muted">
          Tidak ada pos akuntansi yang cocok dengan filter ini.
        </section>
      ) : (
        <div className="panel overflow-hidden">
          {filteredRows.map((row, idx) => {
            const rowKey = `${row.account}-${row.description}-${idx}`;
            const isTotal = row.kind === 'anchor' || row.kind === 'summary';
            const isExpanded = showAllNotes || Boolean(expandedRowIds[rowKey]);
            const pct = pctOfSales(row.value);
            const prevMatch = prevRowMap.get(row.description.trim().toLowerCase()) ?? null;
            const deltaVal = prevMatch ? row.value - prevMatch.value : null;
            const detail = isExpanded ? describePnlRow(row, report, prevReport) : null;

            const valTone =
              row.kind === 'anchor'
                ? row.value < 0
                  ? 'acct-neg'
                  : 'acct-ok'
                : row.value < 0
                ? 'acct-neg'
                : 'acct-ink';

            return (
              <article
                key={rowKey}
                className={`border-t first:border-t-0 acct-border-subtle ${
                  isTotal ? 'bg-[var(--acct-surface-subtle)]' : ''
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleRow(rowKey)}
                  className="list-row !border-t-0 cursor-pointer"
                >
                  <span className="min-w-0 flex-1">
                    <span className={`list-name block ${isTotal ? '!font-bold' : '!font-medium'}`}>
                      {row.description}
                    </span>
                    <span className="list-meta block">
                      {row.account ? `Akun ${row.account} · ` : ''}
                      {SECTION_LABELS[row.section]}
                      {deltaVal !== null && Math.abs(deltaVal) >= 1
                        ? ` · ${deltaVal > 0 ? 'naik' : 'turun'} ${formatSignedRupiah(Math.abs(deltaVal))} dari bulan lalu`
                        : ''}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className={`list-amount block ${valTone}`}>{formatSignedRupiah(row.value)}</span>
                    <span className="list-meta block">{formatPercentId(pct)}</span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-[18px] h-[18px] acct-muted shrink-0 transition-transform ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Inline Detail Breakdown (Always visible on totals/subtotals, expandable inline on every item!) */}
                {detail && (
                  <div className="px-4 pb-4 pt-1 space-y-3 text-[12px] leading-relaxed">
                    <div className="acct-sec">
                      <strong className="acct-lime">Ringkasan: </strong>
                      {detail.simpleAnalysis}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="mf-metric-cell">
                        <div className="text-[11px] acct-muted">Cara hitung</div>
                        <div className="acct-num font-semibold acct-ink mt-0.5 break-words">
                          {detail.formulaEquation}
                        </div>
                      </div>
                      <div className="mf-metric-cell">
                        <div className="text-[11px] acct-muted">Rata-rata per hari</div>
                        <div className="acct-num font-semibold acct-ink mt-0.5">
                          {formatSignedRupiah(detail.dailyAvgValue)}
                        </div>
                      </div>
                      <div className="mf-metric-cell">
                        <div className="text-[11px] acct-muted">Dari tiap Rp 100 ribu penjualan</div>
                        <div className="font-semibold acct-ink mt-0.5 break-words">
                          {detail.perScaleText}
                        </div>
                      </div>
                    </div>

                    {detail.meaning && (
                      <div className="text-[11.5px] acct-muted">
                        <strong className="acct-sec">Arti Akun: </strong>
                        {detail.meaning}
                      </div>
                    )}
                    {detail.actionTip && (
                      <div className="text-[11.5px] acct-lime">
                        <strong>Saran Audit: </strong>
                        <span className="acct-sec">{detail.actionTip}</span>
                      </div>
                    )}
                  </div>
                )}

              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
