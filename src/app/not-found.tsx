import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not found · warbag", robots: { index: false, follow: false } };

/** A page that doesn't exist, or isn't yours to see: the same words for both. */
export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-16">
      <h1 className="title">This page isn&apos;t here</h1>
      <p>It may have moved, or it isn&apos;t shared with you.</p>
      <p>
        <Link href="/home" className="min-h-11 content-center text-accent underline-offset-4 hover:underline">
          warbag home
        </Link>
      </p>
    </main>
  );
}
