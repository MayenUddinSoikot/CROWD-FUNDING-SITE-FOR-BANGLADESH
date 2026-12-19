/* Transactional email, through Brevo's HTTP API.

   HTTP rather than SMTP on purpose: a serverless function that opens an
   SMTP connection pays for the handshake on every cold start and tends
   to hang when the provider is slow, and there is nowhere to keep a
   connection pool between invocations.

   Nothing here throws. An email that cannot be sent must never undo
   the thing it was announcing — locking someone's payout details has
   to stand whether or not we managed to tell them about it. Callers
   get a result they can report instead. */

const API_BASE = process.env.BREVO_API_BASE ?? "https://api.brevo.com";
const TIMEOUT_MS = 8000;

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://shohay.org";

export type EmailResult =
  | { sent: true }
  | { sent: false; reason: string; unconfigured?: boolean };

export type Email = {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text: string;
};

export function emailConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY);
}

export async function sendEmail(message: Email): Promise<EmailResult> {
  const key = process.env.BREVO_API_KEY;
  if (!key) {
    return {
      sent: false,
      unconfigured: true,
      reason: "No email sender is connected yet (BREVO_API_KEY is not set).",
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.to)) {
    return { sent: false, reason: "That account has no usable email address." };
  }

  const senderEmail = process.env.BREVO_SENDER_EMAIL ?? "noreply@shohay.org";
  const senderName = process.env.BREVO_SENDER_NAME ?? "Shohay সহায়";

  try {
    const res = await fetch(`${API_BASE}/v3/smtp/email`, {
      method: "POST",
      headers: {
        "api-key": key,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [
          message.toName
            ? { email: message.to, name: message.toName }
            : { email: message.to },
        ],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (res.ok) return { sent: true };

    // Brevo puts a human-readable reason in the body; keep it short so
    // it can go straight into an admin's screen.
    const body = await res.text().catch(() => "");
    const detail = body.slice(0, 200).replace(/\s+/g, " ").trim();
    return {
      sent: false,
      reason: `The email sender refused it (${res.status})${detail ? `: ${detail}` : ""}`,
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return {
      sent: false,
      reason:
        name === "TimeoutError"
          ? "The email sender did not answer in time."
          : `The email could not be sent: ${
              error instanceof Error ? error.message : "unknown error"
            }`,
    };
  }
}
