"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import { PostEditForm } from "../supporters/Forms";
import { removePost } from "../supporters/actions";

export type EditablePost = {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  video_url: string | null;
  video_seconds: number | null;
  members_only: boolean;
  created_at: string;
};

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function PostRow({
  post,
  userId,
}: {
  post: EditablePost;
  userId: string;
}) {
  const [editing, setEditing] = useState(false);
  const shots = post.image_urls?.length
    ? post.image_urls
    : post.image_url
      ? [post.image_url]
      : [];
  const bits = [
    shots.length === 1 ? "1 photo" : shots.length > 1 ? `${shots.length} photos` : null,
    post.video_url ? "Video" : null,
  ].filter(Boolean);

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          {shots[0] ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={shots[0]}
              alt=""
              className="h-14 w-20 shrink-0 rounded-lg bg-track object-cover"
            />
          ) : null}
          <span className="min-w-0">
            <span className="block truncate font-semibold">{post.title}</span>
            <span className="text-xs text-muted">
              {when(post.created_at)} ·{" "}
              {post.members_only ? "Supporters only" : "Public"}
              {bits.length > 0 ? ` · ${bits.join(" · ")}` : ""}
            </span>
          </span>
        </div>

        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            className="press min-h-[40px] rounded-full border border-foreground/15 px-4 text-xs font-bold hover:border-brand hover:text-brand"
          >
            {editing ? "Close" : "Edit"}
          </button>
          <form action={removePost}>
            <input type="hidden" name="id" value={post.id} />
            <button
              type="submit"
              className="press min-h-[40px] rounded-full border border-foreground/15 px-4 text-xs font-bold hover:border-accent hover:text-accent"
            >
              Delete
            </button>
          </form>
        </div>
      </div>

      {editing ? (
        <PostEditForm
          userId={userId}
          post={post}
          onDone={() => setEditing(false)}
        />
      ) : null}
    </Card>
  );
}
