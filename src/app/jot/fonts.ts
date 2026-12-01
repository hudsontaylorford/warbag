import { Caveat, Courier_Prime } from "next/font/google";
import type { Font } from "@/lib/jot/note";

// Jot's own note fonts, self-hosted by Next at build time and loaded only
// on Jot pages (src/app/jot/layout.tsx). The app's sans stays the default.
const handwriting = Caveat({ subsets: ["latin"], variable: "--font-jot-hand", display: "swap" });
const typewriter = Courier_Prime({ weight: ["400", "700"], style: ["normal", "italic"], subsets: ["latin"], variable: "--font-jot-type", display: "swap" });

export const jotFontVars = `${handwriting.variable} ${typewriter.variable}`;

/**
 * A note's text in its font. Handwriting runs small, so it's set larger;
 * very long notes step down a size so they stay readable on a card
 * (Hudson's old Stickies note asked for this).
 */
export function noteTextStyle(font: Font, length = 0): { className: string; style?: React.CSSProperties } {
  const long = length > 1200 ? 2 : length > 500 ? 1 : 0;
  if (font === "handwriting") {
    return { className: ["text-2xl leading-tight", "text-xl leading-tight", "text-lg leading-tight"][long], style: { fontFamily: "var(--font-jot-hand), cursive" } };
  }
  const size = ["text-base", "text-[0.9375rem]", "text-sm"][long];
  if (font === "typewriter") return { className: `${size} leading-snug`, style: { fontFamily: "var(--font-jot-type), ui-monospace, monospace" } };
  return { className: `${size} leading-snug` };
}
