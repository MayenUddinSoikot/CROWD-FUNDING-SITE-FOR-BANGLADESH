import { cookies } from "next/headers";

/* Who a visitor is, without asking them to be anybody.

   A like has to be one per person, and the person has no account —
   Shohay's promise to donors is that they never need one. So each
   browser gets a random id in a cookie. It identifies nothing about
   them, it is never shown on the page, and it never leaves the server
   except as a Set-Cookie. */

const COOKIE = "shohay_visitor";
const YEAR = 60 * 60 * 24 * 365;

/** The id for this browser, or null if it has not got one yet. */
export async function visitorKey(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(COOKIE)?.value;
  return value && value.length >= 16 && value.length <= 64 ? value : null;
}

/** The id for this browser, making one if needed. Only callable from a
    server action or a route handler — Next does not allow a page render
    to set a cookie. */
export async function ensureVisitorKey(): Promise<string> {
  const store = await cookies();
  const existing = store.get(COOKIE)?.value;
  if (existing && existing.length >= 16 && existing.length <= 64) {
    return existing;
  }
  const fresh = crypto.randomUUID().replace(/-/g, "");
  store.set(COOKIE, fresh, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR,
  });
  return fresh;
}
