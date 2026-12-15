import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from '../../hooks/download';
import { useApp } from '../../state/AppContext';
import type { Health } from '../../lib/types';
import type { MeterState } from '../../lib/derive';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/* --------------------------------- Button --------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-outline';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
}

export function Button({ variant = 'secondary', size = 'md', icon, iconRight, className = '', children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className)} {...rest}>
      {icon && <span className="btn-icon">{icon}</span>}
      {children != null && children !== '' && <span className="btn-label">{children}</span>}
      {iconRight && <span className="btn-icon">{iconRight}</span>}
    </button>
  );
}

/* --------------------------- Tooltip icon button -------------------------- */

interface TipButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tip: string;
  place?: 'top' | 'bottom' | 'left' | 'right' | 'bottom-end';
  children: ReactNode;
  active?: boolean;
}

export function TipButton({ tip, place = 'bottom', className = '', children, active = false, type = 'button', ...rest }: TipButtonProps) {
  return (
    <button
      type={type}
      className={cx('icon-btn has-tip', active && 'is-active', className)}
      data-tip={tip}
      data-place={place}
      aria-label={rest['aria-label'] ? undefined : tip}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ---------------------------------- Kbd ----------------------------------- */

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

/* -------------------------------- Badges ---------------------------------- */

type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral' | 'muted' | 'purple' | 'blue';

export function Badge({ tone = 'neutral', children, icon, className = '', title }: { tone?: BadgeTone; children: ReactNode; icon?: ReactNode; className?: string; title?: string }) {
  return (
    <span className={cx('badge', `badge-${tone}`, className)} title={title}>
      {icon && <span className="badge-icon">{icon}</span>}
      {children}
    </span>
  );
}

export function HealthPill({ health, label, className = '' }: { health: Health; label: string; className?: string }) {
  return (
    <span className={cx('health', `health-${health}`, className)}>
      <span className="health-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function meterTone(state: MeterState): 'ok' | 'warn' | 'danger' | 'muted' | 'zero' {
  switch (state) {
    case 'ok':
      return 'ok';
    case 'warning':
    case 'partial':
      return 'warn';
    case 'critical':
      return 'danger';
    case 'verified-zero':
      return 'zero';
    default:
      return 'muted';
  }
}

export function MeterStateDot({ state }: { state: MeterState }) {
  const tone = meterTone(state);
  return <span className={cx('state-dot', `tone-${tone}`)} aria-hidden="true" />;
}

/* ------------------------------- Meter bar -------------------------------- */

export function MeterBar({ percent, tone = 'accent', segments = 10, label }: { percent: number | null; tone?: 'accent' | 'warning' | 'danger' | 'muted'; segments?: number; label: string }) {
  if (percent == null) {
    return (
      <div className="meter meter-empty" role="img" aria-label={label}>
        {Array.from({ length: segments }, (_, i) => (
          <span key={i} className="meter-seg" />
        ))}
      </div>
    );
  }
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = (clamped / 100) * segments;
  return (
    <div className={`meter meter-${tone}`} role="img" aria-label={label}>
      {Array.from({ length: segments }, (_, i) => {
        const fill = Math.max(0, Math.min(1, filled - i));
        return (
          <span key={i} className="meter-seg">
            {fill > 0 && <span className="meter-fill" style={{ width: `${fill * 100}%` }} />}
          </span>
        );
      })}
    </div>
  );
}

/* ------------------------------- EmptyState ------------------------------- */

export function EmptyState({ icon, title, children, action, className = '' }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('empty-state', className)}>
      {icon && <div className="empty-icon">{icon}</div>}
      <div className="empty-title">{title}</div>
      {children && <div className="empty-body">{children}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

/* ------------------------------- Copy button ------------------------------ */

export function CopyButton({ text, label = 'Copy', tip, toastMessage, className = '', showLabel = false, size = 'md' }: { text: string; label?: string; tip?: string; toastMessage?: string; className?: string; showLabel?: boolean; size?: 'sm' | 'md' }) {
  const { pushToast } = useApp();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const onClick = async () => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      pushToast(toastMessage ?? 'Copied to clipboard', 'success');
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } else {
      pushToast('Clipboard is unavailable in this browser', 'error');
    }
  };
  if (showLabel) {
    return (
      <button type="button" className={cx('btn btn-secondary', size === 'sm' && 'btn-sm', className)} onClick={onClick} aria-label={label}>
        <span className="btn-icon">{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}</span>
        <span className="btn-label">{copied ? 'Copied' : label}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={cx('icon-btn has-tip', copied && 'is-active', className)}
      data-tip={tip ?? label}
      data-place="top"
      aria-label={label}
      onClick={onClick}
    >
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>
  );
}

/* -------------------------------- Segmented ------------------------------- */

interface SegmentedProps<T extends string> {
  options: { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function Segmented<T extends string>({ options, value, onChange, ariaLabel, className = '' }: SegmentedProps<T>) {
  return (
    <div className={cx('segmented', className)} role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={cx('segmented-item', value === opt.value && 'is-active')}
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon && <span className="segmented-icon">{opt.icon}</span>}
          {opt.label}
        </button>
      ))}
    </div>
  );
}
