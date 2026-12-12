"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { runAction as runAnyAction } from "@/lib/run-action";
import type { Actor } from "@/lib/access";
import { InputError } from "@/lib/errors";
import type { FormState } from "@/components/ui/form-state";
import {
  addItem,
  addItems,
  copyForward,
  addFromEarlier,
  createList,
  deleteItem,
  deleteList,
  setReceived,
  setStarred,
  updateItem,
  updateList,
} from "@/lib/gyfte/data";
import { claimItem, dismissClaim, unclaimItem } from "@/lib/gyfte/claims";
import { createListLink, revokeListLink, setSharing, shareLikeLast } from "@/lib/gyfte/sharing";
import { applyImportDraft, createImportDraft, discardImportDraft } from "@/lib/gyfte/imports";
import { createGyfteGroup, createSampleFamily, deleteSampleFamily, setFamilyLink, startMyGroupList, ListElsewhere, emailMeSignIn } from "@/lib/gyfte/groups";
import { addKid, addKidParent, deleteKid, mergeKid, removeKidParent, startKidList } from "@/lib/gyfte/kids";
import { approveJoinRequest, declineJoinRequest } from "@/lib/gyfte/join";
import { connectPending, type ConnectTarget } from "@/lib/gyfte/connect";
import { moveList } from "@/lib/gyfte/move";
import { replacePersonalLink } from "@/lib/gyfte/personal-links";
import { addPlaceholderParent, claimPlaceholder, removePlaceholderParent } from "@/lib/gyfte/placeholders";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
/** Set only by forms shown in Edit history mode. */
const hist = (form: FormData) => ({ history: form.get("history") === "1" });


/** Gyfte's actions are the only ones a family-link sign-in may use (src/lib/session.ts). */
function runAction(work: (actor: Actor) => Promise<string | void>, refused?: string): Promise<FormState> {
  return runAnyAction(work, refused, { allow: "gyfte" });
}

export async function createListAction(_: FormState, form: FormData): Promise<FormState> {
  let id = "";
  const state = await runAction(async (actor) => {
    id = await createList(actor, {
      forMe: text(form, "for") !== "other",
      recipientName: text(form, "recipientName"),
      occasion: text(form, "occasion"),
      date: text(form, "date"),
    });
  });
  if (state.ok) redirect(`/gyfte/${id}`);
  return state;
}

export async function addItemAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await addItem(actor, text(form, "id"), text(form, "text"), hist(form));
    return "Added";
  });
}

export async function updateItemAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) =>
    updateItem(actor, text(form, "id"), {
      name: text(form, "name"),
      notes: text(form, "notes"),
      size: text(form, "size"),
      color: text(form, "color"),
      price: text(form, "price"),
      links: form.getAll("links").map(String),
    }, hist(form)),
  );
}

export async function setStarredAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) => setStarred(actor, text(form, "id"), text(form, "starred") === "true", hist(form)));
}

export async function setReceivedAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) => setReceived(actor, text(form, "id"), text(form, "received") === "true", hist(form), text(form, "today")));
}

export async function deleteItemAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await deleteItem(actor, text(form, "id"), hist(form));
    return "Deleted";
  });
}

/** "Add gifts from 2025" on a current list. */
export async function addFromEarlierAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const n = await addFromEarlier(actor, text(form, "id"), text(form, "from"), form.getAll("value").map(String));
    return n === 0 ? "Nothing added: those are already here" : n === 1 ? "Added 1 gift" : `Added ${n} gifts`;
  });
}

export async function updateListAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) =>
    updateList(actor, text(form, "id"), {
      recipientName: text(form, "recipientName"),
      date: text(form, "date"),
    }, hist(form)),
  );
}

export async function deleteListAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await runAction((actor) => deleteList(actor, text(form, "id"), hist(form)));
  if (state.ok) redirect("/gyfte");
  return state;
}

export async function claimAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await claimItem(actor, text(form, "id"));
    return "You're getting this";
  });
}

export async function unclaimAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await unclaimItem(actor, text(form, "id"));
    return "Claim undone";
  });
}

export async function dismissClaimAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) => dismissClaim(actor, text(form, "id")));
}

export async function setSharingAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) =>
    setSharing(actor, text(form, "id"), {
      groupIds: form.getAll("group").map(String),
      userIds: form.getAll("person").map(String),
      editorIds: form.getAll("editor").map(String),
    }),
  );
}

export async function shareLikeLastAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await shareLikeLast(actor, text(form, "id"));
    return "Shared";
  });
}

export async function createLinkAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await createListLink(actor, text(form, "id"));
    return "Link ready";
  });
}

export async function revokeLinkAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await revokeListLink(actor, text(form, "id"), text(form, "linkId"));
    return "Link turned off";
  });
}

export async function addItemsAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const skip = form.getAll("skip").map(Number).filter(Number.isInteger);
    const n = await addItems(actor, text(form, "id"), text(form, "text"), skip, hist(form));
    return n === 1 ? "Added 1 gift" : `Added ${n} gifts`;
  });
}

export async function uploadImportAction(_: FormState, form: FormData): Promise<FormState> {
  let id = "";
  const state = await runAction(async (actor) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new InputError("Choose a file first.");
    id = await createImportDraft(actor, file.name, await file.arrayBuffer());
  });
  if (state.ok) redirect(`/gyfte/import/${id}`);
  return state;
}

export async function applyImportAction(_: FormState, form: FormData): Promise<FormState> {
  let done = false;
  let groupId: string | null = null;
  const state = await runAction(async (actor) => {
    let plan: { groupId: string | null; tabs: Record<string, unknown> };
    try {
      plan = JSON.parse(text(form, "plan"));
    } catch {
      throw new InputError("Something went wrong reading your choices. Reload the page and try again.");
    }
    groupId = typeof plan.groupId === "string" && plan.groupId ? plan.groupId : null;
    const r = await applyImportDraft(actor, text(form, "id"), {
      keep: form.getAll("keep").map(String),
      // Shape and values are checked in validatePlan on the server.
      plan: { groupId, tabs: plan.tabs as never },
    });
    done = true;
    return `Imported ${r.lists} lists with ${r.gifts} gifts`;
  });
  if (done) redirect(groupId ? `/gyfte/groups/${groupId}?imported=1` : "/gyfte?imported=1");
  return state;
}

export async function discardImportAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await runAction((actor) => discardImportDraft(actor, text(form, "id")));
  if (state.ok) redirect("/gyfte/import");
  return state;
}

export async function copyForwardAction(_: FormState, form: FormData): Promise<FormState> {
  let target = "";
  const state = await runAction(async (actor) => {
    const r = await copyForward(actor, text(form, "id"), form.getAll("value").map(String));
    target = r.listId;
  });
  if (state.ok) redirect(`/gyfte/${target}`);
  return state;
}

export async function createGroupAction(_: FormState, form: FormData): Promise<FormState> {
  let id = "";
  const state = await runAction(async (actor) => {
    id = await createGyfteGroup(actor, text(form, "name"));
  }, "Only admins can create groups for now.");
  if (state.ok) redirect(`/gyfte/groups/${id}`);
  return state;
}

export async function createSampleAction(): Promise<FormState> {
  let id = "";
  const state = await runAction(async (actor) => {
    id = await createSampleFamily(actor);
  }, "Only admins can make the sample family.");
  if (state.ok) redirect(`/gyfte/groups/${id}`);
  return state;
}

export async function deleteSampleAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await runAction((actor) => deleteSampleFamily(actor, text(form, "id")));
  if (state.ok) redirect("/gyfte");
  return state;
}

export async function startMyGroupListAction(_: FormState, form: FormData): Promise<FormState & { signIn?: boolean }> {
  let id = "";
  let elsewhere = false;
  const state = await runAction(async (actor) => {
    try {
      id = await startMyGroupList(actor, text(form, "id"), text(form, "year"));
    } catch (err) {
      elsewhere = err instanceof ListElsewhere;
      throw err;
    }
  });
  if (state.ok) redirect(`/gyfte/${id}`);
  // A family-link sign-in with a list outside the family: offer the email sign-in.
  return elsewhere ? { ...state, signIn: true } : state;
}

/** "Email me a sign-in link", from Start my list on a family-link sign-in. */
export async function emailMeSignInAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await emailMeSignIn(actor, text(form, "id"), await headers());
    return "Check your email: we sent you a sign-in link. Open it on this phone, then tap Start my list again.";
  });
}

export async function setFamilyLinkAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const on = text(form, "on") === "1";
    await setFamilyLink(actor, text(form, "id"), on);
    return on ? "New link ready. Old links stop working." : "Family link turned off";
  }, "Only admins can manage the family link.");
}

export async function addKidAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await addKid(actor, text(form, "groupId"), text(form, "name"), { underParent: text(form, "underParent") });
    return "Added";
  });
}

export async function addKidParentAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await addKidParent(actor, text(form, "kidId"), text(form, "userId"));
    return "Parent added";
  });
}

export async function removeKidParentAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const { keeper } = await removeKidParent(actor, text(form, "id"), text(form, "userId"));
    return keeper === actor.id ? "Parent removed. You keep their lists until a parent joins." : keeper ? "Parent removed. An admin keeps their lists until a parent joins." : "Parent removed";
  }, "Only the kid's parents or an admin can change their parents.");
}

export async function deleteKidAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const { deletedLists } = await deleteKid(actor, text(form, "id"));
    return deletedLists > 0 ? `Deleted, with ${deletedLists} ${deletedLists === 1 ? "list" : "lists"}` : "Deleted";
  }, "Only the kid's parents or an admin can delete them.");
}

export async function mergeKidAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const { lists } = await mergeKid(actor, text(form, "id"), text(form, "intoId"));
    return `Merged. ${lists} ${lists === 1 ? "list" : "lists"} moved.`;
  }, "Only admins can merge kids.");
}

export async function addPlaceholderParentAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await addPlaceholderParent(actor, text(form, "groupId"), text(form, "kidId"), text(form, "name"));
    return "Parent added";
  }, "Only the kid's parents or an admin can change their parents.");
}

export async function removePlaceholderParentAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await removePlaceholderParent(actor, text(form, "id"), text(form, "placeholderId"));
    return "Parent removed";
  }, "Only the kid's parents or an admin can change their parents.");
}

export async function claimPlaceholderAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const { name, kids } = await claimPlaceholder(actor, text(form, "id"), text(form, "userId"));
    return `Connected ${name}. They're now a parent of ${kids} ${kids === 1 ? "kid" : "kids"}.`;
  }, "Only an admin or the kids' parents can connect this.");
}

export async function startKidListAction(_: FormState, form: FormData): Promise<FormState> {
  let id = "";
  const state = await runAction(async (actor) => {
    id = await startKidList(actor, text(form, "groupId"), form.getAll("kidId").map(String), text(form, "year"));
  });
  if (state.ok) redirect(`/gyfte/${id}`);
  return state;
}

export async function approveJoinAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const { name, connected, emailFailed } = await approveJoinRequest(actor, text(form, "id"));
    const as = connected && connected.toLowerCase() !== name.toLowerCase() ? ` as ${connected}` : "";
    return emailFailed
      ? `${name} is in${as}, but the sign-in email didn't go out. They can tap This is me on the family link.`
      : `${name} is in${as}. We emailed them their link.`;
  });
}

export async function declineJoinAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) => declineJoinRequest(actor, text(form, "id")).then(() => "Declined"));
}

/** Admins: connect a pending person (a parent without an account and/or name-only lists) in one step. */
export async function connectPendingAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const name = text(form, "name");
    const who = text(form, "who");
    const target: ConnectTarget = who === "email"
      ? { kind: "email", email: text(form, "email"), sendEmail: form.get("sendEmail") === "on", someoneElse: form.get("someoneElse") === "on" }
      : who.startsWith("kid:")
        ? { kind: "kid", kidId: who.slice(4) }
        : { kind: "user", userId: who.replace(/^user:/, "") };
    const r = await connectPending(actor, text(form, "id"), name, target);
    const parts = [
      r.kids > 0 ? `parent of ${r.kids} ${r.kids === 1 ? "kid" : "kids"}` : "",
      r.lists > 0 ? `${r.lists} ${r.lists === 1 ? "list" : "lists"}` : "",
    ].filter(Boolean);
    const note = target.kind === "email" && target.sendEmail
      ? r.emailFailed ? " The invite email didn't send; send it again from People." : ""
      : target.kind === "kid" ? "" : " Nothing was emailed.";
    return `Connected ${name} to ${r.who}${parts.length ? ` (${parts.join(", ")})` : ""}.${note}`;
  }, "Only admins in this family can connect people.");
}

export async function moveListAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const { name } = await moveList(actor, text(form, "id"), text(form, "to"), text(form, "name"));
    return `Moved. This list is now for ${name}.`;
  }, "Only admins in this family can move lists.");
}

/** Admin: replace someone's personal link (the old one stops; their family-link phones are signed out). */
export async function replacePersonalLinkAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await replacePersonalLink(actor, text(form, "id"), text(form, "userId"));
    return "New link made. Text it to them.";
  });
}
