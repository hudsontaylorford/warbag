import Link from "next/link";
import { Suspense } from "react";
import { HeaderLink } from "./HeaderLink";
import { Monogram } from "@/components/ui/Monogram";
import { seesHub } from "@/lib/hub";

/**
 * The top bar on every signed-in page: the W letter mark (back to the launcher),
 * the current app's name in the display serif, then People (admins) and
 * Account (which remember the page you came from; each is left out on its own pages, where its letter leads). `tone="dark"` is for the navy launcher.
 * The quiet "warbag" link shows only to people who see warbag itself (`seesHub`):
 * someone who just uses Mosey or Gyfte sees only that app.
 * `slim` is a shorter bar across the full width, for an app laid out in
 * panes (Twang's workspace).
 */
export async function AppHeader({
  email,
  app,
  isAdmin,
  people,
  tone = "light",
  letter,
  appHref,
  slim = false,
}: {
  email: string;
  app?: string;
  isAdmin?: boolean;
  /** Shows People for a people manager (admins always see it). */
  people?: boolean;
  tone?: "light" | "dark";
  /** An app's own mark (e.g. "M"): shown instead of the W, linking to the app; warbag becomes a quiet link. */
  letter?: string;
  appHref?: string;
  slim?: boolean;
}) {
  const dark = tone === "dark";
  // Focus rings in cream on the navy field, where the accent blue wouldn't show.
  const ring = `focus-visible:outline-2 focus-visible:outline-offset-2 ${dark ? "focus-visible:outline-cream" : "focus-visible:outline-accent"}`;
  const link = `min-h-11 content-center rounded-[var(--radius-control)] px-1 text-sm underline-offset-4 hover:underline ${ring} ${dark ? "text-cream" : "text-accent"}`;
  const own = Boolean(letter && appHref);
  const hub = await seesHub();
  return (
    <header className={dark ? "" : "border-b border-line"}>
      <div className={`mx-auto flex items-center justify-between gap-4 px-4 ${slim ? "" : "max-w-2xl"} ${dark ? "md:max-w-5xl" : ""}`}>
        <nav aria-label="Main" className={`flex items-center gap-3 ${slim ? "min-h-12" : "min-h-16"}`}>
          {own ? (
            <Link
              href={appHref!}
              className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Monogram letter={letter!} size="sm" tone="ember" />
              <span className="display text-2xl text-ink">{app}</span>
            </Link>
          ) : (
            <>
              <Link
                href="/home"
                aria-label="warbag home"
                className={`flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] ${ring}`}
              >
                <Monogram letter="W" size="sm" tone={dark ? "cream" : "ink"} />
              </Link>
              <span className={`display text-2xl ${dark ? "text-page" : "text-ink"}`}>{app ?? "warbag"}</span>
            </>
          )}
        </nav>
        <div className="flex items-center gap-4">
          {own && hub && (
            <Link href="/home" className={link}>
              warbag
            </Link>
          )}
          {(isAdmin || people) && appHref !== "/admin" && (
            <Suspense
              fallback={
                <Link href="/admin" className={link}>
                  People
                </Link>
              }
            >
              <HeaderLink href="/admin" className={link}>
                People
              </HeaderLink>
            </Suspense>
          )}
          {appHref !== "/account" && (
            <Suspense
              fallback={
                <Link href="/account" title={email} className={link}>
                  Account
                </Link>
              }
            >
              <HeaderLink href="/account" title={email} className={link}>
                Account
              </HeaderLink>
            </Suspense>
          )}
        </div>
      </div>
    </header>
  );
}
