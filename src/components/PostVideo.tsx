"use client";

import { useState } from "react";
import { youtubeEmbedUrl } from "@/lib/types";
import { SafeImage } from "@/components/SafeImage";

/* A video on a post: a still with a play button until somebody asks
   for it.

   Rendering the real player straight away put a black slab at the top
   of every card, and on a page with six video posts it also pulled in
   six YouTube players — about a megabyte of script each — before anyone
   had pressed anything. */

export function PostVideo({
  videoUrl,
  poster,
  clock,
  alt,
}: {
  videoUrl: string;
  /** Usually the post's first photo. */
  poster: string | null;
  clock: string | null;
  alt: string;
}) {
  const [playing, setPlaying] = useState(false);
  const embed = youtubeEmbedUrl(videoUrl);

  if (playing) {
    return embed ? (
      <div className="aspect-video w-full bg-black">
        <iframe
          src={`${embed}${embed.includes("?") ? "&" : "?"}autoplay=1`}
          title={alt}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full"
        />
      </div>
    ) : (
      <video
        src={videoUrl}
        controls
        autoPlay
        playsInline
        className="max-h-[520px] w-full bg-black object-contain"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={`Play video${clock ? ` — ${clock}` : ""}`}
      className="group relative block aspect-video w-full overflow-hidden bg-[#0f1211]"
    >
      {poster ? (
        <SafeImage
          src={poster}
          alt=""
          sizes="(min-width: 1024px) 640px, 100vw"
          className="h-full w-full object-cover opacity-85 transition group-hover:opacity-100"
          fallback={null}
        />
      ) : null}

      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 shadow-lg transition group-hover:scale-105">
          {/* A triangle, nudged right so it looks centred to the eye. */}
          <span className="ml-1 border-y-[11px] border-l-[18px] border-y-transparent border-l-[#0f1211]" />
        </span>
      </span>

      {clock ? (
        <span className="absolute bottom-3 left-3 rounded-md bg-black/75 px-2 py-1 text-xs font-bold tabular-nums text-white">
          {clock}
        </span>
      ) : null}
    </button>
  );
}
