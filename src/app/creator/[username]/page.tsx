import type { Metadata } from "next";
import { SocialIcon, socialBackground } from "@/components/SocialIcon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import type { Campaign, PublicCreator } from "@/lib/types";
import { SOCIAL_PLATFORMS } from "@/lib/types";
import { formatTaka } from "@/lib/format";
import { CampaignCard } from "@/components/CampaignCard";
import { CreatorSupportBox } from "@/components/CreatorSupportBox";
import { CreatorTabs } from "@/components/CreatorTabs";
import { PostCard } from "@/components/PostCard";
import { UnlockAwarePostCard } from "@/components/UnlockAwarePostCard";
import { getEngagementMap } from "@/lib/engagement";
import type { Engagement } from "@/lib/engagement";
import { EmptyState, ButtonLink } from "@/components/ui";
import { SafeImage } from "@/components/SafeImage";
import {
  getTiers,
  getSupporters,
  getPostTeasers,
  type MembershipTier,
  type PublicSupporter,
  type PostTeaser,
} from "@/lib/memberships";

/* Cached, and re-made in the background every minute.

   It used to read the unlock cookie here, to open any post this
   reader had bought — which meant rendering the whole page afresh for
   every visitor on the chance that one of them had paid for one post.
   A locked card now asks for itself, after the page has arrived. */
export const revalidate = 60;

/* The published creator pages, built ahead of time. A [username]
   route is otherwise rendered on demand and not cached, whatever
   revalidate says. Someone who publishes after a build is rendered on
   first request and cached from then on. */
export async function generateStaticParams() {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await getSupabaseClient()
      .from("public_creators")
      .select("username")
      .limit(500);
    if (error || !data) return [];
    return data
      .map((row) => ({ username: row.username as string }))
      .filter((row) => Boolean(row.username));
  } catch {
    return [];
  }
}

const CREATOR_FIELDS = "id, username, display_name, bio, avatar_url";

async function getCreator(username: string): Promise<PublicCreator | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = getSupabaseClient();
    // cover_url / social_links each arrive with a later SQL script.
    const first = await supabase
      .from("public_creators")
      .select(`${CREATOR_FIELDS}, cover_url, social_links`)
      .eq("username", username)
      .maybeSingle();

    let data = first.data;
    let error = first.error;
    if (error) {
      const retry = await supabase
        .from("public_creators")
        .select(CREATOR_FIELDS)
        .eq("username", username)
        .maybeSingle();
      data = retry.data as unknown as typeof data;
      error = retry.error;
    }

    if (error) {
      console.error("Failed to load creator:", error.message);
      return null;
    }
    return data as PublicCreator | null;
  } catch (err) {
    console.error("Supabase connection failed:", err);
    return null;
  }
}

const CAMPAIGN_FIELDS =
  "id, slug, title, title_bn, summary, category, goal_amount, raised_amount, status, cover_image_url, district, campaign_type, is_recurring, created_at";

async function getCreatorCampaigns(creatorId: string): Promise<Campaign[]> {
  try {
    const supabase = getSupabaseClient();
    const run = (fields: string) =>
      supabase
        .from("campaigns")
        .select(fields)
        .eq("creator_id", creatorId)
        .in("status", ["approved", "completed"])
        .order("created_at", { ascending: false });

    let { data, error } = await run(`${CAMPAIGN_FIELDS}, social_links`);
    if (error) ({ data, error } = await run(CAMPAIGN_FIELDS));
    if (error) {
      console.error("Failed to load creator campaigns:", error.message);
      return [];
    }
    return (data ?? []) as unknown as Campaign[];
  } catch (err) {
    console.error("Supabase connection failed:", err);
    return [];
  }
}

// The page supporters buy a cha on: their live creator page if they have
// one, otherwise whatever campaign of theirs is currently running.
function supportTarget(campaigns: Campaign[]): Campaign | null {
  const live = campaigns.filter((c) => c.status === "approved");
  return (
    live.find((c) => c.campaign_type === "creator" && c.is_recurring) ??
    live.find((c) => c.campaign_type === "creator") ??
    live[0] ??
    null
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const creator = await getCreator(username);
  if (!creator) return { title: "Creator not found — Shohay" };
  const name = creator.display_name ?? creator.username;
  const description = creator.bio ?? `Support ${name} on Shohay.`;
  return {
    title: `${name} — Shohay সহায়`,
    description,
    openGraph: {
      title: name,
      description,
      images: creator.cover_url
        ? [creator.cover_url]
        : creator.avatar_url
          ? [creator.avatar_url]
          : undefined,
    },
  };
}

export default async function CreatorProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const creator = await getCreator(username);
  if (!creator) notFound();

  const [campaigns, tiers, supporters, posts] = await Promise.all([
    getCreatorCampaigns(creator.id),
    getTiers(creator.id),
    getSupporters(creator.id),
    getPostTeasers(creator.id, 24),
  ]);

  const name = creator.display_name ?? creator.username;
  const totalRaised = campaigns.reduce(
    (sum, c) => sum + (c.raised_amount ?? 0),
    0
  );
  const target = supportTarget(campaigns);
  const joinHref = `/creator/${creator.username}/join`;

  // Profile links win; anything missing is filled from their campaign.
  const campaignLinks = campaigns.find((c) => c.social_links)?.social_links ?? {};
  const merged = { ...campaignLinks, ...(creator.social_links ?? {}) };
  const socials = SOCIAL_PLATFORMS.filter((p) => merged[p.key]).map((p) => ({
    ...p,
    url: merged[p.key],
  }));

  const joinButton =
    tiers.length > 0 ? (
      <ButtonLink href={joinHref} size="sm" className="shadow-brand">
        Join now
      </ButtonLink>
    ) : target ? (
      <ButtonLink href={`/campaigns/${target.slug}/donate`} size="sm">
        Support
      </ButtonLink>
    ) : null;

  /* The two ways to give, side by side and above everything else.

     This used to be one button that was either monthly or one-off,
     never both — so a creator with tiers never showed a way to give
     once, and a creator with neither showed nothing at all and the
     page had no way to support it anywhere. Each button appears only
     when it can actually do something; a button that leads to a page
     with nothing on it is worse than no button. */
  const lowestTier =
    tiers.length > 0
      ? Math.min(...tiers.map((t) => Number(t.amount) || 0))
      : null;

  const supportActions =
    tiers.length > 0 || target ? (
      <div className="flex flex-wrap gap-3">
        {tiers.length > 0 ? (
          <ButtonLink href={joinHref} className="shadow-brand">
            Support monthly
            {lowestTier ? ` · from ${formatTaka(lowestTier)}` : ""}
          </ButtonLink>
        ) : null}
        {target ? (
          <ButtonLink
            href={`/campaigns/${target.slug}/donate`}
            variant={tiers.length > 0 ? "secondary" : "primary"}
          >
            Give once
          </ButtonLink>
        ) : null}
      </div>
    ) : null;

  const [featured, ...rest] = posts;

  /* One query for every post on the page, rather than one each. Locked
     posts have no public counts, so they are left out. */
  const counts = await getEngagementMap(
    posts.filter((p) => !p.locked).map((p) => p.id)
  );

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 sm:px-6">
      {/* ===== Cover ===== */}
      <div className="-mx-5 overflow-hidden sm:mx-0 sm:mt-6 sm:rounded-3xl">
        <div className="aspect-[3/1] w-full sm:aspect-[4/1]">
          <SafeImage
            src={creator.cover_url}
            alt=""
            className="h-full w-full object-cover"
            fallback={
              <div className="h-full w-full bg-gradient-to-br from-brand-dark via-brand to-brand-light" />
            }
          />
        </div>
      </div>

      {/* ===== Identity ===== */}
      <div className="relative -mt-12 px-1 sm:-mt-14">
        <div className="h-24 w-24 overflow-hidden rounded-full ring-4 ring-background sm:h-28 sm:w-28">
          <SafeImage
            src={creator.avatar_url}
            alt=""
            className="h-full w-full object-cover"
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-brand-tint text-3xl font-bold text-brand-dark">
                {name.charAt(0).toUpperCase()}
              </div>
            }
          />
        </div>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
              {name}
            </h1>
            <p className="mt-1 text-sm text-muted">@{creator.username}</p>
          </div>
          {/* On a phone the button goes below the bio instead, where it
              reads as the next step rather than interrupting the name. */}
          {supportActions ? (
            <div className="hidden shrink-0 sm:block">{supportActions}</div>
          ) : null}
        </div>

        {creator.bio ? (
          <p className="mt-3 max-w-2xl whitespace-pre-line leading-relaxed text-body">
            {creator.bio}
          </p>
        ) : null}

        {socials.length > 0 ? (
          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Follow us on social media ·{" "}
              <span className="font-bengali normal-case">
                সোশ্যাল মিডিয়ায় আমাদের ফলো করুন
              </span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {socials.map((s) => (
                <a
                  key={s.key}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  title={`${name} on ${s.label}`}
                  aria-label={`${name} on ${s.label}`}
                  style={socialBackground(s.key)}
                  className="press flex h-10 w-10 items-center justify-center rounded-full text-white no-underline transition-transform hover:scale-105"
                >
                  <SocialIcon platform={s.key} size={18} />
                </a>
              ))}
            </div>
          </div>
        ) : null}

        {/* Label above, number below. Pill-shaped chips said the same
            things but read as decoration; a figure somebody can compare
            is what makes a page look like it is being run. */}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-4">
          <Stat
            label="Supporters"
            value={supporters.length.toLocaleString("en-US")}
          />
          <Stat label="Posts" value={posts.length.toLocaleString("en-US")} />
          {totalRaised > 0 ? (
            <Stat label="Raised" value={formatTaka(totalRaised)} />
          ) : null}
          {campaigns.length > 0 ? (
            <Stat
              label={campaigns.length === 1 ? "Campaign" : "Campaigns"}
              value={campaigns.length.toLocaleString("en-US")}
            />
          ) : null}
        </dl>

        {supportActions ? (
          <div className="mt-6 sm:hidden [&_a]:w-full">{supportActions}</div>
        ) : null}

        {/* Nothing to give to yet. Say so to whoever owns the page —
            a visitor sees nothing, which is honest, but the creator
            needs to know why their page cannot be supported. */}
        {tiers.length === 0 && !target ? (
          <p className="mt-6 rounded-xl bg-warn-tint px-4 py-3 text-sm leading-relaxed text-warn-ink">
            <b>Nobody can support this page yet.</b>{" "}Add a monthly tier or
            start a campaign, and the buttons appear here.
          </p>
        ) : null}
      </div>

      {/* ===== Sections ===== */}
      <div className="mt-8">
        <CreatorTabs
          action={joinButton}
          tabs={[
            {
              key: "home",
              label: "Home",
              panel: (
                <HomePanel
                  name={name}
                  featured={featured}
                  rest={rest.slice(0, 3)}
                  tiers={tiers}
                  campaigns={campaigns}
                  joinHref={joinHref}
                  postBase={`/creator/${creator.username}/posts`}
                  counts={counts}
                  target={target}
                />
              ),
            },
            posts.length > 0
              ? {
                  key: "posts",
                  label: "Posts",
                  count: posts.length,
                  panel: (
                    /* A list, not a wall of cards: twenty posts fit on
                       a phone instead of three, which is how anyone
                       actually looks for an old post. */
                    <div className="rounded-2xl bg-card px-5 shadow-soft">
                      {posts.map((p) => (
                        <Card
                          key={p.id}
                          post={p}
                          joinHref={joinHref}
                          postHref={`/creator/${creator.username}/posts/${p.id}`}
                          engagement={counts.get(p.id)}
                          compact
                        />
                      ))}
                    </div>
                  ),
                }
              : null,
            campaigns.length > 0
              ? {
                  key: "campaigns",
                  label: "Campaigns",
                  count: campaigns.length,
                  panel: (
                    <div className="grid gap-6 sm:grid-cols-2">
                      {campaigns.map((c) => (
                        <CampaignCard key={c.id} campaign={c} />
                      ))}
                    </div>
                  ),
                }
              : null,
            tiers.length > 0
              ? {
                  key: "membership",
                  label: "Membership",
                  panel: (
                    <MembershipPanel
                      tiers={tiers}
                      joinHref={joinHref}
                      name={name}
                    />
                  ),
                }
              : null,
            supporters.length > 0
              ? {
                  key: "supporters",
                  label: "Supporters",
                  count: supporters.length,
                  panel: <SupporterPanel supporters={supporters} />,
                }
              : null,
          ].filter(Boolean) as {
            key: string;
            label: string;
            count?: number;
            panel: React.ReactNode;
          }[]}
        />
      </div>
    </main>
  );
}

/** One figure in the row under a creator's name. */
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
        {label}
      </dt>
      <dd className="mt-0.5 text-xl font-extrabold leading-none sm:text-2xl">
        {value}
      </dd>
    </div>
  );
}

/* ---------- Panels ---------- */

/* An open post is plain markup. A locked one gets the client wrapper
   that can open it for whoever bought it, so no JavaScript is spent
   on the posts that need none. */
function Card(props: React.ComponentProps<typeof PostCard>) {
  return props.post.locked ? (
    <UnlockAwarePostCard {...props} />
  ) : (
    <PostCard {...props} />
  );
}

function HomePanel({
  name,
  featured,
  rest,
  tiers,
  campaigns,
  joinHref,
  postBase,
  counts,
  target,
}: {
  name: string;
  featured: PostTeaser | undefined;
  rest: PostTeaser[];
  tiers: MembershipTier[];
  campaigns: Campaign[];
  joinHref: string;
  /** Where this creator's posts live, e.g. /creator/rahim/posts */
  postBase: string;
  counts: Map<string, Engagement>;
  target: Campaign | null;
}) {
  const nothingYet =
    !featured && tiers.length === 0 && campaigns.length === 0;

  if (nothingYet) {
    return (
      <EmptyState
        title={`${name} hasn't posted yet`}
        bn="এখনও কিছু পোস্ট করা হয়নি"
        hint="Check back soon, or look through other creators in the meantime."
        action={
          <ButtonLink href="/creators" variant="secondary">
            Discover other creators
          </ButtonLink>
        }
      />
    );
  }

  return (
    <div className="space-y-12">
      {featured ? (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">
            Latest post
          </h2>
          <div
            className={`mt-4 grid gap-5 ${
              target ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" : ""
            }`}
          >
            <Card
              post={featured}
              joinHref={joinHref}
              postHref={`${postBase}/${featured.id}`}
              engagement={counts.get(featured.id)}
              featured
            />
            {target ? (
              <CreatorSupportBox
                campaignId={target.id}
                slug={target.slug}
                creatorName={name}
              />
            ) : null}
          </div>
        </section>
      ) : target ? (
        <section className="max-w-md">
          <CreatorSupportBox
            campaignId={target.id}
            slug={target.slug}
            creatorName={name}
          />
        </section>
      ) : null}

      {rest.length > 0 ? (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">
            Recent posts
          </h2>
          {/* Swipes on a phone, settles into a grid on a laptop. Cards
              this size stacked vertically push everything else off the
              screen. */}
          <div className="scroll-x -mx-5 mt-4 flex snap-x snap-mandatory gap-4 px-5 pb-2 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-3 sm:gap-5 sm:px-0 sm:pb-0">
            {rest.map((p) => (
              <div
                key={p.id}
                className="w-[78vw] shrink-0 snap-start sm:w-auto sm:shrink"
              >
                <Card
                  post={p}
                  joinHref={joinHref}
                  postHref={`${postBase}/${p.id}`}
                  engagement={counts.get(p.id)}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {tiers.length > 0 ? (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">
            Membership
          </h2>
          <div className="mt-4">
            <MembershipPanel tiers={tiers} joinHref={joinHref} name={name} />
          </div>
        </section>
      ) : null}

      {campaigns.length > 0 ? (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">
            Campaigns
          </h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            {campaigns.slice(0, 2).map((c) => (
              <CampaignCard key={c.id} campaign={c} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function MembershipPanel({
  tiers,
  joinHref,
  name,
}: {
  tiers: MembershipTier[];
  joinHref: string;
  name: string;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiers.map((tier) => (
          <Link
            key={tier.id}
            href={`${joinHref}?tier=${tier.id}`}
            className="lift flex flex-col rounded-2xl bg-card p-6 shadow-soft no-underline"
          >
            <span className="text-lg font-bold">{tier.name}</span>
            {tier.name_bn ? (
              <span className="font-bengali mt-0.5 text-sm text-muted">
                {tier.name_bn}
              </span>
            ) : null}
            <span className="mt-3 text-2xl font-extrabold text-brand">
              {formatTaka(Number(tier.amount))}
              <span className="text-sm font-semibold text-muted"> /month</span>
            </span>
            {tier.perks ? (
              <span className="mt-3 flex-1 whitespace-pre-line text-sm leading-relaxed text-body">
                {tier.perks}
              </span>
            ) : null}
            <span className="press mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-white">
              Join
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">
        Monthly support is what lets {name} plan ahead. You can stop any time.
      </p>
    </>
  );
}

function SupporterPanel({ supporters }: { supporters: PublicSupporter[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {supporters.map((s, i) => (
        <li
          key={`${s.supporter_name}-${s.started_at}-${i}`}
          className="rounded-2xl bg-card p-4 shadow-soft"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-tint font-bold text-brand-dark">
              {s.supporter_name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-bold">
                {s.supporter_name}
              </span>
              {s.tier_name ? (
                <span className="block text-xs font-bold text-brand">
                  {s.tier_name}
                </span>
              ) : null}
            </span>
          </div>
          {s.message ? (
            <p className="mt-3 text-sm italic leading-relaxed text-body">
              “{s.message}”
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
