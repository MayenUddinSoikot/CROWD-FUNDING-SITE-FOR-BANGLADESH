import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCreatorByUsername } from "@/lib/creators";
import { getPostById } from "@/lib/memberships";
import { PostVideo } from "@/components/PostVideo";
import { SafeImage } from "@/components/SafeImage";
import { formatClock } from "@/components/PostMedia";
import { ButtonLink } from "@/components/ui";
import { PostLock } from "@/components/PostLock";
import { unlockKeys, unlockedPosts } from "@/lib/unlocks";
import { LikeButton } from "@/components/LikeButton";
import { Comments } from "@/components/Comments";
import { getEngagement, getComments } from "@/lib/engagement";
import { likedPosts } from "./actions";

/* One post, in full.

   The cards on a creator's page show a mosaic and three lines of the
   body; this is where the whole thing lives — every photo at full
   width, the video, and the text unabridged. A locked post still gives
   away only its title and date, because the database view strips the
   rest before it ever reaches here. */

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ username: string; id: string }>;
  searchParams?: Promise<{ key?: string }>;
};

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username, id } = await params;
  const creator = await getCreatorByUsername(username);
  if (!creator) return { title: "Post — Shohay সহায়" };
  const post = await getPostById(creator.id, id);
  if (!post) return { title: "Post — Shohay সহায়" };
  const name = creator.display_name ?? creator.username;
  return {
    title: `${post.title} — ${name} — Shohay সহায়`,
    description: post.locked
      ? `A supporters-only post from ${name}.`
      : (post.body ?? undefined)?.slice(0, 160),
  };
}

export default async function PostPage({ params, searchParams }: Params) {
  const { username, id } = await params;
  const creator = await getCreatorByUsername(username);
  if (!creator) notFound();

  const teaser = await getPostById(creator.id, id);
  if (!teaser) notFound();

  /* A post somebody bought. The key normally rides in a cookie; a
     `?key=` in the address is the same credential, which is what makes
     the link we give them work on another device. */
  const linkKey = (await searchParams)?.key;
  const keys = [
    ...(linkKey && /^[0-9a-f]{32}$/.test(linkKey) ? [linkKey] : []),
    ...(await unlockKeys()),
  ];
  const bought = teaser.locked ? (await unlockedPosts(keys)).get(teaser.id) : undefined;

  // A bought post reads exactly like an open one from here on.
  const post = bought
    ? { ...teaser, ...bought, locked: false as const }
    : teaser;

  const name = creator.display_name ?? creator.username;
  const joinHref = `/creator/${creator.username}/join`;
  const photos =
    post.image_urls && post.image_urls.length > 0
      ? post.image_urls
      : post.image_url
        ? [post.image_url]
        : [];
  const clock = formatClock(post.video_seconds);
  const here = `/creator/${creator.username}/posts/${post.id}`;

  /* A locked post has no public comments by design — the view leaves
     them out — so there is nothing to fetch for one. */
  const [engagement, comments, liked] = post.locked
    ? [{ likes: 0, comments: 0, comments_closed: true }, [], []]
    : await Promise.all([
        getEngagement(post.id),
        getComments(post.id),
        likedPosts([post.id]),
      ]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 sm:px-6">
      {/* Back to the page you came from, named, because a post is often
          the first thing somebody sees of a creator. */}
      <Link
        href={`/creator/${creator.username}`}
        className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand no-underline hover:underline"
      >
        <span aria-hidden="true">←</span>
        <span className="inline-flex items-center gap-2">
          <span className="h-7 w-7 overflow-hidden rounded-full">
            <SafeImage
              src={creator.avatar_url}
              alt=""
              className="h-full w-full object-cover"
              fallback={
                <span className="flex h-full w-full items-center justify-center bg-brand-tint text-xs font-bold text-brand-dark">
                  {name.charAt(0).toUpperCase()}
                </span>
              }
            />
          </span>
          {name}
        </span>
      </Link>

      <article className="mt-5">
        <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.01em] sm:text-4xl">
          {post.title}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
          <span>{when(post.created_at)}</span>
          {clock ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">▶ {clock}</span>
            </>
          ) : null}
          {photos.length > 1 ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{photos.length} photos</span>
            </>
          ) : null}
        </p>

        {post.locked ? (
          <div className="mt-6">
            <PostLock
              audience={post.audience}
              price={post.price}
              photos={post.locked_photos}
              video={post.locked_video}
              creatorName={name}
              joinHref={joinHref}
              unlockHref={`${here}/unlock`}
            />
          </div>
        ) : (
          <>
            {post.video_url ? (
              <div className="mt-6 overflow-hidden rounded-2xl">
                <PostVideo
                  videoUrl={post.video_url}
                  poster={photos[0] ?? null}
                  clock={clock}
                  alt={post.title}
                />
              </div>
            ) : null}

            {post.body ? (
              <div className="mt-6 whitespace-pre-line text-justify hyphens-auto text-lg leading-relaxed text-body">
                {post.body}
              </div>
            ) : null}

            {/* Every photo, full width and in order — the point of
                opening a post rather than reading the card. */}
            {photos.length > 0 ? (
              <div className="mt-8 space-y-3">
                {photos.map((src, i) => (
                  <SafeImage
                    key={src}
                    src={src}
                    alt={
                      photos.length > 1
                        ? `${post.title} — photo ${i + 1} of ${photos.length}`
                        : post.title
                    }
                    sizes="(min-width: 768px) 768px, 100vw"
                    className="w-full rounded-2xl bg-track object-cover"
                    fallback={null}
                  />
                ))}
              </div>
            ) : null}
          </>
        )}
        {!post.locked ? (
          <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-foreground/10 pt-5">
            <LikeButton
              postId={post.id}
              likes={engagement.likes}
              liked={liked.includes(post.id)}
              path={here}
              size="lg"
            />
            <span className="text-sm text-muted">
              {engagement.comments === 0
                ? "No comments yet"
                : `${engagement.comments} comment${engagement.comments === 1 ? "" : "s"}`}
            </span>
          </div>
        ) : null}
      </article>

      {!post.locked ? (
        <Comments
          postId={post.id}
          comments={comments}
          closed={engagement.comments_closed}
          path={here}
        />
      ) : null}

      <div className="mt-12 border-t border-foreground/10 pt-6">
        <ButtonLink href={`/creator/${creator.username}`} variant="secondary">
          All posts from {name}
        </ButtonLink>
      </div>
    </main>
  );
}
