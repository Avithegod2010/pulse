import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx, Button } from './Ui';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
  className?: string;
  variant?: 'center' | 'sheet' | 'palette';
}

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, labelledBy, children, className = '', variant = 'center' }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusTimer = window.setTimeout(() => {
      if (!panel) return;
      const target =
        variant === 'sheet'
          ? panel
          : panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel;
      target.focus({ preventScroll: true });
    }, 20);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (nodes.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const activeEl = document.activeElement;
        if (e.shiftKey && (activeEl === first || activeEl === panel)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && activeEl === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open, variant]);

  // Bottom sheets close by dragging/scrolling down: swipe down from the top
  // (or the grabber/header), or keep scrolling down past the end of the sheet.
  useEffect(() => {
    if (!open || variant !== 'sheet') return;
    const panel = panelRef.current;
    const backdrop = panel?.parentElement ?? null;
    if (!panel) return;

    let startY = 0;
    let startX = 0;
    let lastY = 0;
    let startTime = 0;
    let active = false;
    let fromGrabber = false;
    let horizontal = false;
    let closing = false;
    let closeTimer = 0;
    let wheelSum = 0;
    let wheelReset = 0;

    const setBackdrop = (opacity: string | null) => {
      if (backdrop) backdrop.style.opacity = opacity ?? '';
    };
    const clearDrag = (animate: boolean) => {
      panel.classList.remove('is-dragging');
      if (animate) {
        panel.style.transition = 'transform 240ms cubic-bezier(0.22, 0.9, 0.3, 1)';
        window.setTimeout(() => {
          if (!closing) {
            panel.style.transition = '';
            panel.style.transform = '';
          }
        }, 250);
      } else {
        panel.style.transition = 'none';
        panel.style.transform = '';
        window.setTimeout(() => {
          if (!closing) panel.style.transition = '';
        }, 30);
      }
      setBackdrop(null);
    };
    const finishClose = () => {
      if (closing) return;
      closing = true;
      panel.classList.remove('is-dragging');
      panel.style.transition = 'transform 180ms cubic-bezier(0.3, 0.8, 0.4, 1), opacity 160ms ease';
      panel.style.transform = 'translate3d(0, 105%, 0)';
      setBackdrop('0');
      closeTimer = window.setTimeout(() => closeRef.current(), 140);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (closing || e.touches.length !== 1) return;
      const t = e.touches[0];
      const target = e.target as Element | null;
      fromGrabber = Boolean(target?.closest?.('.sheet-grabber, .sheet-head'));
      if (panel.scrollTop > 0 && !fromGrabber) return;
      active = true;
      horizontal = false;
      startY = t.clientY;
      lastY = t.clientY;
      startX = t.clientX;
      startTime = performance.now();
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!active || closing) return;
      const t = e.touches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      if (!horizontal && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
        horizontal = true;
        active = false;
        clearDrag(true);
        return;
      }
      if (dy <= 0) {
        if (panel.style.transform) clearDrag(false);
        return;
      }
      if (panel.scrollTop > 0 && !fromGrabber) {
        active = false;
        clearDrag(true);
        return;
      }
      if (e.cancelable) e.preventDefault();
      lastY = t.clientY;
      const eased = dy > 180 ? 180 + (dy - 180) * 0.42 : dy;
      panel.classList.add('is-dragging');
      panel.style.transition = 'none';
      panel.style.transform = `translate3d(0, ${eased}px, 0)`;
      setBackdrop(String(Math.max(0.35, 1 - dy / 380)));
    };
    const onTouchEnd = () => {
      if (!active || closing) return;
      active = false;
      const dy = lastY - startY;
      const dt = Math.max(1, performance.now() - startTime);
      const velocity = dy / dt;
      if (dy > 90 || (dy > 26 && velocity > 0.5)) {
        finishClose();
      } else {
        clearDrag(true);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (closing) return;
      if (e.deltaY <= 0) {
        wheelSum = 0;
        return;
      }
      const atBottom = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1;
      if (panel.scrollHeight > panel.clientHeight + 2 && !atBottom) {
        wheelSum = 0;
        return;
      }
      wheelSum += e.deltaY;
      window.clearTimeout(wheelReset);
      wheelReset = window.setTimeout(() => {
        wheelSum = 0;
      }, 360);
      if (wheelSum > 130) {
        wheelSum = 0;
        window.clearTimeout(wheelReset);
        finishClose();
      }
    };

    panel.addEventListener('touchstart', onTouchStart, { passive: true });
    panel.addEventListener('touchmove', onTouchMove, { passive: false });
    panel.addEventListener('touchend', onTouchEnd);
    panel.addEventListener('touchcancel', onTouchEnd);
    panel.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.clearTimeout(closeTimer);
      window.clearTimeout(wheelReset);
      panel.removeEventListener('touchstart', onTouchStart);
      panel.removeEventListener('touchmove', onTouchMove);
      panel.removeEventListener('touchend', onTouchEnd);
      panel.removeEventListener('touchcancel', onTouchEnd);
      panel.removeEventListener('wheel', onWheel);
    };
  }, [open, variant]);

  if (!open) return null;

  return createPortal(
    <div
      className={cx('modal-backdrop', `modal-variant-${variant}`)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={cx('modal-panel', className)} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} ref={panelRef}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel = 'Cancel', tone = 'primary', onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onCancel} labelledBy="confirm-dialog-title" className="confirm-dialog">
      <h2 id="confirm-dialog-title" className="modal-title">
        {title}
      </h2>
      <div className="modal-body-text">{description}</div>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm();
          }}
          data-autofocus
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
