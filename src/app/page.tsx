import Link from "next/link";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/anon";
import type { Campaign, CampaignCategory, SiteMedia } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/types";
import { MediaFrame } from "@/components/MediaTile";
import { ButtonLink, Card, EmptyState, SectionHeading } from "@/components/ui";
import { CreatorCard } from "@/components/CreatorCard";
import { HeroCarousel } from "@/components/HeroCarousel";
import type { HeroSlide } from "@/components/HeroCarousel";
import { SafeImage } from "@/components/SafeImage";
import { Reveal } from "@/components/Reveal";
import { PhotoMosaic } from "@/components/PhotoMosaic";
import type { MosaicTile } from "@/components/PhotoMosaic";
import { getSiteContent, getHiddenSections, text } from "@/lib/site-content";
import { DashboardPreview } from "@/components/DashboardPreview";
import { getCreators } from "@/lib/creators";

/* Re-made in the background every minute instead of rendered from
   scratch for every visitor. The totals move slowly enough that a
   minute is not noticeable, and this page is where most people land. */
export const revalidate = 60;

const CAMPAIGN_FIELDS =
  "id, slug, title, title_bn, summary, summary_bn, story, story_bn, category, goal_amount, raised_amount, status, cover_image_url, beneficiary_name, district, is_recurring, cycle_days, cycle_anchor, ends_at, created_at";

async function getCampaigns(
  category: CampaignCategory | null
): Promise<Campaign[] | null> {
  if (!isSupabaseConfigured()) return null;

  // Never crash the page on a bad connection — fall back to the
  // "database not connected" notice instead.
  try {
    const supabase = getSupabaseClient();
    const run = (fields: string) => {
      let q = supabase
        .from("campaigns")
        .select(fields)
        .in("status", ["approved", "completed"])
        .order("created_at", { ascending: false });
      if (category) q = q.eq("category", category);
      return q;
    };

    // campaign_no exists only after campaign-ids.sql — fall back safely.
    let { data, error } = await run(`${CAMPAIGN_FIELDS}, campaign_no`);
    if (error) ({ data, error } = await run(CAMPAIGN_FIELDS));
    if (error) {
      console.error("Failed to load campaigns:", error.message);
      return null;
    }
    return data as unknown as Campaign[];
  } catch (err) {
    console.error("Supabase connection failed:", err);
    return null;
  }
}

// Photos and videos Shohay placed itself. Empty until an admin adds
// some, and silently empty if site-media.sql hasn't been run.
async function getSiteMedia(): Promise<SiteMedia[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("site_media")
      .select("id, slot, media_type, url, title, subtitle, link_url, position, published")
      .eq("published", true)
      /* created_at breaks the tie. Slides added without a position all
         sit at 0, and ordering by position alone then leaves the order
         up to the database — so the hero could deal its slides in a
         different order on different page loads. */
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) return [];
    return (data ?? []) as SiteMedia[];
  } catch {
    return [];
  }
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const activeCategory =
    category && category in CATEGORY_LABELS
      ? (category as CampaignCategory)
      : null;

  const [campaigns, siteMedia, creators, content, hidden] = await Promise.all([
    getCampaigns(activeCategory),
    getSiteMedia(),
    getCreators(8),
    getSiteContent(),
    getHiddenSections(),
  ]);
  const t = (key: string) => text(content, key);

  /* Faces for the mosaic. Shohay's own creators the moment there are
     any; until then, free photographs of Bangladesh carrying a credit
     rather than an invented name. */
  const STOCK_TILES: MosaicTile[] = [
    {
      id: "s1",
      url: "https://images.unsplash.com/photo-1607710577593-5c806a0dc7b9?w=900&q=75&auto=format&fit=crop",
      credit: "Photo: Ehteshamul Haque Adit",
    },
    {
      id: "s2",
      url: "https://images.unsplash.com/photo-1634019062601-49e0b65c669e?w=900&q=75&auto=format&fit=crop",
      credit: "Photo: Mashiur Rahman, Barishal",
    },
    {
      id: "s3",
      url: "https://images.unsplash.com/photo-1615560480284-64ad1051fc4e?w=900&q=75&auto=format&fit=crop",
      credit: "Photo: Mohammad Samir",
    },
    {
      id: "s4",
      url: "https://images.unsplash.com/photo-1722285789347-d780539ddfa0?w=900&q=75&auto=format&fit=crop",
      credit: "Photo: Shariar Kabir",
    },
  ];
  /* Photos Shohay put there itself, from /admin/homepage. These win
     over everything else: if someone has chosen the pictures for this
     band, show those. */
  const chosenTiles: MosaicTile[] = siteMedia
    .filter((m) => m.slot === "faces" && m.media_type === "image")
    .map((m) => ({
      id: m.id,
      url: m.url,
      name: m.title,
      href: m.link_url,
      credit: m.subtitle,
    }));

  const creatorTiles: MosaicTile[] = creators
    .filter((c) => c.avatar_url || c.cover_url)
    .slice(0, 4)
    .map((c) => ({
      id: c.id,
      url: (c.cover_url || c.avatar_url) as string,
      name: c.display_name ?? c.username,
      href: `/creator/${c.username}`,
    }));
  /* Chosen photos first, then Shohay's own creators once four of them
     have pictures, and only then the credited stock placeholders. */
  const mosaicTiles =
    chosenTiles.length > 0
      ? chosenTiles
      : creatorTiles.length >= 4
        ? creatorTiles
        : STOCK_TILES;
  const shows = (section: string) => !hidden.has(section);

  /* Every published hero row is a slide, in position order, so Shohay
     can rotate several photos or videos from /admin/homepage without a
     deploy. With none set, one slide of brand colour — credited to the
     campaign currently raising the most, which is the nearest thing we
     have to Patreon's creator credit. */
  const heroMedia = siteMedia.filter((m) => m.slot === "hero");
  const heroSlides: HeroSlide[] = heroMedia.length
    ? heroMedia.map((m) => ({
        id: m.id,
        kind: m.media_type === "video" ? "video" : "image",
        url: m.url,
        title: m.title,
        titleBn: m.title_bn ?? null,
        credit: m.subtitle,
        creditHref: m.link_url,
      }))
    : [
        {
          id: "default",
          kind: "color",
          url: null,
          title: null,
          titleBn: null,
          credit: null,
          creditHref: null,
        },
      ];
  const featured = siteMedia.filter((m) => m.slot === "featured");

  /* The campaign shown in the hero card when no hero media is set.

     Pick the one with the most money behind it. The old rule took the
     first approved campaign that had a cover_image_url, which handed
     the top of the homepage to a placeholder sitting at ৳0 — and one
     whose "photo" was a broken link at that. A page that leads with a
     campaign strangers have already backed is the one that argues for
     itself; we cannot tell a good photo from a bad one on the server,
     but we can tell which story is working. */
  const approved = (campaigns ?? []).filter((c) => c.status === "approved");
  const spotlight =
    [...approved].sort(
      (a, b) => Number(b.raised_amount ?? 0) - Number(a.raised_amount ?? 0)
    )[0] ??
    campaigns?.[0] ??
    null;

  return (
    <main className="flex-1 pb-20">
      {/* ===== Hero ===== */}
      <HeroCarousel
        slides={heroSlides.map((s) =>
          s.id === "default" && spotlight
            ? {
                ...s,
                credit: `Raising now: ${spotlight.title}`,
                creditHref: `/campaigns/${spotlight.slug}`,
              }
            : s
        )}
        fallbackTitle={t("hero.title")}
        fallbackTitleBn={t("hero.title_bn")}
        ctaPrimary={t("hero.cta_primary")}
        ctaSecondary={t("hero.cta_secondary")}
      />

      {/* ===== Creators ===== */}
      {/* Faces before listings. A creator platform that opens on a grid
          of causes reads as a charity directory; opening on the people
          doing the raising is what makes Patreon feel like Patreon. */}
      {shows("creators") ? (
      <Reveal>
      <section className="mx-auto mt-16 max-w-6xl px-5 sm:px-6">
        <SectionHeading
          title={t("creators.title")}
          bn={t("creators.title_bn")}
        >
          {creators.length > 0 ? (
            <ButtonLink href="/creators" variant="secondary" size="sm">
              See all creators
            </ButtonLink>
          ) : null}
        </SectionHeading>

        {creators.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title={t("creators.empty_title")}
              bn="প্রথম ক্রিয়েটর হোন"
              hint={t("creators.empty_body")}
              action={<ButtonLink href="/setup">Create your page</ButtonLink>}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {creators.slice(0, 4).map((creator) => (
              <CreatorCard key={creator.id} creator={creator} />
            ))}
          </div>
        )}
      </section>
      </Reveal>
      ) : null}


      {/* ===== Stories from Shohay — your own photos and videos ===== */}
      {featured.length > 0 ? (
        <section className="mx-auto mt-20 max-w-6xl px-5 sm:px-6">
          <SectionHeading title="Stories from Shohay" bn="সহায়ের গল্প" />
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((item) => {
              const body = (
                <Card hover className="h-full overflow-hidden">
                  <div className="aspect-video w-full bg-brand-tint">
                    <MediaFrame item={item} />
                  </div>
                  {item.title || item.subtitle ? (
                    <div className="p-5">
                      {item.title ? (
                        <h3 className="text-base font-bold leading-snug">
                          {item.title}
                        </h3>
                      ) : null}
                      {item.subtitle ? (
                        <p className="mt-1.5 text-sm leading-relaxed text-muted">
                          {item.subtitle}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </Card>
              );

              // A video needs its own controls, so only still images link out.
              return item.link_url && item.media_type === "image" ? (
                <Link key={item.id} href={item.link_url} className="block">
                  {body}
                </Link>
              ) : (
                <div key={item.id}>{body}</div>
              );
            })}
          </div>
        </section>
      ) : null}

      {shows("mosaic") ? (
        <Reveal>
          <div className="mt-16">
            <PhotoMosaic
              title={t("mosaic.title")}
              titleBn={t("mosaic.title_bn")}
              body={t("mosaic.body")}
              tiles={mosaicTiles}
              cta={t("mosaic.cta")}
              ctaHref="/creators"
            />
          </div>
        </Reveal>
      ) : null}

      {/* ===== More ways to raise =====
          Patreon's "More ways to earn": the argument that the platform
          is not one fundraiser but a living income. Ours is the same
          argument in taka. */}
      {shows("ways") ? (
      <Reveal>
      <section className="mx-auto mt-20 max-w-6xl px-5 sm:px-6">
        <h2 className="max-w-3xl text-[2.2rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
          {t("ways.title")}
        </h2>
        <p className="font-bengali mt-3 text-xl font-semibold text-brand-dark">
          {t("ways.title_bn")}
        </p>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-body">
          {t("ways.body")}
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {[
            {
              icon: "৳",
              en: t("ways.one_title"),
              bn: t("ways.one_title_bn"),
              desc: t("ways.one_body"),
            },
            {
              icon: "♡",
              en: t("ways.two_title"),
              bn: t("ways.two_title_bn"),
              desc: t("ways.two_body"),
            },
            {
              icon: "🎂",
              en: t("ways.three_title"),
              bn: t("ways.three_title_bn"),
              desc: t("ways.three_body"),
            },
          ].map((way) => (
            <Card key={way.en} className="p-6">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-tint text-xl font-extrabold text-brand-dark">
                {way.icon}
              </span>
              <h3 className="mt-4 text-lg font-bold">{way.en}</h3>
              <p className="font-bengali mt-1 text-sm font-semibold text-brand">
                {way.bn}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-body">
                {way.desc}
              </p>
            </Card>
          ))}
        </div>

        <div className="mt-8">
          <ButtonLink href="/setup" size="lg">
            {t("ways.cta")}
          </ButtonLink>
        </div>
      </section>
      </Reveal>
      ) : null}

      {shows("control") ? (
      <Reveal>
      <section className="mx-auto mt-20 max-w-6xl px-5 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-[2.2rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              {t("control.title")}
            </h2>
            <p className="font-bengali mt-3 text-xl font-semibold text-brand-dark">
              {t("control.title_bn")}
            </p>
          </div>
          <div>
            <p className="text-lg leading-relaxed text-body">
              {t("control.body")}
            </p>
            <div className="mt-7">
              <ButtonLink href="/setup" size="lg" variant="secondary">
                {t("control.cta")}
              </ButtonLink>
            </div>

            {/* Said here, on the page where a creator decides, rather
                than buried in a terms link they will never open. */}
            {t("control.fee_title") || t("control.fee_body") ? (
              <div className="mt-8 rounded-2xl border border-foreground/10 bg-card p-5 shadow-soft sm:p-6">
                {t("control.fee_title") ? (
                  <p className="text-base font-extrabold text-brand-dark">
                    {t("control.fee_title")}
                  </p>
                ) : null}
                {t("control.fee_body") ? (
                  <p className="mt-2 text-sm leading-relaxed text-body">
                    {t("control.fee_body")}
                  </p>
                ) : null}
                {t("control.fee_body_bn") ? (
                  <p className="font-bengali mt-2 text-sm leading-relaxed text-muted">
                    {t("control.fee_body_bn")}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* A loose stack of pages, the way the reference shows
                cards of a creator's work. Decorative, so it carries a
                credit and no caption about who anyone is. */}
            <div className="mt-10 flex gap-4 sm:gap-5">
              {[
                {
                  u: "https://images.unsplash.com/photo-1722285789347-d780539ddfa0?w=700&q=75&auto=format&fit=crop",
                  tilt: "-rotate-3",
                },
                {
                  u: "https://images.unsplash.com/photo-1619271816535-07433c30e8bb?w=700&q=75&auto=format&fit=crop",
                  tilt: "rotate-2 translate-y-4",
                },
                {
                  u: "https://images.unsplash.com/photo-1723056416947-4ca0f01c229a?w=700&q=75&auto=format&fit=crop",
                  tilt: "-rotate-1 -translate-y-2",
                },
              ].map((shot) => (
                <div
                  key={shot.u}
                  className={`aspect-[3/4] w-1/3 overflow-hidden rounded-2xl bg-brand-tint shadow-lift ${shot.tilt}`}
                >
                  <SafeImage
                    src={shot.u}
                    alt=""
                    loading="lazy"
                    sizes="(min-width: 1024px) 15vw, 30vw"
                    className="h-full w-full object-cover"
                    fallback={<span className="block h-full w-full" />}
                  />
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">
              Photos by Shariar Kabir, Shafin Ashraf and Refat Ul Islam on
              Unsplash
            </p>
          </div>
        </div>
      </section>
      </Reveal>
      ) : null}

      {shows("direct") ? (
      <Reveal>
      <section className="relative mt-20 w-full overflow-hidden bg-[#0b1a14] px-5 py-20 text-white sm:px-10 sm:py-28">
        <SafeImage
          src="https://images.unsplash.com/photo-1528726164383-33c4a223b78c?w=2000&q=75&auto=format&fit=crop"
          alt=""
          loading="lazy"
          sizes="100vw"
          className="absolute inset-0 h-full w-full object-cover"
          fallback={null}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b1a14] via-[#0b1a14]/85 to-[#0b1a14]/40" />
        <div className="relative mx-auto max-w-[1600px]">
          <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <h2 className="text-[clamp(2.2rem,5vw,4.5rem)] font-light leading-[0.95] tracking-[-0.02em]">
              {t("direct.title")}
            </h2>
            <div>
              <p className="font-bengali text-xl font-semibold text-white/80">
                {t("direct.title_bn")}
              </p>
              <p className="mt-3 text-lg leading-relaxed text-white/80">
                {t("direct.body")}
              </p>
              <Link
                href="/about#fee"
                className="press mt-7 inline-flex min-h-[52px] items-center justify-center rounded-full bg-white px-8 text-lg font-bold text-[#0b1a14] no-underline"
              >
                {t("direct.cta")}
              </Link>
            </div>
          </div>
        </div>
      </section>
      </Reveal>
      ) : null}

      {/* ===== See what is working =====
          Patreon's "Unlock growth", which sells the back office with a
          picture of it. We built that dashboard, so show it. */}
      {shows("dashboard") ? (
      <Reveal>
      <section className="mx-auto mt-20 max-w-6xl px-5 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_380px] lg:gap-16">
          <div>
            <h2 className="text-[2.2rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              {t("dash.title")}
            </h2>
            <p className="font-bengali mt-3 text-xl font-semibold text-brand-dark">
              {t("dash.title_bn")}
            </p>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-body">
              {t("dash.body")}
            </p>

            <ul className="mt-7 space-y-3">
              {[
                t("dash.point_one"),
                t("dash.point_two"),
                t("dash.point_three"),
              ].map((line) => (
                <li key={line} className="flex gap-3 text-body">
                  <span aria-hidden="true" className="font-bold text-brand">
                    ✓
                  </span>
                  <span className="leading-relaxed">{line}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <ButtonLink href="/account" variant="secondary" size="lg">
                {t("dash.cta")}
              </ButtonLink>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[340px]">
            <DashboardPreview />
          </div>
        </div>
      </section>
      </Reveal>
      ) : null}

      {/* ===== A campaigner's own words =====
          Patreon runs a creator quote across a photograph here. Ours
          stays off the page until Shohay writes one in, because a
          testimonial nobody actually said is worth less than nothing on
          a site asking strangers for money. */}
      {shows("quote") && t("quote.text").trim() ? (
        <Reveal>
          <section className="mx-auto mt-20 max-w-4xl px-5 sm:px-6">
            <figure className="m-0 rounded-3xl bg-brand-tint px-6 py-12 text-center sm:px-12">
              <blockquote className="text-2xl font-normal leading-snug text-brand-dark sm:text-4xl">
                &ldquo;{t("quote.text")}&rdquo;
              </blockquote>
              {t("quote.name") ? (
                <figcaption className="mt-6 text-sm font-bold text-brand-dark">
                  {t("quote.name")}
                  {t("quote.role") ? (
                    <span className="block font-semibold text-muted">
                      {t("quote.role")}
                    </span>
                  ) : null}
                </figcaption>
              ) : null}
            </figure>
          </section>
        </Reveal>
      ) : null}

      {/* ===== Trust band ===== */}
      {shows("trust") ? (
      <Reveal>
      <section className="mt-20 w-full bg-gradient-to-br from-brand to-brand-dark px-5 py-16 text-white sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">
            {t("trust.title")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-relaxed text-white/85">
            {t("trust.body")}
          </p>

          <div className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-4">
            {[
              { big: t("trust.stat_one"), small: t("trust.stat_one_label") },
              { big: t("trust.stat_two"), small: t("trust.stat_two_label") },
              {
                big: t("trust.stat_three"),
                small: t("trust.stat_three_label"),
              },
            ].map((s) => (
              <div key={s.small}>
                <p className="text-2xl font-extrabold sm:text-3xl">{s.big}</p>
                <p className="mt-1 text-xs text-white/75 sm:text-sm">{s.small}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink
              href="/start"
              size="lg"
              className="!bg-white !text-brand-dark !shadow-none hover:!bg-white/90"
            >
              {t("trust.cta_primary")}
            </ButtonLink>
            <ButtonLink
              href="/about"
              size="lg"
              className="!border-white/40 !bg-transparent !text-white hover:!bg-white/10"
              variant="secondary"
            >
              {t("trust.cta_secondary")}
            </ButtonLink>
          </div>
        </div>
      </section>
      </Reveal>
      ) : null}


      {/* ===== Closing call to action =====
          Patreon ends every scroll on the same ask, and the page used to
          finish on "How it works" — a reader who went all the way down
          had nowhere to go. */}
      {shows("closing") ? (
      <Reveal>
      <section className="mt-20 w-full bg-brand-tint px-5 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold leading-tight text-brand-dark sm:text-5xl">
            {t("closing.title")}
          </h2>
          <p className="font-bengali mt-3 text-lg font-semibold text-brand">
            {t("closing.title_bn")}
          </p>
          <p className="mx-auto mt-5 max-w-xl leading-relaxed text-body">
            {t("closing.body")}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/setup" size="lg">
              {t("closing.cta_primary")}
            </ButtonLink>
            <ButtonLink href="/campaigns" size="lg" variant="secondary">
              {t("closing.cta_secondary")}
            </ButtonLink>
          </div>
        </div>
      </section>
      </Reveal>
      ) : null}
    </main>
  );
}
