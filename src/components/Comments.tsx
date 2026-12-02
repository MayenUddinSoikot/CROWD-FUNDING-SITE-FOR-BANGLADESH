"use client";

import { useActionState, useState } from "react";
import { addComment } from "@/app/creator/[username]/posts/[id]/actions";
import type { PostComment } from "@/lib/engagement";

/* The comments under a post.

   No account, same as giving: a name and what you want to say. The
   name is whatever somebody types, so it is shown as a name and never
   as an identity — no avatar, no link, nothing that implies Shohay has
   checked who they are. */

function when(iso: string): string {
  const then = new Date(iso).getTime();
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function initial(name: string): string {
  const ch = name.trim().charAt(0);
  return ch ? ch.toUpperCase() : "?";
}

export function Comments({
  postId,
  comments,
  closed,
  path,
}: {
  postId: string;
  comments: PostComment[];
  closed: boolean;
  path: string;
}) {
  const [state, action, pending] = useActionState(addComment, undefined);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");

  // Clear the box after a successful post, without an effect: the token
  // differs per comment so two in a row both clear.
  const [lastSaved, setLastSaved] = useState<string | undefined>(undefined);
  if (state?.saved && state.saved !== lastSaved) {
    setLastSaved(state.saved);
    setBody("");
  }

  return (
    <section className="mt-12 border-t border-foreground/10 pt-8">
      <h2 className="text-xl font-bold">
        {comments.length === 0
          ? "Comments"
          : `${comments.length} comment${comments.length === 1 ? "" : "s"}`}
      </h2>

      {comments.length > 0 ? (
        <ul className="mt-5 space-y-5">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-sm font-bold text-brand-dark"
              >
                {initial(c.author_name)}
              </span>
              <div className="min-w-0">
                <p className="text-sm">
                  <b>{c.author_name}</b>{" "}
                  <span className="text-muted">· {when(c.created_at)}</span>
                </p>
                <p className="mt-1 whitespace-pre-line leading-relaxed text-body">
                  {c.body}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {closed ? (
        <p className="mt-6 rounded-xl bg-background px-4 py-3 text-sm text-muted">
          Comments are closed on this post.
        </p>
      ) : (
        <form action={action} className="mt-8">
          <input type="hidden" name="post_id" value={postId} />
          <input type="hidden" name="path" value={path} />

          <label className="block text-sm font-semibold" htmlFor="c-name">
            Your name
          </label>
          <input
            id="c-name"
            name="author_name"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What should we call you?"
            className="field-ring mt-1 w-full rounded-xl border border-foreground/15 bg-card px-4 py-3 text-base outline-none"
          />

          <label className="mt-3 block text-sm font-semibold" htmlFor="c-body">
            Your comment
          </label>
          <textarea
            id="c-body"
            name="body"
            required
            rows={3}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="field-ring mt-1 w-full rounded-xl border border-foreground/15 bg-card px-4 py-3 text-base outline-none"
          />
          <p className="mt-1 text-xs text-muted">
            {body.length}/1000 · Anyone can read this. No account needed.
          </p>

          {state?.error ? (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-accent-tint px-4 py-3 text-sm font-medium text-accent-ink"
            >
              {state.error}
            </p>
          ) : null}
          {state?.done ? (
            <p className="mt-3 text-sm font-semibold text-brand">
              {state.done}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="press mt-4 inline-flex min-h-[44px] items-center rounded-full bg-brand px-6 text-sm font-bold text-white hover:bg-brand-dark disabled:bg-foreground/20 disabled:text-foreground/50"
          >
            {pending ? "Posting…" : "Post comment"}
          </button>
        </form>
      )}
    </section>
  );
}
