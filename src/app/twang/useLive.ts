"use client";

import { useSyncExternalStore } from "react";

/** Nothing to subscribe to: this only tells the server render apart from the live page. */
const noSubscribe = () => () => {};

/**
 * False on the server and while the page's scripts are still loading, then
 * true. Fields stay read-only until then: anything typed into the
 * server-rendered page before it's live would be dropped when React takes over.
 */
export function useLive(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}
