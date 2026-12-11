import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-page";
import { getGroup, listPeople } from "@/lib/people";
import { APPS } from "@/lib/apps";
import { backFrom, safeFrom, withFrom } from "@/lib/back";
import { BackLink } from "@/components/shell/BackLink";
import { AppHeader } from "@/components/shell/AppHeader";
import { CheckboxListForm, ConfirmForm, Section, TextForm } from "@/components/ui/forms";
import { deleteGroupAction, renameGroupAction, setGroupAppsAction, setGroupMembersAction } from "../../actions";

export const metadata: Metadata = { title: "Group · warbag" };

export default async function GroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  const { id } = await params;
  const raw = (await searchParams).from;
  const from = safeFrom(raw);
  const { user, actor } = await requireAdminPage(`/admin/groups/${id}`);
  // Came from an app page (a trip, a Gyfte family): offer the way back there too.
  const back = await backFrom(actor, raw);
  const [group, people] = await Promise.all([getGroup(actor, id), listPeople(actor)]);
  if (!group) notFound();

  return (
    <>
      <AppHeader email={user.email} app="People" letter="P" appHref="/admin" isAdmin={actor.isAdmin} people />
      <main className="mx-auto flex max-w-2xl flex-col gap-10 px-4 py-8">
        <div>
          <span className="flex flex-wrap gap-x-5">
            <Link href={withFrom("/admin", from)} className="min-h-11 content-center text-accent underline-offset-4 hover:underline">
              ‹ People
            </Link>
            <BackLink back={back} />
          </span>
          <h1 className="title break-words">{group.name}</h1>
          <p className="text-soft">
            {group.memberIds.length} {group.memberIds.length === 1 ? "person" : "people"}
          </p>
        </div>

        <Section title="People">
          <CheckboxListForm
            action={setGroupMembersAction}
            id={group.id}
            legend="People in this group"
            options={people.map((p) => ({ value: p.id, label: p.name || p.email, hint: p.name ? p.email : undefined }))}
            selected={group.memberIds}
          />
        </Section>

        <Section title="Apps" hint="Everyone in the group can use these. To put the group on a trip, add it from that trip's Manage.">
          {!actor.isAdmin && group.memberIds.includes(actor.id) ? (
            <p className="text-sm text-soft">You&apos;re in this group, so only an admin can change its apps.</p>
          ) : (
          <CheckboxListForm
            action={setGroupAppsAction}
            id={group.id}
            legend="Apps"
            options={APPS.map((a) => ({ value: a.id, label: a.name, hint: a.description }))}
            selected={group.apps}
          />
          )}
        </Section>

        <Section title="Name">
          <TextForm action={renameGroupAction} id={group.id} label="Group name" value={group.name} required />
        </Section>

        {actor.isAdmin && group.gyfteFamilyId && (
          <Section title="Delete group">
            <p className="text-sm text-soft">
              This group is a Gyfte family&apos;s people. Deleting it would delete the family, so it can&apos;t be deleted here.
            </p>
          </Section>
        )}

        {actor.isAdmin && !group.gyfteFamilyId && (
        <Section title="Delete group">
          <ConfirmForm
            action={deleteGroupAction}
            id={group.id}
            label="Delete"
            consequence={`Everyone in ${group.name} loses the apps and items shared with the group. The people themselves stay on warbag.`}
          />
        </Section>
        )}
      </main>
    </>
  );
}
