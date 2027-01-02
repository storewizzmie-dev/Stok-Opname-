import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Percent,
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
import { LimeVerticalBarChart, ProgressRingMetric } from './MindflowVisuals';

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
        <section className="mf-hero-card space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--acct-lime-soft)] border border-[var(--acct-lime-border)] flex items-center justify-center shrink-0">
              <Percent className="w-5 h-5 acct-lime" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-bold acct-lime">
                Laporan Laba Rugi (Income Statement)
              </div>
              <h1 className="acct-h1 text-[20px] sm:text-[23px] acct-ink mt-0.5">
                Belum Ada Data Laba Rugi
              </h1>
              <p className="text-[13px] acct-sec mt-1.5 leading-relaxed max-w-2xl">
                Upload file Excel <strong>Profit Loss Consolidation Report</strong> dari sistem ESB melalui menu <strong>Pengaturan</strong>. Periode, persentase tiap biaya terhadap Penjualan Bersih (Net Sales), dan laba bersih akan langsung dihitung otomatis.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="mf-metric-cell space-y-1">
              <div className="text-[13px] font-bold acct-lime">1. Periode Otomatis</div>
              <p className="text-[12px] acct-sec leading-relaxed">
                Tanggal awal &amp; akhir periode dibaca langsung dari file Excel tanpa perlu input manual.
              </p>
            </div>
            <div className="mf-metric-cell space-y-1">
              <div className="text-[13px] font-bold acct-lime">2. Persentase Akuntansi</div>
              <p className="text-[12px] acct-sec leading-relaxed">
                Setiap pos otomatis dihitung porsinya dibagi Penjualan Bersih (Net Sales).
              </p>
            </div>
            <div className="mf-metric-cell space-y-1">
              <div className="text-[13px] font-bold acct-lime">3. Penjelasan Lengkap Inline</div>
              <p className="text-[12px] acct-sec leading-relaxed">
                Semua nominal, rumus, arti istilah, dan perbandingan bulan lalu tampil lengkap langsung di halaman.
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const netSales = report.netSales || 0;
  const pctOfSales = (v: number) => (netSales > 0 ? (v / netSales) * 100 : 0);
  const cogsPct = pctOfSales(report.totalCogs);
  const grossPct = pctOfSales(report.grossProfit);
  const opexPct = pctOfSales(report.totalOpex);
  const netPct = pctOfSales(report.netProfit);

  const barChartData = [
    {
      key: 'sales',
      label: 'Penjualan',
      value: Math.abs(report.netSales),
      displayValue: formatSignedRupiah(report.netSales),
      tone: 'lime' as const,
      active: sectionFilter === 'revenue',
    },
    {
      key: 'cogs',
      label: 'HPP',
      value: Math.abs(report.totalCogs),
      displayValue: formatSignedRupiah(report.totalCogs),
      tone: 'warn' as const,
      active: sectionFilter === 'cogs',
    },
    {
      key: 'gross',
      label: 'Laba Kotor',
      value: Math.abs(report.grossProfit),
      displayValue: formatSignedRupiah(report.grossProfit),
      tone: report.grossProfit >= 0 ? ('lime' as const) : ('neg' as const),
    },
    {
      key: 'opex',
      label: 'Operasional',
      value: Math.abs(report.totalOpex),
      displayValue: formatSignedRupiah(report.totalOpex),
      tone: 'neg' as const,
      active: sectionFilter === 'opex',
    },
    {
      key: 'net',
      label: 'Laba Bersih',
      value: Math.abs(report.netProfit),
      displayValue: formatSignedRupiah(report.netProfit),
      tone: report.netProfit >= 0 ? ('lime' as const) : ('neg' as const),
      active: sectionFilter === 'other',
    },
  ];

  const toggleRow = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="acct-root space-y-4">
      {/* ================= 1. HERO ANALYTICS + 3 CIRCULAR MARGIN RINGS ================= */}
      <section className="mf-hero-card space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="text-[12px] font-semibold acct-lime">
              {report.branchName || 'Laporan Laba Rugi'} ·{' '}
              {formatPnlPeriodRange(report)}
            </div>
            <h1 className="acct-h1 text-[20px] sm:text-[24px] acct-ink leading-tight">
              Laporan Laba &amp; Rugi Lengkap
            </h1>
            <p className="text-[12.5px] acct-sec leading-snug">
              Semua angka, persentase dari Penjualan Bersih, perbandingan bulan lalu, dan rumus ditampilkan lengkap tanpa dipotong.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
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
              className="acct-btn-outline inline-flex items-center gap-1.5 px-3 py-2 text-[12px] acct-neg cursor-pointer"
              title="Hapus periode ini"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Periode</span>
            </button>
          </div>
        </div>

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

        {/* 3 Circular Margin Progress Rings */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <ProgressRingMetric
            percent={Math.max(0, grossPct)}
            centerText={`${grossPct.toFixed(1).replace('.', ',')}%`}
            centerSub="Gross"
            label="Margin Kotor"
            detail={formatSignedRupiah(report.grossProfit)}
            tone={report.grossProfit >= 0 ? 'lime' : 'neg'}
          />
          <ProgressRingMetric
            percent={Math.max(0, Math.abs(cogsPct))}
            centerText={`${Math.abs(cogsPct).toFixed(1).replace('.', ',')}%`}
            centerSub="HPP"
            label="Modal Bahan"
            detail={formatSignedRupiah(report.totalCogs)}
            tone={Math.abs(cogsPct) <= 45 ? 'lime' : 'warn'}
          />
          <ProgressRingMetric
            percent={Math.max(0, Math.abs(netPct))}
            centerText={`${netPct.toFixed(1).replace('.', ',')}%`}
            centerSub={report.netProfit >= 0 ? 'Laba' : 'Rugi'}
            label="Margin Bersih"
            detail={formatSignedRupiah(report.netProfit)}
            tone={report.netProfit >= 0 ? 'lime' : 'neg'}
          />
        </div>

        {/* Complete 4-Column Financial Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="mf-metric-cell">
            <div className="text-[11.5px] acct-muted">Penjualan Bersih (Net Sales)</div>
            <div className="acct-num text-[17px] font-extrabold acct-ink mt-0.5 break-words">
              {formatSignedRupiah(report.netSales)}
            </div>
            <div className="text-[11.5px] acct-lime font-semibold mt-0.5">
              Basis 100,0% pendapatan
            </div>
          </div>

          <div className="mf-metric-cell">
            <div className="text-[11.5px] acct-muted">Modal Bahan (HPP / COGS)</div>
            <div className="acct-num text-[17px] font-extrabold acct-warn mt-0.5 break-words">
              {formatSignedRupiah(report.totalCogs)}
            </div>
            <div className="text-[11.5px] acct-muted acct-num mt-0.5">
              {formatPercentId(cogsPct)} dari penjualan
            </div>
          </div>

          <div className="mf-metric-cell">
            <div className="text-[11.5px] acct-muted">Biaya Operasional (OPEX)</div>
            <div className="acct-num text-[17px] font-extrabold acct-neg mt-0.5 break-words">
              {formatSignedRupiah(report.totalOpex)}
            </div>
            <div className="text-[11.5px] acct-muted acct-num mt-0.5">
              {formatPercentId(opexPct)} dari penjualan
            </div>
          </div>

          <div className="mf-metric-cell border-[var(--acct-lime-border)]">
            <div className="text-[11.5px] acct-muted">
              {report.netProfit < 0 ? 'Rugi Bersih' : 'Laba Bersih (Net Profit)'}
            </div>
            <div
              className={`acct-num text-[17px] font-extrabold mt-0.5 break-words ${
                report.netProfit < 0 ? 'acct-neg' : 'acct-lime'
              }`}
            >
              {formatSignedRupiah(report.netProfit)}
            </div>
            <div className="text-[11.5px] acct-muted acct-num mt-0.5">
              Margin {formatPercentId(netPct)}
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. MINDFLOW VERTICAL BAR CHART (STRUKTUR LABA RUGI) ================= */}
      <section className="mf-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="acct-h2 text-[15px] acct-ink">
              Visualisasi Struktur Keuangan
            </h2>
            <p className="text-[12px] acct-muted">
              Perbandingan skala Penjualan, HPP, Laba Kotor, Biaya Operasional, dan Laba Bersih.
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
          height={132}
        />
      </section>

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
              placeholder="Cari nama akun atau kode pos (contoh: Gaji, Listrik, COGS)..."
              className="acct-input w-full h-10 pl-9 pr-3 text-[13px]"
            />
          </div>

          <button
            type="button"
            onClick={() => setHideZero((prev) => !prev)}
            className={`px-3.5 h-10 rounded-xl text-[12px] font-bold cursor-pointer whitespace-nowrap ${
              hideZero ? 'acct-btn-primary' : 'acct-btn-outline'
            }`}
          >
            {hideZero ? 'Sembunyikan Rp 0: Aktif' : 'Sembunyikan Rp 0'}
          </button>

          <button
            type="button"
            onClick={() => setShowAllNotes((prev) => !prev)}
            className={`px-3.5 h-10 rounded-xl text-[12px] font-bold cursor-pointer whitespace-nowrap ${
              showAllNotes ? 'acct-btn-primary' : 'acct-btn-outline'
            }`}
          >
            {showAllNotes ? 'Ringkas Penjelasan' : 'Buka Semua Penjelasan'}
          </button>
        </div>
      </section>

      {/* ================= 4. COMPLETE UN-TRUNCATED INLINE INCOME STATEMENT CARDS ================= */}
      {filteredRows.length === 0 ? (
        <section className="mf-card py-10 text-center text-[13px] acct-muted">
          Tidak ada pos akuntansi yang cocok dengan filter ini.
        </section>
      ) : (
        <div className="space-y-2.5">
          {filteredRows.map((row, idx) => {
            const rowKey = `${row.account}-${row.description}-${idx}`;
            const isTotal = row.kind === 'anchor' || row.kind === 'summary';
            const isExpanded = showAllNotes || isTotal || Boolean(expandedRowIds[rowKey]);
            const pct = pctOfSales(row.value);
            const prevMatch = prevRowMap.get(row.description.trim().toLowerCase()) ?? null;
            const deltaVal = prevMatch ? row.value - prevMatch.value : null;
            const detail = isExpanded ? describePnlRow(row, report, prevReport) : null;

            const valTone =
              row.kind === 'anchor'
                ? row.value < 0
                  ? 'acct-neg'
                  : 'acct-lime'
                : row.value < 0
                ? 'acct-neg'
                : 'acct-ink';

            return (
              <article
                key={rowKey}
                className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
                  row.kind === 'anchor'
                    ? 'bg-[var(--acct-lime-soft)] border-[var(--acct-lime-border)]'
                    : row.kind === 'summary'
                    ? 'bg-[var(--acct-surface-subtle)] border-[var(--acct-border-strong)]'
                    : 'bg-[var(--acct-surface)] border-[var(--acct-border)]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[14.5px] font-bold acct-ink leading-snug break-words">
                      {row.description}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] acct-muted">
                      {row.account && <span className="acct-num">Akun {row.account}</span>}
                      <span>· {SECTION_LABELS[row.section]}</span>
                      {deltaVal !== null && Math.abs(deltaVal) >= 1 && (
                        <span
                          className={`acct-num font-semibold ${
                            deltaVal < 0 ? 'acct-neg' : 'acct-lime'
                          }`}
                        >
                          · vs Bln Lalu: {deltaVal > 0 ? '+' : ''}
                          {formatSignedRupiah(deltaVal)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <div className={`acct-num text-[16px] font-extrabold leading-tight ${valTone}`}>
                      {formatSignedRupiah(row.value)}
                    </div>
                    <div className="acct-num text-[12px] acct-muted mt-0.5">
                      {formatPercentId(pct)} dari Net Sales
                    </div>
                  </div>
                </div>

                {/* Inline Detail Breakdown (Always visible on totals/subtotals, expandable inline on every item!) */}
                {detail && (
                  <div className="pt-2 border-t border-[var(--acct-border-subtle)] space-y-2 text-[12px] leading-relaxed">
                    <div className="acct-sec">
                      <strong className="acct-lime">Ringkasan: </strong>
                      {detail.simpleAnalysis}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="mf-metric-cell">
                        <div className="text-[11px] acct-muted">Rumus Perhitungan</div>
                        <div className="acct-num font-semibold acct-ink mt-0.5 break-words">
                          {detail.formulaEquation}
                        </div>
                      </div>
                      <div className="mf-metric-cell">
                        <div className="text-[11px] acct-muted">Rata-rata / Hari</div>
                        <div className="acct-num font-semibold acct-ink mt-0.5">
                          {formatSignedRupiah(detail.dailyAvgValue)}
                        </div>
                      </div>
                      <div className="mf-metric-cell">
                        <div className="text-[11px] acct-muted">Porsi per Rp 100rb Omzet</div>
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

                {!isTotal && !showAllNotes && (
                  <button
                    type="button"
                    onClick={() => toggleRow(rowKey)}
                    className="inline-flex items-center gap-1 text-[12px] font-bold acct-lime hover:underline cursor-pointer pt-0.5"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>Sembunyikan rumus &amp; penjelasan</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>Lihat arti akun, rumus &amp; rata-rata harian</span>
                      </>
                    )}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
