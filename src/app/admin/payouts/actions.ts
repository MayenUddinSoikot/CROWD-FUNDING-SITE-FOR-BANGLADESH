"use server";

import { revalidatePath } from "next/cache";
import { getAdminClient } from "@/lib/admin";
import { sendEmail } from "@/lib/email";
import { payoutLockedEmail, payoutReturnedEmail } from "@/lib/payout-emails";
import type { PayoutAccount } from "@/lib/payout";

export type FormState = { error?: string; done?: string } | undefined;

/* Lock, unlock or refuse someone's payout details. The database checks
   admin rights again inside the function — this action only shapes the
   call.

   The verdict lands first and the email goes afterwards, never the
   other way round: a lock that stuck but could not be announced is a
   small problem, and a lock that was announced but did not stick is a
   large one. Whatever the email did is reported back to the admin so
   they know whether to tell the person by hand. */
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

  const { data, error } = await supabase.rpc("set_payout_account_status", {
    p_user: userId,
    p_status: status,
    p_note: note || null,
  });
  if (error) return { error: error.message };

  const account = (data ?? null) as PayoutAccount | null;

  revalidatePath("/admin/payouts");
  revalidatePath("/account/payouts");

  const headline =
    status === "locked"
      ? "Locked. They can see it but not change it."
      : status === "rejected"
        ? "Sent back to them."
        : "Unlocked. They can edit it again.";

  // Unlocking is a step on the way to another verdict, so it says
  // nothing to the person on its own.
  if (status === "submitted" || !account) return { done: headline };

  const { data: to, error: emailLookup } = await supabase.rpc("account_email", {
    p_user: userId,
  });
  if (emailLookup || !to) {
    return {
      done: `${headline} No email sent — this account has no email address on file.`,
    };
  }

  const message =
    status === "locked"
      ? payoutLockedEmail(String(to), account)
      : payoutReturnedEmail(String(to), account, note);

  const result = await sendEmail(message);
  if (result.sent) return { done: `${headline} Emailed ${to}.` };

  return {
    done: `${headline} ${result.unconfigured ? "No email sent" : "Email failed"} — ${result.reason} Tell them another way.`,
  };
}
