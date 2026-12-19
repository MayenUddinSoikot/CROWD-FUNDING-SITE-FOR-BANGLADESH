"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import { rememberUnlock } from "@/lib/unlocks";
import { sendEmail } from "@/lib/email";
import { postSoldEmail } from "@/lib/alert-emails";

export type FormState = { error?: string; done?: string } | undefined;

type SaleRow = {
  to_email: string | null;
  creator_name: string;
  creator_username: string;
  buyer_name: string;
  post_title: string;
  amount: number | string;
};

/* Buying one post.

   No money moves yet — the payment gateway is not connected, exactly
   as with memberships and donations — so this records the purchase and
   opens the post. The screen says so plainly rather than pretending a
   payment happened. */
export async function buyPost(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  if (!isSupabaseConfigured()) return { error: "Try again in a moment." };

  const postId = String(formData.get("post_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const email = String(formData.get("email") ?? "").trim().slice(0, 160);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40);

  if (!/^[0-9a-f-]{36}$/i.test(postId))
    return { error: "Could not tell which post that was." };
  if (name.length < 2) return { error: "Give a name to put on the purchase." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { error: "That email address doesn't look right." };

  const { data, error } = await getSupabaseClient().rpc("buy_post_access", {
    p_post: postId,
    p_name: name,
    p_email: email || null,
    p_phone: phone || null,
  });

  if (error) return { error: error.message };
  const key = String(data ?? "");
  if (!key) return { error: "Could not open that post. Please try again." };

  await rememberUnlock(key);

  /* Tell the creator they sold one. Never at the cost of the sale:
     the buyer has paid and the post is open whatever the mail server
     does. */
  try {
    const { data: rows } = await getSupabaseClient().rpc("purchase_alert", {
      p_key: key,
    });
    const sale = (rows as SaleRow[] | null)?.[0];
    if (sale?.to_email) {
      await sendEmail(
        postSoldEmail(
          sale.to_email,
          sale.creator_name,
          sale.creator_username,
          sale.buyer_name,
          sale.post_title,
          Number(sale.amount)
        )
      );
    }
  } catch {
    // The purchase stands either way.
  }

  revalidatePath(`/creator/${String(formData.get("username") ?? "")}`);
  return { done: key };
}
