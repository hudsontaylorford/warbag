import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Monogram } from "@/components/ui/Monogram";
import { previewMetadata } from "@/lib/preview";
import { alreadyInFor, openPersonalLink } from "@/lib/gyfte/personal-links";
import { returnPath } from "@/lib/gyfte/groups";
import { currentActor, currentUser } from "@/lib/session";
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
  const [link, user, me] = await Promise.all([openPersonalLink(token), currentUser({ allow: "gyfte" }), currentActor({ allow: "gyfte" })]);
  // Straight in only if this phone is already them for this family (a sign-in for another family isn't).
  if (link && alreadyInFor(me, link)) redirect(await returnPath(link.groupId));
  return (
    // Look B: the greeting fills the screen, the one button sits in thumb reach at the bottom.
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <p className="flex items-center gap-2 text-[15px] text-soft">
        <Monogram letter="G" size="sm" tone="ember" />
        Gyfte{link ? ` · ${link.groupName}` : ""}
      </p>
      {link ? (
        <>
          <div className="flex flex-1 flex-col justify-center gap-5 py-8">
            <h1 className="font-display text-[4.5rem] leading-[0.95] font-normal tracking-[-0.01em] break-words">
              Hi,{" "}
              <span className="block">{link.name}</span>
            </h1>
            <p className="text-[19px] leading-[1.45]">
              This is your own link to the family&apos;s gift lists. It&apos;s yours: don&apos;t pass it on.
              {user ? ` You're signed in as ${user.email} on this phone; opening it switches this phone to ${link.name}.` : ""}
            </p>
          </div>
          <OpenPersonalLink token={token} />
        </>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <h1 className="font-display text-big-title font-normal">This link isn&apos;t working</h1>
          <p className="text-[19px] leading-[1.45]">It may have been replaced or turned off. Ask whoever sent it for the new one.</p>
        </div>
      )}
    </main>
  );
}
