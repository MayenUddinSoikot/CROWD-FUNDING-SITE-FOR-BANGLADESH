"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { MAX_MESSAGE } from "@/lib/club";
import { sendEmail } from "@/lib/email";
import { clubReplyEmail } from "@/lib/alert-emails";

export type FormState =
  | { error?: string; saved?: string; sent?: string }
  | undefined;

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

  /* Tell the member, if they left an address. The creator can already
     read their own memberships, so this needs no special privilege —
     and one email per burst, not per message: if something of the
     creator's is already sitting unread, they have been told. */
  try {
    const [{ data: membership }, { data: profile }, { count }] = await Promise.all([
      supabase
        .from("memberships")
        .select("supporter_name, supporter_email, access_key")
        .eq("id", membershipId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("display_name, username")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("club_messages")
        .select("id", { count: "exact", head: true })
        .eq("membership_id", membershipId)
        .eq("from_creator", true)
        .is("read_at", null),
    ]);

    // This reply is itself unread, so one is the quiet case.
    if (membership?.supporter_email && (count ?? 0) <= 1) {
      await sendEmail(
        clubReplyEmail(
          membership.supporter_email as string,
          (membership.supporter_name as string | null) ?? "there",
          (profile?.display_name as string | null) ??
            (profile?.username as string | null) ??
            "Your creator",
          body,
          membership.access_key as string
        )
      );
    }
  } catch {
    // The reply stands either way.
  }

  revalidatePath("/account/messages");
  return { saved: String(Date.now()), sent: body };
}
