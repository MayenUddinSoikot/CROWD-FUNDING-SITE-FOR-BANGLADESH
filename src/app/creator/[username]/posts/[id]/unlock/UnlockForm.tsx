"use client";

import { useActionState } from "react";
import { buyPost } from "./actions";
import { Button } from "@/components/ui";
import { formatTaka } from "@/lib/format";

const inputClass =
  "mt-1 w-full rounded-xl border border-foreground/20 bg-card px-4 py-2.5 outline-none focus:border-brand";

/* Just the form. On a successful purchase the page itself re-renders
   and shows the "you already have this" panel with the permanent link,
   so a second success message here would only be a race against it. */
export function UnlockForm({
  postId,
  username,
  price,
}: {
  postId: string;
  username: string;
  price: number;
}) {
  const [state, action, pending] = useActionState(buyPost, undefined);

  return (
    <form action={action} className="rounded-2xl bg-card p-5 shadow-soft">
      <input type="hidden" name="post_id" value={postId} />
      <input type="hidden" name="username" value={username} />

      <label className="block text-sm font-bold">
        Your name
        <input name="name" required className={inputClass} />
      </label>

      <label className="mt-4 block text-sm font-bold">
        Email <span className="font-normal text-muted">(optional)</span>
        <input name="email" type="email" className={inputClass} />
        <span className="mt-1 block text-xs font-normal text-muted">
          So we can send you the link again if you lose it.
        </span>
      </label>

      <label className="mt-4 block text-sm font-bold">
        Phone <span className="font-normal text-muted">(optional)</span>
        <input name="phone" inputMode="tel" className={inputClass} />
      </label>

      {state?.error ? (
        <p className="mt-4 rounded-xl bg-accent/10 px-4 py-3 text-sm text-accent">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="mt-5" full>
        {pending ? "Opening…" : `Unlock for ${formatTaka(price)}`}
      </Button>

      <p className="mt-3 text-center text-xs leading-relaxed text-muted">
        <b>No money is taken yet.</b> Card and bKash payments are still being
        connected, so this records the purchase and opens the post. You will
        not be charged.
      </p>
    </form>
  );
}
