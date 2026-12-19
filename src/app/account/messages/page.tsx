import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatTaka } from "@/lib/format";
import { EmptyState, ButtonLink, Card } from "@/components/ui";
import { ChatLog } from "@/components/ChatLog";
import { ChatBox } from "@/components/ChatBox";
import { replyToMember } from "./actions";
import { messageTime, type ClubThread, type ClubMessage } from "@/lib/club";

/* The creator's side of the club chat.

   Threads on the left, the open one on the right — on a phone it is
   one or the other, because a 390px column cannot hold both and
   pretending otherwise makes both unusable. */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Messages — Shohay সহায়" };

function since(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ with?: string }>;
}) {
  if (!isSupabaseConfigured()) redirect("/");

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  /* Opening a thread is also what marks it read, so that call has to
     happen before the list is counted — otherwise the thread you are
     looking at still wears an unread badge. */
  const { with: openId } = await searchParams;
  let messages: ClubMessage[] = [];
  if (openId && /^[0-9a-f-]{36}$/i.test(openId)) {
    const { data } = await supabase.rpc("creator_thread", {
      p_membership: openId,
    });
    messages = (data ?? []) as ClubMessage[];
  }

  const { data: threadRows } = await supabase.rpc("my_club_threads");
  const threads = (threadRows ?? []) as ClubThread[];
  const open = threads.find((t) => t.membership_id === openId) ?? null;

  const unreadTotal = threads.reduce((n, t) => n + t.unread, 0);

  return (
    <>
      <h1 className="text-2xl font-extrabold sm:text-3xl">Messages</h1>
      <p className="mt-1 text-sm text-muted">
        Your exclusive club can write to you here, and only them.
        {unreadTotal > 0 ? ` ${unreadTotal} unread.` : ""}
      </p>

      {threads.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Nobody is in your club yet"
            hint="Mark one of your tiers as the exclusive club. Whoever joins it can message you here, and read your exclusive posts."
            action={<ButtonLink href="/account/supporters">Set up a tier</ButtonLink>}
          />
        </div>
      ) : (
        <div className="mt-6 gap-5 lg:flex">
          {/* The list. Hidden on a phone once a thread is open. */}
          <ul className={`w-full space-y-2 lg:w-72 lg:shrink-0 ${open ? "hidden lg:block" : ""}`}>
            {threads.map((t) => {
              const on = t.membership_id === open?.membership_id;
              return (
                <li key={t.membership_id}>
                  <Link
                    href={`/account/messages?with=${t.membership_id}`}
                    className={`press block rounded-2xl px-4 py-3 no-underline ${
                      on ? "bg-brand-tint" : "bg-card shadow-soft hover:bg-foreground/[0.03]"
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-bold text-foreground">
                        {t.supporter_name}
                      </span>
                      {t.unread > 0 ? (
                        <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
                          {t.unread}
                        </span>
                      ) : t.last_at ? (
                        <span className="shrink-0 text-[11px] text-muted">
                          {messageTime(t.last_at)}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {t.last_body
                        ? `${t.last_from_creator ? "You: " : ""}${t.last_body}`
                        : `${t.tier_name ?? "Club"} · ${formatTaka(t.amount)} a month`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* The open conversation. */}
          <div className={`min-w-0 flex-1 ${open ? "" : "hidden lg:block"}`}>
            {open ? (
              <Card className="flex min-h-[60vh] flex-col p-5">
                <div className="flex items-start justify-between gap-3 border-b border-foreground/10 pb-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{open.supporter_name}</p>
                    <p className="text-xs text-muted">
                      ✦ {open.tier_name ?? "Club"} · {formatTaka(open.amount)} a
                      month · since {since(open.started_at)}
                    </p>
                  </div>
                  <Link
                    href="/account/messages"
                    className="shrink-0 text-sm font-bold text-brand no-underline hover:underline lg:hidden"
                  >
                    All ↩
                  </Link>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  <ChatLog
                    messages={messages}
                    mineIsCreator
                    emptyLine={`Say hello to ${open.supporter_name}. They are paying for this — a first message goes a long way.`}
                  />
                </div>

                <ChatBox
                  action={replyToMember}
                  hidden={{ membership_id: open.membership_id }}
                  placeholder={`Write to ${open.supporter_name}…`}
                />
              </Card>
            ) : (
              <Card className="p-10 text-center">
                <p className="text-sm text-muted">
                  Pick a conversation to read it.
                </p>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
