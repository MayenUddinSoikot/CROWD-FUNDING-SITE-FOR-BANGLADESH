/* The shell every Shohay email is poured into.

   Plain strings, not React: email clients do not run React, and inline
   styles in a table layout are the only thing Gmail, Outlook and the
   Bangladeshi webmail clients all agree on. */

export const BRAND = "#11694a";
export const PAPER = "#faf6ee";
export const INK = "#141a13";
export const MUTED = "#5b6459";

/* Anything that came from a person — their own name, an admin's note —
   is escaped before it goes anywhere near the HTML body. */
export function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] || "there";
}

export function layout({
  heading,
  body,
  buttonLabel,
  buttonHref,
  footnote,
}: {
  heading: string;
  body: string;
  buttonLabel: string;
  buttonHref: string;
  footnote: string;
}): string {
  return `<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:${PAPER};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px;font-family:Helvetica,Arial,sans-serif;">
<tr><td style="font-size:20px;font-weight:bold;color:${BRAND};padding-bottom:4px;">Shohay</td></tr>
<tr><td style="font-size:20px;font-weight:bold;color:${INK};padding:12px 0 0;">${heading}</td></tr>
<tr><td style="font-size:15px;line-height:1.6;color:${INK};padding:12px 0 0;">${body}</td></tr>
<tr><td style="padding:24px 0 0;">
  <a href="${buttonHref}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px;">${buttonLabel}</a>
</td></tr>
<tr><td style="font-size:13px;line-height:1.6;color:${MUTED};padding:24px 0 0;border-top:1px solid #e7e2d8;margin-top:24px;">${footnote}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}
