"use client";

import { useActionState, useState } from "react";
import type { Item } from "@/lib/gyfte/data";
import { ClaimButton } from "./ClaimButton";
import { deleteItemAction, setReceivedAction, setStarredAction, updateItemAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { Sheet } from "@/components/ui/Sheet";
import { card, giftMeta, giftName, washPill } from "../look";

/**
 * One gift on its card: name (opens its link), the quiet line under it
 * (Most wanted, price chip, details, store), then Most wanted and More for
 * the list's editors, and the claim pill for shoppers. In the Received tray
 * (flat) it's a plain row instead of a card.
 */
export function ItemRow({
  item,
  store,
  canEdit,
  canClaim,
  history = false,
  readOnly = false,
  picture = false,
  flat = false,
  canMarkReceived = true,
  receivedFrom,
}: {
  item: Item;
  store: string;
  canEdit: boolean;
  canClaim: boolean;
  readOnly?: boolean;
  /** Editing a list in History (only after "Edit history"). */
  history?: boolean;
  /** "Show pictures from links" is on: a small picture from the gift's link, when the shop has one. */
  picture?: boolean;
  /** Inside the Received tray: a plain row, not a card. */
  flat?: boolean;
  /** "I received this" is offered from the list's day on; undo always. */
  canMarkReceived?: boolean;
  /** The list's day: when given, "I received this" follows the phone's own date, not the server's. */
  receivedFrom?: string;
}) {
  const [open, setOpen] = useState(false);
  // Mounted from the first More on, so closing the sheet keeps a half-typed edit.
  const [editing, setEditing] = useState(false);
  // "Saved ✓" once the server confirms a save (the sheet has closed by then).
  const [saved, setSaved] = useState("");
  const [starState, starAction, starPending] = useActionState(setStarredAction, {});
  const details = [item.size, item.color].filter(Boolean).join(" · ");
  const received = item.receivedAt !== null;
  const [pictureOk, setPictureOk] = useState(true);
  const showPicture = picture && pictureOk && item.links.length > 0;

  return (
    <div className={flat ? "flex flex-col gap-3 py-4" : card}>
      <div className="flex items-start gap-3">
        {showPicture && (
          // The shop's own picture, through our check-then-redirect route; hidden if there isn't one.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/gyfte/picture/${item.id}`}
            alt=""
            width={64}
            height={64}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setPictureOk(false)}
            // A missing picture can fail before the page is interactive, when onError isn't listening
            // yet. "complete with no width" can also mean a lazy picture that hasn't loaded (some
            // browsers), so load it once more off-screen and hide it only if that fails too.
            ref={(img) => {
              if (img && img.complete && img.naturalWidth === 0) {
                const probe = new Image();
                probe.onerror = () => setPictureOk(false);
                probe.src = img.src;
              }
            }}
            className="size-16 shrink-0 rounded-[var(--radius-control)] border border-line bg-field object-contain"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {item.links[0] ? (
            <a
              href={item.links[0]}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={`-my-2.5 self-start py-2.5 break-words text-button ${giftName} ${received ? "text-soft" : ""}`}
            >
              {received && <GotMark />}
              {item.name}
              <span className="sr-only"> (opens {store} in a new tab)</span>
            </a>
          ) : (
            <span className={`break-words ${giftName} ${received ? "text-soft" : ""}`}>
              {received && <GotMark />}
              {item.name}
            </span>
          )}
          {(item.price || details || store || (item.starred && !canEdit)) && (
            <span className={giftMeta}>
              {item.starred && !canEdit && <span className="font-semibold text-ink">★ Most wanted</span>}
              {item.price && (
                <span className="rounded-full border border-gyfte bg-field px-2 text-xs leading-5 font-semibold text-gyfte">{item.price}</span>
              )}
              {details && <span>{details}</span>}
              {store && <span>{store} ↗</span>}
            </span>
          )}
          {/* Who marked it, for the list's managers (older marks don't say). */}
          {received && item.receivedBy && (
            <span className="mt-1.5 text-sm text-soft">
              Marked received by {item.receivedBy}, {receivedDay(item.receivedAt!)}
            </span>
          )}
          {item.notes && <span className="mt-1.5 text-[15px] break-words whitespace-pre-line">{item.notes}</span>}
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <form action={starAction}>
            <input type="hidden" name="id" value={item.id} />
            {history && <input type="hidden" name="history" value="1" />}
            <input type="hidden" name="starred" value={String(!item.starred)} />
            <button type="submit" disabled={starPending} aria-pressed={item.starred} className={washPill}>
              <span aria-hidden className={item.starred ? "text-ink" : "text-soft"}>
                {item.starred ? "★" : "☆"}
              </span>
              Most wanted
            </button>
          </form>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setSaved("");
              setEditing(true);
              setOpen(true);
            }}
            className={washPill}
          >
            More
          </button>
        </div>
      )}
      {starState.error && <Alert>{starState.error}</Alert>}
      {item.claim !== undefined && !received && <ClaimButton itemId={item.id} itemName={item.name} claim={item.claim} canClaim={canClaim} readOnly={readOnly} />}

      {canEdit && editing && (
        <Sheet open={open} onClose={() => setOpen(false)} title="Edit gift">
          <EditItem
            item={item}
            received={received}
            canMarkReceived={canMarkReceived}
            receivedFrom={receivedFrom}
            history={history}
            onSaved={() => {
              setOpen(false);
              setSaved(item.name);
            }}
            onDone={() => setOpen(false)}
          />
        </Sheet>
      )}
      {canEdit && (
        <p role="status" className={saved ? "text-sm text-soft" : "sr-only"}>
          {saved && (
            <>
              Saved ✓<span className="sr-only"> {item.name}</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function EditItem({
  item,
  received,
  canMarkReceived,
  receivedFrom,
  history,
  onSaved,
  onDone,
}: {
  item: Item;
  received: boolean;
  canMarkReceived: boolean;
  receivedFrom?: string;
  history: boolean;
  /** After the server confirms a save: the sheet closes. */
  onSaved: () => void;
  /** After I received this or Undo received is confirmed. */
  onDone: () => void;
}) {
  const [saveState, saveAction, saving] = useActionState(async (prev: Parameters<typeof updateItemAction>[0], form: FormData) => {
    const next = await updateItemAction(prev, form);
    if (next.ok) onSaved();
    return next;
  }, {});
  const [gotState, gotAction, gotPending] = useActionState(async (prev: Parameters<typeof setReceivedAction>[0], form: FormData) => {
    const next = await setReceivedAction(prev, form);
    if (next.ok) onDone();
    return next;
  }, {});
  const [delState, delAction, deleting] = useActionState(deleteItemAction, {});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const links = [...item.links, ""].slice(0, 5);
  // Only mounted after a tap, so the phone's date is safe to read here.
  const today = localDay();
  const canMark = receivedFrom ? receivedFrom <= today : canMarkReceived;

  return (
    <div className="flex flex-col gap-4">
      <form action={saveAction} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={item.id} />
            {history && <input type="hidden" name="history" value="1" />}

        <Field label="Name" name="name" defaultValue={item.name} required maxLength={200} />
        {links.map((link, i) => (
          <Field
            key={i}
            label={i === 0 ? "Link" : `Link ${i + 1}`}
            name="links"
            defaultValue={link}
            inputMode="url"
            placeholder="https://"
          />
        ))}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`notes-${item.id}`} className="text-sm font-semibold">
            Notes
          </label>
          <textarea
            id={`notes-${item.id}`}
            name="notes"
            defaultValue={item.notes}
            maxLength={1000}
            rows={3}
            className="rounded-[var(--radius-control)] border border-line bg-field px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          />
        </div>
        {/* Closed unless one of them has a value, so a filled field is never hidden. Fields in a closed
            details still submit, so Save keeps them either way. */}
        <details open={Boolean(item.size || item.color || item.price)}>
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Size, color, price</summary>
          <div className="flex flex-col gap-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Size" name="size" defaultValue={item.size} maxLength={80} />
              <Field label="Color" name="color" defaultValue={item.color} maxLength={80} />
            </div>
            <Field label="Price" name="price" defaultValue={item.price} maxLength={40} placeholder="$40, under $30…" />
          </div>
        </details>
        {saveState.error && <Alert>{saveState.error}</Alert>}
        {/* Stays in reach at the bottom of the sheet while the form scrolls. */}
        <div className="sticky bottom-0 -mx-5 bg-page px-5 py-3">
          <Button type="submit" variant="pill" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        {/* Only from the list's day on: before it a gift can't have arrived (and it read as "OK"). */}
        {(received || canMark) && (
          <form action={gotAction} className="flex-1">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="today" value={today} />
            {history && <input type="hidden" name="history" value="1" />}
            <input type="hidden" name="received" value={String(!received)} />
            <Button type="submit" variant="quiet" disabled={gotPending}>
              {received ? "Undo received" : "I received this"}
            </Button>
          </form>
        )}
        {!confirmDelete ? (
          <div className="flex-1">
            <Button variant="quiet" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </div>
        ) : (
          <form action={delAction} className="flex w-full flex-col gap-3">
            <input type="hidden" name="id" value={item.id} />
            {history && <input type="hidden" name="history" value="1" />}

            <p className="text-sm">Delete {item.name}? This can&apos;t be undone.</p>
            <div className="flex gap-3">
              <Button type="submit" variant="danger" disabled={deleting}>
                {deleting ? "Deleting…" : "Yes, delete"}
              </Button>
              <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
      {gotState.error && <Alert>{gotState.error}</Alert>}
      {delState.error && <Alert>{delState.error}</Alert>}
    </div>
  );
}

/** "Dec 9" (Eastern time, the same on the server and in the browser). */
function receivedDay(at: Date | string): string {
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

/** The berry check on a received gift (in the Received tray). */
function GotMark() {
  return (
    <>
      <span aria-hidden className="mr-1.5 text-gyfte">✓</span>
      <span className="sr-only">Received: </span>
    </>
  );
}

/** Today on this phone, as YYYY-MM-DD. */
function localDay(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
