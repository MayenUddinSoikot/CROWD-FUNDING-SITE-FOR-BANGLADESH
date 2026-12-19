/* The two emails Shohay sends about payout details.

   Both are built as plain strings rather than rendered components:
   email clients do not run React, and inline styles in a table layout
   are the only thing Gmail, Outlook and the Bangladeshi webmail
   clients all agree on. */

import { SITE_URL, type Email } from "@/lib/email";
import { BRAND, PAPER, esc, firstName, layout } from "@/lib/email-layout";
import { destination, type PayoutAccount } from "@/lib/payout";

/* ---------- checked and locked ---------- */

export function payoutLockedEmail(
  to: string,
  account: PayoutAccount
): Email {
  const name = firstName(account.holder_name);
  const where = destination(account);
  const link = `${SITE_URL}/account/payouts`;

  const text = [
    `Hi ${name},`,
    ``,
    `We have checked your ID and confirmed where your money goes:`,
    `  ${where}`,
    ``,
    `These details are now locked. You can still see all of them on your Payouts page, but they cannot be changed — not by you, and not by anyone who gets into your account. That is the point: it stops a payout being quietly pointed somewhere else.`,
    ``,
    `If they ever need to change, ask us through Help & FAQ and we will check your ID again first.`,
    ``,
    `${link}`,
    ``,
    `— Shohay`,
  ].join("\n");

  const html = layout({
    heading: "Your payout details are confirmed",
    body: `<p style="margin:0 0 12px;">Hi ${esc(name)},</p>
<p style="margin:0 0 12px;">We have checked your ID and confirmed where your money goes:</p>
<p style="margin:0 0 12px;padding:12px 16px;background:${PAPER};border-radius:12px;font-weight:bold;">${esc(where)}</p>
<p style="margin:0 0 12px;">These details are now <b>locked</b>. You can still see all of them, but they cannot be changed &mdash; not by you, and not by anyone who gets into your account. That is the point: it stops a payout being quietly pointed somewhere else.</p>
<p style="margin:0;" lang="bn">আপনার পেআউট তথ্য যাচাই করা হয়েছে এবং লক করা হয়েছে।</p>`,
    buttonLabel: "See your payout details",
    buttonHref: link,
    footnote: `If they ever need to change, ask us through <a href="${SITE_URL}/faq" style="color:${BRAND};">Help &amp; FAQ</a> &mdash; we check your ID again before anything moves.`,
  });

  return {
    to,
    toName: account.holder_name,
    subject: "Your payout details are confirmed — Shohay",
    html,
    text,
  };
}

/* ---------- sent back ---------- */

export function payoutReturnedEmail(
  to: string,
  account: PayoutAccount,
  note: string
): Email {
  const name = firstName(account.holder_name);
  const link = `${SITE_URL}/account/payouts`;

  const text = [
    `Hi ${name},`,
    ``,
    `We could not confirm your payout details yet. Here is what needs fixing:`,
    ``,
    `  ${note}`,
    ``,
    `Open your Payouts page, change what is needed and send it again. Nothing is lost — what you already filled in is still there.`,
    ``,
    `${link}`,
    ``,
    `— Shohay`,
  ].join("\n");

  const html = layout({
    heading: "We need another look at your payout details",
    body: `<p style="margin:0 0 12px;">Hi ${esc(name)},</p>
<p style="margin:0 0 12px;">We could not confirm your payout details yet. Here is what needs fixing:</p>
<p style="margin:0 0 12px;padding:12px 16px;background:${PAPER};border-radius:12px;">${esc(
      note
    )}</p>
<p style="margin:0 0 12px;">Change what is needed and send it again. Nothing is lost &mdash; what you already filled in is still there.</p>
<p style="margin:0;" lang="bn">আপনার পেআউট তথ্য আবার পাঠাতে হবে।</p>`,
    buttonLabel: "Fix my payout details",
    buttonHref: link,
    footnote: `Not sure what we mean? Ask us through <a href="${SITE_URL}/faq" style="color:${BRAND};">Help &amp; FAQ</a>.`,
  });

  return {
    to,
    toName: account.holder_name,
    subject: "We need another look at your payout details — Shohay",
    html,
    text,
  };
}
