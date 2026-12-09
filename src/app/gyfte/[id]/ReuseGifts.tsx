"use client";

import { useState } from "react";
import type { ReuseSource } from "@/lib/gyfte/data";
import { CheckboxListForm } from "@/components/ui/forms";
import { addFromEarlierAction } from "../actions";

/**
 * "Add gifts from 2025" on a current list: pick an earlier year (newest
 * first), then the gifts. Gifts not got yet are ticked; ones they got are
 * offered unticked. Gifts already on this list aren't offered. The other end,
 * on a past list, is "Add to 2026" (same words, same form).
 */
export function ReuseGifts({ listId, sources }: { listId: string; sources: ReuseSource[] }) {
  const [fromId, setFromId] = useState(sources[0].id);
  const from = sources.find((s) => s.id === fromId) ?? sources[0];
  return (
    <div className="flex flex-col gap-3">
      {sources.length > 1 && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">From</span>
          <select
            value={from.id}
            onChange={(e) => setFromId(e.target.value)}
            className="min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-3"
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <CheckboxListForm
        key={from.id}
        action={addFromEarlierAction}
        id={listId}
        hidden={{ from: from.id }}
        legend={`Gifts from ${from.label}`}
        options={from.items.map((i) => ({ value: i.id, label: i.received ? `${i.name} (received)` : i.name }))}
        selected={from.items.filter((i) => !i.received).map((i) => i.id)}
        submitLabel="Add to this list"
      />
    </div>
  );
}
