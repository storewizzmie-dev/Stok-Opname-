import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, FileBarChart2 } from 'lucide-react';
import type { WaveNavItem } from './WaveBottomNavbar';

export const LAPORAN_CHILD_IDS = ['harian', 'barang', 'labarugi'] as const;

const EXPAND_EASE = [0.22, 1, 0.36, 1] as const;

interface DesktopSidebarProps {
  items: WaveNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  branchName?: string;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  items,
  activeId,
  onSelect,
  branchName,
}) => {
  const isLaporanChildActive = (LAPORAN_CHILD_IDS as readonly string[]).includes(activeId);
  const [laporanOpen, setLaporanOpen] = useState<boolean>(true);

  useEffect(() => {
    if (isLaporanChildActive) {
      setLaporanOpen(true);
    }
  }, [isLaporanChildActive]);

  const storeTitle = branchName?.trim() || 'Wizzmie Store';
  const initials =
    storeTitle
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'WM';

  const berandaItem = items.find((i) => i.id === 'beranda');
  const laporanChildren = LAPORAN_CHILD_IDS.map((id) => items.find((i) => i.id === id)).filter(
    (x): x is WaveNavItem => Boolean(x)
  );
  const opsItems = items.filter((i) => ['kedatangan', 'po', 'pemakaian'].includes(i.id));
  const settingsItem = items.find((i) => i.id === 'pengaturan');

  const renderPrimaryButton = (item: WaveNavItem) => {
    const isActive = item.id === activeId;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelect(item.id)}
        className={`relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-colors cursor-pointer text-left w-full ${
          isActive
            ? 'bg-[#2563EB] text-white font-semibold'
            : 'text-[#CBD5E1] font-medium hover:text-white hover:bg-white/[0.06]'
        }`}
      >
        <span className="flex items-center justify-center w-[18px] h-[18px] shrink-0 [&>svg]:w-[17px] [&>svg]:h-[17px] [&>svg]:stroke-[1.9]">
          {item.icon}
        </span>
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  return (
    <aside
      aria-label="Navigasi desktop"
      className="stokku-sidebar hidden lg:flex lg:flex-col shrink-0 select-none"
    >
      <div className="relative z-10 flex flex-col h-full min-h-0">
        {/* Brand header */}
        <button
          type="button"
          onClick={() => onSelect('beranda')}
          className="flex items-center gap-2.5 px-2 pb-5 pt-1 text-left cursor-pointer group shrink-0 border-b border-white/[0.08] mb-4"
        >
          <span className="w-8 h-8 rounded-lg bg-[#2563EB] text-white font-display font-bold text-[15px] grid place-items-center shrink-0">
            S
          </span>
          <span className="font-display font-bold text-[16px] tracking-tight text-white">
            Stokku
          </span>
        </button>

        {/* Primary navigation grouped by accounting workflow */}
        <nav className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto scrollbar-none pr-0.5">
          {berandaItem && renderPrimaryButton(berandaItem)}

          {/* Collapsible Group: Laporan */}
          <div className="flex flex-col mt-3">
            <button
              type="button"
              aria-expanded={laporanOpen}
              onClick={() => setLaporanOpen((prev) => !prev)}
              className={`relative flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer text-left w-full ${
                isLaporanChildActive
                  ? 'text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileBarChart2 className="w-4 h-4 shrink-0 stroke-[1.9]" />
                <span className="truncate">Laporan & Audit</span>
              </span>
              <motion.span
                animate={{ rotate: laporanOpen ? 180 : 0 }}
                transition={{ duration: 0.22, ease: EXPAND_EASE }}
                className="flex items-center justify-center shrink-0 text-[#64748B]"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {laporanOpen && (
                <motion.div
                  key="desktop-laporan-submenu"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: EXPAND_EASE }}
                  className="overflow-hidden"
                >
                  <div className="mt-1 ml-3 pl-2.5 border-l border-white/[0.1] flex flex-col gap-1 py-0.5">
                    {laporanChildren.map((child) => {
                      const isActive = child.id === activeId;
                      return (
                        <button
                          key={child.id}
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => onSelect(child.id)}
                          className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors cursor-pointer text-left w-full ${
                            isActive
                              ? 'bg-[#2563EB] text-white font-semibold'
                              : 'text-[#CBD5E1] font-medium hover:text-white hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="flex items-center justify-center w-[16px] h-[16px] shrink-0 [&>svg]:w-[15px] [&>svg]:h-[15px] [&>svg]:stroke-[1.9]">
                            {child.icon}
                          </span>
                          <span className="truncate">{child.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-3 pt-3 border-t border-white/[0.08] flex flex-col gap-1">
            <div className="px-3 pb-1 text-[11px] font-semibold text-[#64748B]">
              Operasional & PO
            </div>
            {opsItems.map(renderPrimaryButton)}
          </div>

          {settingsItem && (
            <div className="mt-3 pt-3 border-t border-white/[0.08]">
              {renderPrimaryButton(settingsItem)}
            </div>
          )}
        </nav>

        {/* Bottom Store Profile */}
        <div className="mt-auto pt-4 shrink-0 border-t border-white/[0.08]">
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.08] px-3 py-2.5 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#1E293B] border border-white/10 text-white text-[11px] font-bold grid place-items-center shrink-0">
              {initials}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="text-[12.5px] font-semibold text-white truncate">
                {storeTitle}
              </div>
              <div className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                Buku Besar Outlet
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
