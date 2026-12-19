"use server";

import { revalidatePath } from "next/cache";
import { getAdminClient } from "@/lib/admin";

export type FormState = { error?: string; done?: string } | undefined;

/* Lock, unlock or refuse someone's payout details. The database checks
   admin rights again inside the function — this action only shapes the
   call. */
export async function setPayoutStatus(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const supabase = await getAdminClient();
  if (!supabase) return { error: "You are not signed in as an admin." };

  const userId = String(formData.get("user_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (!userId) return { error: "Missing account." };
  if (!["submitted", "locked", "rejected"].includes(status))
    return { error: "Unknown status." };
  if (status === "rejected" && note.length < 3)
    return { error: "Say what needs fixing, so they know what to change." };

  const { error } = await supabase.rpc("set_payout_account_status", {
    p_user: userId,
    p_status: status,
    p_note: note || null,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/payouts");
  revalidatePath("/account/payouts");
  return {
    done:
      status === "locked"
        ? "Locked. They can see it but not change it."
        : status === "rejected"
          ? "Sent back to them."
          : "Unlocked. They can edit it again.",
  };
}
