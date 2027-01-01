"use client";

import type { UnlockedPost } from "@/lib/unlocks";

/* The posts this browser has bought, asked for once per page load.

   A creator page can hold a dozen locked cards. Each one needs the
   same answer, so the first to ask starts the request and the rest
   wait on it — one round trip, not a dozen.

   Same shape as the session store: a module-level cache behind
   useSyncExternalStore, so every card stays in step and nothing sets
   state in an effect. */

let posts = new Map<string, UnlockedPost>();
let asked = false;
const listeners = new Set<() => void>();

const EMPTY = new Map<string, UnlockedPost>();

function publish(next: Map<string, UnlockedPost>) {
  posts = next;
  listeners.forEach((l) => l());
}

function ask() {
  if (asked || typeof window === "undefined") return;
  asked = true;
  fetch("/api/unlocks", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : { posts: [] }))
    .then((data: { posts?: UnlockedPost[] }) => {
      const list = data.posts ?? [];
      if (list.length > 0) publish(new Map(list.map((p) => [p.id, p])));
    })
    .catch(() => {
      // Nothing bought, or the request failed: the cards stay locked,
      // which is what they already show.
    });
}

export function subscribeToUnlocks(onChange: () => void): () => void {
  ask();
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function unlockSnapshot(): Map<string, UnlockedPost> {
  return posts;
}

/** On the server nothing is unlocked, so the cached HTML shows the
    locked card — which is the honest default for a page served to
    everybody. */
export function serverUnlockSnapshot(): Map<string, UnlockedPost> {
  return EMPTY;
}
