/**
 * Gyfte's "cards and pills" look (look B, Hudson 2026-12-04; docs/DESIGN.md).
 * One place for the classes, so every Gyfte page draws a card or a pill the
 * same way. Gyfte only: the shared primitives and other apps keep their look.
 *
 * Wash on a card or on paper is barely different (1.1 to 1.2:1), so wash
 * pills carry a 1px line edge to read as shapes. Text on them is AA.
 */

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A gift, or a list's empty state: a rounded raised card on paper. */
export const card = "flex flex-col gap-4 rounded-card bg-field p-card shadow-card";

/** A read-only gift (family link, share link): the same card, lines close together. */
export const readCard = "flex flex-col gap-1.5 rounded-card bg-field p-card shadow-card";

/** Cards stacked with a small gap. */
export const cards = "flex flex-col gap-cards";

/** Family rows: one rounded card, rows divided by hairlines inside it. */
export const groupCard = "rounded-card bg-field px-card shadow-card";
export const groupRows = "divide-y divide-line";
/** A family row: tall enough for a name and a count. */
export const familyRow = "flex min-h-19 items-center justify-between gap-3 py-3";

/** The "Received" tray: a rounded wash card. */
export const tray = "rounded-card border border-line bg-wash px-card";
export const traySummary = "min-h-12 cursor-pointer content-center text-[17px] font-semibold";

/** A gift's name, and the quiet line under it (price chip, details, store). */
export const giftName = "text-xl leading-tight font-bold";
export const giftMeta = "mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-soft break-words";

/** Small secondary actions on a card (Star, More) and elsewhere: wash pill, 44px. */
export const washPill = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-pill border border-line bg-wash px-4 text-[15px] font-bold text-ink hover:bg-line disabled:opacity-50 ${focus}`;

/** A small main action inside a row (This is me): ink pill, 44px. */
export const inkPill = `inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill bg-ink px-4 text-[15px] font-bold text-page hover:bg-ink/90 disabled:opacity-50 ${focus}`;

/** Claim states, all 52px pills, full width. */
export const claimPill = `inline-flex min-h-13 w-full items-center justify-center rounded-pill bg-gyfte px-5 text-[17px] font-extrabold text-white hover:opacity-90 disabled:opacity-60 ${focus}`;
export const minePill = "inline-flex min-h-13 flex-1 items-center justify-center rounded-pill bg-gyfte-wash px-4 text-[17px] font-extrabold text-gyfte";
export const undoPill = `inline-flex min-h-13 shrink-0 items-center justify-center rounded-pill border border-line bg-wash px-[22px] text-base font-bold text-ink hover:bg-line disabled:opacity-50 ${focus}`;
export const takenPill = "inline-flex min-h-13 w-full items-center justify-center rounded-pill border border-line bg-wash px-4 text-base font-bold text-soft";

/** The occasion above a list's name ("Christmas 2026 · Dec 25"). */
export const occasionPill = "inline-flex min-h-8 items-center self-start rounded-pill bg-wash px-3.5 text-sm font-bold text-ink";

/** Year pills: the one you're on is ink, the others wash. */
export const yearPill = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill border border-line bg-wash px-4 text-[15px] font-bold text-ink hover:bg-line ${focus}`;
export const yearPillOn = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill bg-ink px-4 text-[15px] font-bold text-page";

/** A Gyfte page title: the serif, bigger than other apps' (56px, on phones too). */
export const gyfteTitle = "font-display text-gyfte-title font-normal tracking-[-0.01em] break-words";

/** A small uppercase section label ("CHRISTMAS"). */
export const sectionLabel = "mx-1 text-[13px] font-bold tracking-[0.06em] text-soft uppercase";
