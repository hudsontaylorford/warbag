"use client";

/**
 * When a note changed in another tab or on another device: load the newer
 * copy, or save this page's copy over it. Words as in Twang (LANGUAGE.md);
 * Jot keeps no versions, so saving this one replaces the newer copy.
 */
export function StaleChoice({ error, keepMine, loadNewer }: { error?: string; keepMine: () => void; loadNewer: () => void }) {
  const choice =
    "inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-ink/40 px-4 text-sm font-semibold hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  return (
    <div role="alert" className="flex flex-col items-start gap-2">
      <p className="rounded-[var(--radius-control)] bg-red-50 px-3 py-2 text-sm text-red-800">{error} What you see here is still on this page.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={loadNewer} className={choice}>
          Load the newer copy
        </button>
        <button type="button" onClick={keepMine} className={choice}>
          Save this one instead
        </button>
      </div>
      <p className="text-sm text-soft">Loading the newer copy drops the change on this page. Saving this one replaces the newer copy.</p>
    </div>
  );
}
