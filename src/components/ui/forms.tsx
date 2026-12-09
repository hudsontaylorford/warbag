"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "./form-state";
import { Button } from "./Button";
import { Field } from "./Field";
import { Alert } from "./Alert";
import { dangerPill, washPill } from "./look";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** Result line under a form: "Saved ✓" only after the server confirms. */
export function Result({ state, pending }: { state: FormState; pending: boolean }) {
  if (pending) return null;
  if (state.error) return <Alert>{state.error}</Alert>;
  if (state.ok)
    return (
      <p role="status" className="text-sm text-soft">
        {state.message ?? "Saved"} ✓
      </p>
    );
  return null;
}

/** "Saving…" while the server works, then "Saved ✓" or the error. For forms that save themselves. */
export function SaveStatus({ state, pending }: { state: FormState; pending: boolean }) {
  return (
    <div aria-live="polite" className="min-h-5 text-sm text-soft">
      {pending ? "Saving…" : <Result state={state} pending={false} />}
    </div>
  );
}

/**
 * Saves a form a moment after it changes (checkboxes, selects) or right away
 * when asked (a field left, Enter). Each save sends the whole form, so the
 * last one always wins and nothing is lost if changes come quickly.
 */
export function useAutosave(delay = 500) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const saveNow = () => {
    if (timer.current) clearTimeout(timer.current);
    const form = ref.current;
    if (form && form.checkValidity()) form.requestSubmit();
  };
  const saveSoon = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(saveNow, delay);
  };
  return { ref, saveNow, saveSoon };
}

/** A section heading with a short optional hint, used on admin pages. */
export function Section({ title, hint, id, children }: { title: string; hint?: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-4 flex-col gap-3">
      <div>
        <h2 className="heading">{title}</h2>
        {hint && <p className="text-sm text-soft">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * A set of checkboxes. As a setting it saves itself a moment after each
 * change (exactly what's ticked). With `submitLabel` it's an action on the
 * ticked items instead ("Bring forward"), done with that button.
 */
export function CheckboxListForm({
  action,
  id,
  legend,
  options,
  selected,
  empty,
  submitLabel,
  hidden = {},
}: {
  action: Action;
  id: string;
  legend: string;
  options: { value: string; label: string; hint?: string; disabled?: boolean }[];
  selected: string[];
  empty?: string;
  /** Makes this an action with its own button instead of a setting that saves itself. */
  submitLabel?: string;
  /** Extra hidden form fields. */
  hidden?: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [dirty, setDirty] = useState(false);
  const { ref: autoRef, saveSoon: autoSaveSoon } = useAutosave();
  const isAction = submitLabel !== undefined;
  if (options.length === 0) return <p className="text-soft">{empty ?? "Nothing to choose yet."}</p>;
  return (
    <form
      ref={autoRef}
      action={(form) => {
        setDirty(false);
        return formAction(form);
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={id} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <fieldset
        className="flex flex-col divide-y divide-line border-y border-line"
        onChange={() => {
          setDirty(true);
          if (!isAction) autoSaveSoon();
        }}
      >
        <legend className="sr-only">{legend}</legend>
        {options.map((o) => (
          <label key={o.value} className="flex min-h-13 cursor-pointer items-center gap-3 py-2">
            <input
              type="checkbox"
              name="value"
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              disabled={o.disabled}
              className="size-5 accent-ink"
            />
            <span className="flex flex-col">
              <span>{o.label}</span>
              {o.hint && <span className="text-sm text-soft">{o.hint}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      {isAction ? (
        <>
          <div className="max-w-xs">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </div>
          {!dirty && <Result state={state} pending={pending} />}
        </>
      ) : (
        <SaveStatus state={dirty && !pending ? {} : state} pending={pending} />
      )}
    </form>
  );
}

/** One text field that saves itself when you leave it or press Return (names). */
export function TextForm({
  action,
  id,
  label,
  value,
  required,
}: {
  action: Action;
  id: string;
  label: string;
  value: string;
  required?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [saved, setSaved] = useState(value);
  const { ref: autoRef, saveNow: autoSaveNow } = useAutosave();
  return (
    <form
      ref={autoRef}
      action={(form) => {
        setSaved(String(form.get("name") ?? ""));
        return formAction(form);
      }}
      className="flex flex-col gap-1"
    >
      <input type="hidden" name="id" value={id} />
      <Field
        label={label}
        name="name"
        defaultValue={value}
        required={required}
        maxLength={80}
        enterKeyHint="done"
        onBlur={(e) => {
          if (e.currentTarget.value !== saved) autoSaveNow();
        }}
      />
      <SaveStatus state={state} pending={pending} />
    </form>
  );
}

/**
 * A destructive action in two taps: the first shows what will happen, the
 * second does it. No pop-up dialog.
 */
export function ConfirmForm({
  action,
  id,
  label,
  consequence,
  confirm,
  hidden = {},
  pill = false,
}: {
  action: Action;
  id: string;
  label: string;
  consequence: string;
  /** The second tap's wording, when "Yes, <label>" would lowercase a name. */
  confirm?: string;
  /** Extra hidden form fields. */
  hidden?: Record<string, string>;
  /** Draw the buttons as pills ("cards and pills" look: Gyfte and Twang). */
  pill?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [asking, setAsking] = useState(false);
  if (pill) {
    if (!asking) {
      return (
        <button type="button" onClick={() => setAsking(true)} className={`${washPill} self-start`}>
          {label}
        </button>
      );
    }
    return (
      <form action={formAction} className="flex w-full flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <p className="text-[15px]">{consequence}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={pending} className={dangerPill}>
            {pending ? "Working…" : (confirm ?? `Yes, ${label.toLowerCase()}`)}
          </button>
          <button type="button" disabled={pending} onClick={() => setAsking(false)} className={washPill}>
            Cancel
          </button>
        </div>
        <Result state={state} pending={pending} />
      </form>
    );
  }
  if (!asking) {
    return (
      <div className="max-w-xs">
        <Button variant="quiet" onClick={() => setAsking(true)}>
          {label}
        </Button>
      </div>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <p className="text-sm">{consequence}</p>
      <div className="flex max-w-sm gap-3">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Working…" : (confirm ?? `Yes, ${label.toLowerCase()}`)}
        </Button>
        <Button variant="quiet" disabled={pending} onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
      <Result state={state} pending={pending} />
    </form>
  );
}
