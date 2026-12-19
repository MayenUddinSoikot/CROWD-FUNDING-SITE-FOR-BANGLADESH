"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isAudience, MIN_POST_PRICE, type Audience } from "@/lib/audience";

/* `saved` changes on every successful save. A form cannot tell two
   identical success messages apart, so it uses this to know when to
   clear itself. */
export type FormState =
  | { error?: string; done?: string; saved?: string }
  | undefined;

async function me() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function addTier(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };

  const name = String(formData.get("name") ?? "").trim();
  const nameBn = String(formData.get("name_bn") ?? "").trim();
  const amount = Math.round(Number(formData.get("amount")) || 0);
  const perks = String(formData.get("perks") ?? "").trim().slice(0, 500);

  if (name.length < 2) return { error: "Give the tier a name." };
  if (amount < 10) return { error: "The monthly amount must be at least ৳10." };

  const exclusive = formData.get("is_exclusive") === "on";

  // Only one club. Clearing the others first means a creator who ticks
  // the box twice ends up with the tier they ticked last, not two
  // clubs and posts that half of them cannot read.
  if (exclusive) {
    await supabase
      .from("membership_tiers")
      .update({ is_exclusive: false })
      .eq("creator_id", user.id);
  }

  const { error } = await supabase.from("membership_tiers").insert({
    creator_id: user.id,
    name,
    name_bn: nameBn || null,
    amount,
    perks: perks || null,
    position: amount,
    is_exclusive: exclusive,
  });

  if (error) {
    console.error("Failed to add tier:", error.message);
    return {
      error:
        "Could not save that tier. If this keeps happening, the memberships update may not have been applied yet.",
    };
  }

  revalidatePath("/account/supporters");
  return { done: `Added the ${name} tier.` };
}

export async function removeTier(formData: FormData): Promise<void> {
  const { supabase, user } = await me();
  if (!user) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // Retiring rather than deleting: people are already on it, and their
  // membership still points at it.
  await supabase
    .from("membership_tiers")
    .update({ active: false })
    .eq("id", id)
    .eq("creator_id", user.id);

  revalidatePath("/account/supporters");
}

/* Who the post is for, and what one copy costs.

   The price is only meaningful on a locked post and the database says
   so too, so an "everyone" post drops any price that came with it
   rather than failing the save on a field the creator cannot see. */
function audienceAndPrice(formData: FormData): {
  audience: Audience;
  price: number | null;
} {
  const raw = formData.get("audience");
  const choice: Audience = isAudience(raw) ? raw : "everyone";
  if (choice === "everyone") return { audience: choice, price: null };

  const amount = Math.round(Number(formData.get("price")));
  const price =
    Number.isFinite(amount) && amount >= MIN_POST_PRICE ? amount : null;
  return { audience: choice, price };
}

export async function addPost(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  const images = photoList(formData);
  const videoUrl = String(formData.get("video_url") ?? "").trim();
  const rawSeconds = Number(formData.get("video_seconds"));
  const videoSeconds =
    Number.isFinite(rawSeconds) && rawSeconds > 0
      ? Math.min(Math.round(rawSeconds), 60 * 60 * 6)
      : null;
  const { audience, price } = audienceAndPrice(formData);

  if (title.length < 2) return { error: "Give the post a title." };

  const { data: created, error } = await supabase
    .from("creator_posts")
    .insert({
      creator_id: user.id,
      title,
      body: body || null,
      image_url: images[0] ?? null,
      image_urls: images.length > 0 ? images : null,
      video_url: videoUrl || null,
      video_seconds: videoUrl ? videoSeconds : null,
      audience,
      price,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Failed to add post:", error.message);
    return { error: "Could not save that post. Please try again." };
  }

  await refreshPostViews(supabase, user.id);
  return {
    saved: (created?.id as string | undefined) ?? String(Date.now()),
    done:
      audience === "everyone"
        ? "Posted on your creator page, for everyone."
        : audience === "fans"
          ? `Posted for your supporters.${price ? ` Anyone else can buy it for ৳${price}.` : ""}`
          : `Posted for your exclusive club.${price ? ` Anyone else can buy it for ৳${price}.` : ""}`,
  };
}


/** Up to ten photos, in the order the creator arranged them. image_url
    keeps the first one, because the dashboard thumbnail and every post
    written before the gallery existed still read it. */
function photoList(formData: FormData): string[] {
  return formData
    .getAll("image_urls")
    .map((v) => String(v).trim())
    .filter((v) => /^https?:\/\//.test(v))
    .slice(0, 10);
}

/** A post appears on the dashboard, on the posts screen and on the
    public page. Refresh all three, or a creator edits something and
    their own page still shows the old version. */
async function refreshPostViews(
  supabase: Awaited<ReturnType<typeof me>>["supabase"],
  userId: string
) {
  revalidatePath("/account/supporters");
  revalidatePath("/account/posts");
  revalidatePath("/account");
  const { data } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  const username = (data?.username as string | null) ?? null;
  if (username) revalidatePath(`/creator/${username}`);
}

export async function updatePost(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  const images = photoList(formData);
  const videoUrl = String(formData.get("video_url") ?? "").trim();
  const rawSeconds = Number(formData.get("video_seconds"));
  const videoSeconds =
    Number.isFinite(rawSeconds) && rawSeconds > 0
      ? Math.min(Math.round(rawSeconds), 60 * 60 * 6)
      : null;
  const { audience, price } = audienceAndPrice(formData);

  if (!id) return { error: "Could not tell which post that was." };
  if (title.length < 2) return { error: "Give the post a headline." };

  // creator_id in the filter as well as the row policy: a post can only
  // ever be edited by the person who wrote it.
  const { error } = await supabase
    .from("creator_posts")
    .update({
      title,
      body: body || null,
      image_url: images[0] ?? null,
      image_urls: images.length > 0 ? images : null,
      video_url: videoUrl || null,
      video_seconds: videoUrl ? videoSeconds : null,
      audience,
      price,
    })
    .eq("id", id)
    .eq("creator_id", user.id);

  if (error) {
    console.error("Failed to update post:", error.message);
    return { error: "Could not save that change. Please try again." };
  }

  await refreshPostViews(supabase, user.id);
  return { done: "Saved." };
}

export async function removePost(formData: FormData): Promise<void> {
  const { supabase, user } = await me();
  if (!user) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  await supabase
    .from("creator_posts")
    .delete()
    .eq("id", id)
    .eq("creator_id", user.id);

  await refreshPostViews(supabase, user.id);
}
