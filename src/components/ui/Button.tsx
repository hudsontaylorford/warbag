import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet" | "danger" | "pill";
};

const base =
  "inline-flex w-full items-center justify-center px-5 " +
  "sm:w-auto transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const control = "min-h-12 rounded-[var(--radius-control)] text-base font-semibold ";

const variants = {
  // The one main action on a screen.
  primary: control + "bg-ink text-page hover:bg-ink/90",
  // Everything else: outlined, so it never competes with the main action.
  quiet: control + "border border-ink/40 bg-transparent text-ink hover:border-ink hover:bg-wash",
  // Only to confirm something that can't be undone.
  danger: control + "bg-red-700 text-white hover:bg-red-800",
  // Gyfte's main action ("cards and pills"): an ink pill, 52px, heavier label.
  pill: "min-h-13 rounded-pill bg-ink text-[17px] font-extrabold text-page hover:bg-ink/90",
};

/**
 * The one button. Primary for the main action on a screen, quiet (outlined)
 * for the rest, danger only to confirm a delete; pill is the same main
 * action in Gyfte's look. Full width on phones,
 * sized to its label from tablet up. Navigation uses links, not buttons.
 */
export function Button({ variant = "primary", className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}
