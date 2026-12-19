"use client";

import { useActionState, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { savePayoutAccount } from "./actions";
import {
  PAYOUT_METHODS,
  ID_DOC_TYPES,
  PAYOUT_STATUS,
  methodLabel,
  idDocLabel,
  type PayoutAccount,
  type PayoutMethod,
  type IdDocType,
} from "@/lib/payout";

const BUCKET = "campaign-docs";
const MAX_BYTES = 10 * 1024 * 1024;

const inputClass =
  "mt-1 w-full rounded-xl border border-foreground/20 bg-card px-4 py-2.5 outline-none focus:border-brand";

function extensionOf(name: string): string {
  const match = /\.([a-zA-Z0-9]+)$/.exec(name);
  return match ? match[1].toLowerCase() : "jpg";
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-foreground/10 py-2.5 first:border-t-0">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-sm font-bold tabular-nums">{value}</span>
    </div>
  );
}

/* The details, laid out the same way whether they are still editable or
   already locked. Someone checking their own account should not have to
   read a different screen depending on what state it is in. */
function Details({
  account,
  docUrl,
}: {
  account: PayoutAccount;
  docUrl: string | null;
}) {
  return (
    <div className="mt-4 rounded-xl bg-foreground/5 px-4 py-1">
      <Row label="Paid by" value={methodLabel(account.method)} />
      {account.method === "bank" ? (
        <>
          <Row label="Bank" value={account.bank_name ?? "—"} />
          {account.bank_branch ? (
            <Row label="Branch" value={account.bank_branch} />
          ) : null}
          <Row label="Name on the account" value={account.bank_account_name ?? "—"} />
          <Row label="Account number" value={account.bank_account_number ?? "—"} />
        </>
      ) : (
        <Row
          label={`${methodLabel(account.method)} number`}
          value={account.wallet_number ?? "—"}
        />
      )}
      <Row label="Your name" value={account.holder_name} />
      <Row label="Phone" value={account.phone} />
      <Row label="ID given" value={idDocLabel(account.id_doc_type)} />
      {docUrl ? (
        <div className="border-t border-foreground/10 py-2.5">
          <a
            href={docUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-bold text-brand hover:underline"
          >
            View the document you uploaded ↗
          </a>
        </div>
      ) : null}
    </div>
  );
}

export function PayoutAccountCard({
  account,
  docUrl,
  userId,
}: {
  account: PayoutAccount | null;
  docUrl: string | null;
  userId: string;
}) {
  const [state, action, pending] = useActionState(savePayoutAccount, undefined);

  const [method, setMethod] = useState<PayoutMethod>(account?.method ?? "bkash");
  const [docType, setDocType] = useState<IdDocType>(account?.id_doc_type ?? "nid");
  const [docPath, setDocPath] = useState(account?.id_doc_path ?? "");
  const [docName, setDocName] = useState(account?.id_doc_name ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const locked = account?.status === "locked";
  const status = account ? PAYOUT_STATUS[account.status] : null;

  async function upload(file: File | null) {
    if (!file) return;
    setUploadError(null);
    if (file.size > MAX_BYTES) {
      setUploadError("That file is over 10 MB. Try a photo instead of a scan.");
      return;
    }
    setUploading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const path = `${userId}/payout/${Date.now()}.${extensionOf(file.name)}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { upsert: false });
      if (error) {
        setUploadError(
          /mime|content type/i.test(error.message)
            ? "Only a JPG, PNG or PDF can be uploaded."
            : `Could not upload that: ${error.message}`
        );
        return;
      }
      setDocPath(path);
      setDocName(file.name);
    } finally {
      setUploading(false);
    }
  }

  /* ---------- locked: read-only ---------- */
  if (locked && account) {
    return (
      <section className="rounded-2xl border border-foreground/10 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Where your money goes</h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${status?.className}`}
          >
            🔒 {status?.label}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-body">{status?.blurb}</p>
        <Details account={account} docUrl={docUrl} />
        <p className="mt-3 text-xs text-muted">
          Locked{" "}
          {account.locked_at
            ? new Date(account.locked_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })
            : ""}
          . To change any of it, ask us through{" "}
          <a href="/faq" className="font-bold text-brand hover:underline">
            Help &amp; FAQ
          </a>{" "}
          — we check the ID again before anything moves.
        </p>
      </section>
    );
  }

  /* ---------- editable ---------- */
  return (
    <section className="rounded-2xl border border-foreground/10 bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Where your money goes</h2>
        {status ? (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}
          >
            {status.label}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-body">
        {status?.blurb ??
          "Tell us where to send what you raise, and prove the account is yours. Shohay checks it once and then locks it."}
      </p>
      {account?.admin_note ? (
        <p className="mt-3 rounded-xl bg-accent/10 px-4 py-3 text-sm leading-relaxed text-accent">
          {account.admin_note}
        </p>
      ) : null}

      <form action={action} className="mt-5">
        <input type="hidden" name="method" value={method} />
        <input type="hidden" name="id_doc_type" value={docType} />
        <input type="hidden" name="id_doc_path" value={docPath} />
        <input type="hidden" name="id_doc_name" value={docName} />

        <fieldset>
          <legend className="text-sm font-bold">
            How would you like to be paid?
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {PAYOUT_METHODS.map((m) => (
              <label
                key={m.key}
                className={`press flex cursor-pointer flex-col rounded-xl border px-4 py-3 ${
                  method === m.key
                    ? "border-brand bg-brand-tint"
                    : "border-foreground/15 bg-card"
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="method_choice"
                    className="accent-brand"
                    checked={method === m.key}
                    onChange={() => setMethod(m.key)}
                  />
                  <span className="text-sm font-bold">{m.label}</span>
                  <span className="font-bengali text-xs text-muted">{m.bn}</span>
                </span>
                <span className="mt-1 pl-6 text-xs text-muted">{m.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {method === "bank" ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              Bank
              <input
                name="bank_name"
                defaultValue={account?.bank_name ?? ""}
                placeholder="City Bank"
                className={inputClass}
              />
            </label>
            <label className="block text-sm font-bold">
              Branch <span className="font-normal text-muted">(optional)</span>
              <input
                name="bank_branch"
                defaultValue={account?.bank_branch ?? ""}
                placeholder="Gulshan"
                className={inputClass}
              />
            </label>
            <label className="block text-sm font-bold">
              Name on the account
              <input
                name="bank_account_name"
                defaultValue={account?.bank_account_name ?? ""}
                className={inputClass}
              />
            </label>
            <label className="block text-sm font-bold">
              Account number
              <input
                name="bank_account_number"
                defaultValue={account?.bank_account_number ?? ""}
                inputMode="numeric"
                className={inputClass}
              />
            </label>
          </div>
        ) : (
          <label className="mt-5 block text-sm font-bold sm:max-w-xs">
            {methodLabel(method)} number
            <input
              name="wallet_number"
              defaultValue={account?.wallet_number ?? ""}
              inputMode="numeric"
              placeholder="01XXXXXXXXX"
              className={inputClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">
              The number must be registered in your own name.
            </span>
          </label>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-bold">
            Your full name, as on your ID
            <input
              name="holder_name"
              defaultValue={account?.holder_name ?? ""}
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-bold">
            Phone
            <input
              name="phone"
              defaultValue={account?.phone ?? ""}
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              className={inputClass}
            />
          </label>
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-bold">Proof of who you are</legend>
          <p className="mt-0.5 text-xs text-muted">
            Any one of these. Private — only Shohay&rsquo;s verification team
            ever opens it, and it is never shown on your page.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {ID_DOC_TYPES.map((d) => (
              <label
                key={d.key}
                className={`press cursor-pointer rounded-full border px-4 py-2 text-sm font-bold ${
                  docType === d.key
                    ? "border-brand bg-brand-tint text-brand-dark"
                    : "border-foreground/15 bg-card text-body"
                }`}
              >
                <input
                  type="radio"
                  name="doc_choice"
                  className="sr-only"
                  checked={docType === d.key}
                  onChange={() => setDocType(d.key)}
                />
                {d.label}
              </label>
            ))}
          </div>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={uploading}
            onChange={(e) => upload(e.target.files?.[0] ?? null)}
            className="mt-3 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-sm file:font-bold file:text-white"
          />
          {uploading ? (
            <p className="mt-2 text-sm text-muted">Uploading…</p>
          ) : docPath ? (
            <p className="mt-2 text-sm font-bold text-brand">
              ✓ {docName || "Document uploaded"}
            </p>
          ) : null}
          {uploadError ? (
            <p className="mt-2 text-sm text-accent">{uploadError}</p>
          ) : null}
        </fieldset>

        {state?.error ? (
          <p className="mt-5 rounded-xl bg-accent/10 px-4 py-3 text-sm text-accent">
            {state.error}
          </p>
        ) : null}
        {state?.done ? (
          <p className="mt-5 rounded-xl bg-brand-tint px-4 py-3 text-sm text-brand-dark">
            {state.done}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending || uploading}
          className="press mt-5 inline-flex min-h-[44px] items-center rounded-full bg-brand px-6 text-sm font-bold text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : account ? "Save changes" : "Save and send for checking"}
        </button>
      </form>

      {account ? <Details account={account} docUrl={docUrl} /> : null}
    </section>
  );
}
