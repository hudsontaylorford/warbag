import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveShortSignInLink } from "@/lib/short-links";
import { Monogram } from "@/components/ui/Monogram";

export const metadata: Metadata = { title: "Sign in · warbag", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** A short sign-in link from an email: goes straight on to sign in, or says it has expired. */
export default async function ShortLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const target = await resolveShortSignInLink((await params).id);
  if (target) redirect(target);
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6 px-4 py-16">
      <Monogram letter="W" size="md" label="warbag" />
      <h1 className="title">This link has expired. Send a new one.</h1>
      <p className="text-soft">
        Tap This is me on your family link again, or{" "}
        <Link href="/sign-in" className="text-accent underline underline-offset-4">
          sign in with a code
        </Link>
        .
      </p>
    </main>
  );
}
