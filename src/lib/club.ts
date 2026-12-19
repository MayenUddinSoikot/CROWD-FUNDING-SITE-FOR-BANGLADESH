/* The exclusive club chat.

   One thread per membership. The creator is signed in and reaches
   their side through ordinary auth; a member has no account, so their
   side is keyed by the same secret access_key that gets them to their
   supporter page. Both sides go through database functions that check
   the membership is still active and still on the club tier — letting
   a lapsed member keep the thread open would be a quiet way of giving
   away what the club is for. */

export type ClubMessage = {
  id: string;
  from_creator: boolean;
  body: string;
  created_at: string;
  read_at: string | null;
};

export type ClubThread = {
  membership_id: string;
  supporter_name: string;
  tier_name: string | null;
  amount: number;
  started_at: string;
  last_body: string | null;
  last_at: string | null;
  last_from_creator: boolean | null;
  unread: number;
  access_key: string;
};

export const MAX_MESSAGE = 2000;

/** "2:14 pm" today, "3 Dec" this year, "3 Dec 2025" before that. */
export function messageTime(iso: string): string {
  const at = new Date(iso);
  const now = new Date();
  const sameDay = at.toDateString() === now.toDateString();
  if (sameDay) {
    return at.toLocaleTimeString("en-GB", {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return at.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
