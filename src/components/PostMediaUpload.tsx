"use client";

import { useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { youtubeEmbedUrl } from "@/lib/types";
import { compressImage, sizeLabel } from "@/lib/compress-image";
import { uploadWithProgress } from "@/lib/upload-with-progress";

/* Photos and a video on a creator's post, straight off the phone they
   are holding.

   Everything here exists because the first version did not: it took one
   photo, gave no sign that anything was happening during an upload, and
   handed a phone video to a single fetch that quietly died on mobile
   data. */

const BUCKET = "campaign-media";
const MAX_PHOTOS = 10;
const MAX_PHOTO_MB = 25; // before compression; what lands is far smaller
const MAX_VIDEO_MB = 50;
const HEAVY_VIDEO_MB = 8;

/** How long the clip runs. The browser knows once it has the metadata,
    and it is worth knowing: a card that says "2:14" gets watched more
    than one that makes you guess. */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    probe.preload = "metadata";
    probe.onloadedmetadata = () =>
      done(Number.isFinite(probe.duration) ? Math.round(probe.duration) : null);
    probe.onerror = () => done(null);
    probe.src = url;
    // Some formats never fire either event; don't hang the upload on it.
    window.setTimeout(() => done(null), 4000);
  });
}

function extensionOf(name: string): string {
  const m = /\.([a-zA-Z0-9]+)$/.exec(name);
  return m ? m[1].toLowerCase() : "bin";
}

function Bar({ pct, label }: { pct: number; label: string }) {
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex items-baseline justify-between text-xs font-semibold">
        <span>{label}</span>
        <span className="tabular-nums text-brand">{pct}%</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-track">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-200"
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
    </div>
  );
}

export function PostMediaUpload({
  userId,
  photos,
  video,
  videoSeconds,
  onPhotos,
  onVideo,
}: {
  userId: string;
  photos: string[];
  video: string;
  videoSeconds: number | null;
  onPhotos: (urls: string[]) => void;
  onVideo: (url: string, seconds: number | null) => void;
}) {
  const [photoJob, setPhotoJob] = useState<{ pct: number; label: string } | null>(null);
  const [videoJob, setVideoJob] = useState<{ pct: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [link, setLink] = useState(youtubeEmbedUrl(video) ? video : "");
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  /* Uploaded in this sitting and not yet saved against anything, so
     Remove can really delete them. */
  const [fresh] = useState<Set<string>>(() => new Set());

  async function addPhotos(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    setNote(null);

    const files = Array.from(list);
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      setError(`That is already ${MAX_PHOTOS} photos, which is the limit.`);
      return;
    }
    const taking = files.slice(0, room);
    if (files.length > room) {
      setNote(`Only the first ${room} were added — ${MAX_PHOTOS} is the limit.`);
    }

    const added: string[] = [];
    let saved = 0;

    for (let i = 0; i < taking.length; i++) {
      const original = taking[i];
      const counter = taking.length > 1 ? ` ${i + 1} of ${taking.length}` : "";

      if (!original.type.startsWith("image/")) {
        setError(`${original.name} is not a photo.`);
        continue;
      }
      if (original.size > MAX_PHOTO_MB * 1024 * 1024) {
        setError(
          `${original.name} is ${sizeLabel(original.size)} — the limit is ${MAX_PHOTO_MB} MB.`
        );
        continue;
      }

      setPhotoJob({ pct: 0, label: `Preparing photo${counter}…` });
      const { file, originalBytes, shrunk } = await compressImage(original);
      if (shrunk) saved += originalBytes - file.size;

      setPhotoJob({ pct: 0, label: `Uploading photo${counter}` });
      const path = `${userId}/post-${crypto.randomUUID()}.${extensionOf(file.name)}`;
      const result = await uploadWithProgress(BUCKET, path, file, (pct) =>
        setPhotoJob({ pct, label: `Uploading photo${counter}` })
      );
      if ("error" in result) {
        setError(`Could not upload ${original.name}: ${result.error}`);
        continue;
      }
      fresh.add(result.url);
      added.push(result.url);
    }

    setPhotoJob(null);
    if (photoInput.current) photoInput.current.value = "";
    if (added.length > 0) onPhotos([...photos, ...added]);
    if (saved > 0) {
      setNote(
        `Shrunk before upload — ${sizeLabel(saved)} less to send, and faster for everyone who opens the post.`
      );
    }
  }

  async function addVideo(file: File | undefined) {
    if (!file) return;
    setError(null);
    setNote(null);

    if (!file.type.startsWith("video/")) {
      setError("That is not a video — pick an MP4 or MOV.");
      return;
    }
    const mb = file.size / 1024 / 1024;
    if (mb > MAX_VIDEO_MB) {
      setError(
        `That clip is ${sizeLabel(file.size)} and the limit is ${MAX_VIDEO_MB} MB. ` +
          `Trim it shorter, or on an iPhone record at 720p (Settings → Camera → Record Video).`
      );
      return;
    }

    const seconds = await readDuration(file);
    setVideoJob({ pct: 0, label: "Uploading video" });
    const path = `${userId}/post-${crypto.randomUUID()}.${extensionOf(file.name)}`;
    const result = await uploadWithProgress(BUCKET, path, file, (pct) =>
      setVideoJob({ pct, label: "Uploading video" })
    );
    setVideoJob(null);
    if (videoInput.current) videoInput.current.value = "";

    if ("error" in result) {
      setError(`Could not upload that video: ${result.error}`);
      return;
    }
    fresh.add(result.url);
    setLink("");
    onVideo(result.url, seconds);
    if (mb > HEAVY_VIDEO_MB) {
      setNote(
        `That clip is ${sizeLabel(file.size)}. It will play, but supporters on mobile data pay for every megabyte — a shorter one reaches more of them.`
      );
    }
  }

  /** Drop it from the post, and from storage when it was uploaded just
      now and nothing has been saved against it yet. */
  async function drop(url: string) {
    if (!url || !fresh.has(url)) return;
    fresh.delete(url);
    const marker = `/${BUCKET}/`;
    const at = url.indexOf(marker);
    if (at < 0) return;
    try {
      await createBrowserSupabaseClient()
        .storage.from(BUCKET)
        .remove([decodeURIComponent(url.slice(at + marker.length))]);
    } catch {
      /* The post is already right; a leftover file is not worth an
         error message in front of the creator. */
    }
  }

  function removePhoto(url: string) {
    onPhotos(photos.filter((p) => p !== url));
    void drop(url);
  }

  function movePhoto(from: number, to: number) {
    if (to < 0 || to >= photos.length) return;
    const next = [...photos];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onPhotos(next);
  }

  const uploadedVideo = video && !youtubeEmbedUrl(video) ? video : "";
  const busy = photoJob !== null || videoJob !== null;

  return (
    <div className="mt-4 rounded-xl border border-foreground/10 bg-background p-4">
      <p className="text-sm font-semibold">Photos &amp; video · ছবি ও ভিডিও</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Straight from your phone — no links to paste. Photos are shrunk before
        they are sent, so they upload faster and still look sharp.
      </p>

      {/* ---------------- photos ---------------- */}
      <div className="mt-4">
        <p className="text-sm font-medium">
          Photos{" "}
          <span className="font-normal text-muted">
            · {photos.length} of {MAX_PHOTOS}
          </span>
        </p>

        {photos.length > 0 ? (
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {photos.map((url, i) => (
              <li
                key={url}
                className="overflow-hidden rounded-xl border border-foreground/10 bg-card"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Photo ${i + 1}`}
                  className="h-24 w-full bg-track object-cover"
                />
                <div className="flex items-center justify-between gap-1 px-1.5 py-1">
                  <span className="flex gap-0.5">
                    <button
                      type="button"
                      onClick={() => movePhoto(i, i - 1)}
                      disabled={i === 0}
                      aria-label={`Move photo ${i + 1} earlier`}
                      className="press min-h-[32px] min-w-[32px] rounded-lg text-xs font-bold disabled:opacity-30"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => movePhoto(i, i + 1)}
                      disabled={i === photos.length - 1}
                      aria-label={`Move photo ${i + 1} later`}
                      className="press min-h-[32px] min-w-[32px] rounded-lg text-xs font-bold disabled:opacity-30"
                    >
                      →
                    </button>
                  </span>
                  <button
                    type="button"
                    onClick={() => removePhoto(url)}
                    className="press min-h-[32px] rounded-lg px-2 text-xs font-bold text-accent"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {photoJob ? <Bar pct={photoJob.pct} label={photoJob.label} /> : null}

        <input
          ref={photoInput}
          id="post-photo-file"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => addPhotos(e.target.files)}
        />
        <label
          htmlFor="post-photo-file"
          aria-disabled={busy || photos.length >= MAX_PHOTOS}
          className={`press mt-2 inline-flex min-h-[44px] items-center rounded-full border border-foreground/20 px-5 text-sm font-bold ${
            busy || photos.length >= MAX_PHOTOS
              ? "pointer-events-none opacity-50"
              : "cursor-pointer hover:border-brand hover:text-brand"
          }`}
        >
          {photos.length >= MAX_PHOTOS
            ? "Photo limit reached"
            : photos.length > 0
              ? "Add more photos"
              : "Choose photos"}
        </label>
        <span className="ml-2 text-xs text-muted">
          Pick several at once · up to {MAX_PHOTOS}
        </span>
      </div>

      {/* ---------------- video ---------------- */}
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
              onClick={() => {
                const was = uploadedVideo;
                onVideo("", null);
                void drop(was);
              }}
              className="press mt-2 min-h-[44px] rounded-full border border-foreground/20 px-4 text-sm font-bold hover:border-accent hover:text-accent"
            >
              Remove video
            </button>
          </div>
        ) : null}

        {videoJob ? <Bar pct={videoJob.pct} label={videoJob.label} /> : null}

        <input
          ref={videoInput}
          id="post-video-file"
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(e) => addVideo(e.target.files?.[0])}
        />
        <label
          htmlFor="post-video-file"
          aria-disabled={busy}
          className={`press mt-2 inline-flex min-h-[44px] items-center rounded-full border border-foreground/20 px-5 text-sm font-bold ${
            busy
              ? "pointer-events-none opacity-50"
              : "cursor-pointer hover:border-brand hover:text-brand"
          }`}
        >
          {uploadedVideo ? "Choose a different video" : "Choose a video"}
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
            // A YouTube link has no length we can read from here.
            onVideo(youtubeEmbedUrl(v.trim()) ? v.trim() : "", null);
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

      {photos.map((url) => (
        <input key={url} type="hidden" name="image_urls" value={url} />
      ))}
      <input type="hidden" name="video_url" value={video} />
      <input type="hidden" name="video_seconds" value={videoSeconds ?? ""} />
    </div>
  );
}
