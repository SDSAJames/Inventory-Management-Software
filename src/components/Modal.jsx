import { useEffect, useLayoutEffect, useRef } from 'react';

const openDialogs = [];
const focusable = 'button, [href], input, select, textarea, summary, iframe, [tabindex], [contenteditable="true"]';

function dialogControls(dialog) {
  return [...dialog.querySelectorAll(focusable)].filter((element) => (
    element.closest('[role="dialog"]') === dialog && element.tabIndex >= 0 && !element.matches(':disabled')
    && !element.closest('[inert], [aria-hidden="true"]') && element.getClientRects().length > 0
    && window.getComputedStyle(element).visibility === 'visible'
  ));
}

export default function Modal({ open, onClose, children, size, className = '' }) {
  const startedOnBackdrop = useRef(false);
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const opener = document.activeElement;
    const heading = dialog.querySelector('h2, h3');
    if (heading?.textContent.trim()) dialog.setAttribute('aria-label', heading.textContent.trim());
    openDialogs.push(dialog);
    if (!dialog.contains(opener)) dialog.focus({ preventScroll: true });

    return () => {
      const wasTop = openDialogs.at(-1) === dialog;
      const index = openDialogs.indexOf(dialog);
      if (index >= 0) openDialogs.splice(index, 1);
      startedOnBackdrop.current = false;
      if (!wasTop) return;
      queueMicrotask(() => {
        const top = openDialogs.at(-1);
        if (top?.contains(document.activeElement)) return;
        if (opener?.isConnected && (!top || top.contains(opener))) opener.focus({ preventScroll: true });
        else top?.focus({ preventScroll: true });
      });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event) => {
      const dialog = dialogRef.current;
      if (event.defaultPrevented || !dialog || openDialogs.at(-1) !== dialog) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key === 'Tab') {
        const controls = dialogControls(dialog);
        const focus = document.activeElement;
        const next = event.shiftKey ? controls.at(-1) : controls[0];
        const boundary = event.shiftKey ? controls[0] : controls.at(-1);
        if (!controls.includes(focus) || focus === boundary) {
          event.preventDefault();
          (next || dialog).focus({ preventScroll: true });
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass = size ? `modal-${size}` : '';

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        startedOnBackdrop.current = e.button === 0 && e.target === e.currentTarget;
      }}
      onPointerUp={(e) => {
        if (e.target !== e.currentTarget) startedOnBackdrop.current = false;
      }}
      onPointerCancel={() => { startedOnBackdrop.current = false; }}
      onClick={(e) => {
        // A drag starting inside the dialog can generate a click on the backdrop.
        const dismiss = startedOnBackdrop.current && e.target === e.currentTarget;
        startedOnBackdrop.current = false;
        if (dismiss) onClose();
      }}
    >
      <section ref={dialogRef} className={`modal ${sizeClass} ${className}`.trim()} role="dialog" aria-modal="true" tabIndex={-1}>
        <button
          className="modal-close"
          type="button"
          onClick={onClose}
          aria-label="Close modal"
        >
          <span className="modal-close-mark" aria-hidden="true" />
        </button>
        {children}
      </section>
    </div>
  );
}
