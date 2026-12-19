"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import { MAX_MESSAGE } from "@/lib/club";

export type FormState = { error?: string; saved?: string } | undefined;

/* A club member writing to their creator. The access key is the
   credential — the same one that got them to this page — and the
   database checks it is still an active club membership before it
   accepts a word. */
export async function sendToCreator(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  if (!isSupabaseConfigured()) return { error: "Try again in a moment." };

  const key = String(formData.get("key") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim().slice(0, MAX_MESSAGE);

  if (key.length < 24) return { error: "That link is not right." };
  if (!body) return { error: "Write something first." };

  const { error } = await getSupabaseClient().rpc("send_club_message", {
    p_key: key,
    p_body: body,
  });
  if (error) return { error: error.message };

  revalidatePath(`/supporter/${key}`);
  return { saved: String(Date.now()) };
}
