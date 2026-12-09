/**
 * The "cards and pills" look (look B; docs/DESIGN.md): Gyfte (Hudson
 * 2026-12-04) and Twang (2026-12-09) only, not warbag-wide. One place for
 * the classes both apps share, so a card or a pill is drawn the same way in
 * each. Gyfte's own classes (claim states, gift names) stay in
 * src/app/gyfte/look.ts.
 *
 * Wash on a card or on paper is barely different (1.1 to 1.2:1), so wash
 * pills carry a 1px line edge to read as shapes. Text on them is AA.
 */

export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A rounded raised card on paper. */
export const card = "flex flex-col gap-4 rounded-card bg-field p-card shadow-card";

/** Cards stacked with a small gap. */
export const cards = "flex flex-col gap-cards";

/** Rows grouped in one rounded card, divided by hairlines inside it. */
export const groupCard = "rounded-card bg-field px-card shadow-card";
export const groupRows = "divide-y divide-line";

/** Secondary actions and links: wash pill with a line edge, 44px. */
export const washPill = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-pill border border-line bg-wash px-4 text-[15px] font-bold text-ink hover:bg-line disabled:opacity-50 ${focus}`;

/** A small main action inside a row: ink pill, 44px. */
export const inkPill = `inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill bg-ink px-4 text-[15px] font-bold text-page hover:bg-ink/90 disabled:opacity-50 ${focus}`;

/** The screen's main action as a link: the same 52px ink pill as Button's "pill" variant. */
export const mainPill = `inline-flex min-h-13 w-full items-center justify-center rounded-pill bg-ink px-6 text-[17px] font-extrabold text-page hover:bg-ink/90 sm:w-auto ${focus}`;

/** Choices like years or folders: the one you're on is ink, the others wash. */
export const choicePill = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill border border-line bg-wash px-4 text-[15px] font-bold text-ink hover:bg-line ${focus}`;
export const choicePillOn = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill bg-ink px-4 text-[15px] font-bold text-page";

/** A page title: the serif, bigger than other apps' (56px, on phones too). */
export const bigTitle = "font-display text-big-title font-normal tracking-[-0.01em] break-words";

/** A small uppercase section label ("CHRISTMAS"). */
export const sectionLabel = "mx-1 text-[13px] font-bold tracking-[0.06em] text-soft uppercase";

/** Confirming something that can't be undone, in this look: a red pill, 52px. */
export const dangerPill = `inline-flex min-h-13 items-center justify-center rounded-pill bg-red-700 px-5 text-[17px] font-extrabold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
