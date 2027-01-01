"use client";

import { useSyncExternalStore } from "react";
import { PostCard } from "@/components/PostCard";
import {
  subscribeToUnlocks,
  unlockSnapshot,
  serverUnlockSnapshot,
} from "@/lib/unlock-client";
import type { PostTeaser } from "@/lib/memberships";
import type { Engagement } from "@/lib/engagement";

/* A locked post card that opens itself if this reader bought it.

   The page is cached and the same for everyone, so it is sent with the
   card locked. A buyer's browser then asks what it owns and the card
   fills in — a moment later, and only for them. The alternative was
   rendering this page fresh for every visitor on the chance that one
   of them had paid for one post.

   Only used on locked cards. An open post needs none of this and gets
   the plain component, so no JavaScript is spent on it. */

export function UnlockAwarePostCard(props: {
  post: PostTeaser;
  joinHref: string;
  postHref?: string;
  engagement?: Engagement;
  featured?: boolean;
  compact?: boolean;
}) {
  const unlocked = useSyncExternalStore(
    subscribeToUnlocks,
    unlockSnapshot,
    serverUnlockSnapshot
  ).get(props.post.id);

  const post = unlocked
    ? { ...props.post, ...unlocked, locked: false }
    : props.post;

  return <PostCard {...props} post={post} />;
}
