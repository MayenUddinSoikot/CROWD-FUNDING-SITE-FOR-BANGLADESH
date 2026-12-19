"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { MAX_MESSAGE } from "@/lib/club";

export type FormState = { error?: string; saved?: string } | undefined;

export async function replyToMember(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  const membershipId = String(formData.get("membership_id") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim().slice(0, MAX_MESSAGE);

  if (!/^[0-9a-f-]{36}$/i.test(membershipId))
    return { error: "Could not tell which conversation that was." };
  if (!body) return { error: "Write something first." };

  const { error } = await supabase.rpc("send_creator_message", {
    p_membership: membershipId,
    p_body: body,
  });
  if (error) return { error: error.message };

  revalidatePath("/account/messages");
  return { saved: String(Date.now()) };
}
