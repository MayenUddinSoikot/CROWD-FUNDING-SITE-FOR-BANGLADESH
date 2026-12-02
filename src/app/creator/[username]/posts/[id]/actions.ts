"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import { ensureVisitorKey, visitorKey } from "@/lib/visitor";

/* Liking and commenting, for people who have no account.

   Anything open to anybody is open to a spammer, so the guards are
   here rather than in the form: a name and a body of sane length, a
   cap on how often one browser may comment, and a check that the post
   is really taking comments. The row-level policies in the database
   repeat the last of those, because a server action is not a security
   boundary on its own. */

export type LikeState = { liked: boolean; likes: number; error?: string };
export type CommentState =
  | { error?: string; done?: string; saved?: string }
  | undefined;

/** No more than this many comments from one browser in an hour. */
const COMMENTS_PER_HOUR = 5;

export async function toggleLike(
  _prev: LikeState | undefined,
  formData: FormData
): Promise<LikeState> {
  const postId = String(formData.get("post_id") ?? "");
  const liked = String(formData.get("liked") ?? "") === "1";
  const path = String(formData.get("path") ?? "");
  const count = Number(formData.get("likes")) || 0;

  if (!isSupabaseConfigured() || !/^[0-9a-f-]{36}$/i.test(postId)) {
    return { liked, likes: count, error: "Could not do that just now." };
  }

  const key = await ensureVisitorKey();
  const supabase = getSupabaseClient();

  if (liked) {
    /* Through a function, not the table. PostgREST works out which rows
       a DELETE covers by selecting them first, and visitors cannot read
       post_likes — so a plain delete came back successful having
       removed nothing. */
    const { error } = await supabase.rpc("unlike_post", {
      pid: postId,
      visitor: key,
    });
    if (error) {
      console.error("Failed to remove like:", error.message);
      return { liked: true, likes: count, error: "Could not undo that." };
    }
    if (path) revalidatePath(path);
    return { liked: false, likes: Math.max(0, count - 1) };
  }

  const { error } = await supabase
    .from("post_likes")
    .insert({ post_id: postId, visitor_key: key });

  // 23505 is the primary key: already liked, which is not a failure.
  if (error && error.code !== "23505") {
    console.error("Failed to like:", error.message);
    return { liked: false, likes: count, error: "Could not do that just now." };
  }
  if (path) revalidatePath(path);
  return { liked: true, likes: error ? count : count + 1 };
}

export async function addComment(
  _prev: CommentState,
  formData: FormData
): Promise<CommentState> {
  const postId = String(formData.get("post_id") ?? "");
  const name = String(formData.get("author_name") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const path = String(formData.get("path") ?? "");

  if (!isSupabaseConfigured() || !/^[0-9a-f-]{36}$/i.test(postId)) {
    return { error: "Could not post that just now." };
  }
  if (name.length < 2) return { error: "Please give a name to post under." };
  if (name.length > 60) return { error: "That name is too long." };
  if (body.length < 1) return { error: "Write something first." };
  if (body.length > 1000) {
    return { error: "That is longer than 1000 characters." };
  }

  const key = await ensureVisitorKey();
  const supabase = getSupabaseClient();

  /* One browser, five comments an hour. A real person on a post does
     not need a sixth, and it takes the easy win away from a script. */
  const { count: recent } = await supabase
    .from("post_comments")
    .select("id", { count: "exact", head: true })
    .eq("visitor_key", key)
    .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());

  if ((recent ?? 0) >= COMMENTS_PER_HOUR) {
    return {
      error:
        "That is a lot of comments in one hour. Give it a little while and try again.",
    };
  }

  const { error } = await supabase.from("post_comments").insert({
    post_id: postId,
    author_name: name,
    body,
    visitor_key: key,
  });

  if (error) {
    console.error("Failed to add comment:", error.message, error.code);
    // The insert policy refuses a locked post and a closed one.
    if (error.code === "42501") {
      return { error: "This post is not taking comments." };
    }
    return { error: "Could not post that. Please try again." };
  }

  if (path) revalidatePath(path);
  return { saved: crypto.randomUUID(), done: "Posted." };
}

/** Has this browser already liked these posts? Used to draw the heart
    filled in rather than empty. */
export async function likedPosts(postIds: string[]): Promise<string[]> {
  if (!isSupabaseConfigured() || postIds.length === 0) return [];
  const key = await visitorKey();
  if (!key) return [];
  try {
    /* Through a function, not the table: reading post_likes directly
       would hand out everybody's visitor_key, and a key is all it takes
       to remove someone's like. */
    const { data, error } = await getSupabaseClient().rpc("my_liked_posts", {
      visitor: key,
      ids: postIds,
    });
    if (error || !Array.isArray(data)) return [];
    return data.map((id) => String(id));
  } catch {
    return [];
  }
}
