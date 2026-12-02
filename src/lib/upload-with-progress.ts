/* Upload a file to Supabase storage and report how far it has got.

   The storage client's own upload() is a single fetch with no progress
   and one shot at it. On a phone that means a 30 MB video shows nothing
   at all for two minutes and then says "Load failed" — which is Safari's
   way of saying the connection died, with no clue whether it was the
   size, the network or the server.

   XMLHttpRequest is the only thing in the browser that reports upload
   progress, so this goes direct to the storage REST endpoint with the
   signed-in user's token. A dropped connection is retried once, because
   on mobile the second attempt usually works. */

import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

export type UploadResult =
  | { url: string }
  | { error: string };

function endpoint(bucket: string, path: string): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1/object/${bucket}/${encodeURI(path)}`;
}

function describe(status: number, raw: string): string {
  if (status === 413) return "The file is too large for the server.";
  if (status === 401 || status === 403) {
    return "Your login has expired. Open the page again and sign in.";
  }
  if (status === 409) return "A file with that name already exists.";
  try {
    const parsed = JSON.parse(raw) as { message?: string; error?: string };
    const msg = parsed.message || parsed.error;
    if (msg) return msg;
  } catch {
    /* not JSON; fall through */
  }
  return `The server refused it (${status}).`;
}

async function attempt(
  bucket: string,
  path: string,
  file: File,
  token: string,
  anon: string,
  onProgress: (pct: number) => void
): Promise<UploadResult | "retry"> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint(bucket, path), true);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", anon);
    xhr.setRequestHeader("x-upsert", "false");
    if (file.type) xhr.setRequestHeader("content-type", file.type);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        const { data } = createBrowserSupabaseClient()
          .storage.from(bucket)
          .getPublicUrl(path);
        resolve({ url: data.publicUrl });
      } else {
        resolve({ error: describe(xhr.status, xhr.responseText) });
      }
    };
    // A network-level failure, which is the one worth trying again.
    xhr.onerror = () => resolve("retry");
    xhr.ontimeout = () => resolve("retry");
    xhr.send(file);
  });
}

export async function uploadWithProgress(
  bucket: string,
  path: string,
  file: File,
  onProgress: (pct: number) => void
): Promise<UploadResult> {
  const supabase = createBrowserSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (!token) {
    return { error: "You are not signed in any more — reload and try again." };
  }

  for (let tries = 0; tries < 2; tries++) {
    if (tries > 0) onProgress(0);
    const result = await attempt(bucket, path, file, token, anon, onProgress);
    if (result !== "retry") return result;
  }
  return {
    error:
      "The upload kept dropping out. That is usually the connection — " +
      "try again on wifi, or use a shorter clip.",
  };
}
