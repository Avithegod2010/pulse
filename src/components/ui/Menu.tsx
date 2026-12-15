import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, MoreHorizontal } from 'lucide-react';
import { useDismiss } from '../../hooks/useDismiss';
import { cx } from './Ui';

export interface MenuOption<T extends string = string> {
  value: T;
  label: string;
  sub?: string;
  icon?: ReactNode;
}

interface MenuSelectProps<T extends string> {
  value: T;
  options: MenuOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  leadingIcon?: ReactNode;
  dot?: ReactNode;
  align?: 'left' | 'right';
  compact?: boolean;
}

/** Accessible dropdown select built from a button + listbox popover. */
export function MenuSelect<T extends string>({ value, options, onChange, ariaLabel, className = '', leadingIcon, dot, align = 'left', compact = false }: MenuSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDismiss(ref, open, close);
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];

  useEffect(() => {
    if (open) setActive(selectedIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>('[data-idx="' + active + '"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (idx: number) => {
    const opt = options[idx];
    if (opt) onChange(opt.value);
    setOpen(false);
  };

  return (
    <div className={cx('menu-anchor', className)} ref={ref}>
      <button
        type="button"
        className={cx('menu-select-btn', compact && 'is-compact', open && 'is-open')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {leadingIcon && <span className="menu-leading">{leadingIcon}</span>}
        {dot}
        <span className="menu-value">{selected?.label ?? value}</span>
        <ChevronDown size={16} aria-hidden="true" className="menu-chev" />
      </button>
      {open && (
        <div
          className={cx('menu-popover', align === 'right' && 'is-right')}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          ref={(node) => {
            listRef.current = node;
            if (node) node.focus({ preventScroll: true });
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => Math.min(options.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === 'Home') {
              e.preventDefault();
              setActive(0);
            } else if (e.key === 'End') {
              e.preventDefault();
              setActive(options.length - 1);
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              choose(active);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
            }
          }}
        >
          {options.map((opt, i) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              data-idx={i}
              className={cx('menu-option', i === active && 'is-active')}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
            >
              {opt.icon && <span className="menu-option-icon">{opt.icon}</span>}
              <span className="menu-option-text">
                <span className="menu-option-label">{opt.label}</span>
                {opt.sub && <span className="menu-option-sub">{opt.sub}</span>}
              </span>
              {opt.value === value && <Check size={15} aria-hidden="true" className="menu-check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ActionItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
}

interface ActionMenuProps {
  items: ActionItem[];
  ariaLabel: string;
  tip?: string;
  align?: 'left' | 'right';
  className?: string;
  buttonClassName?: string;
}

/** Compact "⋯" actions menu. */
export function ActionMenu({ items, ariaLabel, tip, align = 'right', className = '', buttonClassName = '' }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div className={cx('menu-anchor action-menu', className)} ref={ref}>
      <button
        type="button"
        className={cx('icon-btn has-tip', open && 'is-active', buttonClassName)}
        data-tip={tip ?? ariaLabel}
        data-place="top"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
          setActive(0);
        }}
      >
        <MoreHorizontal size={19} aria-hidden="true" />
      </button>
      {open && (
        <div
          className={cx('menu-popover action-popover', align === 'right' && 'is-right')}
          role="menu"
          aria-label={ariaLabel}
          tabIndex={-1}
          ref={(node) => node?.focus({ preventScroll: true })}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => Math.min(items.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              const it = items[active];
              if (it) {
                setOpen(false);
                it.onSelect();
              }
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
            }
          }}
        >
          {items.map((it, i) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={cx('menu-option', i === active && 'is-active', it.danger && 'is-danger')}
              onMouseEnter={() => setActive(i)}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.onSelect();
              }}
            >
              {it.icon && <span className="menu-option-icon">{it.icon}</span>}
              <span className="menu-option-text">
                <span className="menu-option-label">{it.label}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
