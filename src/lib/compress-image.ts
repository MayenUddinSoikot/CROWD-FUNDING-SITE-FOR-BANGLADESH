/* Shrink a photo in the browser before it is uploaded.

   A photo straight off a phone is 3–6 MB, and on mobile data in Dhaka
   every one of those megabytes is paid for twice: once by the creator
   uploading it and again by every supporter who loads the page. Resized
   to 2000px and re-encoded as JPEG, the same picture is usually under
   500 KB and looks no different on a screen.

   It also solves a quieter problem: iPhones save photos as HEIC, which
   the storage bucket does not accept. Drawing the image to a canvas and
   writing JPEG out converts it on the way through. */

const MAX_EDGE = 2000;
const QUALITY = 0.82;
/* Below this there is nothing worth winning, and re-encoding a small
   image can make it bigger. */
const SKIP_UNDER_BYTES = 300 * 1024;

export type Compressed = {
  file: File;
  /** What we started with, for telling the creator what happened. */
  originalBytes: number;
  shrunk: boolean;
};

function swapExtension(name: string): string {
  return name.replace(/\.[^.]+$/, "") + ".jpg";
}

export async function compressImage(file: File): Promise<Compressed> {
  const originalBytes = file.size;
  const plainJpeg = file.type === "image/jpeg" || file.type === "image/jpg";

  if (plainJpeg && originalBytes < SKIP_UNDER_BYTES) {
    return { file, originalBytes, shrunk: false };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { file, originalBytes, shrunk: false };
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY)
    );
    if (!blob) return { file, originalBytes, shrunk: false };

    /* A HEIC that converted is a win whatever the size; a JPEG that got
       bigger is not, so keep whichever is smaller. */
    const converted = !plainJpeg;
    if (!converted && blob.size >= originalBytes) {
      return { file, originalBytes, shrunk: false };
    }

    return {
      file: new File([blob], swapExtension(file.name), {
        type: "image/jpeg",
        lastModified: Date.now(),
      }),
      originalBytes,
      shrunk: true,
    };
  } catch {
    /* Some formats cannot be decoded here. Upload the original and let
       the bucket decide — better than refusing the photo outright. */
    return { file, originalBytes, shrunk: false };
  }
}

export function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
