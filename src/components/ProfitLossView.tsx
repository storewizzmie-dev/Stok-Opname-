// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Calculator,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Info,
  Lightbulb,
  MessageSquare,
  Percent,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { InfoButton, InfoGuideKey } from './InfoGuide';
import {
  AiTypewriterText,
  GsapWordTitle,
  MotionCard,
  MotionCardButton,
  MotionSection,
} from './AnimationPrimitives';
import {
  PnlAiProviderChoice,
  PnlDataset,
  PnlFollowUpTurn,
  PnlMonthReport,
  PnlPermanentNote,
  PnlRow,
  PnlSection,
  askPnlFollowUpQuestion,
  cleanAiProse,
  describePnlRow,
  fetchPnlRowAnalysis,
  formatPercentId,
  formatPnlPeriodRange,
  formatSignedRupiah,
  getCachedPnlAnalysis,
  getPnlPermanentNote,
  getPnlRowCacheKey,
  removePnlPermanentNote,
  savePnlPermanentNote,
} from '../lib/profitLoss';
import { formatMonthId, formatRupiah } from '../lib/stockOpname';

type SectionFilter = 'all' | PnlSection;

const SECTION_LABELS: Record<PnlSection, string> = {
  revenue: 'Pendapatan & Potongan (Sales)',
  cogs: 'HPP / Bahan Baku (COGS)',
  opex: 'Biaya Operasional',
  other: 'Pendapatan/Biaya Lain & Laba Bersih',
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
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);
  const [selectedKpiDesc, setSelectedKpiDesc] = useState<string | null>(null);
  const [deleteArmedMonth, setDeleteArmedMonth] = useState<string | null>(null);
  const [notesVersion, setNotesVersion] = useState<number>(0);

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
      <MotionSection className="surface-3d rounded-3xl p-6 sm:p-8 lg:p-10 space-y-6">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-bold">
            <Percent className="w-4 h-4" />
            <span>Profit Loss Consolidation</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white text-balance">
            <GsapWordTitle text="Pantau Persentase Laba Rugi (Description ÷ Net Sales)" />
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Upload file Excel <strong>Profit Loss Consolidation Report</strong>{' '}
            dari sistem ESB melalui menu <strong>Pengaturan</strong>. Aplikasi langsung memeriksa tanggal periode di dalam file dan menghitung persentase setiap pos{' '}
            <strong>Description dibagi Net Sales</strong> secara otomatis.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
          <MotionCard delay={0.03} className="rounded-2xl p-4 bg-slate-50 dark:bg-[#1D1712] border border-slate-200 dark:border-[#352E28] space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">
              1. Tanggal Terbaca Otomatis
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
              Tanggal dan bulan periode langsung diperiksa otomatis dari isi file Excel tanpa perlu memilih tanggal lagi lewat pop-up.
            </p>
          </MotionCard>
          <MotionCard delay={0.07} className="rounded-2xl p-4 bg-slate-50 dark:bg-[#1D1712] border border-slate-200 dark:border-[#352E28] space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">
              2. Periode Tersimpan Rapi
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
              Semua periode yang diupload tersimpan sendiri-sendiri dan otomatis muncul pada Grafik Keuntungan di Beranda.
            </p>
          </MotionCard>
          <MotionCard delay={0.11} className="rounded-2xl p-4 bg-slate-50 dark:bg-[#1D1712] border border-slate-200 dark:border-[#352E28] space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">
              3. Rumus Otomatis (%)
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
              Setiap baris Description langsung dibagi <strong>Net Sales</strong>{' '}
              untuk melihat porsi biaya dan laba.
            </p>
          </MotionCard>
        </div>

        <div className="flex flex-wrap gap-3">
          <InfoButton
            guideKey="profitLoss"
            onOpen={onOpenInfo}
            label="Cara Kerja Laba Rugi"
          />
        </div>
      </MotionSection>
    );
  }

  return (
    <div className="space-y-5 v2-pnl">
      {/* Tombol Tanggal Periode per Bulan */}
      <section className="flex flex-wrap items-center gap-2">
        {allReportKeys.map((repKey) => {
          const isActive = repKey === resolvedKey;
          const r = pnlData[repKey];
          if (!r) return null;
          return (
            <button
              key={repKey}
              type="button"
              onClick={() => {
                onSelectMonth(repKey);
                setExpandedRowKey(null);
                setSelectedKpiDesc(null);
                setDeleteArmedMonth(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer border shadow-xs ${
                isActive
                  ? 'wizzmie-pink-pill text-white border-pink-600'
                  : 'bg-white dark:bg-[#1D1712] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#352E28] hover:border-pink-400 dark:hover:border-pink-500/60'
              }`}
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span>{formatPnlPeriodRange(r)}</span>
            </button>
          );
        })}
      </section>

      {/* Filter & Search Bar */}
      <MotionSection delay={0.04} className="wizzmie-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Semua Pos'],
                ['revenue', 'Pendapatan'],
                ['cogs', 'COGS / Bahan'],
                ['opex', 'Operasional'],
                ['other', 'Lain-lain & Laba'],
              ] as [SectionFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSectionFilter(key)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer min-h-[36px] ${
                  sectionFilter === key
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-xs'
                    : 'bg-slate-100 dark:bg-[#130E0B] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#352E28]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari description atau kode..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400 min-h-[38px]"
              />
            </div>

            <button
              type="button"
              onClick={() => setHideZero((prev) => !prev)}
              className={`px-3 py-2 text-xs font-semibold rounded-xl border min-h-[38px] whitespace-nowrap cursor-pointer ${
                hideZero
                  ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                  : 'bg-slate-50 dark:bg-[#130E0B] border-slate-200 dark:border-[#37302A] text-slate-600 dark:text-slate-300'
              }`}
            >
              {hideZero ? 'Rp 0 Disembunyikan' : 'Tampilkan Semua (Termasuk Rp 0)'}
            </button>
          </div>
        </div>

        {/* Rows List */}
        {filteredRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Tidak ada baris Description yang cocok dengan filter Anda.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRows.map((row, idx) => {
              const rowKey = `${row.account}-${row.description}-${idx}`;
              const isExpanded = expandedRowKey === rowKey;
              const isSummary = row.kind === 'summary';
              const isAnchor = row.kind === 'anchor';
              const barWidth = Math.min(
                100,
                Math.max(0, Math.abs(row.percentToNetSales))
              );
              const prevRow = prevRowMap.get(
                row.description.trim().toLowerCase()
              );
              const deltaPct =
                prevRow !== undefined
                  ? row.percentToNetSales - prevRow.percentToNetSales
                  : null;
              const info = isExpanded
                ? describePnlRow(row, report, prevReport)
                : null;
              const noteScopeKey = report.id || report.monthKey;
              const rowPermanentNote =
                (void notesVersion,
                getPnlPermanentNote(noteScopeKey, row.description));

              return (
                <div
                  key={rowKey}
                  className={`rounded-xl border transition-colors overflow-hidden ${
                    isAnchor
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40'
                      : isSummary
                      ? 'bg-slate-100/90 dark:bg-[#26201A] border-slate-300/80 dark:border-[#423B35]'
                      : 'bg-white dark:bg-[#17120E] border-slate-200/80 dark:border-[#312A25]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedRowKey(isExpanded ? null : rowKey)
                    }
                    className="w-full px-4 sm:px-5 py-3.5 sm:py-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {(isAnchor || isSummary) && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${
                              isAnchor
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300'
                            }`}
                          >
                            {isAnchor ? 'ACUAN 100%' : 'SUBTOTAL / LABA'}
                          </span>
                        )}
                        <span
                          className={`text-xs sm:text-sm truncate ${
                            isAnchor || isSummary
                              ? 'font-extrabold text-slate-900 dark:text-white'
                              : 'font-semibold text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {row.description}
                        </span>
                        {rowPermanentNote && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                            <BookmarkCheck className="w-3 h-3 shrink-0" />
                            <span>Note Tersimpan</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isAnchor
                                ? 'bg-amber-400'
                                : row.value < 0
                                ? 'bg-rose-500'
                                : row.section === 'cogs' || row.section === 'opex'
                                ? 'bg-blue-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 hidden sm:inline">
                          {SECTION_LABELS[row.section]}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 shrink-0 tabular-nums tracking-wide">
                      <div className="sm:text-right space-y-0.5">
                        <div
                          className={`text-xs sm:text-sm font-mono ${
                            isAnchor || isSummary ? 'font-extrabold' : 'font-bold'
                          } ${
                            row.value < -0.5
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatSignedRupiah(row.value)}
                        </div>
                        {deltaPct !== null && Math.abs(deltaPct) >= 0.01 && (
                          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            vs periode lalu:{' '}
                            <span
                              className={
                                deltaPct > 0
                                  ? 'text-amber-600 dark:text-amber-300 font-bold'
                                  : 'text-emerald-600 dark:text-emerald-400 font-bold'
                              }
                            >
                              {deltaPct > 0 ? '+' : ''}
                              {formatPercentId(deltaPct)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span
                          className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-mono font-black min-w-[88px] text-right tracking-wide ${
                            isAnchor
                              ? 'bg-amber-400 text-slate-950'
                              : row.percentToNetSales < -0.01
                              ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-100 dark:bg-[#2A231E] text-slate-900 dark:text-amber-300'
                          }`}
                        >
                          {formatPercentId(row.percentToNetSales)}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>
                  </button>

                  {isExpanded && info && (
                    <div className="px-4 py-4 border-t border-slate-200/80 dark:border-[#352E28] bg-slate-50 dark:bg-[#130E0B] text-xs space-y-3">
                      {/* 1. Analisa Sederhana Bawaan Aplikasi / Note Permanen */}
                      <SimpleAnalysisCard
                        defaultText={info.simpleAnalysis}
                        permanentNote={rowPermanentNote}
                        onResetPermanentNote={() => {
                          removePnlPermanentNote(
                            noteScopeKey,
                            row.description
                          );
                          setNotesVersion((v) => v + 1);
                        }}
                      />

                      {/* 2. Arti Pos Ini */}
                      <div className="rounded-xl bg-white dark:bg-[#1D1712] border border-slate-200 dark:border-[#352E28] p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                          <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span>Apa Arti Pos Ini?</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {info.meaning}
                        </p>
                      </div>

                      {/* 2. Rumus Persentase */}
                      <div className="rounded-xl bg-white dark:bg-[#1D1712] border border-slate-200 dark:border-[#352E28] p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                          <Calculator className="w-3.5 h-3.5 shrink-0" />
                          <span>Rumus Persentase (÷ Net Sales)</span>
                        </div>
                        <div className="font-mono text-[11px] sm:text-xs bg-slate-50 dark:bg-[#130E0B] border border-slate-200/80 dark:border-[#312A25] rounded-lg px-2.5 py-2 text-slate-800 dark:text-slate-100 tabular-nums">
                          {info.formulaEquation}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {info.perScaleText}
                        </p>
                      </div>

                      {/* 3. Perbandingan Periode Sebelumnya (jika ada) */}
                      {prevReport && prevRow && (
                        <div className="rounded-xl bg-white dark:bg-[#1D1712] border border-slate-200 dark:border-[#352E28] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 tabular-nums">
                          <div className="text-slate-600 dark:text-slate-300">
                            <strong className="text-slate-900 dark:text-white">
                              Bandingkan vs {formatPnlPeriodRange(prevReport)}:
                            </strong>{' '}
                            Periode lalu{' '}
                            <span className="font-mono font-semibold">
                              {formatSignedRupiah(prevRow.value)} (
                              {formatPercentId(prevRow.percentToNetSales)})
                            </span>{' '}
                            → Periode ini{' '}
                            <span className="font-mono font-semibold">
                              {formatSignedRupiah(row.value)} (
                              {formatPercentId(row.percentToNetSales)})
                            </span>
                          </div>
                          <div className="font-mono font-bold text-amber-700 dark:text-amber-300 shrink-0">
                            Selisih:{' '}
                            {row.value - prevRow.value >= 0 ? '+' : ''}
                            {formatSignedRupiah(row.value - prevRow.value)} (
                            {deltaPct !== null && deltaPct >= 0 ? '+' : ''}
                            {deltaPct !== null ? formatPercentId(deltaPct) : '0,00%'})
                          </div>
                        </div>
                      )}

                      {/* 4. Saran Praktis */}
                      <div className="rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 p-3 flex items-start gap-2">
                        <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <span className="font-bold text-amber-800 dark:text-amber-300 block">
                            Catatan Penting
                          </span>
                          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                            {info.actionTip}
                          </p>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5" />
                          Periode data: {formatPnlPeriodRange(report)} (
                          {formatMonthId(report.monthKey)} · {info.periodDays} hari)
                        </span>
                        {row.account && (
                          <span className="font-mono">
                            Kode Akun ESB: {row.account}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </MotionSection>
    </div>
  );
}

function SimpleAnalysisCard({
  defaultText,
}: {
  defaultText: string;
  permanentNote?: PnlPermanentNote | null;
  onResetPermanentNote?: () => void;
}) {
  const displayParagraphs = useMemo(() => {
    return defaultText
      .split(/\n{2,}|\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [defaultText]);

  return (
    <div className="rounded-xl bg-white dark:bg-[#1D1712] border border-blue-200 dark:border-blue-500/35 p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-[11px] text-blue-700 dark:text-blue-300">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>Analisa Sederhana (Dari Aplikasi)</span>
        </div>

        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">
          Otomatis · Instan
        </span>
      </div>

      <div className="space-y-1.5 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed">
        {displayParagraphs.map((para, idx) => (
          <p key={idx}>{renderAnalysisInlineBold(para)}</p>
        ))}
      </div>
    </div>
  );
}

function renderAnalysisInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
