"use client";

import { useActionState, useState } from "react";
import { deleteMyAccount } from "@/app/account/delete-actions";
import { formatTaka } from "@/lib/format";

/* Closing an account, with the consequences said plainly before the
   button rather than in a dialog after it.

   It opens closed. Nobody arrives at their dashboard meaning to do
   this, and a delete button sitting open under the page is how it
   happens by accident. Typing DELETE is the second lock. */

export function DeleteAccount({ owed = 0 }: { owed?: number }) {
  const [state, action, pending] = useActionState(deleteMyAccount, undefined);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");

  if (!open) {
    return (
      <section className="mt-10 border-t border-foreground/10 pt-6">
        <h2 className="text-sm font-bold text-muted">Close this account</h2>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
          Deletes your page, your posts, your messages and your payout
          details, for good.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="press mt-3 inline-flex min-h-[40px] items-center rounded-full border border-foreground/20 px-4 text-sm font-bold text-muted hover:border-accent hover:text-accent"
        >
          Close my account
        </button>
      </section>
    );
  }

  return (
    <section className="mt-10 rounded-2xl border border-accent/40 bg-accent/[0.04] p-5">
      <h2 className="text-lg font-bold text-accent">Close my account</h2>

      <p className="mt-2 text-sm font-bold">This is permanent.</p>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-body">
        <li>
          <b>Deleted:</b> your creator page, every post, your club messages,
          your membership tiers, your payout details and the ID you uploaded.
        </li>
        <li>
          <b>Deleted:</b> any campaign of yours that never received a
          donation.
        </li>
        <li>
          <b>Kept:</b> a campaign that did receive donations stays as a record
          of that money, closed, with your name and details removed. We cannot
          delete it — the people who gave to it have a record too.
        </li>
        <li>
          <b>Kept:</b> the donations themselves, with nobody&rsquo;s name on
          them. We are required to keep the financial record.
        </li>
      </ul>

      {owed > 0 ? (
        <div className="mt-4 rounded-xl border border-warn-ink/20 bg-warn-tint px-4 py-3">
          <p className="text-sm font-bold text-warn-ink">
            You are still owed {formatTaka(owed)}.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-warn-ink">
            That money belongs to the people your campaign was for, so closing
            your account does not cancel it. We will keep <b>only</b> what it
            takes to pay you — the name, phone and account number on your
            payout details — and a note for our team to settle it. Your ID
            document is deleted with everything else.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-warn-ink">
            If you would rather be paid first, write to us before closing.
          </p>
        </div>
      ) : null}

      <form action={action} className="mt-5">
        <label className="block text-sm font-bold" htmlFor="confirm-delete">
          Type <span className="font-mono text-accent">DELETE</span> to confirm
        </label>
        <input
          id="confirm-delete"
          name="confirm"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className="mt-1 w-full max-w-[16rem] rounded-xl border border-foreground/20 bg-card px-4 py-2.5 outline-none focus:border-accent"
        />

        {state?.error ? (
          <p className="mt-3 rounded-xl bg-accent/10 px-4 py-3 text-sm text-accent">
            {state.error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending || typed.trim() !== "DELETE"}
            className="press inline-flex min-h-[44px] items-center rounded-full bg-accent px-6 text-sm font-bold text-white disabled:opacity-40"
          >
            {pending ? "Closing…" : "Close my account for good"}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setTyped("");
            }}
            className="press inline-flex min-h-[44px] items-center rounded-full border border-foreground/20 px-5 text-sm font-bold"
          >
            Keep my account
          </button>
        </div>
      </form>
    </section>
  );
}
