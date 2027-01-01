"use client";

import { useEffect } from "react";

/* Handing the payer over to SSLCommerz.

   The browser is sent on by script, and the same address is on screen
   as a button. If the automatic hop is blocked — an in-app browser
   inside Facebook or Messenger, which is how a lot of Bangladeshi
   donors arrive — the button is still there and still works.

   The effect only navigates. It sets no state, so it does not run
   against this project's rule about state in effects. */

export function PayRedirect({ url }: { url: string }) {
  useEffect(() => {
    window.location.assign(url);
  }, [url]);

  return (
    <div className="rounded-2xl bg-brand-tint p-6 text-center">
      <p className="text-lg font-bold text-brand-dark">
        Taking you to the payment page…
      </p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-brand-dark">
        bKash, Nagad, cards and bank. Your donation is recorded but not
        collected until you finish there.
      </p>
      <a
        href={url}
        className="press mt-5 inline-flex min-h-[44px] items-center rounded-full bg-brand px-6 text-sm font-bold text-white no-underline"
      >
        Continue to payment →
      </a>
      <p className="mt-3 text-xs text-brand-dark/70">
        Not moving? Tap the button.
      </p>
    </div>
  );
}
