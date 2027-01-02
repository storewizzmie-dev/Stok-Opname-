import React, { useState } from 'react';
import {
  CalendarDays,
  ChevronRight,
  LayoutGrid,
  Moon,
  Sun,
} from 'lucide-react';
import type { WaveNavItem } from './WaveBottomNavbar';
import { AcctPopup } from './AcctPopup';

const PRIMARY_MOBILE_TAB_IDS = ['beranda', 'harian', 'barang', 'po'] as const;
const MORE_MOBILE_TAB_IDS = ['labarugi', 'kedatangan', 'pemakaian', 'pengaturan'] as const;

interface MobileRightNavProps {
  items: WaveNavItem[];
  activeId: string;
  pageTitle: string;
  onSelect: (id: string) => void;
  branchName?: string;
  isDark: boolean;
  onToggleDark: () => void;
  periodLabel?: string;
  onOpenDatePicker?: () => void;
}

export const MobileRightNav: React.FC<MobileRightNavProps> = ({
  items,
  activeId,
  pageTitle,
  onSelect,
  branchName,
  isDark,
  onToggleDark,
  periodLabel,
  onOpenDatePicker,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);

  const primaryTabs = PRIMARY_MOBILE_TAB_IDS.map((id) =>
    items.find((it) => it.id === id)
  ).filter((x): x is WaveNavItem => Boolean(x));

  const moreTabs = MORE_MOBILE_TAB_IDS.map((id) =>
    items.find((it) => it.id === id)
  ).filter((x): x is WaveNavItem => Boolean(x));

  const isMoreActive = (MORE_MOBILE_TAB_IDS as readonly string[]).includes(activeId);

  const handleChoose = (id: string) => {
    onSelect(id);
    setMoreOpen(false);
  };

  return (
    <>
      {/* Compact Native Mobile Top App Bar (< 1024px) — 52px height */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] px-3.5 flex items-center justify-between gap-2 acct-mobile-topbar">
        <button
          type="button"
          onClick={() => onSelect('beranda')}
          className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
        >
          <span className="w-7 h-7 rounded-lg bg-[#2563EB] text-white font-display font-bold text-[13px] grid place-items-center shrink-0">
            S
          </span>
          <span className="font-display font-bold text-[15px] tracking-tight acct-ink truncate">
            {pageTitle}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {periodLabel && onOpenDatePicker && (
            <button
              type="button"
              onClick={onOpenDatePicker}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border acct-border bg-[var(--acct-surface-subtle)] text-[11.5px] font-semibold acct-sec max-w-[146px] cursor-pointer"
              title="Ubah periode tanggal"
            >
              <CalendarDays className="w-3.5 h-3.5 acct-cobalt shrink-0" />
              <span className="truncate">{periodLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            className="w-10 h-10 rounded-lg flex items-center justify-center acct-sec hover:bg-[var(--acct-surface-hover)] cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
        </div>
      </header>

      {/* Native Mobile Fixed Bottom Tab Bar (< 1024px) — Ergonomic Thumb Zone */}
      <nav
        aria-label="Navigasi bawah aplikasi"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 acct-mobile-bottombar"
      >
        <div className="grid grid-cols-5 items-center h-[58px] max-w-lg mx-auto px-1">
          {primaryTabs.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleChoose(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] rounded-lg cursor-pointer transition-colors ${
                  active ? 'acct-cobalt' : 'acct-muted hover:acct-ink'
                }`}
              >
                <span className="flex items-center justify-center w-5 h-5 [&>svg]:w-[19px] [&>svg]:h-[19px] [&>svg]:stroke-[2]">
                  {item.icon}
                </span>
                <span className={`text-[10.5px] leading-none truncate max-w-full px-0.5 ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] rounded-lg cursor-pointer transition-colors ${
              isMoreActive || moreOpen ? 'acct-cobalt' : 'acct-muted hover:acct-ink'
            }`}
          >
            <LayoutGrid className="w-[19px] h-[19px] stroke-[2]" />
            <span className={`text-[10.5px] leading-none ${isMoreActive || moreOpen ? 'font-bold' : 'font-medium'}`}>
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet Menu Popup for Remaining Accounting Modules */}
      <AcctPopup
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        eyebrow={branchName?.trim() || 'Stokku Outlet'}
        title="Menu Lainnya"
        subtitle="Pilih laporan keuangan, kedatangan, atau pengaturan data"
      >
        <div className="acct-sheet overflow-hidden acct-divide">
          {moreTabs.map((item) => {
            const active = item.id === activeId;
            const descMap: Record<string, string> = {
              labarugi: 'Penjualan bersih, modal bahan (HPP), biaya & laba',
              kedatangan: 'Checklist barang datang dari supplier & scan PO',
              pemakaian: 'Rincian pemakaian harian seluruh bahan & kemasan',
              pengaturan: 'Upload Excel/CSV, foto PO, dan tema tampilan',
            };
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleChoose(item.id)}
                className={`acct-tap-row ${
                  active ? 'bg-[var(--acct-surface-active)]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 [&>svg]:w-[18px] [&>svg]:h-[18px] ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[var(--acct-surface-alt)] acct-sec'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-[14px] font-semibold truncate ${
                        active ? 'acct-cobalt' : 'acct-ink'
                      }`}
                    >
                      {item.label === 'Laba'
                        ? 'Laba & Rugi'
                        : item.label === 'Pakai'
                        ? 'Pemakaian Bahan'
                        : item.label}
                    </div>
                    <div className="text-[11.5px] acct-muted truncate">
                      {descMap[item.id] ?? ''}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleDark}
          className="acct-sheet acct-tap-row"
        >
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-[var(--acct-surface-alt)] acct-sec flex items-center justify-center shrink-0">
              {isDark ? <Moon className="w-[18px] h-[18px]" /> : <Sun className="w-[18px] h-[18px]" />}
            </span>
            <div>
              <div className="text-[13.5px] font-semibold acct-ink">
                Tampilan {isDark ? 'Mode Gelap' : 'Mode Terang'}
              </div>
              <div className="text-[11.5px] acct-muted">
                Ketuk untuk mengganti tema layar
              </div>
            </div>
          </div>
          <span className="text-[12px] font-semibold acct-cobalt shrink-0">
            Ubah
          </span>
        </button>
      </AcctPopup>
    </>
  );
};
