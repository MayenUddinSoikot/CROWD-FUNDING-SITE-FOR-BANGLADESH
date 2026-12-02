import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";

/* Likes and comments as the page reads them.

   Every read here goes through a view, never the tables: the views
   leave out visitor_key, hidden comments, and anything belonging to a
   supporters-only post. */

export type Engagement = {
  likes: number;
  comments: number;
  comments_closed: boolean;
};

export type PostComment = {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
};

const NONE: Engagement = { likes: 0, comments: 0, comments_closed: false };

/** Counts for one post. Zeroes rather than an error when the tables
    have not been created yet. */
export async function getEngagement(postId: string): Promise<Engagement> {
  if (!isSupabaseConfigured()) return NONE;
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_post_engagement")
      .select("likes, comments, comments_closed")
      .eq("post_id", postId)
      .maybeSingle();
    if (error || !data) return NONE;
    return {
      likes: Number(data.likes) || 0,
      comments: Number(data.comments) || 0,
      comments_closed: data.comments_closed === true,
    };
  } catch {
    return NONE;
  }
}

/** Counts for a page full of posts, in one query. */
export async function getEngagementMap(
  postIds: string[]
): Promise<Map<string, Engagement>> {
  const map = new Map<string, Engagement>();
  if (!isSupabaseConfigured() || postIds.length === 0) return map;
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_post_engagement")
      .select("post_id, likes, comments, comments_closed")
      .in("post_id", postIds);
    if (error || !data) return map;
    for (const row of data) {
      map.set(String(row.post_id), {
        likes: Number(row.likes) || 0,
        comments: Number(row.comments) || 0,
        comments_closed: row.comments_closed === true,
      });
    }
    return map;
  } catch {
    return map;
  }
}

export async function getComments(
  postId: string,
  limit = 100
): Promise<PostComment[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_post_comments")
      .select("id, author_name, body, created_at")
      .eq("post_id", postId)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error || !data) return [];
    return data as PostComment[];
  } catch {
    return [];
  }
}
