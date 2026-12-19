"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PayoutMethod, IdDocType } from "@/lib/payout";

export type FormState =
  | { error?: string; done?: string; saved?: string }
  | undefined;

const METHODS: PayoutMethod[] = ["bank", "bkash", "nagad"];
const DOC_TYPES: IdDocType[] = ["nid", "passport", "birth_certificate"];

/* Bangladeshi mobile numbers: 11 digits starting 01. Spaces, dashes and
   a +88 country code are all things people actually type, so strip them
   rather than refusing the number. */
function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "").replace(/^880?/, "0");
  return /^01\d{9}$/.test(digits) ? digits : null;
}

export async function savePayoutAccount(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  const method = String(formData.get("method") ?? "") as PayoutMethod;
  if (!METHODS.includes(method)) return { error: "Choose how you want to be paid." };

  const docType = String(formData.get("id_doc_type") ?? "") as IdDocType;
  if (!DOC_TYPES.includes(docType))
    return { error: "Choose which document you are uploading." };

  const holder = String(formData.get("holder_name") ?? "").trim();
  if (holder.length < 2)
    return { error: "Give the full name exactly as it appears on your ID." };

  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  if (!phone)
    return { error: "That phone number doesn't look right — 11 digits, starting 01." };

  const docPath = String(formData.get("id_doc_path") ?? "").trim();
  if (!docPath)
    return { error: "Upload a photo or PDF of your ID before saving." };
  // The bucket is partitioned by user id and so is this check: a path
  // that points into somebody else's folder never reaches the database.
  if (!docPath.startsWith(`${user.id}/`))
    return { error: "That upload didn't finish. Try the file again." };

  const wallet = String(formData.get("wallet_number") ?? "").trim();
  if (method !== "bank") {
    const walletPhone = normalisePhone(wallet);
    if (!walletPhone)
      return {
        error: `That ${method === "bkash" ? "bKash" : "Nagad"} number doesn't look right — 11 digits, starting 01.`,
      };
    formData.set("wallet_number", walletPhone);
  }

  const { error } = await supabase.rpc("save_payout_account", {
    p_method: method,
    p_holder_name: holder,
    p_phone: phone,
    p_id_doc_type: docType,
    p_id_doc_path: docPath,
    p_id_doc_name: String(formData.get("id_doc_name") ?? "").trim() || null,
    p_bank_name: String(formData.get("bank_name") ?? "").trim() || null,
    p_bank_branch: String(formData.get("bank_branch") ?? "").trim() || null,
    p_bank_account_name:
      String(formData.get("bank_account_name") ?? "").trim() || null,
    p_bank_account_number:
      String(formData.get("bank_account_number") ?? "").trim() || null,
    p_wallet_number: String(formData.get("wallet_number") ?? "").trim() || null,
  });

  if (error) return { error: error.message };

  revalidatePath("/account/payouts");
  revalidatePath("/account");
  return {
    done: "Saved. Shohay will check your ID and lock these details.",
    saved: String(Date.now()),
  };
}
