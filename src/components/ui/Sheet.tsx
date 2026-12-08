"use client";

import { useEffect, useId, useRef } from "react";

/**
 * A focused task over the page: slides up from the bottom on a phone, a
 * centered panel from tablet up. Built on the native <dialog> (showModal),
 * so focus stays inside, the page behind can't be used, Esc closes it and
 * focus goes back to what opened it. Tapping the dimmed page closes it too.
 * The page behind doesn't scroll while it's open.
 * Children stay mounted while it's closed, so a half-typed edit survives.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) return;
    // Lock the page behind (iOS scrolls it otherwise); put it back on close.
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Esc, or anything else that closes the dialog itself.
      onClose={() => open && onClose()}
      // A tap on the dimmed page (the dialog element itself, outside the panel) closes it.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={
        "mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-full overflow-y-auto overscroll-contain rounded-t-card bg-page p-0 text-ink shadow-card " +
        "backdrop:bg-ink/40 motion-safe:open:animate-sheet-in " +
        "sm:m-auto sm:max-w-lg sm:rounded-card"
      }
    >
      <div className="flex flex-col gap-4 px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pt-5">
        <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="heading">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 px-1 text-button">
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
