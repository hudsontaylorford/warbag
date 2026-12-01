import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { AppHeader } from "@/components/shell/AppHeader";
import { SignOutButton } from "@/components/shell/SignOutButton";
import { Section } from "@/components/ui/forms";
import { NameForm } from "./NameForm";
import { backFrom } from "@/lib/back";
import { BackLink } from "@/components/shell/BackLink";
import { canOpenGyfte } from "@/lib/gyfte/data";
import { showsLinkPictures } from "@/lib/gyfte/pictures";
import { LinkPicturesForm } from "./LinkPicturesForm";
import { SaveByEmail } from "./SaveByEmail";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ from?: string | string[]; saved?: string | string[] }> }) {
  const user = await requireUser("/account");
  const actor = { id: user.id, isAdmin: user.isAdmin === true, peopleManager: user.isPeopleManager === true };
  const gyfte = !user.isGuest && (await canOpenGyfte(actor)) ? { pictures: await showsLinkPictures(actor) } : null;
  const params = await searchParams;
  const back = await backFrom({ id: user.id, isAdmin: user.isAdmin === true, peopleManager: user.isPeopleManager === true }, params.from);
  const saved = !user.isGuest ? params.saved : undefined;
  return (
    <>
      <AppHeader email={user.email} app="Account" letter="A" appHref="/account" isAdmin={user.isAdmin === true} people={user.isPeopleManager === true} />
      <main className="mx-auto flex max-w-2xl flex-col gap-10 px-4 py-8">
        <div className="flex flex-col">
          <BackLink back={back} />
          <h1 className="title">Account</h1>
        </div>
        {saved && (
          <Alert tone="info">
            Saved. You sign in with {user.email} from now on.
            {saved === "both" && " You were already on one of those trips, so the name you joined with there is no longer linked to anyone."}
          </Alert>
        )}
        <NameForm name={user.name ?? ""} />
        {user.isGuest ? (
          <Section title="Save with your email" id="save">
            <p className="text-sm text-soft">You joined a trip by its link, so there&apos;s no email here yet. This device remembers you. Add your email to sign in on any device and keep your place on your trips.</p>
            <SaveByEmail />
          </Section>
        ) : (
          <Section title="Email">
            <p className="break-words">{user.email}</p>
            <p className="text-sm text-soft">You sign in with a code sent here.</p>
          </Section>
        )}
        {gyfte && (
          <Section title="Gyfte">
            <LinkPicturesForm on={gyfte.pictures} />
          </Section>
        )}
        <div className="max-w-xs">
          <SignOutButton />
        </div>
      </main>
    </>
  );
}
