import Link from "next/link";
import { PostMedia, formatClock } from "@/components/PostMedia";
import { SafeImage } from "@/components/SafeImage";
import type { PostTeaser } from "@/lib/memberships";
import type { Engagement } from "@/lib/engagement";
import { behindTheLock, type Audience } from "@/lib/audience";
import { formatTaka } from "@/lib/format";

/* A creator's post.

   A locked post shows its title and date and nothing else — the body,
   the photos and the video never leave the database. That is the point:
   a visitor should see that there is something here worth joining for
   without being handed it. Other sites blur the real picture; not
   sending it at all is a stronger promise and looks the same.

   The compact variant is the list on the Posts tab: a small mosaic
   beside the title, so twenty posts fit on a phone screen instead of
   three. */

/* How much of a post body a card shows before "Read more".

   This is the one number to change if the preview feels too short or
   too long. It is counted in words, not lines, so a card is the same
   height whatever the writing looks like.

   On a narrow phone the column is only about six words wide, so the
   featured card also caps at six lines: whichever limit bites first
   wins, and the card stays short on a phone without being stubby on a
   desktop. The whole post is always one tap away. */
const PREVIEW_WORDS = 60;

function truncateWords(
  text: string,
  limit: number,
): { text: string; cut: boolean } {
  /* The preview runs as one flowing block, with the writer's paragraph
     breaks collapsed to spaces. Keeping them looks worse than losing
     them: a six-line cut that lands on a blank line leaves a "…"
     hanging on a line of its own. The breaks are all still there on the
     post's own page, which is where the post is meant to be read. */
  const flat = text.replace(/\s+/g, " ").trim();
  const words = flat.split(" ");
  if (words.length <= limit) return { text: flat, cut: false };
  return { text: `${words.slice(0, limit).join(" ")}…`, cut: true };
}

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function LockChip({ audience }: { audience: Audience }) {
  const club = audience === "exclusive";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-dark">
      <span aria-hidden="true">{club ? "✦" : "🔒"}</span>{" "}
      {club ? "Exclusive club" : "Supporters only"}
    </span>
  );
}

function Meta({
  post,
  engagement,
}: {
  post: PostTeaser;
  engagement?: Engagement;
}) {
  const clock = formatClock(post.video_seconds);
  const shots = post.image_urls?.length ?? (post.image_url ? 1 : 0);
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
      <span>{when(post.created_at)}</span>
      {/* Only shown once somebody has actually done it. A row of zeroes
          under every post says "nobody comes here". */}
      {engagement && engagement.likes > 0 ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <span aria-hidden="true">♡</span> {engagement.likes}
          </span>
        </>
      ) : null}
      {engagement && engagement.comments > 0 ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <span aria-hidden="true">💬</span> {engagement.comments}
          </span>
        </>
      ) : null}
      {clock ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">▶ {clock}</span>
        </>
      ) : null}
      {shots > 1 ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{shots} photos</span>
        </>
      ) : null}
    </p>
  );
}

/** The first photo, for a small thumbnail — nothing for a locked post. */
function leadPhoto(post: PostTeaser): string | null {
  if (post.locked) return null;
  return post.image_urls?.[0] ?? post.image_url ?? null;
}

/** A post's headline, linked to its own page when there is one.
    Defined out here rather than inside PostCard: a component created
    during render is a new component every pass, which remounts the
    subtree and loses anything inside it. */
function Title({
  href,
  className,
  children,
}: {
  href?: string;
  className: string;
  children: React.ReactNode;
}) {
  if (!href) return <h3 className={className}>{children}</h3>;
  return (
    <h3 className={className}>
      <Link href={href} className="text-foreground no-underline hover:text-brand">
        {children}
      </Link>
    </h3>
  );
}

export function PostCard({
  post,
  joinHref,
  postHref,
  engagement,
  featured = false,
  compact = false,
}: {
  post: PostTeaser;
  joinHref: string;
  /** The post's own page. Titles link to it so a post can be opened,
      shared and linked to on its own. */
  postHref?: string;
  /** Likes and comments so far. Left out on a locked post. */
  engagement?: Engagement;
  featured?: boolean;
  compact?: boolean;
}) {

  /* ---------- compact row, for the Posts tab ---------- */
  if (compact) {
    const lead = leadPhoto(post);
    return (
      <article className="flex items-start gap-4 border-b border-foreground/[0.08] py-4 last:border-0">
        <Link
          href={postHref ?? joinHref}
          aria-hidden="true"
          tabIndex={-1}
          className="relative block h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-track sm:h-20 sm:w-28"
        >
          {lead ? (
            <SafeImage
              src={lead}
              alt=""
              sizes="112px"
              className="h-full w-full object-cover"
              fallback={null}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-brand-tint text-lg">
              <span aria-hidden="true">{post.locked ? "🔒" : "✎"}</span>
            </span>
          )}
          {post.video_url && !post.locked ? (
            <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
              ▶ {formatClock(post.video_seconds) ?? "Video"}
            </span>
          ) : null}
        </Link>

        <div className="min-w-0 flex-1">
          <Title href={postHref} className="text-base font-bold leading-snug">
            {post.title}
          </Title>
          <Meta post={post} engagement={engagement} />
          {post.locked ? (
            <Link
              href={joinHref}
              className="mt-2 inline-block text-xs font-bold text-brand no-underline hover:underline"
            >
              🔒 Unlock this post
            </Link>
          ) : null}
        </div>
      </article>
    );
  }

  /* ---------- locked card ---------- */
  if (post.locked) {
    const inside = behindTheLock(post.locked_photos, post.locked_video);
    return (
      <article className="overflow-hidden rounded-2xl bg-card shadow-soft">
        <div className="relative flex aspect-[16/10] items-center justify-center bg-brand-tint">
          {/* Soft shapes rather than a flat panel, so a locked card reads
              as a thing with something behind it. */}
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-70 [background:radial-gradient(60%_60%_at_25%_25%,var(--brand-light,#5ab98a)_0%,transparent_60%),radial-gradient(50%_50%_at_80%_70%,var(--brand,#1f9d6b)_0%,transparent_60%)]"
          />
          <span className="relative text-4xl" aria-hidden="true">
            🔒
          </span>
        </div>
        <div className="p-5">
          <LockChip audience={post.audience} />
          <Title
            href={postHref}
            className={`mt-2 font-extrabold leading-tight ${
              featured ? "text-2xl" : "text-lg"
            }`}
          >
            {post.title}
          </Title>
          <Meta post={post} engagement={engagement} />
          {inside ? (
            <p className="mt-2 text-sm text-muted">
              {inside.charAt(0).toUpperCase() + inside.slice(1)} inside.
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href={joinHref}
              className="press inline-flex min-h-[44px] items-center rounded-full bg-brand px-5 text-sm font-bold text-white no-underline hover:bg-brand-dark"
            >
              {post.audience === "exclusive" ? "Join the club" : "Become a supporter"}
            </Link>
            {post.price && postHref ? (
              <Link
                href={`${postHref}/unlock`}
                className="press inline-flex min-h-[44px] items-center rounded-full border border-brand px-5 text-sm font-bold text-brand no-underline hover:bg-brand-tint"
              >
                Buy it · {formatTaka(post.price)}
              </Link>
            ) : null}
          </div>
        </div>
      </article>
    );
  }

  /* ---------- open card ---------- */
  const preview = post.body ? truncateWords(post.body, PREVIEW_WORDS) : null;

  return (
    <article className="overflow-hidden rounded-2xl bg-card shadow-soft">
      <PostMedia
        imageUrl={post.image_url}
        imageUrls={post.image_urls}
        videoUrl={post.video_url}
        videoSeconds={post.video_seconds}
        alt={post.title}
      />
      <div className="p-5">
        <Title
          href={postHref}
          className={`font-extrabold leading-tight tracking-[-0.01em] ${
            featured ? "text-2xl sm:text-3xl" : "text-lg"
          }`}
        >
          {post.title}
        </Title>
        <Meta post={post} engagement={engagement} />
        {preview ? (
          <p
            className={`mt-3 text-justify hyphens-auto leading-relaxed text-body ${
              featured ? "line-clamp-6" : "line-clamp-3"
            }`}
          >
            {preview.text}
          </p>
        ) : null}
        {postHref ? (
          <Link
            href={postHref}
            className="mt-3 inline-block text-sm font-bold text-brand no-underline hover:underline"
          >
            {preview?.cut ? "Read more" : "Read the whole post"} →
          </Link>
        ) : null}
      </div>
    </article>
  );
}
