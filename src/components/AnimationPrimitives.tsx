// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useEffect, useRef } from 'react';
import { motion, HTMLMotionProps } from 'motion/react';

/**
 * 1. FAST & LIGHTWEIGHT COUNT-UP + SCROLL ISOLATION PROVIDER
 * Dioptimalkan agar sangat ringan (60fps) di Mode HP maupun Mode Laptop dengan animasi halus & perlahan.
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
  tokens: NumberTokenSpec[];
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
  '.wz-bottom-nav-wrap',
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

function formatIdThousandsFast(intNum: number): string {
  const s = String(Math.max(0, Math.trunc(intNum)));
  if (s.length <= 3) return s;
  let out = '';
  let count = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    if (count > 0 && count % 3 === 0) out = '.' + out;
    out = s[i] + out;
    count++;
  }
  return out;
}

/**
 * Animasi hitung-naik dimatikan: selama berjalan ia menampilkan nilai rupiah dan
 * nama barang yang salah ("Paper Bowl 800 ml" sempat terbaca "773 ml").
 */
const COUNTUP_ENABLED: boolean = false;

function parseAnimatableTokens(text: string): NumberTokenSpec[] {
  if (!COUNTUP_ENABLED) return [];
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 140) return [];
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
  if (/Kode\s+Akun|ESB\s*:/i.test(trimmed)) return [];
  if (/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}\b/.test(trimmed)) return [];
  if (
    MONTH_WORD_RE.test(trimmed) &&
    !/\b(?:Rp|hari|baris|barang|diterima|item|sesi)\b/i.test(trimmed)
  ) {
    return [];
  }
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

    if (/^20[23]\d$/.test(raw)) continue;
    if (after.trimStart().startsWith('%')) continue;
    if (WEEKDAY_PREFIX_RE.test(before) || MONTH_SUFFIX_RE.test(after)) continue;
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
    const fixed = current.toFixed(token.decimals);
    const [iPart, dPart] = fixed.split('.');
    const formattedInt = token.useThousands
      ? formatIdThousandsFast(parseInt(iPart, 10))
      : iPart;
    return `${formattedInt},${dPart}`;
  }
  const rounded = Math.round(current);
  if (token.useThousands) {
    return formatIdThousandsFast(rounded);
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
  const nodeStateMapRef = useRef<WeakMap<Text, TextNodeAnimState>>(new WeakMap());
  const activeNodesRef = useRef<Set<Text>>(new Set());
  const masterRafRef = useRef<number>(0);

  const runMasterLoop = React.useCallback(() => {
    const activeNodes = activeNodesRef.current;
    if (activeNodes.size === 0) {
      masterRafRef.current = 0;
      return;
    }

    const now = performance.now();
    const zeroHoldMs = 65;
    const countDurationMs = 860;
    const map = nodeStateMapRef.current;

    activeNodes.forEach((textNode) => {
      if (!textNode.isConnected) {
        activeNodes.delete(textNode);
        return;
      }
      const state = map.get(textNode);
      if (!state || !state.isAnimating) {
        activeNodes.delete(textNode);
        return;
      }

      const liveValue = textNode.nodeValue ?? '';
      if (liveValue !== state.currentFrameText && liveValue !== state.targetText) {
        state.targetText = liveValue;
        const nextTokens = parseAnimatableTokens(liveValue);
        if (!nextTokens.length) {
          state.isAnimating = false;
          activeNodes.delete(textNode);
          return;
        }
        state.tokens = nextTokens;
        state.startedAt = now;
      }

      const totalElapsed = Math.max(0, now - state.startedAt);
      if (totalElapsed < zeroHoldMs) {
        return;
      }
      const elapsed = totalElapsed - zeroHoldMs;
      const rawProgress = Math.min(1, elapsed / countDurationMs);
      const eased = 1 - Math.pow(1 - rawProgress, 2.1);

      if (rawProgress < 1) {
        const nextFrame = buildFrameString(state.targetText, state.tokens, eased);
        if (nextFrame !== state.currentFrameText) {
          state.currentFrameText = nextFrame;
          textNode.nodeValue = nextFrame;
        }
      } else {
        state.currentFrameText = state.targetText;
        state.isAnimating = false;
        textNode.nodeValue = state.targetText;
        activeNodes.delete(textNode);
      }
    });

    if (activeNodes.size > 0) {
      masterRafRef.current = window.requestAnimationFrame(runMasterLoop);
    } else {
      masterRafRef.current = 0;
    }
  }, []);

  const animateTextNode = React.useCallback(
    (textNode: Text, forceRestart = false) => {
      if (activeNodesRef.current.size >= 55 && !activeNodesRef.current.has(textNode)) {
        return;
      }
      if (shouldSkipTextNode(textNode)) return;

      const parent = textNode.parentElement;
      if (parent) {
        const rect = parent.getBoundingClientRect();
        if (rect.bottom < -40 || rect.top > window.innerHeight + 100) {
          return;
        }
      }

      const currentDomValue = textNode.nodeValue ?? '';
      const map = nodeStateMapRef.current;
      const existing = map.get(textNode);
      const nowPerf = performance.now();

      let targetText = currentDomValue;
      if (existing && currentDomValue === existing.currentFrameText) {
        targetText = existing.targetText;
      }

      if (
        existing &&
        existing.isAnimating &&
        existing.targetText === targetText &&
        nowPerf - existing.startedAt < 200
      ) {
        return;
      }

      if (!forceRestart && existing && existing.targetText === targetText) {
        return;
      }

      const tokens = parseAnimatableTokens(targetText);
      if (!tokens.length) {
        if (existing) {
          existing.targetText = targetText;
          existing.currentFrameText = targetText;
          existing.isAnimating = false;
          activeNodesRef.current.delete(textNode);
        }
        return;
      }

      const initialFrame = buildFrameString(targetText, tokens, 0);
      const state: TextNodeAnimState = {
        targetText,
        currentFrameText: initialFrame,
        tokens,
        isAnimating: true,
        startedAt: nowPerf,
      };
      map.set(textNode, state);
      textNode.nodeValue = initialFrame;
      activeNodesRef.current.add(textNode);

      if (!masterRafRef.current) {
        masterRafRef.current = window.requestAnimationFrame(runMasterLoop);
      }
    },
    [runMasterLoop]
  );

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
      let current = walker.nextNode();
      let count = 0;
      while (current && count < 200) {
        animateTextNode(current as Text, forceRestart);
        current = walker.nextNode();
        count++;
      }
    },
    [animateTextNode]
  );

  useEffect(() => {
    const handleGlobalWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      const detailPane = target?.closest?.('.s3-detail-pane') as HTMLElement | null;
      if (!detailPane) return;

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
    };

    window.addEventListener('wheel', handleGlobalWheel, { passive: false });

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;

      const isFullCountUpTrigger = Boolean(
        target.closest(
          '.wz-bottom-nav-item, .wz-side-item, .wz-dock-item, .wz-nav-item, .v2-seg button, .s3-seg button, .s3-tape-day, .s3-tape-all'
        )
      );
      if (!isFullCountUpTrigger) return;

      window.requestAnimationFrame(() => {
        const appRoot =
          document.querySelector('.wz-main') ?? document.body;
        sweepContainerNumbers(appRoot, true);
      });
    };

    window.addEventListener('click', handleGlobalClick, true);

    return () => {
      window.removeEventListener('wheel', handleGlobalWheel);
      window.removeEventListener('click', handleGlobalClick, true);
      if (masterRafRef.current) {
        window.cancelAnimationFrame(masterRafRef.current);
        masterRafRef.current = 0;
      }
      activeNodesRef.current.clear();
    };
  }, [sweepContainerNumbers]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const appRoot = document.querySelector('.wz-main') ?? document.body;
      sweepContainerNumbers(appRoot, true);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activeKey, sweepContainerNumbers]);

  return <>{children}</>;
}

/**
 * 2. LIGHTWEIGHT HEADING TITLE
 */
export function GsapWordTitle({
  text,
  className = '',
}: {
  text: string;
  className?: string;
  stagger?: number;
}) {
  return <span className={className}>{text}</span>;
}

/**
 * 3. SMOOTH & GRADUAL GPU-ACCELERATED CARD & SECTION ENTRANCE
 * Menggunakan cubic-bezier halus pada saat mount tanpa IntersectionObserver berat saat scroll.
 */
const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface MotionSectionProps extends HTMLMotionProps<'section'> {
  delay?: number;
  hoverLift?: boolean;
  children: React.ReactNode;
}

export function MotionSection({
  delay = 0,
  children,
  className = '',
  ...rest
}: MotionSectionProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.48,
        delay: Math.min(delay, 0.28),
        ease: SMOOTH_EASE,
      }}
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
  children,
  className = '',
  ...rest
}: MotionCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.45,
        delay: Math.min(delay, 0.28),
        ease: SMOOTH_EASE,
      }}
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
      initial={{ opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.45,
        delay: Math.min(delay, 0.28),
        ease: SMOOTH_EASE,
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
 * 4. AI TYPEWRITER TEXT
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

    const charsPerTick = Math.max(4, Math.ceil(cleanText.length / 75));
    let current = 0;

    const intervalId = window.setInterval(() => {
      current += charsPerTick;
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
    }, 22);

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
