"use client";

import { useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { youtubeEmbedUrl } from "@/lib/types";

/* A photo and a video on a creator's post, chosen from the phone they
   are holding.

   The form used to ask for "Photo link (optional)" and a web address,
   which assumes the picture is already hosted somewhere. It never is —
   it is in the camera roll. */

const BUCKET = "campaign-media";
const MAX_PHOTO_MB = 10;
const MAX_VIDEO_MB = 50;
/* Past this, a supporter on mobile data in Dhaka pays real money to
   watch it. Allowed, but said out loud. */
const HEAVY_VIDEO_MB = 8;

function extensionOf(name: string): string {
  const m = /\.([a-zA-Z0-9]+)$/.exec(name);
  return m ? m[1].toLowerCase() : "bin";
}

export function PostMediaUpload({
  userId,
  image,
  video,
  onImage,
  onVideo,
}: {
  userId: string;
  image: string;
  video: string;
  onImage: (url: string) => void;
  onVideo: (url: string) => void;
}) {
  const [busy, setBusy] = useState<"photo" | "video" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [link, setLink] = useState(youtubeEmbedUrl(video) ? video : "");
  /* Files uploaded during this sitting. Pressing Remove on one of these
     really deletes it, because it is a mistake being undone and nothing
     else points at it yet. A photo that was already on a saved post is
     only detached - the saved post may still need it if they cancel. */
  const [freshlyUploaded] = useState<Set<string>>(() => new Set());
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  async function upload(file: File | undefined, kind: "photo" | "video") {
    if (!file) return;
    setError(null);
    setNote(null);

    const wantsImage = kind === "photo";
    if (!file.type.startsWith(wantsImage ? "image/" : "video/")) {
      setError(
        wantsImage
          ? "That is not a photo — pick a JPG or PNG."
          : "That is not a video — pick an MP4 or MOV."
      );
      return;
    }

    const limit = wantsImage ? MAX_PHOTO_MB : MAX_VIDEO_MB;
    const sizeMb = file.size / 1024 / 1024;
    if (sizeMb > limit) {
      setError(
        `That file is ${sizeMb.toFixed(1)} MB and the limit is ${limit} MB.` +
          (wantsImage ? "" : " Try a shorter clip.")
      );
      return;
    }

    setBusy(kind);
    try {
      const supabase = createBrowserSupabaseClient();
      // The first folder must be your own user id: that is what the
      // storage rule checks, so nobody can write into anyone else's.
      const path = `${userId}/post-${crypto.randomUUID()}.${extensionOf(file.name)}`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type });
      if (upErr) {
        setError(`Could not upload that: ${upErr.message}`);
        return;
      }
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      freshlyUploaded.add(data.publicUrl);
      if (wantsImage) {
        onImage(data.publicUrl);
      } else {
        setLink("");
        onVideo(data.publicUrl);
        if (sizeMb > HEAVY_VIDEO_MB) {
          setNote(
            `That clip is ${sizeMb.toFixed(1)} MB. It will play, but supporters on mobile data pay for every megabyte — a shorter one reaches more of them.`
          );
        }
      }
    } finally {
      setBusy(null);
      if (photoInput.current) photoInput.current.value = "";
      if (videoInput.current) videoInput.current.value = "";
    }
  }

  /** Drop it from the post, and from storage too when it was uploaded
      just now and nothing has been saved against it. */
  async function drop(url: string, clear: (v: string) => void) {
    clear("");
    if (!url || !freshlyUploaded.has(url)) return;
    freshlyUploaded.delete(url);
    const marker = `/${BUCKET}/`;
    const at = url.indexOf(marker);
    if (at < 0) return;
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.storage
        .from(BUCKET)
        .remove([decodeURIComponent(url.slice(at + marker.length))]);
    } catch {
      /* The post is already correct; a leftover file is not worth an
         error message in front of the creator. */
    }
  }

  const uploadedVideo = video && !youtubeEmbedUrl(video) ? video : "";

  return (
    <div className="mt-4 rounded-xl border border-foreground/10 bg-background p-4">
      <p className="text-sm font-semibold">Photo &amp; video · ছবি ও ভিডিও</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Straight from your phone — no links to paste. A post with a face in
        it is read far more often than one without.
      </p>

      {/* ---------- photo ---------- */}
      <div className="mt-4">
        <p className="text-sm font-medium">Photo</p>
        {image ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image}
              alt="Your post photo"
              className="h-24 w-32 rounded-xl border border-foreground/10 object-cover"
            />
            <button
              type="button"
              onClick={() => drop(image, onImage)}
              className="press min-h-[44px] rounded-full border border-foreground/20 px-4 text-sm font-bold hover:border-accent hover:text-accent"
            >
              Remove photo
            </button>
          </div>
        ) : null}
        <input
          ref={photoInput}
          id="post-photo-file"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => upload(e.target.files?.[0], "photo")}
        />
        <label
          htmlFor="post-photo-file"
          className="press mt-2 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-foreground/20 px-5 text-sm font-bold hover:border-brand hover:text-brand"
        >
          {busy === "photo"
            ? "Uploading…"
            : image
              ? "Choose a different photo"
              : "Choose a photo"}
        </label>
        <span className="ml-2 text-xs text-muted">
          JPG or PNG · up to {MAX_PHOTO_MB} MB
        </span>
      </div>

      {/* ---------- video ---------- */}
      <div className="mt-5 border-t border-foreground/[0.07] pt-4">
        <p className="text-sm font-medium">Video</p>
        {uploadedVideo ? (
          <div className="mt-2">
            <video
              src={uploadedVideo}
              controls
              playsInline
              preload="metadata"
              className="max-h-48 w-full rounded-xl bg-black object-contain"
            />
            <button
              type="button"
              onClick={() => drop(uploadedVideo, onVideo)}
              className="press mt-2 min-h-[44px] rounded-full border border-foreground/20 px-4 text-sm font-bold hover:border-accent hover:text-accent"
            >
              Remove video
            </button>
          </div>
        ) : null}
        <input
          ref={videoInput}
          id="post-video-file"
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(e) => upload(e.target.files?.[0], "video")}
        />
        <label
          htmlFor="post-video-file"
          className="press mt-2 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-foreground/20 px-5 text-sm font-bold hover:border-brand hover:text-brand"
        >
          {busy === "video"
            ? "Uploading…"
            : uploadedVideo
              ? "Choose a different video"
              : "Choose a video"}
        </label>
        <span className="ml-2 text-xs text-muted">
          MP4 or MOV · up to {MAX_VIDEO_MB} MB
        </span>

        <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted">
          or paste a YouTube link
        </p>
        <input
          type="url"
          value={link}
          onChange={(e) => {
            const v = e.target.value;
            setLink(v);
            // Only commit a link we can actually embed, so a half-typed
            // address never becomes the post's video.
            onVideo(youtubeEmbedUrl(v.trim()) ? v.trim() : "");
          }}
          placeholder="https://youtube.com/watch?v=…"
          className="field-ring mt-1 w-full rounded-xl border border-foreground/15 bg-card px-4 py-3 text-base outline-none"
        />
        {link && !youtubeEmbedUrl(link.trim()) ? (
          <p className="mt-1 text-xs text-accent">
            That is not a YouTube address we recognise yet.
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-accent">
          {error}
        </p>
      ) : null}
      {note ? <p className="mt-3 text-xs text-warn-ink">{note}</p> : null}

      <input type="hidden" name="image_url" value={image} />
      <input type="hidden" name="video_url" value={video} />
    </div>
  );
}
