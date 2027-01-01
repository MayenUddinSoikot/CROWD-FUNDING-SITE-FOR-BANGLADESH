import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import { validatePayment } from "@/lib/sslcommerz";

/* Turning "the gateway says it paid" into "this donation is paid".

   Shared by the two ways SSLCommerz tells us: the payer's browser
   coming back to the success URL, and the IPN call server to server.
   Either may arrive first, both may arrive, and either may be
   retried, so this has to be safe to run more than once — which it is,
   because the database only ever moves a row out of 'initiated'. */

export type Settlement =
  | { ok: true; changed: boolean }
  | { ok: false; reason: string };

export async function settleFromGateway(
  tranId: string,
  valId: string
): Promise<Settlement> {
  if (!isSupabaseConfigured()) return { ok: false, reason: "Not configured." };
  if (!tranId || !valId) return { ok: false, reason: "Missing payment details." };

  // Ask SSLCommerz directly. Nothing the browser carried is trusted
  // beyond the two ids, and even those are checked against each other.
  const check = await validatePayment(valId, tranId);
  if (!check.ok) return { ok: false, reason: check.reason };

  const { data, error } = await getSupabaseClient().rpc("settle_donation", {
    p_tran_id: tranId,
    p_val_id: valId,
    p_paid_amount: check.amount,
    p_method: check.method,
    p_bank_tran: check.bankTranId,
  });
  if (error) return { ok: false, reason: error.message };

  const result = (data ?? {}) as { changed?: boolean };
  return { ok: true, changed: Boolean(result.changed) };
}

export async function markFailed(tranId: string, reason: string): Promise<void> {
  if (!isSupabaseConfigured() || !tranId) return;
  try {
    await getSupabaseClient().rpc("fail_donation", {
      p_tran_id: tranId,
      p_reason: reason.slice(0, 200),
    });
  } catch {
    // The donation simply stays 'initiated', which is the truth.
  }
}
