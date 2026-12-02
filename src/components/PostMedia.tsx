import { SafeImage } from "@/components/SafeImage";
import { PostVideo } from "@/components/PostVideo";

/* The photos and video on a creator's post.

   Several photos become a mosaic rather than a row of equal squares:
   one large, the rest stacked beside it. That is the arrangement every
   feed worth copying settles on, because it gives the eye somewhere to
   land instead of splitting attention evenly across identical tiles. */

export function formatClock(seconds: number | null | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Mosaic({ photos, alt }: { photos: string[]; alt: string }) {
  if (photos.length === 1) {
    return (
      <SafeImage
        src={photos[0]}
        alt={alt}
        sizes="(min-width: 1024px) 640px, 100vw"
        className="aspect-[16/10] w-full bg-track object-cover"
        fallback={null}
      />
    );
  }

  if (photos.length === 2) {
    return (
      <div className="grid aspect-[16/10] grid-cols-2 gap-1">
        {photos.map((src, i) => (
          <SafeImage
            key={src}
            src={src}
            alt={`${alt} — ${i + 1} of 2`}
            sizes="50vw"
            className="h-full w-full bg-track object-cover"
            fallback={null}
          />
        ))}
      </div>
    );
  }

  /* Three or more: one large on the left, two stacked on the right, and
     a "+n" on the last tile when there are more than three. */
  const [lead, second, third] = photos;
  const extra = photos.length - 3;
  return (
    <div className="grid aspect-[16/10] grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-1">
      <SafeImage
        src={lead}
        alt={`${alt} — 1 of ${photos.length}`}
        sizes="(min-width: 1024px) 420px, 66vw"
        className="h-full w-full bg-track object-cover"
        fallback={null}
      />
      <div className="grid grid-rows-2 gap-1">
        <SafeImage
          src={second}
          alt={`${alt} — 2 of ${photos.length}`}
          sizes="(min-width: 1024px) 210px, 33vw"
          className="h-full w-full bg-track object-cover"
          fallback={null}
        />
        <div className="relative">
          <SafeImage
            src={third}
            alt={`${alt} — 3 of ${photos.length}`}
            sizes="(min-width: 1024px) 210px, 33vw"
            className="h-full w-full bg-track object-cover"
            fallback={null}
          />
          {extra > 0 ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-extrabold text-white">
              +{extra}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function PostMedia({
  imageUrl,
  imageUrls,
  videoUrl,
  videoSeconds,
  alt,
}: {
  imageUrl: string | null;
  imageUrls?: string[] | null;
  videoUrl: string | null;
  videoSeconds?: number | null;
  alt: string;
}) {
  const photos =
    imageUrls && imageUrls.length > 0 ? imageUrls : imageUrl ? [imageUrl] : [];
  if (!videoUrl && photos.length === 0) return null;

  const clock = formatClock(videoSeconds);

  return (
    <>
      {videoUrl ? (
        <PostVideo
          videoUrl={videoUrl}
          poster={photos[0] ?? null}
          clock={clock}
          alt={alt}
        />
      ) : null}

      {/* When a video carries the first photo as its still, the rest of
          the gallery goes underneath; on a photo-only post all of them
          do. */}
      {photos.length > (videoUrl ? 1 : 0) ? (
        <Mosaic photos={videoUrl ? photos.slice(1) : photos} alt={alt} />
      ) : null}
    </>
  );
}
