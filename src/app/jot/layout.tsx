import { jotFontVars } from "./fonts";

/** Jot's pages: makes the note fonts available (they load only here). */
export default function JotLayout({ children }: { children: React.ReactNode }) {
  return <div className={jotFontVars}>{children}</div>;
}
