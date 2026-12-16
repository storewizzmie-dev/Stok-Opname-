import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface WaveNavItem {
  id: string;
  label: string;
  mobileLabel: string;
  icon: React.ReactNode;
  activeIcon?: React.ReactNode;
}

interface WaveBottomNavbarProps {
  items: WaveNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

/**
 * Floating pill bottom navbar with a continuous glowing blue bottom rim
 * and a GPU-composited sliding trapezoid spotlight behind the active tab.
 */
export const WaveBottomNavbar: React.FC<WaveBottomNavbarProps> = ({
  items,
  activeId,
  onSelect,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradLightId = `wz-spot-light-${uid}`;
  const gradDarkId = `wz-spot-dark-${uid}`;
  const bulbGradLightId = `wz-bulb-light-${uid}`;
  const bulbGradDarkId = `wz-bulb-dark-${uid}`;
  const featherId = `wz-spot-feather-${uid}`;
  const bulbGlowId = `wz-bulb-glow-${uid}`;

  const prefersReducedMotion = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasAnimatedOnceRef = useRef(false);

  const [indicator, setIndicator] = useState<{
    centerX: number;
    spotWidth: number;
    ready: boolean;
  }>({
    centerX: 0,
    spotWidth: 116,
    ready: false,
  });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const activeBtn = itemRefs.current[activeId];
    if (!track || !activeBtn) return;

    const centerX = activeBtn.offsetLeft + activeBtn.offsetWidth / 2;
    // Keep spotlight width consistent per breakpoint so transitions animate pure translateX
    const avgSlotWidth =
      items.length > 0
        ? Math.max(activeBtn.offsetWidth, (track.offsetWidth - 28) / items.length)
        : activeBtn.offsetWidth;
    const spotWidth = Math.round(Math.min(Math.max(avgSlotWidth * 1.44, 96), 138));

    setIndicator((prev) => {
      if (
        prev.ready &&
        Math.abs(prev.centerX - centerX) < 0.5 &&
        Math.abs(prev.spotWidth - spotWidth) < 1
      ) {
        return prev;
      }
      return {
        centerX,
        spotWidth,
        ready: true,
      };
    });
  }, [activeId, items.length]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    if (indicator.ready && !hasAnimatedOnceRef.current) {
      const id = window.requestAnimationFrame(() => {
        hasAnimatedOnceRef.current = true;
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [indicator.ready]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const ro = new ResizeObserver(() => {
      measure();
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, [measure]);

  // Smoothly center the active item on narrow mobile screens
  useEffect(() => {
    const btn = itemRefs.current[activeId];
    const scroller = scrollRef.current;
    if (!btn || !scroller) return;
    if (scroller.scrollWidth > scroller.clientWidth + 4) {
      btn.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeId, prefersReducedMotion]);

  const spotlightX = indicator.centerX - indicator.spotWidth / 2;

  // Light cone emanating directly from beneath the horizontal tube lamp (140 x 86 viewBox)
  const trapezoidPath = 'M 5 86 L 42 9.5 L 98 9.5 L 135 86 Z';

  return (
    <div className="wz-bottom-nav-wrap">
      <nav aria-label="Menu utama" className="wz-bottom-nav-shell">
        {/* White / Dark floating capsule background with ambient blue glow */}
        <div aria-hidden="true" className="wz-bottom-nav-pill-bg" />

        {/* Scrollable items track with headroom so the tube lamp sits cleanly atop the pill */}
        <div ref={scrollRef} className="wz-bottom-nav-scroll">
          <div ref={trackRef} className="wz-bottom-nav-track">
            {/* GPU-accelerated sliding overhead tube lamp + trapezoid spotlight beam */}
            {indicator.ready && (
              <motion.div
                aria-hidden="true"
                className="wz-bottom-nav-spotlight"
                style={{ width: indicator.spotWidth }}
                initial={false}
                animate={{ x: spotlightX }}
                transition={
                  prefersReducedMotion || !hasAnimatedOnceRef.current
                    ? { duration: 0 }
                    : {
                        type: 'spring',
                        stiffness: 320,
                        damping: 32,
                        mass: 0.78,
                      }
                }
              >
                <svg
                  className="wz-bottom-nav-spotlight-svg"
                  viewBox="0 0 140 86"
                  preserveAspectRatio="none"
                  fill="none"
                >
                  <defs>
                    <linearGradient id={gradLightId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.58" />
                      <stop offset="22%" stopColor="#93C5FD" stopOpacity="0.46" />
                      <stop offset="68%" stopColor="#BFDBFE" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.22" />
                    </linearGradient>

                    <linearGradient id={bulbGradLightId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" />
                      <stop offset="50%" stopColor="#1D63FF" />
                      <stop offset="100%" stopColor="#60A5FA" />
                    </linearGradient>

                    <linearGradient id={gradDarkId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.54" />
                      <stop offset="26%" stopColor="#3B82F6" stopOpacity="0.32" />
                      <stop offset="72%" stopColor="#2563EB" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.14" />
                    </linearGradient>

                    <linearGradient id={bulbGradDarkId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#93C5FD" />
                      <stop offset="50%" stopColor="#3B82F6" />
                      <stop offset="100%" stopColor="#60A5FA" />
                    </linearGradient>

                    <filter id={featherId} x="-14%" y="-6%" width="128%" height="116%">
                      <feGaussianBlur stdDeviation="2.4" />
                    </filter>

                    <filter id={bulbGlowId} x="-25%" y="-80%" width="150%" height="280%">
                      <feGaussianBlur stdDeviation="2.8" />
                    </filter>
                  </defs>

                  {/* Light mode: overhead long tube bulb + downward spotlight beam */}
                  <g className="wz-spot-light">
                    {/* Soft feathered spotlight cone */}
                    <path
                      d={trapezoidPath}
                      fill={`url(#${gradLightId})`}
                      filter={`url(#${featherId})`}
                      opacity="0.78"
                    />
                    {/* Crisp inner light cone */}
                    <path
                      d={trapezoidPath}
                      fill={`url(#${gradLightId})`}
                      opacity="0.46"
                    />
                    {/* Ambient glow halo around the long bulb */}
                    <rect
                      x="38"
                      y="3.5"
                      width="64"
                      height="7.5"
                      rx="3.75"
                      fill="#2563EB"
                      opacity="0.55"
                      filter={`url(#${bulbGlowId})`}
                    />
                    {/* Long glowing tube bulb body */}
                    <rect
                      x="40"
                      y="4.2"
                      width="60"
                      height="5.8"
                      rx="2.9"
                      fill={`url(#${bulbGradLightId})`}
                    />
                    {/* Bright luminous filament core inside the bulb */}
                    <rect
                      x="44.5"
                      y="5.9"
                      width="51"
                      height="2.2"
                      rx="1.1"
                      fill="#EFF6FF"
                      opacity="0.94"
                    />
                  </g>

                  {/* Dark mode: overhead long tube bulb + downward spotlight beam */}
                  <g className="wz-spot-dark">
                    <path
                      d={trapezoidPath}
                      fill={`url(#${gradDarkId})`}
                      filter={`url(#${featherId})`}
                      opacity="0.82"
                    />
                    <path
                      d={trapezoidPath}
                      fill={`url(#${gradDarkId})`}
                      opacity="0.50"
                    />
                    <rect
                      x="38"
                      y="3.5"
                      width="64"
                      height="7.5"
                      rx="3.75"
                      fill="#60A5FA"
                      opacity="0.72"
                      filter={`url(#${bulbGlowId})`}
                    />
                    <rect
                      x="40"
                      y="4.2"
                      width="60"
                      height="5.8"
                      rx="2.9"
                      fill={`url(#${bulbGradDarkId})`}
                    />
                    <rect
                      x="44.5"
                      y="5.9"
                      width="51"
                      height="2.2"
                      rx="1.1"
                      fill="#FFFFFF"
                      opacity="0.96"
                    />
                  </g>
                </svg>
              </motion.div>
            )}

            {items.map((item) => {
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  type="button"
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelect(item.id)}
                  className={`wz-bottom-nav-item group ${
                    isActive ? 'is-active' : ''
                  }`}
                >
                  <span aria-hidden="true" className="wz-bottom-nav-hover-glow" />

                  <motion.span
                    className="wz-bottom-nav-icon"
                    animate={
                      isActive ? { y: -1.5, scale: 1.07 } : { y: 0, scale: 1 }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : {
                            type: 'spring',
                            stiffness: 340,
                            damping: 26,
                          }
                    }
                  >
                    {isActive && item.activeIcon ? item.activeIcon : item.icon}
                  </motion.span>

                  <span className="wz-bottom-nav-label">
                    <span className="md:hidden">{item.mobileLabel}</span>
                    <span className="hidden md:inline">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Continuous glowing blue bottom rim sitting crisply over the base of the spotlight */}
        <div aria-hidden="true" className="wz-bottom-nav-rim-overlay" />
      </nav>
    </div>
  );
};
