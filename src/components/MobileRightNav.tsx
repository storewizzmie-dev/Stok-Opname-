import React, { useState } from 'react';
import {
  CalendarDays,
  ChevronRight,
  LayoutGrid,
  Moon,
  Plus,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { WaveNavItem } from './WaveBottomNavbar';

const LEFT_TABS = ['beranda', 'harian'] as const;
const RIGHT_TABS = ['barang', 'po'] as const;
const ALL_MENU_DESCRIPTIONS: Record<string, string> = {
  beranda: 'Ringkasan performa keuangan, stok opname & kedatangan',
  harian: 'Audit lengkap stok sistem vs fisik & selisih rupiah harian',
  barang: 'Daftar lengkap semua item, harga satuan & riwayat selisih',
  labarugi: 'Penjualan bersih, modal bahan (HPP), biaya & laba bersih',
  kedatangan: 'Checklist barang datang dari supplier & scan foto PO',
  po: 'Hitung kebutuhan PO harian, resep Sambal Mantah & es',
  pemakaian: 'Rincian pemakaian harian seluruh bahan & kemasan POS',
  pengaturan: 'Upload Excel/CSV, scan foto PO, tema & panduan istilah',
};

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
  onQuickUpload?: () => void;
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
  onQuickUpload,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const leftTabs = LEFT_TABS.map((id) => items.find((it) => it.id === id)).filter(
    (x): x is WaveNavItem => Boolean(x)
  );
  const rightTabs = RIGHT_TABS.map((id) => items.find((it) => it.id === id)).filter(
    (x): x is WaveNavItem => Boolean(x)
  );

  const isSecondaryActive = !['beranda', 'harian', 'barang', 'po'].includes(activeId);

  const handleChoose = (id: string) => {
    onSelect(id);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Compact Obsidian Mobile Top App Bar (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[54px] px-3.5 flex items-center justify-between gap-2 acct-mobile-topbar">
        <button
          type="button"
          onClick={() => onSelect('beranda')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
        >
          <span className="w-8 h-8 rounded-xl bg-[#7EE844] text-[#081209] font-display font-extrabold text-[14px] grid place-items-center shrink-0">
            S
          </span>
          <div className="min-w-0 leading-tight">
            <div className="font-display font-bold text-[15px] tracking-tight acct-ink truncate">
              {pageTitle}
            </div>
            {branchName && (
              <div className="text-[10.5px] acct-muted truncate">{branchName}</div>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {periodLabel && onOpenDatePicker && (
            <button
              type="button"
              onClick={onOpenDatePicker}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border acct-border bg-[var(--acct-surface-subtle)] text-[11.5px] font-semibold acct-ink max-w-[144px] cursor-pointer"
              title="Ubah periode tanggal"
            >
              <CalendarDays className="w-3.5 h-3.5 acct-lime shrink-0" />
              <span className="truncate">{periodLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            className="w-9 h-9 rounded-xl border acct-border bg-[var(--acct-surface-subtle)] flex items-center justify-center acct-ink cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4 acct-lime" /> : <Moon className="w-4 h-4 acct-ink" />}
          </button>
        </div>
      </header>

      {/* Expandable Full Menu Panel anchored cleanly above the bottom bar (when Menu/+ tapped) */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-39 bg-black/55 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {drawerOpen && (
        <div className="lg:hidden fixed left-3 right-3 bottom-[76px] z-40 max-h-[72dvh] overflow-y-auto acct-sheet shadow-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--acct-border-subtle)]">
            <div>
              <div className="text-[14px] font-bold acct-ink">Semua Menu Aplikasi</div>
              <div className="text-[11px] acct-muted">
                Pilih laporan atau unggah file Excel/CSV baru
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu"
              className="w-9 h-9 rounded-xl bg-[var(--acct-surface-subtle)] flex items-center justify-center acct-muted hover:acct-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {onQuickUpload && (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onQuickUpload();
              }}
              className="acct-btn-primary w-full flex items-center justify-center gap-2 py-2.5 px-4 text-[13px] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload File Excel / CSV Sekarang</span>
            </button>
          )}

          <div className="acct-divide rounded-xl border border-[var(--acct-border-subtle)] overflow-hidden bg-[var(--acct-surface-subtle)]">
            {items.map((item) => {
              const active = item.id === activeId;
              const fullLabel =
                item.id === 'labarugi'
                  ? 'Laba & Rugi'
                  : item.id === 'pemakaian'
                  ? 'Pemakaian Bahan'
                  : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleChoose(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left cursor-pointer transition-colors ${
                    active ? 'bg-[var(--acct-lime-soft)]' : 'hover:bg-[var(--acct-surface-hover)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 [&>svg]:w-[17px] [&>svg]:h-[17px] ${
                        active
                          ? 'bg-[#7EE844] text-[#081209]'
                          : 'bg-[var(--acct-surface)] border border-[var(--acct-border)] acct-sec'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-[13.5px] font-bold leading-snug ${
                          active ? 'acct-lime' : 'acct-ink'
                        }`}
                      >
                        {fullLabel}
                      </div>
                      <div className="text-[11px] acct-muted leading-snug mt-0.5">
                        {ALL_MENU_DESCRIPTIONS[item.id] ?? ''}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 acct-muted shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MindFlow-Style Dark Bottom Tab Bar with Glowing Electric Lime Center Button */}
      <nav
        aria-label="Navigasi bawah aplikasi"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 acct-mobile-bottombar"
      >
        <div className="grid grid-cols-5 items-center h-[62px] max-w-lg mx-auto px-1">
          {leftTabs.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleChoose(item.id)}
                className={`flex flex-col items-center justify-center gap-1 h-full min-h-[44px] cursor-pointer transition-colors ${
                  active ? 'acct-lime' : 'acct-muted hover:acct-ink'
                }`}
              >
                <span className="flex items-center justify-center w-5 h-5 [&>svg]:w-[19px] [&>svg]:h-[19px] [&>svg]:stroke-[2]">
                  {item.icon}
                </span>
                <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          {/* Signature Glowing Electric Lime Center '+' Action Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label="Buka semua menu dan upload"
              aria-expanded={drawerOpen}
              className="acct-fab-lime w-12 h-12 -mt-5 rounded-full flex items-center justify-center cursor-pointer"
            >
              {drawerOpen ? (
                <X className="w-5 h-5 stroke-[2.5]" />
              ) : (
                <Plus className="w-6 h-6 stroke-[2.6]" />
              )}
            </button>
          </div>

          {rightTabs.slice(0, 1).map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleChoose(item.id)}
                className={`flex flex-col items-center justify-center gap-1 h-full min-h-[44px] cursor-pointer transition-colors ${
                  active ? 'acct-lime' : 'acct-muted hover:acct-ink'
                }`}
              >
                <span className="flex items-center justify-center w-5 h-5 [&>svg]:w-[19px] [&>svg]:h-[19px] [&>svg]:stroke-[2]">
                  {item.icon}
                </span>
                <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center gap-1 h-full min-h-[44px] cursor-pointer transition-colors ${
              isSecondaryActive || drawerOpen ? 'acct-lime' : 'acct-muted hover:acct-ink'
            }`}
          >
            <LayoutGrid className="w-[19px] h-[19px] stroke-[2]" />
            <span className={`text-[10.5px] leading-none ${isSecondaryActive || drawerOpen ? 'font-bold' : 'font-medium'}`}>
              Menu
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
