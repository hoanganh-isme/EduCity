import { useEffect, useRef, type KeyboardEvent } from 'react';

export function useDialogFocus<T extends HTMLElement = HTMLElement>(open: boolean, onEscape: () => void) {
  const panel = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  function onKeyDown(event: KeyboardEvent<T>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
    }
    if (event.key !== 'Tab') return;
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>(
      'button:not(:disabled),select:not(:disabled),input:not(:disabled),summary,a[href],[tabindex="0"]',
    )].filter((element) => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget) && last) {
      event.preventDefault();
      last.focus();
    }
    if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault();
      first.focus();
    }
  }
  return { ref: panel, tabIndex: -1, onKeyDown };
}
