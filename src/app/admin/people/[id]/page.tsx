import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-page";
import { getPerson, listGroups, removalImpact } from "@/lib/people";
import { APPS } from "@/lib/apps";
import { personStatus } from "@/lib/people-status";
import { SendInvite } from "./SendInvite";
import { backFrom, safeFrom, withFrom } from "@/lib/back";
import { BackLink } from "@/components/shell/BackLink";
import { AppHeader } from "@/components/shell/AppHeader";
import { CheckboxListForm, ConfirmForm, Section, TextForm } from "@/components/ui/forms";
import {
  removePersonAction,
  renamePersonAction,
  setAdminAction,
  setAssistantAction,
  setPeopleManagerAction,
  setPersonAppsAction,
  setPersonGroupsAction,
} from "../../actions";

export const metadata: Metadata = { title: "Person · warbag" };

export default async function PersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  const { id } = await params;
  const raw = (await searchParams).from;
  const from = safeFrom(raw);
  const { user, actor } = await requireAdminPage(`/admin/people/${id}`);
  // Came from an app page (a trip, a Gyfte family): offer the way back there too.
  const back = await backFrom(actor, raw);
  const [person, groups] = await Promise.all([getPerson(actor, id), listGroups(actor)]);
  if (!person) notFound();
  const isMe = person.id === user.id;
  // A people manager can't change its own access or an admin's (checked on the server too).
  const locked = !actor.isAdmin && (isMe || person.isAdmin);
  const impact = isMe || !actor.isAdmin ? null : await removalImpact(actor, person.id);
  const who = person.name || person.email;
  const removeText = [
    `${who} will be signed out and lose access to everything shared with them. Their share links stop working.`,
    impact && impact.lists > 0
      ? `The ${impact.lists} Gyfte ${impact.lists === 1 ? "list" : "lists"} they manage will move to you.`
      : "",
    impact && impact.trips > 0
      ? `The ${impact.trips} Mosey ${impact.trips === 1 ? "trip" : "trips"} they organize will move to you, with everything on them.`
      : "",
    impact && impact.claims > 0
      ? `The ${impact.claims} ${impact.claims === 1 ? "gift" : "gifts"} they said they'd get will become unclaimed.`
      : "",
    impact ? ownStuff(impact) : "",
    "This can't be undone, but you can invite them again.",
  ]
    .filter(Boolean)
    .join(" ");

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
          <h1 className="title break-words">{person.name || person.email}</h1>
          <p className="text-soft break-words">
            {person.email}
            {person.isAdmin && " · Admin"}
            {person.peopleManager && " · People manager"}
            {person.isAssistant && " · Assistant"}
          </p>
          {!person.noInvites && <p className="text-soft">{personStatus(person)}</p>}
        </div>

        {!person.noInvites && (
          <Section title="Sign-in invite" hint="Emails them the invite again, with a Sign in button. At most 3 an hour.">
            <SendInvite id={person.id} />
          </Section>
        )}

        <Section title="Name">
          <TextForm action={renamePersonAction} id={person.id} label="Name" value={person.name} />
        </Section>

        {locked && (
          <p className="text-sm text-soft">{isMe ? "Your own apps and groups are set by an admin." : "Only admins can change an admin's apps and groups."}</p>
        )}
        {!locked && (
        <Section
          title="Apps"
          hint={person.isAdmin ? "Admins can use every app." : "Apps given to this person directly. Their groups can add more. This doesn't put them on a trip: add them from that trip's Manage."}
        >
          <CheckboxListForm
            action={setPersonAppsAction}
            id={person.id}
            legend="Apps"
            options={APPS.map((a) => ({ value: a.id, label: a.name, hint: a.description, disabled: person.isAdmin }))}
            selected={person.isAdmin ? APPS.map((a) => a.id) : person.apps}
          />
        </Section>
        )}

        {!locked && (
          <Section title="Groups" hint="They also get anything shared with these groups, like a trip shared with the whole group.">
            <CheckboxListForm
              action={setPersonGroupsAction}
              id={person.id}
              legend="Groups"
              options={groups.map((g) => ({ value: g.id, label: g.name }))}
              selected={person.groupIds}
              empty="No groups yet. Create one on the People page."
            />
          </Section>
        )}

        {actor.isAdmin && !isMe && !person.isAdmin && !person.noInvites && (
          <Section
            title="People manager"
            hint="Can invite people, rename them, manage groups and give app access. Can't change their own access or an admin's, remove people, delete groups or make admins. For a helper or an assistant."
          >
            <CheckboxListForm
              action={setPeopleManagerAction}
              id={person.id}
              legend="People manager"
              options={[{ value: "on", label: "People manager" }]}
              selected={person.peopleManager ? ["on"] : []}
            />
          </Section>
        )}

        {actor.isAdmin && !isMe && !person.isAdmin && !person.noInvites && (
          <Section
            title="Assistant account"
            hint="For an AI agent's account, like Instinct. An assistant account can never be made an admin."
          >
            <CheckboxListForm
              action={setAssistantAction}
              id={person.id}
              legend="Assistant account"
              options={[{ value: "on", label: "Assistant account" }]}
              selected={person.isAssistant ? ["on"] : []}
            />
          </Section>
        )}

        {actor.isAdmin && !isMe && (person.isAdmin || (!person.noInvites && !person.isAssistant)) && (
          <Section
            title="Admin"
            hint={
              person.isAdmin
                ? "Can do everything you can here. Admins can't open anyone's lists, notes or trips."
                : "For someone you'd trust with all of warbag. Never for an assistant or agent account."
            }
          >
            <ConfirmForm
              key={person.isAdmin ? "admin" : "member"}
              action={setAdminAction}
              id={person.id}
              label={person.isAdmin ? "Remove admin" : "Make admin"}
              hidden={{ value: person.isAdmin ? "off" : "on" }}
              consequence={
                person.isAdmin
                  ? `${who} goes back to what their apps and groups give them, starting on their next page load.`
                  : `${who} will be able to invite and remove people, delete groups, make or remove admins and use every app. They still can't open anyone's lists, notes or trips. You can undo this here.`
              }
            />
          </Section>
        )}

        {actor.isAdmin && !isMe && (
          <Section title="Remove from warbag">
            <ConfirmForm
              action={removePersonAction}
              id={person.id}
              label="Remove"
              consequence={removeText}
            />
          </Section>
        )}
      </main>
    </>
  );
}

/** The removal line for what is deleted with them: notes, songs, recordings, room setups. */
function ownStuff(impact: { notes: number; songs: number; recordings: number; setups: number }): string {
  const parts = [
    impact.notes > 0 ? `${impact.notes} Jot ${impact.notes === 1 ? "note" : "notes"}` : "",
    impact.songs > 0 ? `${impact.songs} Twang ${impact.songs === 1 ? "song" : "songs"}` : "",
    impact.recordings > 0 ? `${impact.recordings} ${impact.recordings === 1 ? "recording" : "recordings"}` : "",
    impact.setups > 0 ? `${impact.setups} Room Tuner ${impact.setups === 1 ? "setup" : "setups"}` : "",
  ].filter(Boolean);
  if (!parts.length) return "";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `Their ${list} will be deleted.`;
}
