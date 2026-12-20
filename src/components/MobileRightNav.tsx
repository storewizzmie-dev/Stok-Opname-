import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, FileBarChart2, Menu, Moon, Sun, X } from 'lucide-react';
import type { WaveNavItem } from './WaveBottomNavbar';
import { LAPORAN_CHILD_IDS } from './DesktopSidebar';

const SMOOTH_EASE = [0.22, 1, 0.36, 1] as const;

interface MobileRightNavProps {
  items: WaveNavItem[];
  activeId: string;
  pageTitle: string;
  onSelect: (id: string) => void;
  branchName?: string;
  isDark: boolean;
  onToggleDark: () => void;
}

export const MobileRightNav: React.FC<MobileRightNavProps> = ({
  items,
  activeId,
  pageTitle,
  onSelect,
  branchName,
  isDark,
  onToggleDark,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isLaporanChildActive = (LAPORAN_CHILD_IDS as readonly string[]).includes(activeId);
  const [laporanOpen, setLaporanOpen] = useState<boolean>(isLaporanChildActive);

  useEffect(() => {
    if (isLaporanChildActive) {
      setLaporanOpen(true);
    }
  }, [isLaporanChildActive]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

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

  const handleChooseItem = (id: string) => {
    onSelect(id);
    setDrawerOpen(false);
  };

  const renderNavItem = (item: WaveNavItem) => {
    const isActive = item.id === activeId;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => handleChooseItem(item.id)}
        className={`relative flex items-center gap-3 px-3.5 py-3 rounded-[11px] text-[14px] transition-colors cursor-pointer text-left w-full ${
          isActive
            ? 'bg-gradient-to-r from-[#D92D20] to-[#C93622] text-white font-bold shadow-[0_8px_20px_-4px_rgba(201,54,34,0.55)]'
            : 'text-[#D7D1CA] font-medium hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1]'
        }`}
      >
        <span className="flex items-center justify-center w-[19px] h-[19px] shrink-0 [&>svg]:w-[18px] [&>svg]:h-[18px] [&>svg]:stroke-[1.9]">
          {item.icon}
        </span>
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  return (
    <>
      {/* Sticky Compact Mobile Top Bar (< 1024px) with Top-Right 3-Line Menu Icon */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-3 border-b border-[#E5DFD5] dark:border-[#2A2521] bg-[#F5F3EE]/92 dark:bg-[#141210]/92 backdrop-blur-md">
        <button
          type="button"
          onClick={() => onSelect('beranda')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
        >
          <span className="w-8 h-8 rounded-[9px] bg-[#C93622] text-white font-display font-extrabold text-[14px] grid place-items-center shadow-[0_4px_12px_rgba(201,54,34,0.38)] shrink-0">
            S
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display font-extrabold text-[15.5px] tracking-tight text-[#211F1C] dark:text-[#F8F5EF] whitespace-nowrap">
              Stokku
            </span>
            <span className="text-[#B5AEA4] dark:text-[#5E5850]" aria-hidden="true">
              ·
            </span>
            <span className="text-[13px] font-semibold text-[#6D675F] dark:text-[#B5AFA6] truncate">
              {pageTitle}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Buka menu navigasi"
          aria-expanded={drawerOpen}
          className="w-11 h-11 -mr-1.5 rounded-[11px] flex items-center justify-center text-[#211F1C] dark:text-[#F8F5EF] hover:bg-[#E9E3D9]/75 dark:hover:bg-[#24201C] active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Menu className="w-[22px] h-[22px] stroke-[2.2]" />
        </button>
      </header>

      {/* Right-to-Left Slide-In Drawer Overlay (< 1024px) */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
          >
            {/* Backdrop */}
            <motion.button
              type="button"
              aria-label="Tutup menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.36, ease: SMOOTH_EASE }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px] cursor-pointer"
            />

            {/* Right Drawer Panel sliding smoothly right -> left */}
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.44, ease: SMOOTH_EASE }}
              style={{ willChange: 'transform' }}
              className="relative z-10 w-[282px] max-w-[84vw] h-full bg-[#211E1B] text-[#F8F5EF] border-l border-white/[0.08] shadow-2xl flex flex-col overflow-hidden select-none"
            >
              {/* Ambient crimson glow matching PC sidebar */}
              <div aria-hidden="true" className="stokku-sidebar-glow" />

              <div className="relative z-10 flex flex-col h-full min-h-0 px-4 py-4">
                {/* Drawer Header */}
                <div className="flex items-center justify-between gap-3 pb-5 border-b border-white/[0.08] shrink-0">
                  <button
                    type="button"
                    onClick={() => handleChooseItem('beranda')}
                    className="flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-[9px] bg-[#C93622] text-white font-display font-extrabold text-[15px] grid place-items-center shadow-[0_6px_16px_rgba(201,54,34,0.45)]">
                      S
                    </span>
                    <span className="font-display font-extrabold text-[17px] tracking-tight text-[#F8F5EF]">
                      Stokku
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Tutup menu navigasi"
                    className="w-10 h-10 rounded-[10px] flex items-center justify-center text-[#CFC8BF] hover:text-white hover:bg-white/[0.08] active:scale-95 transition-all cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Drawer Navigation List */}
                <nav className="flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto scrollbar-none py-4">
                  {berandaItem && renderNavItem(berandaItem)}

                  {/* Collapsible Group: Laporan (Harian, All Item, Laba) */}
                  <div className="flex flex-col">
                    <button
                      type="button"
                      aria-expanded={laporanOpen}
                      onClick={() => setLaporanOpen((prev) => !prev)}
                      className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-[11px] text-[14px] transition-colors cursor-pointer text-left w-full ${
                        isLaporanChildActive && !laporanOpen
                          ? 'bg-white/[0.1] text-white font-bold'
                          : laporanOpen || isLaporanChildActive
                          ? 'bg-white/[0.06] text-white font-semibold'
                          : 'text-[#D7D1CA] font-medium hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="flex items-center justify-center w-[19px] h-[19px] shrink-0">
                          <FileBarChart2 className="w-[18px] h-[18px] stroke-[1.9]" />
                        </span>
                        <span className="truncate">Laporan</span>
                      </span>
                      <motion.span
                        animate={{ rotate: laporanOpen ? 180 : 0 }}
                        transition={{ duration: 0.4, ease: SMOOTH_EASE }}
                        className="flex items-center justify-center shrink-0 text-[#B8B1A8]"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </motion.span>
                    </button>

                    <AnimatePresence initial={false}>
                      {laporanOpen && (
                        <motion.div
                          key="mobile-laporan-submenu"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.44, ease: SMOOTH_EASE }}
                          className="overflow-hidden"
                        >
                          <div className="mt-1 ml-4 pl-3 border-l border-white/12 flex flex-col gap-1 py-0.5">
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
                                    duration: 0.36,
                                    delay: idx * 0.045,
                                    ease: SMOOTH_EASE,
                                  }}
                                  onClick={() => handleChooseItem(child.id)}
                                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] text-[13.5px] transition-colors cursor-pointer text-left w-full ${
                                    isActive
                                      ? 'bg-gradient-to-r from-[#D92D20] to-[#C93622] text-white font-bold shadow-[0_6px_16px_-4px_rgba(201,54,34,0.55)]'
                                      : 'text-[#C8C1B8] font-medium hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1]'
                                  }`}
                                >
                                  <span className="flex items-center justify-center w-[17px] h-[17px] shrink-0 [&>svg]:w-[16px] [&>svg]:h-[16px] [&>svg]:stroke-[1.9]">
                                    {child.icon}
                                  </span>
                                  <span className="truncate">{child.label}</span>
                                </motion.button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {otherItems.map(renderNavItem)}
                </nav>

                {/* Bottom Controls: Dark Mode Switch + Store Profile */}
                <div className="mt-auto pt-3 border-t border-white/[0.08] space-y-2.5 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isDark}
                    onClick={onToggleDark}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12.5px] font-semibold text-[#EFEAE2] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      {isDark ? (
                        <Moon className="w-4 h-4 text-[#FCA5A5]" />
                      ) : (
                        <Sun className="w-4 h-4 text-[#FCD34D]" />
                      )}
                      <span>Mode Gelap</span>
                    </span>
                    <span
                      className={`w-9 h-5 rounded-full p-0.5 inline-flex items-center transition-colors ${
                        isDark ? 'bg-[#C93622] justify-end' : 'bg-white/20 justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>

                  <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2.5 flex items-center gap-2.5">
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
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
