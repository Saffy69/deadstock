import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
  elevated?: boolean;
};

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** One frosted sheet. Focus is trapped; Escape and the scrim close it. */
export function Sheet({
  label,
  onClose,
  children,
  className = '',
  dismissible = true,
  elevated = false,
}: Props) {
  const panel = useRef<HTMLDivElement | null>(null);
  const close = useRef(onClose);
  const startY = useRef(0);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const el = panel.current;
    el?.focus();

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && dismissible) {
        close.current();
        return;
      }
      if (event.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => item.offsetParent !== null
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dismissible]);

  return (
    <div className={`sheet-root is-open${elevated ? ' is-elevated' : ''}`}>
      <div
        className="sheet__scrim"
        role="presentation"
        onClick={dismissible ? onClose : undefined}
      />
      <div
        ref={panel}
        className={`sheet__panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        <div
          className="sheet__grabber"
          role={dismissible ? 'button' : 'presentation'}
          tabIndex={dismissible ? 0 : undefined}
          aria-label={dismissible ? 'Pull sheet down' : undefined}
          onClick={dismissible ? onClose : undefined}
          onKeyDown={(event) => {
            if (dismissible && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              onClose();
            }
          }}
          onPointerDown={(event) => {
            startY.current = event.clientY;
          }}
          onPointerUp={(event) => {
            if (dismissible && event.clientY - startY.current > 56) onClose();
          }}
        />
        {children}
      </div>
    </div>
  );
}
