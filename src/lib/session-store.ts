"use client";

import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/* Who is signed in, answered in the browser.

   The site header used to ask this on the server, which meant reading
   a cookie in the root layout. One cookie read there makes every page
   of the whole site uncacheable and un-prefetchable — nothing can be
   served from the CDN, and every visit waits for a fresh render plus
   up to three round trips to the database in Singapore before anything
   appears. That one line was most of why the site felt slow.

   So the answer moved here. Supabase keeps the session in the
   browser's own storage, so finding out whether somebody is signed in
   costs no network call; onAuthStateChange fires straight away with
   what it already has. The admin flag does need one query, fetched
   once per tab in the background, never in the way of a page.

   A module-level cache behind useSyncExternalStore rather than
   useState in an effect: it is React's own primitive for reading an
   outside source, it keeps every reader on the page in step, and it
   does not trip this project's lint rule against setting state in an
   effect. */

export type SessionState = {
  signedIn: boolean;
  isAdmin: boolean;
  /** Who, for deciding whether they own the thing on screen. */
  userId: string | null;
  /** Their handle, for crediting a share link back to them. */
  username: string | null;
};

const SIGNED_OUT: SessionState = {
  signedIn: false,
  isAdmin: false,
  userId: null,
  username: null,
};

let state: SessionState = SIGNED_OUT;
let started = false;
let adminAskedFor: string | null = null;
const listeners = new Set<() => void>();

function publish(next: SessionState) {
  // Same values, same object: useSyncExternalStore compares by identity
  // and would otherwise re-render on every auth event.
  if (
    next.signedIn === state.signedIn &&
    next.isAdmin === state.isAdmin &&
    next.userId === state.userId &&
    next.username === state.username
  )
    return;
  state = next;
  listeners.forEach((l) => l());
}

function start() {
  if (started || typeof window === "undefined" || !isSupabaseConfigured()) return;
  started = true;

  const supabase = createBrowserSupabaseClient();

  supabase.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    if (!user) {
      adminAskedFor = null;
      publish(SIGNED_OUT);
      return;
    }

    publish({ ...state, signedIn: true, userId: user.id });

    // Once per signed-in user per tab, and never blocking a page.
    if (adminAskedFor !== user.id) {
      adminAskedFor = user.id;
      supabase
        .from("profiles")
        .select("is_admin, username")
        .eq("id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (adminAskedFor === user.id) {
            publish({
              signedIn: true,
              userId: user.id,
              isAdmin: Boolean(data?.is_admin),
              username: (data?.username as string | null) ?? null,
            });
          }
        });
    }
  });
}

export function subscribeToSession(onChange: () => void): () => void {
  start();
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function sessionSnapshot(): SessionState {
  return state;
}

/** On the server nobody is signed in: the markup is then the same for
    everyone, which is the whole point of being cacheable. */
export function serverSessionSnapshot(): SessionState {
  return SIGNED_OUT;
}
