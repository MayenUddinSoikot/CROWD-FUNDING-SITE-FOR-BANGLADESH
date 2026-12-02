"use client";

import { useActionState, useState } from "react";
import { toggleLike } from "@/app/creator/[username]/posts/[id]/actions";
import type { LikeState } from "@/app/creator/[username]/posts/[id]/actions";

/* The heart.

   It shows the new number the moment it is pressed rather than waiting
   for the server, because a like that takes a second to appear feels
   broken. If the server disagrees, its answer replaces the guess. */

export function LikeButton({
  postId,
  likes,
  liked,
  path,
  size = "sm",
}: {
  postId: string;
  likes: number;
  liked: boolean;
  /** Which page to refresh once the server has it. */
  path: string;
  size?: "sm" | "lg";
}) {
  const [state, action, pending] = useActionState<LikeState | undefined, FormData>(
    toggleLike,
    undefined
  );
  const [guess, setGuess] = useState<{ liked: boolean; likes: number } | null>(
    null
  );

  // Server answer wins; otherwise our own guess; otherwise what the page
  // was rendered with.
  const now = state ?? guess ?? { liked, likes };
  const big = size === "lg";

  return (
    <form
      action={action}
      onSubmit={() => setGuess({ liked: !now.liked, likes: now.likes + (now.liked ? -1 : 1) })}
      className="inline"
    >
      <input type="hidden" name="post_id" value={postId} />
      <input type="hidden" name="liked" value={now.liked ? "1" : "0"} />
      <input type="hidden" name="likes" value={now.likes} />
      <input type="hidden" name="path" value={path} />
      <button
        type="submit"
        disabled={pending}
        aria-pressed={now.liked}
        aria-label={
          now.liked ? "Remove your like" : "Like this post"
        }
        className={`press inline-flex items-center gap-1.5 rounded-full font-bold transition disabled:opacity-60 ${
          big
            ? "min-h-[44px] border border-foreground/15 px-4 text-sm hover:border-accent"
            : "text-xs text-muted hover:text-accent"
        } ${now.liked ? "text-accent" : ""}`}
      >
        <span aria-hidden="true" className={big ? "text-base" : ""}>
          {now.liked ? "♥" : "♡"}
        </span>
        <span className="tabular-nums">{now.likes}</span>
        {big ? (
          <span className="font-medium">
            {now.likes === 1 ? "like" : "likes"}
          </span>
        ) : null}
      </button>
      {state?.error ? (
        <span role="alert" className="ml-2 text-xs text-accent">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
