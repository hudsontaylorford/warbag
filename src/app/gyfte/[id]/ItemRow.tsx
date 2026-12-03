"use client";

import { useActionState, useState } from "react";
import type { Item } from "@/lib/gyfte/data";
import { ClaimButton } from "./ClaimButton";
import { deleteItemAction, setReceivedAction, setStarredAction, updateItemAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";

const iconButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-xl " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";

/** One gift: name (opens its link), details line, star, and More for editing. */
export function ItemRow({
  item,
  store,
  canEdit,
  canClaim,
  history = false,
  readOnly = false,
  picture = false,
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
}) {
  const [open, setOpen] = useState(false);
  const [starState, starAction, starPending] = useActionState(setStarredAction, {});
  const details = [item.size, item.color].filter(Boolean).join(" · ");
  const received = item.receivedAt !== null;
  const [pictureOk, setPictureOk] = useState(true);
  const showPicture = picture && pictureOk && item.links.length > 0;

  return (
    <div className="flex flex-col gap-3 py-3">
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
              className={`-my-2.5 self-start py-2.5 font-semibold break-words text-button ${received ? "text-soft" : ""}`}
            >
              {received && <GotMark />}
              {item.name}
              <span className="sr-only"> (opens {store} in a new tab)</span>
            </a>
          ) : (
            <span className={`font-semibold break-words ${received ? "text-soft" : ""}`}>
              {received && <GotMark />}
              {item.name}
            </span>
          )}
          {(item.price || details || store) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-soft break-words">
              {item.price && (
                <span className="rounded-full border border-gyfte bg-field px-2 text-xs leading-5 font-semibold text-gyfte">{item.price}</span>
              )}
              {details && <span>{details}</span>}
              {store && <span>{store} ↗</span>}
            </span>
          )}
          {item.notes && <span className="text-sm break-words whitespace-pre-line">{item.notes}</span>}
        </div>

        <div className="flex shrink-0 items-start">
        {canEdit ? (
          <form action={starAction}>
            <input type="hidden" name="id" value={item.id} />
            {history && <input type="hidden" name="history" value="1" />}

            <input type="hidden" name="starred" value={String(!item.starred)} />
            <button
              type="submit"
              disabled={starPending}
              aria-pressed={item.starred}
              aria-label="Most wanted"
              title="Most wanted"
              className={`${iconButton} ${item.starred ? "text-ink" : "text-soft"}`}
            >
              {item.starred ? "★" : "☆"}
            </button>
          </form>
        ) : (
          item.starred && (
            <span className={`${iconButton} text-ink`} aria-label="Most wanted" role="img">
              ★
            </span>
          )
        )}

        {canEdit && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="min-h-11 w-14 shrink-0 text-right text-sm text-button"
          >
            {open ? "Close" : "More"}
          </button>
        )}
        </div>
      </div>
      {starState.error && <Alert>{starState.error}</Alert>}
      {item.claim !== undefined && !received && <ClaimButton itemId={item.id} itemName={item.name} claim={item.claim} canClaim={canClaim} readOnly={readOnly} />}

      {canEdit && open && <EditItem item={item} received={received} history={history} onDone={() => setOpen(false)} />}
    </div>
  );
}

function EditItem({
  item,
  received,
  history,
  onDone,
}: {
  item: Item;
  received: boolean;
  history: boolean;
  onDone: () => void;
}) {
  const [saveState, saveAction, saving] = useActionState(updateItemAction, {});
  const [gotState, gotAction, gotPending] = useActionState(setReceivedAction, {});
  const [delState, delAction, deleting] = useActionState(deleteItemAction, {});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const links = [...item.links, ""].slice(0, 5);

  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-control)] bg-wash p-4">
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
        {saveState.ok && !saving && (
          <p role="status" className="text-sm text-soft">
            Saved ✓
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button variant="quiet" onClick={onDone}>
            Close
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        <form action={gotAction} className="flex-1">
          <input type="hidden" name="id" value={item.id} />
            {history && <input type="hidden" name="history" value="1" />}

          <input type="hidden" name="received" value={String(!received)} />
          <Button type="submit" variant="quiet" disabled={gotPending}>
            {received ? "Move back to the list" : "Got it"}
          </Button>
        </form>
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

/** The berry check on a received gift (in the Got it tray). */
function GotMark() {
  return (
    <>
      <span aria-hidden className="mr-1.5 text-gyfte">✓</span>
      <span className="sr-only">Got it: </span>
    </>
  );
}
