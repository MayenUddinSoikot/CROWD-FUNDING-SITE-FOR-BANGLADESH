-- Creators attach photos and videos to a post by uploading them, so the
-- files they upload have to be removable again.
--
-- Until now nothing could be deleted from campaign-media: the bucket had
-- an upload policy and a read policy and no delete policy at all. A
-- creator who picked the wrong photo and pressed "Remove" only dropped
-- the link; the file stayed public at its URL for good. On a site that
-- carries photographs of people in trouble, that is a privacy problem,
-- not just wasted storage.
--
-- Same rule as the upload policy: the first folder of the path must be
-- your own user id, so nobody can reach into anyone else's folder.

drop policy if exists "Owners delete own campaign media" on storage.objects;

create policy "Owners delete own campaign media"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'campaign-media'
  and (storage.foldername(name))[1] = (auth.uid())::text
);
