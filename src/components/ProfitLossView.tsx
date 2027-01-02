import { useMemo, useState } from 'react';
import {
  Calculator,
  CalendarDays,
  ChevronRight,
  HelpCircle,
  Lightbulb,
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
import {
  AcctPopup,
  AcctPopupKeyValue,
  AcctPopupSection,
  AcctPopupStatGrid,
} from './AcctPopup';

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
  onOpenInfo,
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
  const [selectedRow, setSelectedRow] = useState<PnlRow | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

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

  const selectedRowDetail = useMemo(() => {
    if (!selectedRow || !report) return null;
    return describePnlRow(selectedRow, report, prevReport);
  }, [selectedRow, report, prevReport]);

  const selectedPrevRow = useMemo(() => {
    if (!selectedRow) return null;
    return prevRowMap.get(selectedRow.description.trim().toLowerCase()) ?? null;
  }, [selectedRow, prevRowMap]);

  if (!report) {
    return (
      <div className="acct-root">
        <section className="acct-sheet p-5 sm:p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl acct-sheet-soft flex items-center justify-center shrink-0">
              <Percent className="w-5 h-5 acct-cobalt" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider acct-cobalt">
                Laporan Laba Rugi (Income Statement)
              </div>
              <h1 className="acct-h1 text-[19px] sm:text-[22px] acct-ink mt-0.5">
                Belum Ada Data Laba Rugi
              </h1>
              <p className="text-[13px] acct-sec mt-1.5 leading-relaxed max-w-xl">
                Upload file Excel <strong>Profit Loss Consolidation Report</strong> dari sistem ESB melalui menu <strong>Pengaturan</strong>. Periode, persentase tiap biaya terhadap Penjualan Bersih (Net Sales), dan laba bersih akan langsung dihitung otomatis.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="acct-sheet-soft p-3.5 space-y-1">
              <div className="text-[12.5px] font-bold acct-ink">1. Periode Otomatis</div>
              <p className="text-[12px] acct-muted leading-relaxed">
                Tanggal awal & akhir periode dibaca langsung dari file Excel tanpa perlu input manual.
              </p>
            </div>
            <div className="acct-sheet-soft p-3.5 space-y-1">
              <div className="text-[12.5px] font-bold acct-ink">2. Persentase Akuntansi</div>
              <p className="text-[12px] acct-muted leading-relaxed">
                Setiap pos otomatis dihitung porsinya dibagi Penjualan Bersih (Net Sales).
              </p>
            </div>
            <div className="acct-sheet-soft p-3.5 space-y-1">
              <div className="text-[12.5px] font-bold acct-ink">3. Bahasa Mudah Dipahami</div>
              <p className="text-[12px] acct-muted leading-relaxed">
                Ketuk baris pos mana pun untuk melihat arti istilah, rumus, dan rata-rata hariannya.
              </p>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => onOpenInfo('profitLoss')}
              className="acct-btn-outline inline-flex items-center gap-2 px-3.5 py-2 text-[12.5px] font-semibold cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 acct-cobalt" />
              <span>Pelajari Cara Baca Laba Rugi</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  const netSales = report.netSales || 0;
  const cogsPct = netSales > 0 ? (Math.abs(report.totalCogs) / netSales) * 100 : 0;
  const opexPct = netSales > 0 ? (Math.abs(report.totalOpex) / netSales) * 100 : 0;
  const netProfitPct = netSales > 0 ? (report.netProfit / netSales) * 100 : 0;

  return (
    <div className="acct-root space-y-4">
      {/* Header & Period Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="acct-h1 text-[19px] sm:text-[21px] acct-ink truncate">
              Laporan Laba Rugi
            </h1>
            <button
              type="button"
              onClick={() => onOpenInfo('profitLoss')}
              className="w-7 h-7 rounded-lg flex items-center justify-center acct-muted hover:text-[var(--acct-ink)] transition-colors cursor-pointer shrink-0"
              title="Cara membaca Laba Rugi"
              aria-label="Cara membaca Laba Rugi"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[12px] acct-muted truncate mt-0.5">
            {report.branchName ? `${report.branchName} · ` : ''}
            Ketuk baris akun untuk rumus & penjelasan bahasa awam
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <CalendarDays className="w-3.5 h-3.5 acct-cobalt absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={resolvedKey}
              onChange={(e) => {
                onSelectMonth(e.target.value);
                setSelectedRow(null);
              }}
              aria-label="Pilih periode Laba Rugi"
              className="acct-select w-full sm:w-auto pl-8 pr-8 py-2 text-[12.5px] font-semibold min-h-[40px]"
            >
              {allReportKeys.map((repKey) => {
                const r = pnlData[repKey];
                if (!r) return null;
                return (
                  <option key={repKey} value={repKey}>
                    {formatPnlPeriodRange(r)}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="acct-btn-outline inline-flex items-center justify-center w-10 h-10 acct-muted hover:text-[var(--acct-neg)] cursor-pointer shrink-0"
            title="Hapus laporan periode ini"
            aria-label="Hapus laporan periode ini"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Executive 4-Metric Strip (2x2 mobile, 4-col desktop) */}
      <section className="acct-sheet overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[var(--acct-hairline)]">
          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Penjualan Bersih
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[18px] font-bold acct-ink truncate">
              {formatSignedRupiah(report.netSales)}
            </div>
            <div className="mt-0.5 text-[11px] acct-muted truncate">
              Acuan 100% (Net Sales)
            </div>
          </div>

          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Modal Bahan (HPP)
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[18px] font-bold acct-ink truncate">
              {formatSignedRupiah(Math.abs(report.totalCogs))}
            </div>
            <div className="mt-0.5 text-[11px] acct-num acct-muted truncate">
              {formatPercentId(cogsPct)} dari penjualan
            </div>
          </div>

          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Biaya Operasional
            </div>
            <div className="mt-1 acct-num text-[15px] sm:text-[18px] font-bold acct-ink truncate">
              {formatSignedRupiah(Math.abs(report.totalOpex))}
            </div>
            <div className="mt-0.5 text-[11px] acct-num acct-muted truncate">
              {formatPercentId(opexPct)} dari penjualan
            </div>
          </div>

          <div className="p-3.5 sm:p-4 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider acct-muted">
              Laba Bersih
            </div>
            <div
              className={`mt-1 acct-num text-[15px] sm:text-[18px] font-bold truncate ${
                report.netProfit < -0.5
                  ? 'acct-neg'
                  : report.netProfit > 0.5
                  ? 'acct-pos'
                  : 'acct-ink'
              }`}
            >
              {formatSignedRupiah(report.netProfit)}
            </div>
            <div className="mt-0.5 text-[11px] acct-num acct-muted truncate">
              Margin {formatPercentId(netProfitPct)}
            </div>
          </div>
        </div>
      </section>

      {/* Main Formal Income Statement Sheet */}
      <section className="acct-sheet overflow-hidden">
        {/* Filter & Search Toolbar — Zero Horizontal Scroll */}
        <div className="p-3.5 sm:p-4 border-b border-[var(--acct-hairline)] space-y-2.5">
          {/* 5-way Section Switcher (wraps cleanly in 3+2 on mobile, inline on desktop) */}
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5">
            {(['all', 'revenue', 'cogs', 'opex', 'other'] as SectionFilter[]).map(
              (key) => {
                const isOn = sectionFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSectionFilter(key)}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer truncate ${
                      isOn
                        ? 'acct-btn-primary border-transparent'
                        : 'acct-btn-outline'
                    }`}
                  >
                    {SECTION_SHORT[key]}
                  </button>
                );
              }
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="relative sm:col-span-8">
              <Search className="w-3.5 h-3.5 acct-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari pos biaya, pendapatan, atau kode akun..."
                className="acct-input w-full pl-8 pr-3 py-2 text-[12.5px] min-h-[38px]"
              />
            </div>

            <button
              type="button"
              onClick={() => setHideZero((prev) => !prev)}
              className={`sm:col-span-4 px-3 py-2 text-[12px] font-semibold rounded-lg border min-h-[38px] cursor-pointer transition-colors ${
                hideZero ? 'acct-btn-primary border-transparent' : 'acct-btn-outline'
              }`}
            >
              {hideZero ? 'Pos Rp 0 Disembunyikan' : 'Sembunyikan Pos Rp 0'}
            </button>
          </div>
        </div>

        {/* Rows List */}
        {filteredRows.length === 0 ? (
          <div className="py-10 px-4 text-center text-[13px] acct-muted">
            Tidak ada pos akun yang cocok dengan filter ini.
          </div>
        ) : (
          <>
            {/* MOBILE VIEW (< md): Compact Tap Rows, ZERO Horizontal Scroll */}
            <div className="md:hidden acct-divide">
              {filteredRows.map((row, idx) => {
                const rowKey = `${row.account}-${row.description}-${idx}`;
                const isSummary = row.kind === 'summary';
                const isAnchor = row.kind === 'anchor';
                const isNeg = row.value < -0.5;
                const rowBg = isAnchor
                  ? 'bg-[var(--acct-cobalt-soft)]'
                  : isSummary
                  ? 'bg-[var(--acct-bg-subtle)]'
                  : '';

                return (
                  <button
                    key={rowKey}
                    type="button"
                    onClick={() => setSelectedRow(row)}
                    className={`acct-tap-row ${rowBg}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[13px] truncate ${
                          isAnchor || isSummary ? 'font-extrabold acct-ink' : 'font-semibold acct-ink'
                        }`}
                      >
                        {row.description}
                      </div>
                      <div className="text-[11px] acct-muted truncate mt-0.5 flex items-center gap-1.5">
                        {isAnchor ? (
                          <span className="font-bold acct-cobalt">Acuan 100%</span>
                        ) : isSummary ? (
                          <span className="font-bold acct-sec">Subtotal / Laba</span>
                        ) : (
                          <span>{row.account || SECTION_LABELS[row.section]}</span>
                        )}
                        <span>·</span>
                        <span className="acct-num font-semibold">
                          {formatPercentId(row.percentToNetSales)}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-[13px] acct-num ${
                          isAnchor || isSummary ? 'font-extrabold' : 'font-bold'
                        } ${isNeg ? 'acct-neg' : isAnchor ? 'acct-cobalt' : 'acct-ink'}`}
                      >
                        {formatSignedRupiah(row.value)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* DESKTOP VIEW (>= md): Formal Accounting Income Statement Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[var(--acct-hairline)]">
                    <th className="acct-th px-4 py-2.5 text-left w-28">Kode Akun</th>
                    <th className="acct-th px-3 py-2.5 text-left">Keterangan Pos</th>
                    <th className="acct-th px-3 py-2.5 text-right w-32">% Net Sales</th>
                    <th className="acct-th px-4 py-2.5 text-right w-44">Nominal (Rp)</th>
                    <th className="acct-th w-8 pr-3 py-2.5" aria-label="Detail" />
                  </tr>
                </thead>
                <tbody className="acct-divide text-[13px]">
                  {filteredRows.map((row, idx) => {
                    const rowKey = `${row.account}-${row.description}-${idx}`;
                    const isSummary = row.kind === 'summary';
                    const isAnchor = row.kind === 'anchor';
                    const isNeg = row.value < -0.5;
                    const prevRow = prevRowMap.get(row.description.trim().toLowerCase());
                    const deltaPct =
                      prevRow !== undefined
                        ? row.percentToNetSales - prevRow.percentToNetSales
                        : null;
                    const rowCls = isAnchor
                      ? 'bg-[var(--acct-cobalt-soft)] font-extrabold'
                      : isSummary
                      ? 'bg-[var(--acct-bg-subtle)] font-bold'
                      : '';

                    return (
                      <tr
                        key={rowKey}
                        onClick={() => setSelectedRow(row)}
                        className={`acct-row-hover cursor-pointer ${rowCls}`}
                      >
                        <td className="px-4 py-3 acct-num text-[12px] acct-muted whitespace-nowrap">
                          {row.account || (isAnchor ? 'ACUAN' : isSummary ? 'TOTAL' : '—')}
                        </td>
                        <td className="px-3 py-3 max-w-[340px]">
                          <div className="acct-ink truncate">{row.description}</div>
                          <div className="text-[11px] font-normal acct-muted">
                            {SECTION_LABELS[row.section]}
                            {deltaPct !== null && Math.abs(deltaPct) >= 0.01 && (
                              <span className="ml-2 acct-num">
                                · vs periode lalu{' '}
                                <strong className={deltaPct > 0 ? 'acct-warn' : 'acct-pos'}>
                                  {deltaPct > 0 ? '+' : ''}
                                  {formatPercentId(deltaPct)}
                                </strong>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right acct-num whitespace-nowrap">
                          <span
                            className={
                              isAnchor
                                ? 'acct-cobalt font-extrabold'
                                : row.percentToNetSales < -0.01
                                ? 'acct-neg font-bold'
                                : 'acct-sec font-semibold'
                            }
                          >
                            {formatPercentId(row.percentToNetSales)}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 text-right acct-num whitespace-nowrap ${
                            isNeg ? 'acct-neg' : isAnchor ? 'acct-cobalt' : 'acct-ink'
                          } ${isAnchor ? 'acct-double-rule' : ''}`}
                        >
                          {formatSignedRupiah(row.value)}
                        </td>
                        <td className="pr-3 py-3 text-right">
                          <ChevronRight className="w-4 h-4 acct-muted inline-block" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Row Detail Popup (Bottom Sheet on Mobile, Crisp Modal on Desktop) */}
      <AcctPopup
        open={Boolean(selectedRow && selectedRowDetail)}
        onClose={() => setSelectedRow(null)}
        eyebrow={selectedRow ? SECTION_LABELS[selectedRow.section] : 'Rincian Pos'}
        title={selectedRow?.description ?? ''}
        subtitle={
          selectedRow?.account
            ? `Kode Akun ${selectedRow.account} · ${formatPnlPeriodRange(report)}`
            : formatPnlPeriodRange(report)
        }
        size="md"
      >
        {selectedRow && selectedRowDetail && (
          <div className="space-y-4">
            <AcctPopupStatGrid
              items={[
                {
                  label: 'Nominal Pos',
                  value: formatSignedRupiah(selectedRow.value),
                  tone:
                    selectedRow.value < -0.5
                      ? 'neg'
                      : selectedRow.kind === 'anchor'
                      ? 'cobalt'
                      : 'default',
                },
                {
                  label: '% dari Penjualan',
                  value: formatPercentId(selectedRow.percentToNetSales),
                  tone: selectedRow.kind === 'anchor' ? 'cobalt' : 'default',
                },
              ]}
            />

            {/* Plain-Language Analysis */}
            <div className="acct-note-info rounded-xl p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider acct-cobalt">
                Penjelasan Sederhana
              </div>
              <p className="text-[13px] acct-ink leading-relaxed font-medium">
                {selectedRowDetail.simpleAnalysis}
              </p>
              {selectedRowDetail.meaning && (
                <p className="text-[12px] acct-sec leading-relaxed">
                  {selectedRowDetail.meaning}
                </p>
              )}
            </div>

            {/* Accounting Formula */}
            <AcctPopupSection title="Rumus Persentase (÷ Net Sales)">
              <div className="acct-sheet-soft p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11.5px] font-bold acct-sec">
                  <Calculator className="w-3.5 h-3.5 acct-cobalt shrink-0" />
                  <span>Perhitungan Resmi</span>
                </div>
                <div className="acct-num text-[12px] acct-ink font-semibold break-words">
                  {selectedRowDetail.formulaEquation}
                </div>
                {selectedRowDetail.perScaleText && (
                  <p className="text-[11.5px] acct-muted leading-relaxed">
                    {selectedRowDetail.perScaleText}
                  </p>
                )}
              </div>
            </AcctPopupSection>

            {/* Key Figures & Previous Month Comparison */}
            <AcctPopupSection title="Ringkasan & Perbandingan">
              <div className="acct-sheet-soft px-3.5 py-1">
                <AcctPopupKeyValue
                  label={`Rata-rata per Hari (${selectedRowDetail.periodDays} hr)`}
                  value={formatSignedRupiah(selectedRowDetail.dailyAvgValue)}
                  mono
                />
                {selectedPrevRow && prevReport && (
                  <>
                    <AcctPopupKeyValue
                      label={`Periode Lalu (${formatPnlPeriodRange(prevReport)})`}
                      value={`${formatSignedRupiah(selectedPrevRow.value)} (${formatPercentId(
                        selectedPrevRow.percentToNetSales
                      )})`}
                      mono
                    />
                    <AcctPopupKeyValue
                      label="Perubahan Porsi (%)"
                      value={`${
                        selectedRow.percentToNetSales - selectedPrevRow.percentToNetSales >= 0
                          ? '+'
                          : ''
                      }${formatPercentId(
                        selectedRow.percentToNetSales - selectedPrevRow.percentToNetSales
                      )}`}
                      mono
                      tone={
                        selectedRow.percentToNetSales - selectedPrevRow.percentToNetSales > 0.01
                          ? 'warn'
                          : selectedRow.percentToNetSales - selectedPrevRow.percentToNetSales <
                            -0.01
                          ? 'pos'
                          : 'default'
                      }
                    />
                  </>
                )}
              </div>
            </AcctPopupSection>

            {/* Actionable Tip */}
            {selectedRowDetail.actionTip && (
              <div className="acct-note-pos rounded-xl p-3.5 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 acct-pos shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider acct-pos">
                    Saran Evaluasi
                  </div>
                  <p className="text-[12.5px] acct-ink leading-relaxed mt-0.5">
                    {selectedRowDetail.actionTip}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </AcctPopup>

      {/* Confirm Delete Period Popup */}
      <AcctPopup
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        eyebrow="Konfirmasi Hapus"
        title="Hapus Laporan Laba Rugi?"
        subtitle={`Periode ${formatPnlPeriodRange(report)} akan dihapus dari penyimpanan lokal.`}
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="acct-btn-outline px-4 py-2 text-[12.5px] font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteMonth(resolvedKey);
                setConfirmDeleteOpen(false);
              }}
              className="px-4 py-2 rounded-lg text-[12.5px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] cursor-pointer"
            >
              Hapus Periode
            </button>
          </div>
        }
      >
        <p className="text-[13px] acct-sec leading-relaxed">
          Anda dapat mengupload ulang file Excel Profit Loss periode ini kapan saja melalui menu <strong>Pengaturan</strong>.
        </p>
      </AcctPopup>
    </div>
  );
}
