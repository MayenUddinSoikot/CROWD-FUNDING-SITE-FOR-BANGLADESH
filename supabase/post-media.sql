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

-- ---------------------------------------------------------------------
-- A post carried exactly one photo. Creators want to show several — the
-- work, the people, the before and after — so the photos become a list.
-- image_url stays as the first one, because older posts and the
-- dashboard thumbnails still read it.
alter table public.creator_posts
  add column if not exists image_urls text[];

update public.creator_posts
set image_urls = array[image_url]
where image_url is not null and image_urls is null;

comment on column public.creator_posts.image_urls is
  'Every photo on the post, in display order. image_url mirrors the first for backwards compatibility.';

-- The public views carry the gallery too, and a locked post must not
-- leak its photos: image_urls is blanked exactly like image_url.
create or replace view public.public_creator_posts as
  select id, creator_id, title, body, image_url, video_url, created_at, image_urls
  from public.creator_posts
  where not members_only;

create or replace view public.public_creator_post_teasers as
  select
    id,
    creator_id,
    title,
    case when members_only then null::text else body end as body,
    case when members_only then null::text else image_url end as image_url,
    case when members_only then null::text else video_url end as video_url,
    members_only as locked,
    created_at,
    case when members_only then null::text[] else image_urls end as image_urls
  from public.creator_posts;

-- ---------------------------------------------------------------------
-- A video card says how long the clip is before you commit to watching
-- it. The browser knows the duration the moment the file is chosen, so
-- it is recorded at upload rather than worked out on the server.
alter table public.creator_posts
  add column if not exists video_seconds integer;

comment on column public.creator_posts.video_seconds is
  'Length of an uploaded video in whole seconds, captured in the browser at upload. Null for YouTube links and older posts.';

create or replace view public.public_creator_posts as
  select id, creator_id, title, body, image_url, video_url, created_at,
         image_urls, video_seconds
  from public.creator_posts
  where not members_only;

create or replace view public.public_creator_post_teasers as
  select
    id,
    creator_id,
    title,
    case when members_only then null::text else body end as body,
    case when members_only then null::text else image_url end as image_url,
    case when members_only then null::text else video_url end as video_url,
    members_only as locked,
    created_at,
    case when members_only then null::text[] else image_urls end as image_urls,
    case when members_only then null::integer else video_seconds end as video_seconds
  from public.creator_posts;
