import { NextRequest, NextResponse } from "next/server";
import { settleFromGateway, markFailed } from "@/lib/settle";

/* Where SSLCommerz sends the payer back, and where it calls us.

   One handler for all four outcomes, told apart by ?on= in the URL we
   gave the gateway when the session opened. Success and failure are
   browser redirects, so they end in a redirect; the IPN is a machine
   talking to a machine, so it ends in plain text.

   Nothing here believes the request. A browser can be told to post
   anything to this address, so the only things taken from it are the
   two ids, and those are checked with SSLCommerz before a taka moves
   anywhere. */

export const dynamic = "force-dynamic";

type Outcome = "success" | "fail" | "cancel" | "ipn";

function read(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function handle(req: NextRequest): Promise<NextResponse> {
  const url = new URL(req.url);
  const on = (url.searchParams.get("on") ?? "success") as Outcome;
  const slug = url.searchParams.get("c") ?? "";

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    form = new FormData();
  }

  const tranId = read(form, "tran_id") || url.searchParams.get("tran_id") || "";
  const valId = read(form, "val_id");
  const back = slug ? `/campaigns/${slug}` : "/campaigns";

  if (on === "cancel") {
    await markFailed(tranId, "The payer cancelled.");
    return NextResponse.redirect(new URL(`${back}?payment=cancelled`, req.url), 303);
  }

  if (on === "fail") {
    await markFailed(tranId, read(form, "error") || "The gateway reported a failure.");
    return NextResponse.redirect(new URL(`${back}?payment=failed`, req.url), 303);
  }

  const settled = await settleFromGateway(tranId, valId);

  if (on === "ipn") {
    // SSLCommerz retries an IPN that does not answer 200, which is
    // what we want when our own side was the thing that broke.
    return new NextResponse(settled.ok ? "OK" : `RETRY: ${settled.reason}`, {
      status: settled.ok ? 200 : 500,
      headers: { "content-type": "text/plain" },
    });
  }

  if (!settled.ok) {
    console.error("Payment could not be confirmed:", settled.reason);
    return NextResponse.redirect(new URL(`${back}?payment=unconfirmed`, req.url), 303);
  }
  return NextResponse.redirect(new URL(`${back}?payment=thanks`, req.url), 303);
}

export async function POST(req: NextRequest) {
  return handle(req);
}

// SSLCommerz posts, but a payer who reloads the page arrives by GET.
export async function GET(req: NextRequest) {
  return handle(req);
}
