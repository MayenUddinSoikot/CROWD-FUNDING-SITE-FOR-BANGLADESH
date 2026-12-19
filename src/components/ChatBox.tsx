"use client";

import { useActionState, useState } from "react";
import { MAX_MESSAGE } from "@/lib/club";

/* The box you type into.

   It clears itself by comparing the token the action returns with the
   last one it saw, during render — an effect would run a frame late,
   and this project's lint rules forbid setting state in one.

   It clears only the words it actually sent. A send over a slow
   connection takes long enough to start typing the next message
   during it, and wiping the box on every save would throw those
   words away. */

type State = { error?: string; saved?: string; sent?: string } | undefined;

export function ChatBox({
  action,
  hidden,
  placeholder,
}: {
  action: (prev: State, formData: FormData) => Promise<State>;
  /** Whatever identifies the thread — a membership id, or a key. */
  hidden: Record<string, string>;
  placeholder: string;
}) {
  const [state, submit, pending] = useActionState(action, undefined);
  const [body, setBody] = useState("");
  const [lastSaved, setLastSaved] = useState<string | undefined>(undefined);

  if (state?.saved && state.saved !== lastSaved) {
    setLastSaved(state.saved);
    if (state.sent === undefined || body === state.sent) setBody("");
  }

  return (
    <form action={submit} className="border-t border-foreground/10 pt-3">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="flex items-end gap-2">
        <textarea
          name="body"
          rows={2}
          maxLength={MAX_MESSAGE}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={placeholder}
          className="min-h-[46px] w-full resize-y rounded-2xl border border-foreground/20 bg-card px-4 py-2.5 text-sm outline-none focus:border-brand"
        />
        <button
          type="submit"
          disabled={pending || body.trim().length === 0}
          className="press inline-flex h-[46px] shrink-0 items-center rounded-full bg-brand px-5 text-sm font-bold text-white disabled:opacity-40"
        >
          {pending ? "…" : "Send"}
        </button>
      </div>
      {state?.error ? (
        <p className="mt-2 text-sm text-accent">{state.error}</p>
      ) : null}
      {body.length > MAX_MESSAGE - 200 ? (
        <p className="mt-1 text-right text-xs text-muted">
          {MAX_MESSAGE - body.length} characters left
        </p>
      ) : null}
    </form>
  );
}
