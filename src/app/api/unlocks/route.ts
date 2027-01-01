import { unlockKeys, unlockedPosts } from "@/lib/unlocks";

/* What this browser has bought.

   The unlock keys live in an httpOnly cookie, so the page's own
   JavaScript cannot read them — which is the point, and also why this
   endpoint exists. The browser asks here, the cookie rides along
   automatically, and the answer comes back as ordinary JSON. That
   keeps the cookie out of reach of any script on the page while
   letting the creator page itself be cached for everyone.

   Never cached, by anyone: the answer is particular to one browser. */

export const dynamic = "force-dynamic";

export async function GET() {
  const keys = await unlockKeys();
  const posts = keys.length > 0 ? [...(await unlockedPosts(keys)).values()] : [];
  return Response.json(
    { posts },
    { headers: { "cache-control": "private, no-store" } }
  );
}
