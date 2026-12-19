import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCreatorByUsername } from "@/lib/creators";
import { getPostById } from "@/lib/memberships";
import { unlockKeys, unlockedPosts } from "@/lib/unlocks";
import { behindTheLock } from "@/lib/audience";
import { formatTaka } from "@/lib/format";
import { CREATOR_FEE_PCT } from "@/lib/fees";
import { UnlockForm } from "./UnlockForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Unlock this post — Shohay সহায়",
  robots: { index: false, follow: false },
};

type Params = { params: Promise<{ username: string; id: string }> };

export default async function UnlockPage({ params }: Params) {
  const { username, id } = await params;
  const creator = await getCreatorByUsername(username);
  if (!creator) notFound();

  const post = await getPostById(creator.id, id);
  if (!post) notFound();

  const here = `/creator/${creator.username}/posts/${post.id}`;

  // Nothing to sell: there is nothing for this page to do.
  if (!post.locked || !post.price) redirect(here);

  /* Already bought — including the moment just after buying it. Say so
     and hand over the permanent link, rather than bouncing them to the
     post: the link is the thing that outlives a cleared cookie, and a
     redirect is how they would never see it. */
  const mine = (await unlockedPosts(await unlockKeys())).get(post.id);

  const name = creator.display_name ?? creator.username;
  const inside = behindTheLock(post.locked_photos, post.locked_video);

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-5 pb-20 sm:px-6">
      <Link
        href={here}
        className="mt-6 inline-block text-sm font-bold text-brand no-underline hover:underline"
      >
        ← Back to the post
      </Link>

      <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">
        Buy this one post
      </h1>
      <p className="mt-2 leading-relaxed text-body">
        <b>{post.title}</b> by {name}.{" "}
        {inside ? `${inside.charAt(0).toUpperCase() + inside.slice(1)} inside. ` : ""}
        One payment of {formatTaka(post.price)} and it is yours to read — no
        monthly commitment.
      </p>
      <p className="mt-2 text-sm text-muted">
        {name} keeps{" "}
        {formatTaka(Math.round(post.price * (1 - CREATOR_FEE_PCT / 100)))} of
        it; Shohay takes {CREATOR_FEE_PCT}%.
      </p>

      <div className="mt-6">
        {mine ? (
          <div className="rounded-2xl bg-brand-tint p-6 text-center">
            <p className="text-3xl" aria-hidden="true">
              ✓
            </p>
            <p className="mt-2 text-lg font-bold text-brand-dark">
              You already have this one.
            </p>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-brand-dark">
              Keep this link. It opens the post on any device, even if you
              clear your browser.
            </p>
            <p className="mt-3 break-all rounded-xl bg-card px-4 py-3 text-xs">
              {`${here}?key=${mine.access_key}`}
            </p>
            <Link
              href={here}
              className="press mt-5 inline-flex min-h-[44px] items-center rounded-full bg-brand px-6 text-sm font-bold text-white no-underline"
            >
              Read it now →
            </Link>
          </div>
        ) : (
          <UnlockForm
            postId={post.id}
            username={creator.username}
            price={post.price}
          />
        )}
      </div>

      <p className="mt-6 text-center text-sm text-muted">
        Want everything they post?{" "}
        <Link
          href={`/creator/${creator.username}/join`}
          className="font-bold text-brand hover:underline"
        >
          Support {name} monthly
        </Link>
      </p>
    </main>
  );
}
