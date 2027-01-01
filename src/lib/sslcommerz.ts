/* SSLCommerz, the payment gateway.

   Two calls matter. One opens a session and hands back a page to send
   the payer to. The other asks SSLCommerz, server to server, whether a
   payment that claims to have happened actually did.

   The second is the one that protects the money. When a payment
   finishes, the payer's own browser is sent back to us carrying the
   result — and a browser can be told to carry anything. Nothing is
   ever marked paid on the strength of that. We take only the val_id
   from it, ask SSLCommerz directly what that id is worth, and check
   the answer says VALID, in taka, for at least the amount we are
   owed, against the transaction we started. */

const SANDBOX = "https://sandbox.sslcommerz.com";
const LIVE = "https://securepay.sslcommerz.com";
const TIMEOUT_MS = 15000;

function base(): string {
  // An override exists so the whole flow can be exercised against a
  // stand-in server. Unset in production, where it must be.
  if (process.env.SSLCOMMERZ_API_BASE) return process.env.SSLCOMMERZ_API_BASE;
  return process.env.SSLCOMMERZ_SANDBOX === "false" ? LIVE : SANDBOX;
}

function credentials(): { id: string; password: string } | null {
  const id = process.env.SSLCOMMERZ_STORE_ID;
  const password = process.env.SSLCOMMERZ_STORE_PASSWORD;
  return id && password ? { id, password } : null;
}

export function paymentsConfigured(): boolean {
  return credentials() !== null;
}

export function inSandbox(): boolean {
  return process.env.SSLCOMMERZ_SANDBOX !== "false";
}

/** A transaction id of ours: short, unique, and safe in a URL. */
export function newTransactionId(): string {
  const stamp = Date.now().toString(36);
  const noise = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  return `SH${stamp}${noise}`.toUpperCase();
}

export type SessionRequest = {
  tranId: string;
  /** Taka, including any tip. */
  amount: number;
  productName: string;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
};

export type SessionResult =
  | { ok: true; url: string }
  | { ok: false; reason: string };

export async function createPaymentSession(
  req: SessionRequest
): Promise<SessionResult> {
  const cred = credentials();
  if (!cred) {
    return { ok: false, reason: "Payments are not connected yet." };
  }

  const form = new URLSearchParams({
    store_id: cred.id,
    store_passwd: cred.password,
    total_amount: req.amount.toFixed(2),
    currency: "BDT",
    tran_id: req.tranId,
    success_url: req.successUrl,
    fail_url: req.failUrl,
    cancel_url: req.cancelUrl,
    ipn_url: req.ipnUrl,
    product_name: req.productName.slice(0, 200),
    product_category: "donation",
    product_profile: "general",
    cus_name: req.customerName.slice(0, 100) || "Shohay donor",
    cus_email: req.customerEmail || "donor@shohay.org",
    cus_phone: req.customerPhone || "01700000000",
    cus_add1: "Bangladesh",
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    shipping_method: "NO",
    num_of_item: "1",
  });

  try {
    const res = await fetch(`${base()}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, reason: `The payment gateway answered ${res.status}.` };
    }
    const data = (await res.json()) as {
      status?: string;
      GatewayPageURL?: string;
      failedreason?: string;
    };
    if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
      return {
        ok: false,
        reason: data.failedreason || "The payment gateway refused to start.",
      };
    }
    return { ok: true, url: data.GatewayPageURL };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return {
      ok: false,
      reason:
        name === "TimeoutError"
          ? "The payment gateway did not answer in time."
          : "Could not reach the payment gateway.",
    };
  }
}

export type Validation =
  | {
      ok: true;
      tranId: string;
      amount: number;
      currency: string;
      method: string | null;
      bankTranId: string | null;
    }
  | { ok: false; reason: string };

/* Ask SSLCommerz what a val_id is actually worth.

   This returns the gateway's own account of the payment. Whether that
   covers what is owed is settled in the database, against the row
   that knows the amount — not here, where the number would have to be
   fetched and carried around first. */
export async function validatePayment(
  valId: string,
  expectedTranId: string
): Promise<Validation> {
  const cred = credentials();
  if (!cred) return { ok: false, reason: "Payments are not connected." };
  if (!/^[A-Za-z0-9._-]{4,80}$/.test(valId)) {
    return { ok: false, reason: "That payment reference is not valid." };
  }

  const query = new URLSearchParams({
    val_id: valId,
    store_id: cred.id,
    store_passwd: cred.password,
    format: "json",
  });

  try {
    const res = await fetch(
      `${base()}/validator/api/validationserverAPI.php?${query}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" }
    );
    if (!res.ok) {
      return { ok: false, reason: `The gateway answered ${res.status}.` };
    }
    const data = (await res.json()) as Record<string, unknown>;

    const status = String(data.status ?? "");
    if (status !== "VALID" && status !== "VALIDATED") {
      return { ok: false, reason: `The gateway reports this as ${status || "unknown"}.` };
    }

    const currency = String(data.currency ?? "");
    if (currency !== "BDT") {
      return { ok: false, reason: `Paid in ${currency}, not taka.` };
    }

    const tranId = String(data.tran_id ?? "");
    if (tranId !== expectedTranId) {
      return { ok: false, reason: "That payment belongs to another donation." };
    }

    const amount = Number(data.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, reason: "The gateway reported no amount." };
    }

    return {
      ok: true,
      tranId,
      amount,
      currency,
      method: (data.card_type as string) || null,
      bankTranId: (data.bank_tran_id as string) || null,
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return {
      ok: false,
      reason:
        name === "TimeoutError"
          ? "The gateway did not answer in time."
          : "Could not reach the gateway to check the payment.",
    };
  }
}
