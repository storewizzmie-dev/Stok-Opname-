// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { motion, HTMLMotionProps } from 'motion/react';

gsap.registerPlugin(ScrollTrigger);

/**
 * 1. LENIS SMOOTH SCROLL + GSAP SCROLLTRIGGER SYNC PROVIDER
 * Mengintegrasikan Lenis smooth scroll dengan GSAP ticker & ScrollTrigger.
 */
interface NumberTokenSpec {
  start: number;
  end: number;
  raw: string;
  targetValue: number;
  decimals: number;
  useThousands: boolean;
}

interface TextNodeAnimState {
  targetText: string;
  currentFrameText: string;
  rafId: number;
  isAnimating: boolean;
  startedAt: number;
}

const MONTH_WORD_RE =
  /\b(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|Jan|Feb|Mar|Apr|Jun|Jul|Agu|Agt|Sep|Okt|Nov|Des)\b/i;

const SHORT_MONTH_EXACT_RE =
  /^(?:JAN|FEB|MAR|APR|MEI|JUN|JUL|AGU|AGT|SEP|OKT|NOV|DES)$/i;

const WEEKDAY_PREFIX_RE =
  /(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu|Sen|Sel|Rab|Kam|Jum|Sab|Min)[,.\s]*$/i;

const MONTH_SUFFIX_RE =
  /^\s*(?:[-–—/]|s\.?d\.?)?\s*(?:\d{1,2}\s+)?(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|Jan|Feb|Mar|Apr|Jun|Jul|Agu|Agt|Sep|Okt|Nov|Des)\b/i;

const EXCLUDED_COUNTUP_SELECTOR = [
  'script',
  'style',
  'noscript',
  'svg',
  'textarea',
  'input',
  'select',
  'option',
  'kbd',
  'h1',
  'h2',
  'h3',
  'h4',
  '.wz-kbd',
  '.s3-item-main > b',
  '.s3-item-main > small',
  '.v2-pitem b',
  '.v2-rank li > div > b',
  '.s3-tape',
  '.s3-tape-wrap',
  '.s3-tape-day',
  '.s3-period',
  '.s3-line-date',
  '.v2-cal',
  '.v2-cal-cell',
  '.v2-cal-cell > b',
  '.v2-bar-col > small',
  '.s3-flow small',
  '.s3-spark small',
  '.v2-rank-n',
  '.s3-formula',
  '.s3-formula-line',
  '.s3-formula-step',
  'code',
  '[data-matrix-day]',
  '[data-pnl-matrix-day]',
  '[role="grid"]',
  '[data-no-countup]',
].join(', ');

const NUMBER_TOKEN_RE = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+|\d+/g;

function parseAnimatableTokens(text: string): NumberTokenSpec[] {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 170) return [];
  if (!/\d/.test(trimmed)) return [];
  // Never animate percentages, formulas, or packaging conversion rules
  if (
    trimmed.includes('%') ||
    trimmed.includes('÷') ||
    trimmed.includes('=') ||
    /kemasan\s*:|rumus|dikonversi|setara\s*:|dibagi|berisi/i.test(trimmed)
  ) {
    return [];
  }
  // Skip ESB account codes, ISO dates, or clock times
  if (/Kode\s+Akun|ESB\s*:/i.test(trimmed)) return [];
  if (/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}\b/.test(trimmed)) return [];
  // Skip pure date strings that contain a month name without data keywords
  if (
    MONTH_WORD_RE.test(trimmed) &&
    !/\b(?:Rp|hari|baris|barang|diterima|item|sesi)\b/i.test(trimmed)
  ) {
    return [];
  }
  // Skip uppercase product names with embedded numbers (e.g. "CUP 16 OZ", "MIE LV 1", "PLASTIK 15X30")
  if (
    /^[A-Z][A-Z0-9\s./()\-]+$/.test(trimmed) &&
    !/^(?:RP\b|TOTAL\b|SELISIH\b|KURANG\b|LEBIH\b|PAS\b|NET\b|GROSS\b|COGS\b)/.test(trimmed) &&
    !/\b(?:JT|RB|KG|GRAM|GR|PCS|PACK|DUS|LITER|ML|JRG|BAL|IKAT|BTL|HARI|BARIS|BARANG|BAGIAN|ITEM|SESI)\b/.test(
      trimmed
    )
  ) {
    return [];
  }

  const tokens: NumberTokenSpec[] = [];
  NUMBER_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = NUMBER_TOKEN_RE.exec(text)) !== null) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;

    const before = text.slice(0, start);
    const after = text.slice(end);

    // Skip 4-digit years (e.g. 2024..2035) when un-dotted
    if (/^20[23]\d$/.test(raw)) continue;

    // Skip any token followed by %
    if (after.trimStart().startsWith('%')) continue;

    // Skip day numbers adjacent to weekday or month names (e.g. "Sen, 2 Nov" or "1-30 November")
    if (WEEKDAY_PREFIX_RE.test(before) || MONTH_SUFFIX_RE.test(after)) continue;

    // Skip numbered list prefixes at start of line like "1. Tanggal..."
    if (/^\s*$/.test(before) && /^\.\s+[A-Za-z]/.test(after)) continue;

    let targetValue = 0;
    let decimals = 0;
    let useThousands = false;

    if (raw.includes('.')) {
      useThousands = true;
      const [intPart, decPart] = raw.split(',');
      const cleanInt = intPart.replace(/\./g, '');
      if (decPart !== undefined) {
        decimals = decPart.length;
        targetValue = parseFloat(`${cleanInt}.${decPart}`);
      } else {
        targetValue = parseInt(cleanInt, 10);
      }
    } else if (raw.includes(',')) {
      const [intPart, decPart] = raw.split(',');
      decimals = decPart.length;
      targetValue = parseFloat(`${intPart}.${decPart}`);
    } else {
      targetValue = parseInt(raw, 10);
    }

    if (!Number.isFinite(targetValue)) continue;

    tokens.push({
      start,
      end,
      raw,
      targetValue,
      decimals,
      useThousands,
    });
  }

  // Only animate if at least one token has a non-zero target value
  if (!tokens.some((t) => t.targetValue > 0)) return [];
  return tokens;
}

function formatTokenAtProgress(token: NumberTokenSpec, easedProgress: number): string {
  if (easedProgress <= 0) {
    if (token.decimals > 0) {
      return `0,${'0'.repeat(token.decimals)}`;
    }
    return '0';
  }
  const current = token.targetValue * easedProgress;
  if (token.decimals > 0) {
    if (token.useThousands) {
      return current.toLocaleString('id-ID', {
        minimumFractionDigits: token.decimals,
        maximumFractionDigits: token.decimals,
      });
    }
    return current.toFixed(token.decimals).replace('.', ',');
  }
  const rounded = Math.round(current);
  if (token.useThousands) {
    return rounded.toLocaleString('id-ID', { maximumFractionDigits: 0 });
  }
  return String(rounded);
}

function buildFrameString(
  targetText: string,
  tokens: NumberTokenSpec[],
  easedProgress: number
): string {
  if (easedProgress >= 1) return targetText;
  let result = '';
  let cursor = 0;
  for (const token of tokens) {
    result += targetText.slice(cursor, token.start);
    result += formatTokenAtProgress(token, easedProgress);
    cursor = token.end;
  }
  result += targetText.slice(cursor);
  return result;
}

function shouldSkipTextNode(textNode: Text): boolean {
  const parent = textNode.parentElement;
  if (!parent) return true;
  if (parent.closest(EXCLUDED_COUNTUP_SELECTOR)) return true;

  // Skip day number inside compact date badge where previous sibling is a 3-letter month (e.g. DES / 03)
  const prevSiblingText = parent.previousElementSibling?.textContent?.trim() ?? '';
  if (SHORT_MONTH_EXACT_RE.test(prevSiblingText)) return true;

  return false;
}

export function LenisGsapProvider({
  activeKey,
  children,
}: {
  activeKey?: string;
  children: React.ReactNode;
}) {
  const lenisRef = useRef<Lenis | null>(null);
  const nodeStateMapRef = useRef<WeakMap<Text, TextNodeAnimState>>(new WeakMap());
  const activeRafSetRef = useRef<Set<number>>(new Set());

  const animateTextNode = React.useCallback((textNode: Text, forceRestart = false) => {
    if (shouldSkipTextNode(textNode)) return;

    const currentDomValue = textNode.nodeValue ?? '';
    const map = nodeStateMapRef.current;
    const existing = map.get(textNode);
    const nowPerf = performance.now();

    // Determine true targetText:
    // If the node is currently showing our intermediate animation frame, its true target is existing.targetText.
    // Otherwise, React rendered a fresh string into textNode.nodeValue.
    let targetText = currentDomValue;
    if (existing && currentDomValue === existing.currentFrameText) {
      targetText = existing.targetText;
    }

    // If this node ALREADY started animating to the exact same targetText within the last 220ms,
    // let it continue smoothly from 0 instead of interrupting it
    if (
      existing &&
      existing.isAnimating &&
      existing.targetText === targetText &&
      nowPerf - existing.startedAt < 220
    ) {
      return;
    }

    // If not forcing a restart and the target hasn't changed, skip
    if (!forceRestart && existing && existing.targetText === targetText) {
      return;
    }

    const tokens = parseAnimatableTokens(targetText);
    if (!tokens.length) {
      if (existing) {
        if (existing.rafId) {
          window.cancelAnimationFrame(existing.rafId);
          activeRafSetRef.current.delete(existing.rafId);
        }
        existing.targetText = targetText;
        existing.currentFrameText = targetText;
        existing.isAnimating = false;
      }
      return;
    }

    if (existing?.rafId) {
      window.cancelAnimationFrame(existing.rafId);
      activeRafSetRef.current.delete(existing.rafId);
    }

    // Anchor at explicit ZERO (0 / 0,00) first so the user visibly sees the count start from 0
    const initialFrame = buildFrameString(targetText, tokens, 0);
    const state: TextNodeAnimState = {
      targetText,
      currentFrameText: initialFrame,
      rafId: 0,
      isAnimating: true,
      startedAt: nowPerf,
    };
    map.set(textNode, state);
    textNode.nodeValue = initialFrame;

    // Hold at 0 for 150ms while card/menu entrance settles, then count up steadily over 1150ms
    const zeroHoldMs = 150;
    const countDurationMs = 1150;
    const startTime = nowPerf;

    const step = (now: number) => {
      activeRafSetRef.current.delete(state.rafId);

      if (!textNode.isConnected) {
        state.isAnimating = false;
        return;
      }

      // Check if React updated this textNode in-place while we were animating
      const liveValue = textNode.nodeValue ?? '';
      if (liveValue !== state.currentFrameText) {
        state.currentFrameText = '';
        state.isAnimating = false;
        animateTextNode(textNode, true);
        return;
      }

      const totalElapsed = Math.max(0, now - startTime);
      if (totalElapsed < zeroHoldMs) {
        // Keep displaying 0 during the initial entrance hold
        const nextId = window.requestAnimationFrame(step);
        state.rafId = nextId;
        activeRafSetRef.current.add(nextId);
        return;
      }

      const activeElapsed = totalElapsed - zeroHoldMs;
      const rawProgress = Math.min(1, activeElapsed / countDurationMs);
      // Gentle progressive curve (exponent 1.55) so 0 -> 10% -> 25% -> 50% -> 75% -> 100% is clearly visible from 0
      const eased = 1 - Math.pow(1 - rawProgress, 1.55);

      if (rawProgress < 1) {
        const nextFrame = buildFrameString(state.targetText, tokens, eased);
        state.currentFrameText = nextFrame;
        textNode.nodeValue = nextFrame;
        const nextId = window.requestAnimationFrame(step);
        state.rafId = nextId;
        activeRafSetRef.current.add(nextId);
      } else {
        state.currentFrameText = state.targetText;
        state.isAnimating = false;
        textNode.nodeValue = state.targetText;
      }
    };

    const firstId = window.requestAnimationFrame(step);
    state.rafId = firstId;
    activeRafSetRef.current.add(firstId);
  }, []);

  const sweepContainerNumbers = React.useCallback(
    (rootNode: Node, forceRestart = false) => {
      if (typeof window === 'undefined') return;
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      if (prefersReducedMotion) return;

      if (rootNode.nodeType === Node.TEXT_NODE) {
        animateTextNode(rootNode as Text, forceRestart);
        return;
      }

      const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];
      let current = walker.nextNode();
      while (current) {
        textNodes.push(current as Text);
        current = walker.nextNode();
      }
      for (const tn of textNodes) {
        animateTextNode(tn, forceRestart);
      }
    },
    [animateTextNode]
  );

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    const isInsideModalNode = (node: HTMLElement | null): boolean => {
      if (!node || typeof node.closest !== 'function') return false;
      return Boolean(
        node.closest(
          '[data-lenis-prevent], [role="dialog"], .s3-modal, .s3-sheet-root, .s3-sheet, .s3-sheet-body, .s3-detail-pane'
        )
      );
    };

    const lenis = new Lenis({
      duration: 1.1,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
      prevent: (node: HTMLElement) => isInsideModalNode(node),
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    // Ensure wheel scrolling inside .s3-detail-pane or an open modal scrolls ONLY that container and never the background page / left item list
    const handleGlobalWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;

      // 1. Right-hand detail pane in Harian & Cek Barang (Laptop mode)
      const detailPane = target?.closest?.('.s3-detail-pane') as HTMLElement | null;
      if (detailPane) {
        let el: HTMLElement | null = target;
        while (el && el !== detailPane && el !== document.body) {
          const style = window.getComputedStyle(el);
          const canScrollY =
            (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
            el.scrollHeight > el.clientHeight + 1;
          if (canScrollY) {
            const atTop = el.scrollTop <= 0 && e.deltaY < 0;
            const atBottom =
              el.scrollTop + el.clientHeight >= el.scrollHeight - 1 &&
              e.deltaY > 0;
            if (!atTop && !atBottom) {
              e.stopPropagation();
              return;
            }
          }
          el = el.parentElement;
        }

        const paneCanScroll = detailPane.scrollHeight > detailPane.clientHeight + 1;
        if (!paneCanScroll) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        const atPaneTop = detailPane.scrollTop <= 0 && e.deltaY < 0;
        const atPaneBottom =
          detailPane.scrollTop + detailPane.clientHeight >=
            detailPane.scrollHeight - 1 && e.deltaY > 0;
        if (atPaneTop || atPaneBottom) {
          e.preventDefault();
        }
        e.stopPropagation();
        return;
      }

      // 2. Open modal / sheet
      const modalRoot = target?.closest?.(
        '[role="dialog"], .s3-modal, .s3-sheet-root'
      ) as HTMLElement | null;

      const anyOpenModal =
        modalRoot ||
        (document.querySelector(
          '[role="dialog"], .s3-modal, .s3-sheet-root'
        ) as HTMLElement | null);

      if (!anyOpenModal) return;

      let el: HTMLElement | null = target;
      while (el && el !== anyOpenModal && el !== document.body) {
        const style = window.getComputedStyle(el);
        const canScrollY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          el.scrollHeight > el.clientHeight;
        if (canScrollY) {
          const atTop = el.scrollTop <= 0 && e.deltaY < 0;
          const atBottom =
            el.scrollTop + el.clientHeight >= el.scrollHeight - 1 &&
            e.deltaY > 0;
          if (atTop || atBottom) {
            e.preventDefault();
          }
          return;
        }
        el = el.parentElement;
      }

      const candidates = Array.from(
        anyOpenModal.querySelectorAll<HTMLElement>(
          '.s3-sheet-body, [data-modal-scroll], .overflow-y-auto'
        )
      );
      const scrollBox =
        candidates.find((c) => c.scrollHeight > c.clientHeight) ??
        candidates[0];

      e.preventDefault();
      if (scrollBox) {
        scrollBox.scrollTop += e.deltaY;
      }
    };

    window.addEventListener('wheel', handleGlobalWheel, { passive: false });

    // Observe newly mounted DOM nodes (modals, expanded accordions, sub-pages, list items)
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((added) => {
          if (
            added.nodeType === Node.ELEMENT_NODE ||
            added.nodeType === Node.TEXT_NODE
          ) {
            sweepContainerNumbers(added, true);
          }
        });
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    // Global click & select change listener:
    // - Clicking any main menu / nav button or filter tab forces all numbers on screen to count up from 0
    // - Clicking any product/accordion button sweeps for any updated or newly displayed numbers
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;

      const isFullCountUpTrigger = Boolean(
        target.closest(
          '.wz-island-item, .wz-side-item, .wz-dock-item, .wz-nav-item, .v2-seg button, .s3-seg button, .s3-chips button, .s3-tape-day, .s3-tape-all'
        )
      );
      const isInteractiveTrigger =
        isFullCountUpTrigger ||
        Boolean(
          target.closest(
            'button, [role="tab"], .s3-item, .v2-pitem, .v2-cal-cell, .v2-bar-col'
          )
        );

      if (!isInteractiveTrigger) return;

      window.setTimeout(() => {
        const appRoot =
          document.querySelector('.app-canvas-bg') ?? document.body;
        sweepContainerNumbers(appRoot, isFullCountUpTrigger);
      }, 24);
    };

    const handleGlobalChange = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== 'SELECT') return;
      window.setTimeout(() => {
        const appRoot =
          document.querySelector('.app-canvas-bg') ?? document.body;
        sweepContainerNumbers(appRoot, true);
      }, 24);
    };

    window.addEventListener('click', handleGlobalClick, true);
    window.addEventListener('change', handleGlobalChange, true);

    return () => {
      window.removeEventListener('wheel', handleGlobalWheel);
      window.removeEventListener('click', handleGlobalClick, true);
      window.removeEventListener('change', handleGlobalChange, true);
      observer.disconnect();
      activeRafSetRef.current.forEach((id) => window.cancelAnimationFrame(id));
      activeRafSetRef.current.clear();
      gsap.ticker.remove(tickerCallback);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [sweepContainerNumbers]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const appRoot = document.querySelector('.app-canvas-bg') ?? document.body;
      sweepContainerNumbers(appRoot, true);
    });
    const timer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [activeKey, sweepContainerNumbers]);

  return <>{children}</>;
}

/**
 * 2. GSAP + SCROLLTRIGGER PER-WORD HEADING REVEAL
 * Memecah teks judul menjadi per kata dan menganimasikannya saat di-scroll dengan GSAP + ScrollTrigger.
 */
export function GsapWordTitle({
  text,
  className = '',
  stagger = 0.045,
}: {
  text: string;
  className?: string;
  stagger?: number;
}) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const words = text.trim().split(/\s+/).filter(Boolean);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const wordNodes = el.querySelectorAll('.gsap-split-word');
      if (!wordNodes.length) return;

      gsap.fromTo(
        wordNodes,
        {
          yPercent: 95,
          opacity: 0,
          rotateX: -20,
        },
        {
          yPercent: 0,
          opacity: 1,
          rotateX: 0,
          duration: 0.62,
          stagger,
          ease: 'power3.out',
           overwrite: 'auto',
          scrollTrigger: {
            trigger: el,
            start: 'top 93%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    }, el);

    return () => {
      ctx.revert();
    };
  }, [text, stagger]);

  return (
    <span
      ref={containerRef}
      className={`inline-flex flex-wrap items-baseline gap-x-[0.28em] ${className}`}
    >
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden py-0.5 -my-0.5"
        >
          <span className="gsap-split-word inline-block will-change-transform">
            {word}
          </span>
        </span>
      ))}
    </span>
  );
}

/**
 * 3. MOTION CARD & SECTION (Animasi masuk card saat scroll & efek hover interaktif)
 */
interface MotionSectionProps extends HTMLMotionProps<'section'> {
  delay?: number;
  hoverLift?: boolean;
  children: React.ReactNode;
}

export function MotionSection({
  delay = 0,
  hoverLift = true,
  children,
  className = '',
  ...rest
}: MotionSectionProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 22, scale: 0.99 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        type: 'spring',
        stiffness: 240,
        damping: 24,
        delay,
      }}
      whileHover={
        hoverLift
          ? {
              y: -3,
              transition: { type: 'spring', stiffness: 360, damping: 22 },
            }
          : undefined
      }
      className={className}
      {...rest}
    >
      {children}
    </motion.section>
  );
}

interface MotionCardProps extends HTMLMotionProps<'div'> {
  delay?: number;
  hoverLift?: boolean;
  children: React.ReactNode;
}

export function MotionCard({
  delay = 0,
  hoverLift = true,
  children,
  className = '',
  ...rest
}: MotionCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{
        type: 'spring',
        stiffness: 260,
        damping: 23,
        delay,
      }}
      whileHover={
        hoverLift
          ? {
              y: -4,
              scale: 1.008,
              transition: { type: 'spring', stiffness: 380, damping: 20 },
            }
          : undefined
      }
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface MotionCardButtonProps extends HTMLMotionProps<'button'> {
  delay?: number;
  children: React.ReactNode;
}

export function MotionCardButton({
  delay = 0,
  children,
  className = '',
  ...rest
}: MotionCardButtonProps) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        type: 'spring',
        stiffness: 270,
        damping: 22,
        delay,
      }}
      whileHover={{
        y: -5,
        scale: 1.012,
        transition: { type: 'spring', stiffness: 400, damping: 18 },
      }}
      whileTap={{ scale: 0.985 }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/**
 * 4. AI TYPEWRITER TEXT (Efek AI Sedang Mengetik secara Halus & Format Rapi Tanpa Tanda Bintang *)
 */
function sanitizeDisplayLine(line: string): string {
  return line
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/\*+/g, '')
    .replace(/^#{1,6}\s+/, '')
    .trim();
}

function renderFormattedLineContent(content: string): React.ReactNode {
  // Highlight label before ":" or " — " if short (e.g. "Beranda: Ringkasan..." or "Kurang: -Rp 20.824.883")
  const colonIdx = content.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 42) {
    const label = content.slice(0, colonIdx).trim();
    const rest = content.slice(colonIdx + 1);
    return (
      <>
        <strong className="font-bold text-slate-950 dark:text-white">
          {label}:
        </strong>
        {rest}
      </>
    );
  }
  const dashMatch = content.match(/^([^—–-]{2,38})\s+([—–-])\s+(.*)$/);
  if (dashMatch) {
    return (
      <>
        <strong className="font-bold text-slate-950 dark:text-white">
          {dashMatch[1]}
        </strong>{' '}
        {dashMatch[2]} {dashMatch[3]}
      </>
    );
  }
  return content;
}

export function AiTypewriterText({
  text,
  animate = false,
  onProgress,
  onComplete,
}: {
  text: string;
  animate?: boolean;
  onProgress?: () => void;
  onComplete?: () => void;
}) {
  const cleanText = React.useMemo(
    () =>
      text
        .replace(/\r\n/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?[a-zA-Z][^>]*>/g, '')
        .replace(/\*+/g, '')
        .trim(),
    [text]
  );

  const [visibleChars, setVisibleChars] = React.useState<number>(() =>
    animate ? 0 : cleanText.length
  );
  const [isTyping, setIsTyping] = React.useState<boolean>(() =>
    Boolean(animate && cleanText.length > 0)
  );

  const onProgressRef = useRef(onProgress);
  const onCompleteRef = useRef(onComplete);
  onProgressRef.current = onProgress;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!animate || cleanText.length === 0) {
      setVisibleChars(cleanText.length);
      setIsTyping(false);
      return;
    }

    setVisibleChars(0);
    setIsTyping(true);

    // Dynamic typing speed: finishes short replies in ~1.2s and long replies in ~2.4s
    const charsPerTick = Math.max(2, Math.ceil(cleanText.length / 115));
    let current = 0;

    const intervalId = window.setInterval(() => {
      current += charsPerTick;
      // Snap cleanly to next space if within 4 characters for natural word-by-word feel
      if (current < cleanText.length) {
        const nextSpace = cleanText.indexOf(' ', current);
        if (nextSpace !== -1 && nextSpace - current <= 4) {
          current = nextSpace + 1;
        }
      }

      if (current >= cleanText.length) {
        setVisibleChars(cleanText.length);
        setIsTyping(false);
        window.clearInterval(intervalId);
        onProgressRef.current?.();
        onCompleteRef.current?.();
      } else {
        setVisibleChars(current);
        onProgressRef.current?.();
      }
    }, 18);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [cleanText, animate]);

  const displayedText = isTyping
    ? cleanText.slice(0, visibleChars)
    : cleanText;
  const lines = displayedText.split('\n');

  const finishImmediately = () => {
    if (!isTyping) return;
    setVisibleChars(cleanText.length);
    setIsTyping(false);
    onProgressRef.current?.();
    onCompleteRef.current?.();
  };

  return (
    <div
      onClick={isTyping ? finishImmediately : undefined}
      title={isTyping ? 'Klik untuk menampilkan seluruh teks langsung' : undefined}
      className={`space-y-1.5 ${isTyping ? 'cursor-pointer' : ''}`}
    >
      {lines.map((rawLine, idx) => {
        const line = sanitizeDisplayLine(rawLine);
        const isLastLine = idx === lines.length - 1;
        const cursorNode =
          isTyping && isLastLine ? (
            <span
              aria-hidden="true"
              className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-amber-400 animate-pulse rounded-xs"
            />
          ) : null;

        if (!line) {
          return <div key={idx} className="h-1" />;
        }

        // Numbered heading (e.g. "1. Apa yang aplikasi ini lakukan?")
        const numberedMatch = line.match(/^(\d+)\.\s+(.*)$/);
        if (numberedMatch) {
          const num = numberedMatch[1];
          const body = numberedMatch[2];
          return (
            <div
              key={idx}
              className="pt-1 font-bold text-slate-900 dark:text-white flex items-baseline gap-1.5"
            >
              <span className="text-amber-600 dark:text-amber-400 font-black tabular-nums shrink-0">
                {num}.
              </span>
              <span className="leading-relaxed">
                {renderFormattedLineContent(body)}
                {cursorNode}
              </span>
            </div>
          );
        }

        // Bullet item (e.g. "- Stok Opname: ..." or "• Barang Kurang...")
        const bulletMatch = line.match(/^([-•●▪‣])\s+(.*)$/);
        if (bulletMatch) {
          const body = bulletMatch[2];
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
              <span className="flex-1 leading-relaxed">
                {renderFormattedLineContent(body)}
                {cursorNode}
              </span>
            </div>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            {renderFormattedLineContent(line)}
            {cursorNode}
          </p>
        );
      })}
    </div>
  );
}

