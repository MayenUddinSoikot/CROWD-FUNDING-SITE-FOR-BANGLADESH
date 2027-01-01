"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type DeleteState = { error?: string } | undefined;

/* Closing an account for good.

   The storage files go first, while the person is still signed in and
   still owns them — their ID documents and campaign photos sit in
   buckets that only they may clear out. Then the database function
   does the rest in one transaction: personal data deleted, campaigns
   that took money frozen and stripped of names, donation records left
   standing because they are somebody else's record too.

   If the files cannot be removed the account is still closed. A file
   nobody can reach beats an account that will not die. */
export async function deleteMyAccount(
  _prev: DeleteState,
  formData: FormData
): Promise<DeleteState> {
  const confirm = String(formData.get("confirm") ?? "").trim();
  if (confirm !== "DELETE") {
    return { error: "Type DELETE in the box to confirm." };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  for (const bucket of ["campaign-docs", "campaign-media"]) {
    try {
      const { data: files } = await supabase.storage
        .from(bucket)
        .list(user.id, { limit: 1000 });
      const paths: string[] = [];
      for (const entry of files ?? []) {
        if (entry.id) {
          paths.push(`${user.id}/${entry.name}`);
          continue;
        }
        // A folder, not a file: one level down is as deep as we go.
        const { data: inner } = await supabase.storage
          .from(bucket)
          .list(`${user.id}/${entry.name}`, { limit: 1000 });
        for (const f of inner ?? []) {
          paths.push(`${user.id}/${entry.name}/${f.name}`);
        }
      }
      if (paths.length > 0) await supabase.storage.from(bucket).remove(paths);
    } catch {
      // Carry on: the account still closes.
    }
  }

  const { error } = await supabase.rpc("delete_my_account", {
    p_confirm: "DELETE",
  });
  if (error) return { error: error.message };

  await supabase.auth.signOut();
  redirect("/?goodbye=1");
}
