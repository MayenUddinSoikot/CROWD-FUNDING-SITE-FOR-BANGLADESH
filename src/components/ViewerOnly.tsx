"use client";

import { useSyncExternalStore } from "react";
import {
  subscribeToSession,
  sessionSnapshot,
  serverSessionSnapshot,
} from "@/lib/session-store";

/* Things only a particular viewer may see, decided in the browser.

   A campaign page is public: the story, the photos, the total raised
   are the same for everybody. The only per-viewer parts are a form the
   owner gets and a referral credit on the share links. Working those
   out on the server meant asking who you are before the page could be
   built, which is what kept the whole page out of the cache. Deciding
   them here lets the page itself be cached and leaves these to fill in
   a moment later.

   Nothing secret hangs off this. The form it reveals posts to a server
   action that checks ownership again in the database, so showing it to
   the wrong person would be untidy, not dangerous. */

export function OwnerOnly({
  creatorId,
  children,
}: {
  creatorId: string;
  children: React.ReactNode;
}) {
  const { signedIn, isAdmin, userId } = useSyncExternalStore(
    subscribeToSession,
    sessionSnapshot,
    serverSessionSnapshot
  );
  if (!signedIn || (userId !== creatorId && !isAdmin)) return null;
  return <>{children}</>;
}

/** The signed-in viewer's handle, or null. */
export function useViewerUsername(): string | null {
  const { username } = useSyncExternalStore(
    subscribeToSession,
    sessionSnapshot,
    serverSessionSnapshot
  );
  return username;
}
