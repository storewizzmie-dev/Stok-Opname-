import React from 'react';
import { motion } from 'motion/react';
import type { WaveNavItem } from './WaveBottomNavbar';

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
  const storeTitle = branchName?.trim() || 'Wizzmie Store';
  const initials = storeTitle
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'WM';

  return (
    <aside
      aria-label="Navigasi desktop"
      className="stokku-sidebar hidden lg:flex lg:flex-col shrink-0 select-none"
    >
      {/* Ambient subtle crimson glow in lower-left corner matching reference */}
      <div aria-hidden="true" className="stokku-sidebar-glow" />

      <div className="relative z-10 flex flex-col h-full">
        {/* Brand header */}
        <button
          type="button"
          onClick={() => onSelect('beranda')}
          className="flex items-center gap-3 px-2.5 pb-7 pt-1 text-left cursor-pointer group"
        >
          <span className="w-8 h-8 rounded-[9px] bg-[#C93622] text-white font-display font-extrabold text-[15px] grid place-items-center shadow-[0_6px_16px_rgba(201,54,34,0.45)] group-hover:scale-105 transition-transform">
            S
          </span>
          <span className="font-display font-extrabold text-[17px] tracking-tight text-[#F8F5EF]">
            Stokku
          </span>
        </button>

        {/* Primary 8-item vertical navigation */}
        <nav className="flex flex-col gap-1.5 flex-1">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelect(item.id)}
                className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-[11px] text-[13.5px] transition-colors cursor-pointer text-left ${
                  isActive
                    ? 'text-white font-bold'
                    : 'text-[#D7D1CA] font-medium hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="stokku-sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-[11px] bg-gradient-to-r from-[#D92D20] to-[#C93622] shadow-[0_8px_20px_-4px_rgba(201,54,34,0.55)]"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center w-[18px] h-[18px] shrink-0 [&>svg]:w-[17px] [&>svg]:h-[17px] [&>svg]:stroke-[1.9]">
                  {item.icon}
                </span>
                <span className="relative z-10 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Store Profile Card */}
        <div className="mt-auto pt-4">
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
