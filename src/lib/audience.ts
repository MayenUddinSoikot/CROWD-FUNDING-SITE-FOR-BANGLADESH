/* Who a post is for.

   Three audiences, not a yes/no lock: open to everyone, for the people
   paying monthly, or for the exclusive club — a tier the creator marks
   as such. A locked post can also carry a price, so somebody who does
   not want a monthly commitment can buy that one post instead. */

export type Audience = "everyone" | "fans" | "exclusive";

export type AudienceInfo = {
  key: Audience;
  label: string;
  bn: string;
  /** Said to the creator, when they are choosing. */
  hint: string;
  /** Said to a reader who cannot see it. */
  lockLine: string;
  emoji: string;
};

export const AUDIENCES: AudienceInfo[] = [
  {
    key: "everyone",
    label: "Everyone",
    bn: "সবার জন্য",
    hint: "Anyone who opens your page. This is how you get found.",
    lockLine: "",
    emoji: "🌍",
  },
  {
    key: "fans",
    label: "Supporters",
    bn: "সমর্থকদের জন্য",
    hint: "Anyone paying you monthly, on any tier.",
    lockLine: "For people supporting monthly",
    emoji: "♡",
  },
  {
    key: "exclusive",
    label: "Exclusive club",
    bn: "এক্সক্লুসিভ ক্লাব",
    hint: "Only the tier you marked as your exclusive club. They can also message you.",
    lockLine: "For the exclusive club",
    emoji: "✦",
  },
];

export function isAudience(value: unknown): value is Audience {
  return value === "everyone" || value === "fans" || value === "exclusive";
}

export function audience(value: unknown): AudienceInfo {
  return AUDIENCES.find((a) => a.key === value) ?? AUDIENCES[0];
}

/* The smallest price we will take for one post. Below this the fee to
   move the money is most of the money. */
export const MIN_POST_PRICE = 10;

/** What a locked card says is behind the lock, e.g. "3 photos and a video". */
export function behindTheLock(
  photos: number | null,
  video: boolean | null
): string {
  const bits: string[] = [];
  if (photos && photos > 0) bits.push(`${photos} photo${photos === 1 ? "" : "s"}`);
  if (video) bits.push("a video");
  if (bits.length === 0) return "";
  return bits.join(" and ");
}
