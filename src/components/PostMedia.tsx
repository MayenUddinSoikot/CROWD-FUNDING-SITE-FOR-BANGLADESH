import { youtubeEmbedUrl } from "@/lib/types";
import { SafeImage } from "@/components/SafeImage";

/* The photos and video attached to a creator's post.

   Everything the creator attached is shown. An earlier version rendered
   only the video when a post had both, so a creator could upload a
   picture and then not find it on their own page.

   Photos fill the frame; uploaded video and YouTube keep their own
   shape against black, so a vertical phone video doesn't get cropped. */

export function PostMedia({
  imageUrl,
  imageUrls,
  videoUrl,
  alt,
}: {
  imageUrl: string | null;
  /** The gallery. Older posts have none and fall back to imageUrl. */
  imageUrls?: string[] | null;
  videoUrl: string | null;
  alt: string;
}) {
  const photos =
    imageUrls && imageUrls.length > 0
      ? imageUrls
      : imageUrl
        ? [imageUrl]
        : [];
  const embed = videoUrl ? youtubeEmbedUrl(videoUrl) : null;
  if (!videoUrl && photos.length === 0) return null;

  return (
    <>
      {embed ? (
        <div className="aspect-video w-full bg-black">
          <iframe
            src={embed}
            title={alt}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full"
          />
        </div>
      ) : videoUrl ? (
        <video
          src={videoUrl}
          controls
          playsInline
          preload="metadata"
          className="max-h-[520px] w-full bg-black object-contain"
        />
      ) : null}

      {/* One photo fills the card. Several become a grid that stays
          readable on a phone: two across, the first one full width when
          the count is odd so the grid never ends on a gap. */}
      {photos.length === 1 ? (
        <SafeImage
          src={photos[0]}
          alt={alt}
          className="max-h-[520px] w-full bg-track object-cover"
          fallback={null}
        />
      ) : photos.length > 1 ? (
        <div className="grid grid-cols-2 gap-0.5">
          {photos.map((src, i) => (
            <SafeImage
              key={src}
              src={src}
              alt={`${alt} — photo ${i + 1} of ${photos.length}`}
              sizes="(min-width: 640px) 320px, 50vw"
              className={`h-40 w-full bg-track object-cover sm:h-52 ${
                photos.length % 2 === 1 && i === 0 ? "col-span-2 h-56 sm:h-72" : ""
              }`}
              fallback={null}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}
