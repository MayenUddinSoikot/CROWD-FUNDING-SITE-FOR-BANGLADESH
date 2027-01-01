import { formatTaka } from "@/lib/format";

/* Money owed to people who have closed their account.
   It cannot reach them on its own: somebody has to send it. */

export type Settlement = {
  id: string;
  amount: number;
  holder_name: string | null;
  phone: string | null;
  contact_email: string | null;
  method: string | null;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  wallet_number: string | null;
  created_at: string;
  settled_at: string | null;
};

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function Settlements({ rows }: { rows: Settlement[] }) {
  const open = rows.filter((r) => !r.settled_at);
  if (rows.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="text-lg font-bold">
        Still to pay ({open.length})
      </h2>
      <p className="mt-1 text-sm opacity-70">
        These people closed their Shohay account while money they had raised
        was unpaid. The account is gone; the money is still theirs. Pay them
        with the details below, then mark it settled in the database.
      </p>

      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li
            key={r.id}
            className={`rounded-2xl border p-5 ${
              r.settled_at
                ? "border-foreground/10 bg-card opacity-60"
                : "border-amber-500/40 bg-amber-500/[0.06]"
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold">
                {r.holder_name || "Name not recorded"}
              </p>
              <p className="text-lg font-extrabold tabular-nums text-brand">
                {formatTaka(Number(r.amount))}
              </p>
            </div>

            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase tracking-wide opacity-50">Send by</p>
                <p className="font-semibold">{r.method ?? "not recorded"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide opacity-50">To</p>
                <p className="font-semibold tabular-nums">
                  {r.method === "bank"
                    ? `${r.bank_name ?? ""} · ${r.bank_account_number ?? ""}`
                    : (r.wallet_number ?? "not recorded")}
                </p>
                {r.method === "bank" && r.bank_account_name ? (
                  <p className="opacity-70">{r.bank_account_name}</p>
                ) : null}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide opacity-50">Reach them</p>
                <p className="font-semibold tabular-nums">{r.phone ?? "—"}</p>
                {r.contact_email ? (
                  <p className="break-all opacity-70">{r.contact_email}</p>
                ) : null}
              </div>
            </div>

            <p className="mt-3 text-xs opacity-60">
              Account closed {when(r.created_at)}
              {r.settled_at ? ` · paid ${when(r.settled_at)}` : " · not yet paid"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
