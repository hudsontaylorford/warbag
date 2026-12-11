"use client";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

/** The setup changed in another tab or on another device: pick which copy to keep. */
export function NewerCopy({ error, keepMine, loadNewer, busy = false }: { error?: string; keepMine: () => void; loadNewer: () => void; busy?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Alert>{error} Your changes are still on this page.</Alert>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="quiet" disabled={busy} onClick={loadNewer}>
          Load the newer copy
        </Button>
        <Button variant="quiet" disabled={busy} onClick={keepMine}>
          Save this one instead
        </Button>
      </div>
      <p className="text-sm text-soft">Loading the newer copy drops the changes on this page. Saving this one replaces the newer copy.</p>
    </div>
  );
}
