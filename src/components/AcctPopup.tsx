import React, { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

function useIsDesktopPopup() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return isDesktop;
}

export interface AcctPopupProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
}

/**
 * Unified Accounting Detail Popup:
 * - Mobile (< 768px): Native bottom sheet with grabber handle & swipe-down dismiss.
 * - Desktop (>= 768px): Crisp centered accounting modal dialog.
 */
export const AcctPopup: React.FC<AcctPopupProps> = ({
  open,
  onClose,
  title,
  subtitle,
  eyebrow,
  footer,
  wide = false,
  size,
  children,
}) => {
  const isDesktop = useIsDesktopPopup();
  const isWide = wide || size === 'lg' || size === 'xl';

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="acct-popup-backdrop"
            className="acct-popup-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
          />
          <div className="acct-popup-shell" data-lenis-prevent>
            <motion.div
              key="acct-popup-card"
              role="dialog"
              aria-modal="true"
              data-lenis-prevent
              className={`acct-popup-card acct-root ${isWide ? 'is-wide' : ''}`}
              initial={
                isDesktop
                  ? { opacity: 0, scale: 0.97, y: 8 }
                  : { y: '100%' }
              }
              animate={
                isDesktop
                  ? { opacity: 1, scale: 1, y: 0 }
                  : { y: 0 }
              }
              exit={
                isDesktop
                  ? { opacity: 0, scale: 0.98, y: 6 }
                  : { y: '100%' }
              }
              transition={
                isDesktop
                  ? { duration: 0.18, ease: [0.16, 1, 0.3, 1] }
                  : { type: 'spring', damping: 32, stiffness: 360 }
              }
              drag={isDesktop ? false : 'y'}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (!isDesktop && (info.offset.y > 110 || info.velocity.y > 550)) {
                  onClose();
                }
              }}
            >
              {!isDesktop && <div className="acct-popup-grabber" aria-hidden="true" />}

              <header className="acct-popup-header">
                <div className="min-w-0 flex-1">
                  {eyebrow && (
                    <div className="text-[11px] font-semibold acct-muted mb-0.5 truncate">
                      {eyebrow}
                    </div>
                  )}
                  <h2 className="font-display font-bold text-[16px] sm:text-[17px] tracking-tight acct-ink leading-snug break-words">
                    {title}
                  </h2>
                  {subtitle && (
                    <div className="text-[12px] acct-muted mt-0.5 leading-snug">
                      {subtitle}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup detail"
                  className="w-10 h-10 -mr-1.5 -mt-1 rounded-lg flex items-center justify-center acct-muted hover:acct-ink hover:bg-[var(--acct-surface-hover)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div
                data-modal-scroll
                className="acct-popup-body space-y-4"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {children}
              </div>

              {footer && <footer className="acct-popup-footer">{footer}</footer>}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};

export const AcctPopupStatGrid: React.FC<{
  items: {
    label: string;
    value: ReactNode;
    sub?: ReactNode;
    hint?: ReactNode;
    tone?: 'default' | 'neg' | 'pos' | 'warn' | 'cobalt';
  }[];
  cols?: 2 | 3;
}> = ({ items, cols = 2 }) => {
  const toneCls = (t?: 'default' | 'neg' | 'pos' | 'warn' | 'cobalt') => {
    if (t === 'neg') return 'acct-neg';
    if (t === 'pos') return 'acct-pos';
    if (t === 'warn') return 'acct-warn';
    if (t === 'cobalt') return 'acct-cobalt';
    return 'acct-ink';
  };

  return (
    <div
      className={`grid ${
        cols === 3 ? 'grid-cols-3' : 'grid-cols-2'
      } gap-px rounded-lg overflow-hidden border acct-border bg-[var(--acct-border)]`}
    >
      {items.map((item, idx) => {
        const subText = item.sub ?? item.hint;
        return (
          <div
            key={idx}
            className="bg-[var(--acct-surface-subtle)] px-3 py-2.5 min-w-0"
          >
            <div className="text-[11px] font-medium acct-muted truncate">
              {item.label}
            </div>
            <div
              className={`acct-num text-[14px] sm:text-[15px] font-semibold mt-0.5 truncate ${toneCls(
                item.tone
              )}`}
            >
              {item.value}
            </div>
            {subText && (
              <div className="text-[11px] acct-muted mt-0.5 truncate">
                {subText}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const AcctPopupSection: React.FC<{
  title: string;
  right?: ReactNode;
  children: ReactNode;
}> = ({ title, right, children }) => (
  <section className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-[12px] font-semibold acct-sec">{title}</h3>
      {right && <div className="text-[11px] acct-muted shrink-0">{right}</div>}
    </div>
    <div className="acct-sheet overflow-hidden">{children}</div>
  </section>
);

export type AcctPopupKeyValueRow = {
  label: string;
  value: ReactNode;
  mono?: boolean;
  tone?: 'default' | 'neg' | 'pos' | 'warn' | 'cobalt';
  emphasize?: boolean;
};

export type AcctPopupKeyValueProps =
  | {
      rows: AcctPopupKeyValueRow[];
      label?: never;
      value?: never;
      mono?: never;
      tone?: never;
      emphasize?: never;
    }
  | ({
      rows?: never;
    } & AcctPopupKeyValueRow);

export const AcctPopupKeyValue: React.FC<AcctPopupKeyValueProps> = (props) => {
  const toneCls = (t?: 'default' | 'neg' | 'pos' | 'warn' | 'cobalt') => {
    if (t === 'neg') return 'acct-neg';
    if (t === 'pos') return 'acct-pos';
    if (t === 'warn') return 'acct-warn';
    if (t === 'cobalt') return 'acct-cobalt';
    return 'acct-ink';
  };

  if ('rows' in props && Array.isArray(props.rows)) {
    return (
      <dl className="acct-divide">
        {props.rows.map((r, i) => (
          <div
            key={i}
            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px] ${
              r.emphasize ? 'bg-[var(--acct-surface-subtle)] font-semibold' : ''
            }`}
          >
            <dt className="acct-sec min-w-0 truncate">{r.label}</dt>
            <dd
              className={`text-right shrink-0 ${
                r.mono ? 'acct-num' : ''
              } ${r.emphasize ? 'font-bold' : 'font-semibold'} ${toneCls(r.tone)}`}
            >
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <div
      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px] ${
        props.emphasize ? 'bg-[var(--acct-surface-subtle)] font-semibold' : ''
      }`}
    >
      <span className="acct-sec min-w-0 break-words">{props.label}</span>
      <span
        className={`text-right shrink-0 max-w-[60%] break-words ${
          props.mono ? 'acct-num' : ''
        } ${props.emphasize ? 'font-bold' : 'font-semibold'} ${toneCls(props.tone)}`}
      >
        {props.value}
      </span>
    </div>
  );
};
