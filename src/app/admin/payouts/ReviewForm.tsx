"use client";

import { useActionState } from "react";
import { setPayoutStatus } from "./actions";
import type { PayoutStatus } from "@/lib/payout";

/* The three things an admin can do to one person's payout details.
   The note is only compulsory when sending it back, because that is
   the only verdict the person has to act on. */
export function ReviewForm({
  userId,
  status,
}: {
  userId: string;
  status: PayoutStatus;
}) {
  const [state, action, pending] = useActionState(setPayoutStatus, undefined);

  return (
    <form action={action} className="mt-4 border-t border-foreground/10 pt-4">
      <input type="hidden" name="user_id" value={userId} />
      <label className="block text-sm font-semibold">
        Note to them{" "}
        <span className="font-normal opacity-60">
          (required if you send it back)
        </span>
        <input
          name="note"
          placeholder="The name on the bKash account doesn't match the NID."
          className="mt-1 w-full rounded-xl border border-foreground/20 bg-card px-4 py-2.5 outline-none focus:border-brand"
        />
      </label>

      <div className="mt-3 flex flex-wrap gap-2">
        {status !== "locked" ? (
          <button
            type="submit"
            name="status"
            value="locked"
            disabled={pending}
            className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
          >
            🔒 Checked — lock it
          </button>
        ) : (
          <button
            type="submit"
            name="status"
            value="submitted"
            disabled={pending}
            className="rounded-full border border-foreground/20 px-5 py-2 text-sm font-semibold hover:border-brand hover:text-brand disabled:opacity-50"
          >
            Unlock for editing
          </button>
        )}
        <button
          type="submit"
          name="status"
          value="rejected"
          disabled={pending}
          className="rounded-full border border-accent/40 px-5 py-2 text-sm font-semibold text-accent hover:bg-accent/10 disabled:opacity-50"
        >
          Send back
        </button>
      </div>

      {state?.error ? (
        <p className="mt-2 text-sm text-accent">{state.error}</p>
      ) : null}
      {state?.done ? (
        <p className="mt-2 text-sm font-semibold text-brand">{state.done}</p>
      ) : null}
    </form>
  );
}
