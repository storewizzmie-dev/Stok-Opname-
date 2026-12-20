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
  const [laporanOpen, setLaporanOpen] = useState<boolean>(isLaporanChildActive);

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
  const otherItems = items.filter(
    (i) => i.id !== 'beranda' && !(LAPORAN_CHILD_IDS as readonly string[]).includes(i.id)
  );

  const renderPrimaryButton = (item: WaveNavItem) => {
    const isActive = item.id === activeId;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelect(item.id)}
        className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-[11px] text-[13.5px] transition-colors cursor-pointer text-left w-full ${
          isActive
            ? 'text-white font-bold'
            : 'text-[#D7D1CA] font-medium hover:text-white hover:bg-white/[0.06]'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId="stokku-sidebar-active-pill"
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="absolute inset-0 rounded-[11px] bg-gradient-to-r from-[#D92D20] to-[#C93622] shadow-[0_8px_20px_-4px_rgba(201,54,34,0.55)]"
          />
        )}
        <span className="relative z-10 flex items-center justify-center w-[18px] h-[18px] shrink-0 [&>svg]:w-[17px] [&>svg]:h-[17px] [&>svg]:stroke-[1.9]">
          {item.icon}
        </span>
        <span className="relative z-10 truncate">{item.label}</span>
      </button>
    );
  };

  return (
    <aside
      aria-label="Navigasi desktop"
      className="stokku-sidebar hidden lg:flex lg:flex-col shrink-0 select-none"
    >
      {/* Ambient subtle crimson glow in lower-left corner */}
      <div aria-hidden="true" className="stokku-sidebar-glow" />

      <div className="relative z-10 flex flex-col h-full min-h-0">
        {/* Brand header */}
        <button
          type="button"
          onClick={() => onSelect('beranda')}
          className="flex items-center gap-3 px-2.5 pb-6 pt-1 text-left cursor-pointer group shrink-0"
        >
          <span className="w-8 h-8 rounded-[9px] bg-[#C93622] text-white font-display font-extrabold text-[15px] grid place-items-center shadow-[0_6px_16px_rgba(201,54,34,0.45)] group-hover:scale-105 transition-transform">
            S
          </span>
          <span className="font-display font-extrabold text-[17px] tracking-tight text-[#F8F5EF]">
            Stokku
          </span>
        </button>

        {/* Primary navigation with collapsible Laporan group */}
        <nav className="flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto scrollbar-none pr-0.5">
          {berandaItem && renderPrimaryButton(berandaItem)}

          {/* Collapsible Group: Laporan (Harian, All Item, Laba) */}
          <div className="flex flex-col">
            <button
              type="button"
              aria-expanded={laporanOpen}
              onClick={() => setLaporanOpen((prev) => !prev)}
              className={`relative flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[11px] text-[13.5px] transition-colors cursor-pointer text-left w-full ${
                isLaporanChildActive && !laporanOpen
                  ? 'bg-white/[0.1] text-white font-bold'
                  : laporanOpen || isLaporanChildActive
                  ? 'bg-white/[0.06] text-white font-semibold'
                  : 'text-[#D7D1CA] font-medium hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="flex items-center justify-center w-[18px] h-[18px] shrink-0">
                  <FileBarChart2 className="w-[17px] h-[17px] stroke-[1.9]" />
                </span>
                <span className="truncate">Laporan</span>
              </span>
              <motion.span
                animate={{ rotate: laporanOpen ? 180 : 0 }}
                transition={{ duration: 0.38, ease: EXPAND_EASE }}
                className="flex items-center justify-center shrink-0 text-[#B8B1A8]"
              >
                <ChevronDown className="w-4 h-4" />
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {laporanOpen && (
                <motion.div
                  key="desktop-laporan-submenu"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.42, ease: EXPAND_EASE }}
                  className="overflow-hidden"
                >
                  <div className="mt-1 ml-4 pl-2.5 border-l border-white/12 flex flex-col gap-1 py-0.5">
                    {laporanChildren.map((child, idx) => {
                      const isActive = child.id === activeId;
                      return (
                        <motion.button
                          key={child.id}
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{
                            duration: 0.34,
                            delay: idx * 0.04,
                            ease: EXPAND_EASE,
                          }}
                          onClick={() => onSelect(child.id)}
                          className={`relative flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] transition-colors cursor-pointer text-left w-full ${
                            isActive
                              ? 'text-white font-bold'
                              : 'text-[#C8C1B8] font-medium hover:text-white hover:bg-white/[0.06]'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="stokku-sidebar-active-pill"
                              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                              className="absolute inset-0 rounded-[10px] bg-gradient-to-r from-[#D92D20] to-[#C93622] shadow-[0_6px_16px_-4px_rgba(201,54,34,0.55)]"
                            />
                          )}
                          <span className="relative z-10 flex items-center justify-center w-[16px] h-[16px] shrink-0 [&>svg]:w-[15px] [&>svg]:h-[15px] [&>svg]:stroke-[1.9]">
                            {child.icon}
                          </span>
                          <span className="relative z-10 truncate">{child.label}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {otherItems.map(renderPrimaryButton)}
        </nav>

        {/* Bottom Store Profile Card */}
        <div className="mt-auto pt-4 shrink-0">
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2.5 flex items-center gap-2.5 backdrop-blur-xs">
            <span className="w-8 h-8 rounded-full bg-[#39342E] border border-white/10 text-[#F8F5EF] text-[11px] font-extrabold grid place-items-center shrink-0">
              {initials}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="text-[12.5px] font-bold text-[#F8F5EF] truncate">
                {storeTitle}
              </div>
              <div className="text-[11px] text-[#ABA49B] truncate mt-0.5">
                Operasional Outlet
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
