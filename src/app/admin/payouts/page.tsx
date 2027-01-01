import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/admin";
import {
  PAYOUT_STATUS,
  methodLabel,
  idDocLabel,
  type PayoutAccount,
} from "@/lib/payout";
import { ReviewForm } from "./ReviewForm";
import { Settlements, type Settlement } from "./Settlements";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payout details — Shohay সহায়" };

type Person = {
  id: string;
  display_name: string | null;
  username: string | null;
  full_name: string | null;
};

type Row = PayoutAccount & { person: Person | null };

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide opacity-50">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export default async function AdminPayoutsPage() {
  const supabase = await getAdminClient();
  if (!supabase) redirect("/");

  const { data } = await supabase
    .from("payout_accounts")
    .select("*")
    .order("status", { ascending: true })
    .order("updated_at", { ascending: false });
  const accounts = (data ?? []) as PayoutAccount[];

  /* payout_accounts.user_id points at auth.users, not at profiles, so
     PostgREST has no foreign key to follow. One extra query is cheaper
     than a second foreign key on the same column, which would make
     every embed ambiguous. */
  const { data: people } = accounts.length
    ? await supabase
        .from("profiles")
        .select("id, display_name, username, full_name")
        .in("id", accounts.map((a) => a.user_id))
    : { data: [] };
  const byId = new Map((people ?? []).map((p) => [p.id, p as Person]));
  const rows: Row[] = accounts.map((a) => ({
    ...a,
    person: byId.get(a.user_id) ?? null,
  }));

  // Private links, ten minutes, generated only for an admin session.
  const withDocs = await Promise.all(
    rows.map(async (row) => {
      const { data: signed } = await supabase.storage
        .from("campaign-docs")
        .createSignedUrl(row.id_doc_path, 600);
      return { row, url: signed?.signedUrl ?? null };
    })
  );

  /* One list, not a "waiting" list and an "everyone else" list.
     Splitting them read better but moved a row between two <ul>s the
     moment its status changed, and React cannot keep a component's
     state across different parents — so the result of the click you
     just made, including whether the email went out, was wiped before
     you could read it. Sorted the same way, keyed by account, the row
     keeps its place in the tree and keeps its message. */
  const sorted = [...withDocs].sort((a, b) => {
    const waiting = (r: Row) => (r.status === "submitted" ? 0 : 1);
    return (
      waiting(a.row) - waiting(b.row) ||
      +new Date(b.row.updated_at) - +new Date(a.row.updated_at)
    );
  });
  const waitingCount = withDocs.filter(
    ({ row }) => row.status === "submitted"
  ).length;

  /* People who closed their account while still owed money. Empty
     until pending-settlements.sql has been run. */
  const { data: settlementRows } = await supabase
    .from("pending_settlements")
    .select("*")
    .order("settled_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: false });
  const settlements = (settlementRows ?? []) as Settlement[];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 pb-16">
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">
          Payout details · <span className="font-bengali">পেআউট</span>
        </h1>
        <Link
          href="/admin"
          className="rounded-full border border-foreground/20 px-4 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
        >
          ← Admin
        </Link>
      </div>
      <p className="mt-2 text-sm opacity-70">
        Check the ID against the account, then lock it. Once locked they can
        still see every detail but cannot change it.
      </p>

      {rows.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-foreground/10 bg-card p-8 text-center opacity-60">
          Nobody has added payout details yet.
        </p>
      ) : null}

      {rows.length > 0 ? (
        <>
          <h2 className="mt-10 text-lg font-bold">
            {waitingCount > 0
              ? `${waitingCount} waiting to be checked, ${rows.length} in all`
              : `${rows.length} ${rows.length === 1 ? "account" : "accounts"}, none waiting`}
          </h2>
          <ul className="mt-4 space-y-4">
            {sorted.map((item) => (
              <li key={item.row.user_id}>
                <AccountCard {...item} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Settlements rows={settlements} />
    </main>
  );
}

function AccountCard({ row, url }: { row: Row; url: string | null }) {
  const status = PAYOUT_STATUS[row.status];
  const who =
    row.person?.display_name ||
    row.person?.full_name ||
    row.holder_name ||
    "Unnamed";

  return (
    <div className="rounded-2xl border border-foreground/10 bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold">{who}</p>
          {row.person?.username ? (
            <Link
              href={`/creator/${row.person.username}`}
              className="text-sm text-brand hover:underline"
            >
              @{row.person.username}
            </Link>
          ) : null}
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}>
          {row.status === "locked" ? "🔒 " : ""}
          {status.label}
        </span>
      </div>

      <div className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
        <Field label="Paid by" value={methodLabel(row.method)} />
        {row.method === "bank" ? (
          <>
            <Field
              label="Bank"
              value={[row.bank_name, row.bank_branch].filter(Boolean).join(", ") || "—"}
            />
            <Field label="Account name" value={row.bank_account_name ?? "—"} />
            <Field label="Account number" value={row.bank_account_number ?? "—"} />
          </>
        ) : (
          <Field label="Number" value={row.wallet_number ?? "—"} />
        )}
        <Field label="Name on ID" value={row.holder_name} />
        <Field label="Phone" value={row.phone} />
        <Field label="Document" value={idDocLabel(row.id_doc_type)} />
      </div>

      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-block rounded-full bg-foreground/10 px-4 py-2 text-sm font-semibold hover:bg-foreground/15"
        >
          Open {idDocLabel(row.id_doc_type)} ↗
        </a>
      ) : (
        <p className="mt-4 text-sm text-accent">
          The uploaded file could not be opened.
        </p>
      )}

      {row.admin_note ? (
        <p className="mt-3 rounded-xl bg-foreground/5 px-4 py-2.5 text-sm">
          Last note: {row.admin_note}
        </p>
      ) : null}

      <ReviewForm userId={row.user_id} status={row.status} />
    </div>
  );
}
