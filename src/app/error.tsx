"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";

/** Any page that failed on the server: say so plainly and offer one way to try again. */
export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-16">
      <h1 className="title">Something went wrong</h1>
      <p>This page didn&apos;t load. Try again, and if it keeps happening, come back in a minute.</p>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button onClick={() => reset()}>Try again</Button>
        <Link href="/home" className="min-h-11 content-center text-accent underline-offset-4 hover:underline">
          warbag home
        </Link>
      </p>
    </main>
  );
}
