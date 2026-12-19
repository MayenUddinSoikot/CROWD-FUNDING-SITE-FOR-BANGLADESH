import Link from "next/link";
import { ButtonLink } from "@/components/ui";
import { formatTaka } from "@/lib/format";
import { audience as audienceInfo, behindTheLock, type Audience } from "@/lib/audience";

/* What a reader sees instead of a post they cannot read.

   Two doors, and it names both: join for everything, or buy this one
   post if the creator put a price on it. Saying what is behind the
   lock — three photos and a video — is the honest version of a
   blurred preview: it tells you what you would get without handing
   over any of it. */

export function PostLock({
  audience: which,
  price,
  photos,
  video,
  creatorName,
  joinHref,
  unlockHref,
  size = "lg",
}: {
  audience: Audience;
  price: number | null;
  photos: number | null;
  video: boolean | null;
  creatorName: string;
  joinHref: string;
  unlockHref: string;
  size?: "sm" | "lg";
}) {
  const info = audienceInfo(which);
  const inside = behindTheLock(photos, video);
  const club = which === "exclusive";

  return (
    <div
      className={`rounded-2xl bg-card text-center shadow-soft ${
        size === "lg" ? "p-6 sm:p-10" : "p-5"
      }`}
    >
      <p className={size === "lg" ? "text-4xl" : "text-2xl"} aria-hidden="true">
        {club ? "✦" : "🔒"}
      </p>
      <p className={`mt-3 font-bold ${size === "lg" ? "text-lg" : "text-base"}`}>
        {club
          ? `This one is for ${creatorName}'s exclusive club`
          : `This one is for ${creatorName}'s supporters`}
      </p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-body">
        {inside ? `${inside.charAt(0).toUpperCase() + inside.slice(1)} inside. ` : ""}
        {club
          ? "Club members read it, and can message them directly."
          : "Monthly supporters read it, and everything else behind the lock."}{" "}
        The rest never leaves our database.
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <ButtonLink href={joinHref} size={size === "lg" ? "lg" : undefined}>
          {club ? "Join the club" : "Become a supporter"}
        </ButtonLink>
        {price ? (
          <Link
            href={unlockHref}
            className="press inline-flex min-h-[44px] items-center rounded-full border border-brand px-5 text-sm font-bold text-brand no-underline hover:bg-brand-tint"
          >
            Or buy this post · {formatTaka(price)}
          </Link>
        ) : null}
      </div>

      {price ? (
        <p className="mt-3 text-xs text-muted">
          One payment, this post only. No monthly commitment.
        </p>
      ) : (
        <p className="mt-3 text-xs text-muted">{info.lockLine}</p>
      )}
    </div>
  );
}
