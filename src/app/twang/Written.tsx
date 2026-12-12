"use client";

import { useState } from "react";
import { FIRST_YEAR, MONTH_NAMES, type Written } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { focus } from "@/components/ui/look";
import { setWrittenAction } from "./actions";
import { useLive } from "./useLive";

export const pickSelect = `min-h-11 rounded-pill border border-line bg-field px-3 text-[15px] font-bold disabled:opacity-50 ${focus}`;

/** Years to pick from: next year down to 1950. */
export function years(now = new Date()): number[] {
  const out: number[] = [];
  for (let y = now.getUTCFullYear() + 1; y >= FIRST_YEAR; y--) out.push(y);
  return out;
}

/**
 * A month (optional) and a year. Picking a month first fills in this year,
 * and clearing the year clears the month, so the pair always makes sense.
 */
export function WrittenPicker({
  value,
  onChange,
  disabled,
  label,
}: {
  value: Written;
  onChange: (w: Written) => void;
  disabled?: boolean;
  /** Spoken before "month" and "year", e.g. "Written". */
  label: string;
}) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`${label} month`}
        value={value.month ?? ""}
        disabled={disabled}
        onChange={(e) => {
          const month = e.target.value ? Number(e.target.value) : null;
          onChange({ month, year: month && value.year === null ? new Date().getUTCFullYear() : value.year });
        }}
        className={pickSelect}
      >
        <option value="">Month</option>
        {MONTH_NAMES.map((m, i) => (
          <option key={m} value={i + 1}>
            {m}
          </option>
        ))}
      </select>
      <select
        aria-label={`${label} year`}
        value={value.year ?? ""}
        disabled={disabled}
        onChange={(e) => {
          const year = e.target.value ? Number(e.target.value) : null;
          onChange({ year, month: year === null ? null : value.month });
        }}
        className={pickSelect}
      >
        <option value="">Year</option>
        {years().map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </span>
  );
}

/**
 * "Written" on a song's page: saves as soon as it changes and says "Saved ✓"
 * only once the server confirms. Waits until the song itself is saved.
 */
export function WrittenField({ songId, initial, onSaved }: { songId: string | null; initial: Written; onSaved: (w: Written) => void }) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" } | { kind: "error"; error: string }>({ kind: "idle" });
  const live = useLive();

  async function save(w: Written) {
    if (!songId) return;
    const before = value;
    setValue(w);
    setStatus({ kind: "saving" });
    let r: Awaited<ReturnType<typeof setWrittenAction>>;
    try {
      r = await setWrittenAction([songId], w);
    } catch {
      r = { error: "Not saved. Check your connection and try again." };
    }
    if (r.written) {
      setValue(r.written);
      setStatus({ kind: "saved" });
      onSaved(r.written);
    } else {
      setValue(before);
      setStatus({ kind: "error", error: r.error ?? "Not saved. Try again." });
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-labelledby="twang-written" className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span id="twang-written" className="text-[15px] font-semibold">
          Written
        </span>
        <WrittenPicker label="Written" value={value} onChange={(w) => void save(w)} disabled={!live || !songId || status.kind === "saving"} />
        <span role="status" className="text-sm text-soft">
          {status.kind === "saving" ? "Saving…" : status.kind === "saved" ? "Saved ✓" : !songId ? "Once the song is saved" : ""}
        </span>
      </div>
      {status.kind === "error" && <Alert>{status.error}</Alert>}
    </div>
  );
}
