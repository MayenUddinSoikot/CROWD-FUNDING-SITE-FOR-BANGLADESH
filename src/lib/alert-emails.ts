/* Alerts: somebody wrote, somebody bought.

   Both carry enough of the thing itself — a line of the message, the
   title and the amount — that the creator can decide whether to stop
   what they are doing. An alert that only says "you have a new
   message" makes them open the site to find out whether it mattered. */

import { SITE_URL, type Email } from "@/lib/email";
import { BRAND, PAPER, esc, firstName, layout } from "@/lib/email-layout";
import { formatTaka } from "@/lib/format";
import { CREATOR_FEE_PCT } from "@/lib/fees";

function quote(body: string): string {
  const trimmed = body.length > 280 ? `${body.slice(0, 280).trimEnd()}…` : body;
  return `<p style="margin:0 0 12px;padding:12px 16px;background:${PAPER};border-radius:12px;white-space:pre-line;">${esc(
    trimmed
  )}</p>`;
}

function plainQuote(body: string): string {
  const trimmed = body.length > 280 ? `${body.slice(0, 280).trimEnd()}…` : body;
  return trimmed
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}

/* ---------- a club member wrote to the creator ---------- */

export function clubMessageEmail(
  to: string,
  creatorName: string,
  memberName: string,
  body: string
): Email {
  const link = `${SITE_URL}/account/messages`;
  return {
    to,
    toName: creatorName,
    subject: `${memberName} messaged you — Shohay`,
    text: [
      `Hi ${firstName(creatorName)},`,
      ``,
      `${memberName}, in your exclusive club, wrote:`,
      ``,
      plainQuote(body),
      ``,
      `Reply here: ${link}`,
      ``,
      `You will not get another email about this conversation until you have read this one.`,
      ``,
      `— Shohay`,
    ].join("\n"),
    html: layout({
      heading: `${esc(memberName)} messaged you`,
      body: `<p style="margin:0 0 12px;">Hi ${esc(firstName(creatorName))},</p>
<p style="margin:0 0 12px;">${esc(memberName)}, in your exclusive club, wrote:</p>
${quote(body)}`,
      buttonLabel: "Read and reply",
      buttonHref: link,
      footnote: `Only your exclusive club can message you. We will not email you again about this conversation until you have read this one.`,
    }),
  };
}

/* ---------- the creator replied to a member ---------- */

export function clubReplyEmail(
  to: string,
  memberName: string,
  creatorName: string,
  body: string,
  accessKey: string
): Email {
  const link = `${SITE_URL}/supporter/${accessKey}`;
  return {
    to,
    toName: memberName,
    subject: `${creatorName} replied — Shohay`,
    text: [
      `Hi ${firstName(memberName)},`,
      ``,
      `${creatorName} wrote back:`,
      ``,
      plainQuote(body),
      ``,
      `Read it and reply: ${link}`,
      ``,
      `— Shohay`,
    ].join("\n"),
    html: layout({
      heading: `${esc(creatorName)} replied`,
      body: `<p style="margin:0 0 12px;">Hi ${esc(firstName(memberName))},</p>
<p style="margin:0 0 12px;">${esc(creatorName)} wrote back:</p>
${quote(body)}`,
      buttonLabel: "Read and reply",
      buttonHref: link,
      footnote: `That link is yours alone — it opens your supporter page and your conversation. Keep it to yourself.`,
    }),
  };
}

/* ---------- somebody bought a post ---------- */

export function postSoldEmail(
  to: string,
  creatorName: string,
  creatorUsername: string,
  buyerName: string,
  postTitle: string,
  amount: number
): Email {
  const link = `${SITE_URL}/account/payouts`;
  // Through fees.ts, so the email and the Payouts screen cannot drift.
  const share = Math.round(amount * (1 - CREATOR_FEE_PCT / 100));
  return {
    to,
    toName: creatorName,
    subject: `${buyerName} bought "${postTitle}" — Shohay`,
    text: [
      `Hi ${firstName(creatorName)},`,
      ``,
      `${buyerName} bought one post from you:`,
      ``,
      `  ${postTitle} — ${formatTaka(amount)}`,
      ``,
      `Your share is about ${formatTaka(share)} after Shohay's ${CREATOR_FEE_PCT}%, before the payment charge.`,
      ``,
      `No money has moved yet — card and bKash payments are still being connected. The purchase is recorded and the post is open to them.`,
      ``,
      `${link}`,
      ``,
      `— Shohay`,
    ].join("\n"),
    html: layout({
      heading: "Somebody bought one of your posts",
      body: `<p style="margin:0 0 12px;">Hi ${esc(firstName(creatorName))},</p>
<p style="margin:0 0 12px;"><b>${esc(buyerName)}</b> bought one post from you:</p>
<p style="margin:0 0 12px;padding:12px 16px;background:${PAPER};border-radius:12px;">
  <b>${esc(postTitle)}</b><br/>${formatTaka(amount)} &middot; your share about ${formatTaka(share)} after Shohay&rsquo;s ${CREATOR_FEE_PCT}%
</p>
<p style="margin:0;"><b>No money has moved yet</b> — card and bKash payments are still being connected. The purchase is recorded and the post is open to them.</p>`,
      buttonLabel: "See your payouts",
      buttonHref: link,
      footnote: `They read this one post only. <a href="${SITE_URL}/creator/${esc(creatorUsername)}" style="color:${BRAND};">Your page</a> is where they would go to support you monthly.`,
    }),
  };
}
