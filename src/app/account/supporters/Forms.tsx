"use client";

import { useActionState, useState } from "react";
import { addTier, addPost, updatePost } from "./actions";
import { Button, inputClass } from "@/components/ui";
import { PostMediaUpload } from "@/components/PostMediaUpload";
import { AudiencePicker } from "@/components/AudiencePicker";
import type { Audience } from "@/lib/audience";

/* Both forms keep every field controlled: React clears uncontrolled
   inputs once an action finishes, including when it finishes with an
   error, which would wipe what the creator just typed. */

function Notice({ state }: { state: { error?: string; done?: string } | undefined }) {
  if (state?.error) {
    return (
      <p
        className="mt-3 rounded-xl bg-accent-tint px-4 py-3 text-sm font-medium text-accent-ink"
        role="alert"
      >
        {state.error}
      </p>
    );
  }
  if (state?.done) {
    return (
      <p className="mt-3 rounded-xl bg-brand-tint px-4 py-3 text-sm font-semibold text-brand-dark">
        {state.done}
      </p>
    );
  }
  return null;
}

export function TierForm() {
  const [state, action, pending] = useActionState(addTier, undefined);
  const [name, setName] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [amount, setAmount] = useState("200");
  const [perks, setPerks] = useState("");
  const [exclusive, setExclusive] = useState(false);

  return (
    <form action={action}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-semibold" htmlFor="tier-name">
            Tier name
          </label>
          <input
            id="tier-name"
            name="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cha club"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-semibold" htmlFor="tier-amount">
            Taka per month
          </label>
          <input
            id="tier-amount"
            name="amount"
            type="number"
            min={10}
            inputMode="numeric"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <label className="mt-3 block text-sm font-semibold" htmlFor="tier-bn">
        Name in Bengali (optional)
      </label>
      <input
        id="tier-bn"
        name="name_bn"
        value={nameBn}
        onChange={(e) => setNameBn(e.target.value)}
        className={`font-bengali ${inputClass}`}
      />

      <label className="mt-3 block text-sm font-semibold" htmlFor="tier-perks">
        What supporters get (optional)
      </label>
      <textarea
        id="tier-perks"
        name="perks"
        rows={3}
        maxLength={500}
        value={perks}
        onChange={(e) => setPerks(e.target.value)}
        placeholder={"Your name on my page\nSupporters-only posts"}
        className={inputClass}
      />

      <label className="mt-4 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="is_exclusive"
          checked={exclusive}
          onChange={(e) => setExclusive(e.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        <span>
          ✦ This is my exclusive club
          <span className="block text-xs text-muted">
            Club members get your exclusive posts and can message you
            directly. Only one tier can be the club — ticking this moves it.
          </span>
        </span>
      </label>

      <Notice state={state} />

      <Button type="submit" disabled={pending} className="mt-4">
        {pending ? "Saving…" : "Add tier"}
      </Button>
    </form>
  );
}

export function PostForm({
  userId,
  hasExclusiveTier,
}: {
  userId: string;
  hasExclusiveTier: boolean;
}) {
  const [state, action, pending] = useActionState(addPost, undefined);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoSeconds, setVideoSeconds] = useState<number | null>(null);

  /* A saved post leaves an empty sheet behind, ready for the next one.
     Adjusting state during render is React's documented way to reset
     when something changes; an effect would run a frame too late and
     the rule here forbids it anyway. The token differs per save, so
     posting twice in a row clears twice. */
  const [lastSaved, setLastSaved] = useState<string | undefined>(undefined);
  if (state?.saved && state.saved !== lastSaved) {
    setLastSaved(state.saved);
    setTitle("");
    setBody("");
    setPhotos([]);
    setVideoUrl("");
    setVideoSeconds(null);
  }

  return (
    <form action={action}>
      <label className="block text-sm font-semibold" htmlFor="post-title">
        Headline
      </label>
      <input
        id="post-title"
        name="title"
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className={inputClass}
      />

      <label className="mt-3 block text-sm font-semibold" htmlFor="post-body">
        What do you want to say?
      </label>
      <textarea
        id="post-body"
        name="body"
        rows={5}
        maxLength={5000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={inputClass}
      />

      <PostMediaUpload
        userId={userId}
        photos={photos}
        video={videoUrl}
        videoSeconds={videoSeconds}
        onPhotos={setPhotos}
        onVideo={(url, seconds) => {
          setVideoUrl(url);
          setVideoSeconds(seconds);
        }}
      />

      <AudiencePicker hasExclusiveTier={hasExclusiveTier} />

      <Notice state={state} />

      <Button type="submit" disabled={pending} className="mt-4">
        {pending ? "Posting…" : "Post"}
      </Button>
    </form>
  );
}

/* Editing a post that is already up.

   Until now the only way to fix a typo in a headline was to delete the
   post and write it again, which loses its date and its place on the
   page. */
export function PostEditForm({
  userId,
  post,
  onDone,
  hasExclusiveTier,
}: {
  userId: string;
  hasExclusiveTier: boolean;
  post: {
    id: string;
    title: string;
    body: string | null;
    image_url: string | null;
    image_urls: string[] | null;
    video_url: string | null;
    video_seconds: number | null;
    audience: Audience;
    price: number | null;
  };
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(updatePost, undefined);
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.body ?? "");
  const [photos, setPhotos] = useState<string[]>(
    post.image_urls?.length
      ? post.image_urls
      : post.image_url
        ? [post.image_url]
        : []
  );
  const [videoUrl, setVideoUrl] = useState(post.video_url ?? "");
  const [videoSeconds, setVideoSeconds] = useState<number | null>(
    post.video_seconds ?? null
  );


  return (
    <form action={action} className="mt-4 border-t border-foreground/10 pt-4">
      <input type="hidden" name="id" value={post.id} />

      <label className="block text-sm font-semibold" htmlFor={`t-${post.id}`}>
        Headline
      </label>
      <input
        id={`t-${post.id}`}
        name="title"
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className={inputClass}
      />

      <label className="mt-3 block text-sm font-semibold" htmlFor={`b-${post.id}`}>
        What do you want to say?
      </label>
      <textarea
        id={`b-${post.id}`}
        name="body"
        rows={5}
        maxLength={5000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={inputClass}
      />

      <PostMediaUpload
        userId={userId}
        photos={photos}
        video={videoUrl}
        videoSeconds={videoSeconds}
        onPhotos={setPhotos}
        onVideo={(url, seconds) => {
          setVideoUrl(url);
          setVideoSeconds(seconds);
        }}
      />

      <AudiencePicker
        hasExclusiveTier={hasExclusiveTier}
        defaultAudience={post.audience}
        defaultPrice={post.price}
      />

      <Notice state={state} />

      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <button
          type="button"
          onClick={onDone}
          className="press min-h-[44px] rounded-full border border-foreground/20 px-5 text-sm font-bold hover:border-foreground/40"
        >
          {state?.done ? "Close" : "Cancel"}
        </button>
      </div>
    </form>
  );
}
