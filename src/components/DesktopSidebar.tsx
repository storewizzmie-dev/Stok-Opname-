import React from 'react';
import { ClipboardCheck, Moon, Sun } from 'lucide-react';
import type { WaveNavItem } from './WaveBottomNavbar';

/** Urutan dan pengelompokan menu, dipakai sidebar desktop dan menu HP. */
export const NAV_GROUPS: { label: string | null; ids: string[] }[] = [
  { label: null, ids: ['beranda'] },
  { label: 'Stok', ids: ['harian', 'barang'] },
  { label: 'Belanja & bahan', ids: ['kedatangan', 'po', 'pemakaian'] },
  { label: 'Keuangan', ids: ['labarugi'] },
  { label: 'Lainnya', ids: ['pengaturan'] },
];

interface DesktopSidebarProps {
  items: WaveNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  branchName?: string;
  isDark: boolean;
  onToggleDark: () => void;
  lastDateLabel?: string;
  filledDays: number;
  totalDays: number;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  items,
  activeId,
  onSelect,
  branchName,
  isDark,
  onToggleDark,
  lastDateLabel,
  filledDays,
  totalDays,
}) => (
  <aside aria-label="Menu utama" className="stokku-sidebar hidden lg:flex lg:flex-col shrink-0">
    <button
      type="button"
      onClick={() => onSelect('beranda')}
      className="flex items-center gap-3 px-2 pb-6 text-left cursor-pointer shrink-0"
    >
      <span className="brand-mark">
        <ClipboardCheck className="w-[18px] h-[18px]" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[18px] font-bold leading-tight acct-ink">Stokku</span>
        <span className="block text-[12px] acct-muted truncate">
          {branchName?.trim() || 'Stok & keuangan outlet'}
        </span>
      </span>
    </button>

    <nav className="flex-1 min-h-0 overflow-y-auto space-y-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label ?? 'utama'}>
          {group.label && <div className="nav-group-label">{group.label}</div>}
          <div className="space-y-0.5">
            {group.ids.map((id) => {
              const item = items.find((i) => i.id === id);
              if (!item) return null;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={id === activeId ? 'page' : undefined}
                  onClick={() => onSelect(id)}
                  className="nav-link"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>

    <div className="pt-3 space-y-2 shrink-0">
      {lastDateLabel && (
        <div className="side-card">
          <div className="text-[12px] acct-muted">Stok terakhir dicek</div>
          <div className="text-[14px] font-bold acct-ink">{lastDateLabel}</div>
          <div className="mt-2.5 flex items-center gap-2.5">
            <span className="meter flex-1">
              <i style={{ width: `${(filledDays / Math.max(1, totalDays)) * 100}%` }} />
            </span>
            <span className="text-[12px] acct-sec tabular-nums">
              {filledDays}/{totalDays} hari
            </span>
          </div>
        </div>
      )}
      <button type="button" onClick={onToggleDark} className="nav-link">
        {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        <span>{isDark ? 'Pakai mode terang' : 'Pakai mode gelap'}</span>
      </button>
    </div>
  </aside>
);
