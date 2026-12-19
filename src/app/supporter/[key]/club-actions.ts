"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import { MAX_MESSAGE } from "@/lib/club";
import { sendEmail } from "@/lib/email";
import { clubMessageEmail } from "@/lib/alert-emails";

export type FormState =
  | { error?: string; saved?: string; sent?: string }
  | undefined;

type AlertRow = {
  to_email: string | null;
  creator_name: string;
  member_name: string;
  preview: string;
  notify: boolean;
};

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

  const supabase = getSupabaseClient();
  const { data: messageId, error } = await supabase.rpc("send_club_message", {
    p_key: key,
    p_body: body,
  });
  if (error) return { error: error.message };

  /* Tell the creator — but never at the cost of the message. It is
     already saved; an email that cannot be sent must not turn a sent
     message into an error on the member's screen. */
  try {
    const { data } = await supabase.rpc("club_message_alert", {
      p_key: key,
      p_message: messageId,
    });
    const alert = (data as AlertRow[] | null)?.[0];
    if (alert?.notify && alert.to_email) {
      await sendEmail(
        clubMessageEmail(
          alert.to_email,
          alert.creator_name,
          alert.member_name,
          alert.preview
        )
      );
    }
  } catch {
    // The message stands either way.
  }

  revalidatePath(`/supporter/${key}`);
  return { saved: String(Date.now()), sent: body };
}
