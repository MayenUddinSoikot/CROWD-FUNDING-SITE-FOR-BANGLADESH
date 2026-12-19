import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { EmptyState, ButtonLink, Card } from "@/components/ui";
import { PostForm } from "../supporters/Forms";
import { PostRow } from "./PostRow";
import type { EditablePost } from "./PostRow";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Posts — Shohay সহায়" };

export default async function PostsPage() {
  if (!isSupabaseConfigured()) redirect("/");

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data }, { data: profile }, { data: tiers }] = await Promise.all([
    supabase
      .from("creator_posts")
      .select(
        "id, title, body, image_url, image_urls, video_url, video_seconds, audience, price, created_at"
      )
      .eq("creator_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("username").eq("id", user.id).maybeSingle(),
    supabase
      .from("membership_tiers")
      .select("id")
      .eq("creator_id", user.id)
      .eq("is_exclusive", true)
      .eq("active", true)
      .limit(1),
  ]);

  const posts = (data ?? []) as EditablePost[];
  const username = (profile?.username as string | null) ?? null;
  const hasExclusiveTier = (tiers ?? []).length > 0;

  return (
    <>
      <h1 className="text-2xl font-extrabold sm:text-3xl">Posts</h1>
      <p className="mt-1 text-sm text-muted">
        Public posts appear on your page. Supporters-only posts show there as
        locked cards — people can see the title, which is what makes them join.
      </p>

      {!username ? (
        <p className="mt-5 rounded-xl bg-warn-tint px-4 py-3 text-sm text-warn-ink">
          Posts show on your creator page, and you don&rsquo;t have one yet.{" "}
          <Link href="/setup" className="font-bold underline">
            Set it up first
          </Link>
          .
        </p>
      ) : null}

      <Card className="mt-6 p-5">
        <p className="font-bold">Write a post</p>
        <div className="mt-3">
          <PostForm userId={user.id} hasExclusiveTier={hasExclusiveTier} />
        </div>
      </Card>

      <h2 className="mt-10 text-xl font-bold">
        Everything you&rsquo;ve written{posts.length > 0 ? ` (${posts.length})` : ""}
      </h2>

      {posts.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="Nothing posted yet"
            hint="One public post is enough to stop your page looking abandoned."
            action={
              username ? (
                <ButtonLink href={`/creator/${username}`} variant="secondary">
                  See your page
                </ButtonLink>
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {posts.map((p) => (
            <li key={p.id}>
              <PostRow post={p} userId={user.id} hasExclusiveTier={hasExclusiveTier} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
