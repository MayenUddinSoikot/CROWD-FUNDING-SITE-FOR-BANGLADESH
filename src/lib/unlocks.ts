import { cookies } from "next/headers";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";

/* Posts somebody bought one at a time.

   A buyer has no account — the same choice the rest of the site makes
   for supporters — so each purchase mints a secret key and the keys
   live in one httpOnly cookie. The cookie is a convenience: it is what
   makes a bought post simply appear unlocked when they come back. The
   key itself is the credential, and it is also emailed to them as a
   link, so clearing cookies loses the convenience and not the post. */

const COOKIE = "shohay_unlocks";
const MAX_KEYS = 40;
const YEAR = 60 * 60 * 24 * 365;

export type UnlockedPost = {
  id: string;
  creator_id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  video_url: string | null;
  video_seconds: number | null;
  created_at: string;
  /** The key that opened it — their own, for the keep-this link. */
  access_key: string;
};

function parse(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(".")
    .filter((k) => /^[0-9a-f]{32}$/.test(k))
    .slice(0, MAX_KEYS);
}

export async function unlockKeys(): Promise<string[]> {
  const store = await cookies();
  return parse(store.get(COOKIE)?.value);
}

/** Adds a key to the cookie, newest first, oldest dropped. */
export async function rememberUnlock(key: string): Promise<void> {
  if (!/^[0-9a-f]{32}$/.test(key)) return;
  const store = await cookies();
  const existing = parse(store.get(COOKIE)?.value).filter((k) => k !== key);
  store.set(COOKIE, [key, ...existing].slice(0, MAX_KEYS).join("."), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: YEAR,
    secure: process.env.NODE_ENV === "production",
  });
}

/** The posts these keys have paid for, by post id. */
export async function unlockedPosts(
  keys: string[]
): Promise<Map<string, UnlockedPost>> {
  const empty = new Map<string, UnlockedPost>();
  if (!isSupabaseConfigured() || keys.length === 0) return empty;
  try {
    const { data, error } = await getSupabaseClient().rpc("unlocked_posts", {
      p_keys: keys,
    });
    if (error || !data) return empty;
    return new Map(
      (data as UnlockedPost[]).map((post) => [post.id, post])
    );
  } catch {
    return empty;
  }
}

/** The ones bought, for the pages that only need to know which. */
export async function myUnlockedIds(): Promise<Set<string>> {
  const posts = await unlockedPosts(await unlockKeys());
  return new Set(posts.keys());
}
