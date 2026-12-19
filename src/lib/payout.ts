/* Where a person's money goes, and the ID that proves it is theirs.

   One record per account, shared by the creator's own Payouts screen
   and by the admin review screen, so the two can never disagree about
   what a status means. */

export type PayoutMethod = "bank" | "bkash" | "nagad";
export type PayoutStatus = "submitted" | "locked" | "rejected";
export type IdDocType = "nid" | "passport" | "birth_certificate";

export type PayoutAccount = {
  user_id: string;
  method: PayoutMethod;
  bank_name: string | null;
  bank_branch: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  wallet_number: string | null;
  holder_name: string;
  phone: string;
  id_doc_type: IdDocType;
  id_doc_path: string;
  id_doc_name: string | null;
  status: PayoutStatus;
  admin_note: string | null;
  locked_at: string | null;
  created_at: string;
  updated_at: string;
};

export const PAYOUT_METHODS: {
  key: PayoutMethod;
  label: string;
  bn: string;
  hint: string;
}[] = [
  {
    key: "bkash",
    label: "bKash",
    bn: "বিকাশ",
    hint: "Money arrives on the number you give",
  },
  {
    key: "nagad",
    label: "Nagad",
    bn: "নগদ",
    hint: "Money arrives on the number you give",
  },
  {
    key: "bank",
    label: "Bank account",
    bn: "ব্যাংক",
    hint: "A transfer into your account",
  },
];

export const ID_DOC_TYPES: { key: IdDocType; label: string; bn: string }[] = [
  { key: "nid", label: "NID", bn: "এনআইডি" },
  { key: "passport", label: "Passport", bn: "পাসপোর্ট" },
  { key: "birth_certificate", label: "Birth certificate", bn: "জন্ম সনদ" },
];

export function methodLabel(method: PayoutMethod): string {
  return PAYOUT_METHODS.find((m) => m.key === method)?.label ?? method;
}

export function idDocLabel(type: IdDocType): string {
  return ID_DOC_TYPES.find((d) => d.key === type)?.label ?? type;
}

/* One line that says where the money lands, for a summary row. */
export function destination(account: PayoutAccount): string {
  if (account.method === "bank") {
    const bank = account.bank_name ?? "Bank";
    const branch = account.bank_branch ? `, ${account.bank_branch}` : "";
    return `${bank}${branch} · ${account.bank_account_number ?? ""}`.trim();
  }
  return `${methodLabel(account.method)} · ${account.wallet_number ?? ""}`.trim();
}

export const PAYOUT_STATUS: Record<
  PayoutStatus,
  { label: string; className: string; blurb: string }
> = {
  submitted: {
    label: "Waiting to be checked",
    className: "bg-warn-tint text-warn-ink",
    blurb:
      "Shohay is checking these details against your ID. You can still change them until that is done.",
  },
  locked: {
    label: "Checked and locked",
    className: "bg-brand-tint text-brand-dark",
    blurb:
      "These details have been checked and locked, so nobody — including anyone who gets into your account — can quietly point your money somewhere else. Write to us if they need to change.",
  },
  rejected: {
    label: "Needs fixing",
    className: "bg-accent/15 text-accent",
    blurb: "Something did not match. Fix it below and send it again.",
  },
};
