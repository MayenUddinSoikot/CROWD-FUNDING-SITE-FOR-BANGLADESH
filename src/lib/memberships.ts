import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import type { Audience } from "@/lib/audience";

/* Monthly memberships.

   Supporters have no Shohay account, so a membership carries its own
   secret access_key and that key is how they get back to the
   members-only posts. Nothing charges anyone yet — until bKash
   auto-debit exists a membership is a pledge with a due date. */

export type MembershipTier = {
  id: string;
  creator_id: string;
  name: string;
  name_bn: string | null;
  amount: number;
  perks: string | null;
  position: number;
  is_exclusive: boolean;
};

export type PublicSupporter = {
  creator_id: string;
  supporter_name: string;
  tier_name: string | null;
  message: string | null;
  started_at: string;
};

export type PostTeaser = {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  /** Every photo on the post. Null on a locked one, like the rest. */
  image_urls: string[] | null;
  video_url: string | null;
  /** Length of an uploaded clip, for the duration badge. */
  video_seconds: number | null;
  locked: boolean;
  /** Who it is for. A locked card says which door it is behind. */
  audience: Audience;
  /** Set when this one post can be bought on its own. */
  price: number | null;
  /** How much is behind the lock, without handing any of it over. */
  locked_photos: number | null;
  locked_video: boolean | null;
  created_at: string;
};

export type CreatorPost = {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  video_url: string | null;
  video_seconds: number | null;
  members_only?: boolean;
  created_at: string;
};

/** Every table here arrives with a later SQL script, so each read
    returns empty rather than taking the page down with it. */
export async function getTiers(creatorId: string): Promise<MembershipTier[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_membership_tiers")
      .select("id, creator_id, name, name_bn, amount, perks, position, is_exclusive")
      .eq("creator_id", creatorId)
      .order("position", { ascending: true })
      .order("amount", { ascending: true });
    if (error) return [];
    return (data ?? []) as MembershipTier[];
  } catch {
    return [];
  }
}

export async function getSupporters(
  creatorId: string,
  limit = 24
): Promise<PublicSupporter[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_supporters")
      .select("creator_id, supporter_name, tier_name, message, started_at")
      .eq("creator_id", creatorId)
      .order("started_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as PublicSupporter[];
  } catch {
    return [];
  }
}

export async function getPublicPosts(
  creatorId: string,
  limit = 10
): Promise<CreatorPost[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_creator_posts")
      .select(
        "id, title, body, image_url, image_urls, video_url, video_seconds, created_at"
      )
      .eq("creator_id", creatorId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as CreatorPost[];
  } catch {
    return [];
  }
}

/** One post, for its own page. Locked posts come back as teasers here
    too, so a direct link to a supporters-only post still gives away
    nothing but its title and date. */
export async function getPostById(
  creatorId: string,
  postId: string
): Promise<PostTeaser | null> {
  if (!isSupabaseConfigured()) return null;
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return null;
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_creator_post_teasers")
      .select(
        "id, title, body, image_url, image_urls, video_url, video_seconds, locked, audience, price, locked_photos, locked_video, created_at"
      )
      .eq("creator_id", creatorId)
      .eq("id", postId)
      .maybeSingle();
    if (error || !data) return null;
    return data as PostTeaser;
  } catch {
    return null;
  }
}

/** Every post, with members-only ones returned as locked teasers —
    title and date only. The body, photo and video are stripped in the
    database view, so a locked post leaks nothing to the page. */
export async function getPostTeasers(
  creatorId: string,
  limit = 24
): Promise<PostTeaser[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_creator_post_teasers")
      .select(
        "id, title, body, image_url, image_urls, video_url, video_seconds, locked, audience, price, locked_photos, locked_video, created_at"
      )
      .eq("creator_id", creatorId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as PostTeaser[];
  } catch {
    return [];
  }
}
