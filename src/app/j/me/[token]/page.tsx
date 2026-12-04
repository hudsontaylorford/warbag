import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Monogram } from "@/components/ui/Monogram";
import { previewMetadata } from "@/lib/preview";
import { openPersonalLink } from "@/lib/gyfte/personal-links";
import { returnPath } from "@/lib/gyfte/groups";
import { currentUser } from "@/lib/session";
import { OpenPersonalLink } from "../../OpenPersonalLink";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const token = (await params).token;
  const link = await openPersonalLink(token);
  if (!link) return { title: "Gift lists · Gyfte", robots: { index: false, follow: false } };
  return previewMetadata({
    title: `${link.groupName} · Gyfte`,
    headline: `${link.groupName}: gift lists`,
    description: `For ${link.name}. Tap to open your family's lists.`,
    image: `/j/me/${token}/og`,
  });
}

/**
 * Someone's personal link (Hudson texts it). One tap signs this phone in,
 * Gyfte for this family only: a tap, not on open, so link previews in
 * Messages don't sign anything in. Already them here: straight in.
 */
export default async function PersonalLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [link, user] = await Promise.all([openPersonalLink(token), currentUser({ allow: "gyfte" })]);
  if (link && user?.id === link.userId) redirect(await returnPath(link.groupId));
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <p className="flex items-center gap-2 text-sm text-soft">
        <Monogram letter="G" size="sm" tone="ember" />
        Gyfte{link ? ` · ${link.groupName}` : ""}
      </p>
      {link ? (
        <>
          <h1 className="title break-words">Hi, {link.name}</h1>
          <p>
            This is your own link to the family&apos;s gift lists. It&apos;s yours: don&apos;t pass it on.
            {user ? ` You're signed in as ${user.email} on this phone; opening it switches this phone to ${link.name}.` : ""}
          </p>
          <OpenPersonalLink token={token} />
        </>
      ) : (
        <>
          <h1 className="title">This link isn&apos;t working</h1>
          <p>It may have been replaced. Ask whoever sent it for a new one.</p>
        </>
      )}
    </main>
  );
}
