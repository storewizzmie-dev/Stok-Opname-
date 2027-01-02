import React, { useEffect, useState } from 'react';
import { CalendarDays, ClipboardCheck, LayoutGrid, Moon, Sun, Upload, X } from 'lucide-react';
import type { WaveNavItem } from './WaveBottomNavbar';
import { NAV_GROUPS } from './DesktopSidebar';

const TABS = ['beranda', 'harian', 'barang', 'po'];

const MENU_NOTES: Record<string, string> = {
  beranda: 'Ringkasan stok dan keuangan',
  harian: 'Selisih bahan utama per tanggal',
  barang: 'Cari barang dan lihat riwayatnya',
  labarugi: 'Penjualan, biaya, dan laba',
  kedatangan: 'Jadwal dan ceklis barang datang',
  po: 'Hitung bahan yang perlu dipesan',
  pemakaian: 'Bahan terpakai setiap hari',
  pengaturan: 'Upload file dan arti istilah',
};

interface MobileRightNavProps {
  items: WaveNavItem[];
  activeId: string;
  pageTitle: string;
  onSelect: (id: string) => void;
  isDark: boolean;
  onToggleDark: () => void;
  periodLabel?: string;
  onOpenDatePicker?: () => void;
  onQuickUpload: () => void;
}

export const MobileRightNav: React.FC<MobileRightNavProps> = ({
  items,
  activeId,
  pageTitle,
  onSelect,
  isDark,
  onToggleDark,
  periodLabel,
  onOpenDatePicker,
  onQuickUpload,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const choose = (id: string) => {
    setMenuOpen(false);
    onSelect(id);
  };

  return (
    <>
      <header className="lg:hidden sticky top-0 z-30 h-[60px] px-4 flex items-center justify-between gap-3 acct-mobile-topbar">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="brand-mark !w-8 !h-8 !rounded-[10px]">
            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <h1 className="text-[18px] font-bold leading-tight acct-ink truncate">{pageTitle}</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {periodLabel && onOpenDatePicker && (
            <button
              type="button"
              onClick={onOpenDatePicker}
              aria-label={`Ubah periode, sekarang ${periodLabel}`}
              className="acct-btn-outline inline-flex items-center gap-1.5 px-3 text-[13px] whitespace-nowrap cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 acct-muted" aria-hidden="true" />
              <span>{periodLabel}</span>
            </button>
          )}
          <button type="button" onClick={onQuickUpload} aria-label="Upload file laporan" className="icon-btn">
            <Upload className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {menuOpen && (
        <div className="lg:hidden">
          <div
            className="fixed inset-0 z-40 bg-black/45"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Semua menu"
            data-menu-sheet
            data-lenis-prevent
            className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto bg-[var(--acct-surface)] rounded-t-2xl px-3 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between pl-3 pb-1">
              <h2 className="text-[17px] font-bold acct-ink">Semua menu</h2>
              <button
                type="button"
                autoFocus
                onClick={() => setMenuOpen(false)}
                aria-label="Tutup menu"
                className="icon-btn border-transparent"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3">
              {NAV_GROUPS.map((group) => (
                <div key={group.label ?? 'utama'}>
                  {group.label && <div className="nav-group-label">{group.label}</div>}
                  {group.ids.map((id) => {
                    const item = items.find((i) => i.id === id);
                    if (!item) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={id === activeId ? 'page' : undefined}
                        onClick={() => choose(id)}
                        className="nav-link min-h-[52px]"
                      >
                        {item.icon}
                        <span className="min-w-0">
                          <span className="block text-[15px] leading-snug">{item.label}</span>
                          <span className="block text-[12px] font-normal acct-muted">{MENU_NOTES[id]}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="pt-2 border-t acct-border">
                <button type="button" onClick={onToggleDark} className="nav-link min-h-[48px]">
                  {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
                  <span className="text-[15px]">{isDark ? 'Pakai mode terang' : 'Pakai mode gelap'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Menu cepat"
        className="lg:hidden fixed z-30 acct-mobile-bottombar"
      >
        <div className="grid grid-cols-5 gap-1">
          {TABS.map((id) => {
            const item = items.find((i) => i.id === id);
            if (!item) return null;
            const active = id === activeId;
            return (
              <button
                key={id}
                type="button"
                data-active={active}
                aria-current={active ? 'page' : undefined}
                onClick={() => choose(id)}
                className="tab-link"
              >
                {item.icon}
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            data-active={!TABS.includes(activeId)}
            aria-expanded={menuOpen}
            aria-label="Buka semua menu"
            onClick={() => setMenuOpen(true)}
            className="tab-link"
          >
            <LayoutGrid aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </>
  );
};
