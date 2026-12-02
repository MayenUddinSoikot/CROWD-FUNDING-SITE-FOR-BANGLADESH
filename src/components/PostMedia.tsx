import { youtubeEmbedUrl } from "@/lib/types";
import { SafeImage } from "@/components/SafeImage";

/* The photo and video attached to a creator's post.

   Both are shown when both are there. Showing only the video, as this
   did at first, means a creator uploads a picture and then cannot find
   it on their own page.

   Photos fill the frame; uploaded video and YouTube keep their own
   shape against black, so a vertical phone video doesn't get cropped. */

export function PostMedia({
  imageUrl,
  videoUrl,
  alt,
}: {
  imageUrl: string | null;
  videoUrl: string | null;
  alt: string;
}) {
  const embed = videoUrl ? youtubeEmbedUrl(videoUrl) : null;
  if (!videoUrl && !imageUrl) return null;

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

      {imageUrl ? (
        <SafeImage
          src={imageUrl}
          alt={alt}
          className="max-h-[520px] w-full bg-track object-cover"
          fallback={null}
        />
      ) : null}
    </>
  );
}
