-- Likes and comments on a creator's post.
--
-- Neither needs an account. Shohay's whole promise to donors is that
-- they never have to make one, and a like you must sign up for is a
-- like nobody gives. A like is one per browser, keyed by a random id
-- kept in an httpOnly cookie; a comment asks for a name, which is the
-- same bar as giving money.
--
-- The raw tables are closed to the public. Everything a visitor sees
-- comes through the views at the bottom, and the two things a visitor
-- needs to DO — know what they have liked, and unlike it — go through
-- functions. Both exist for the same reason: a visitor_key is what
-- stops somebody liking a post twice, so it must never be readable, or
-- one key would let anyone remove anyone else's like.

create table if not exists public.post_likes (
  post_id uuid not null references public.creator_posts(id) on delete cascade,
  visitor_key text not null check (char_length(visitor_key) between 16 and 64),
  created_at timestamptz not null default now(),
  primary key (post_id, visitor_key)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.creator_posts(id) on delete cascade,
  author_name text not null check (char_length(trim(author_name)) between 2 and 60),
  body text not null check (char_length(trim(body)) between 1 and 1000),
  visitor_key text,
  -- Hidden rather than deleted, so a creator removing abuse still
  -- leaves the moderator something to look at.
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists post_comments_post_idx
  on public.post_comments (post_id, created_at desc);

-- A creator can stop taking comments on a particular post.
alter table public.creator_posts
  add column if not exists comments_closed boolean not null default false;

alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

-- A policy's subquery runs with the CALLER's rights, and creator_posts
-- only lets a creator read their own rows. Asking "is this post open?"
-- with a plain subquery therefore matched nothing for a visitor, and
-- every like and comment was refused. These answer as the table owner,
-- returning one boolean about one post and nothing else.
create or replace function public.post_is_open(pid uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.creator_posts where id = pid and not members_only
  );
$$;

create or replace function public.post_takes_comments(pid uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.creator_posts
    where id = pid and not members_only and not comments_closed
  );
$$;

-- Which of these posts has this browser already liked, so the heart can
-- be drawn filled in.
create or replace function public.my_liked_posts(visitor text, ids uuid[])
returns setof uuid language sql stable security definer set search_path = public
as $$
  select l.post_id from public.post_likes l
  where l.visitor_key = visitor and l.post_id = any(ids);
$$;

-- Removing a like cannot work through the table: PostgREST resolves the
-- rows a DELETE covers by selecting them first, and visitors have no
-- select policy, so the delete came back successful having removed
-- nothing. This deletes exactly one row, by the caller's own key.
create or replace function public.unlike_post(pid uuid, visitor text)
returns void language sql volatile security definer set search_path = public
as $$
  delete from public.post_likes
  where post_id = pid and visitor_key = visitor;
$$;

revoke all on function public.post_is_open(uuid) from public;
revoke all on function public.post_takes_comments(uuid) from public;
revoke all on function public.my_liked_posts(text, uuid[]) from public;
revoke all on function public.unlike_post(uuid, text) from public;
grant execute on function public.post_is_open(uuid) to anon, authenticated;
grant execute on function public.post_takes_comments(uuid) to anon, authenticated;
grant execute on function public.my_liked_posts(text, uuid[]) to anon, authenticated;
grant execute on function public.unlike_post(uuid, text) to anon, authenticated;

-- ---- likes ----
drop policy if exists "Anyone can like a post" on public.post_likes;
create policy "Anyone can like a post"
on public.post_likes for insert
with check (public.post_is_open(post_id));

drop policy if exists "Visitors remove their own like" on public.post_likes;
create policy "Visitors remove their own like"
on public.post_likes for delete using (true);

drop policy if exists "Creators read likes on their posts" on public.post_likes;
create policy "Creators read likes on their posts"
on public.post_likes for select using (
  exists (
    select 1 from public.creator_posts p
    where p.id = post_id and (p.creator_id = auth.uid() or is_admin())
  )
);

-- ---- comments ----
drop policy if exists "Anyone can comment on an open post" on public.post_comments;
create policy "Anyone can comment on an open post"
on public.post_comments for insert
with check (hidden = false and public.post_takes_comments(post_id));

drop policy if exists "Creators read comments on their posts" on public.post_comments;
create policy "Creators read comments on their posts"
on public.post_comments for select using (
  exists (
    select 1 from public.creator_posts p
    where p.id = post_id and (p.creator_id = auth.uid() or is_admin())
  )
);

drop policy if exists "Creators moderate comments on their posts" on public.post_comments;
create policy "Creators moderate comments on their posts"
on public.post_comments for update using (
  exists (
    select 1 from public.creator_posts p
    where p.id = post_id and (p.creator_id = auth.uid() or is_admin())
  )
);

drop policy if exists "Creators delete comments on their posts" on public.post_comments;
create policy "Creators delete comments on their posts"
on public.post_comments for delete using (
  exists (
    select 1 from public.creator_posts p
    where p.id = post_id and (p.creator_id = auth.uid() or is_admin())
  )
);

-- ---- what the public actually reads ----
create or replace view public.public_post_engagement as
  select
    p.id as post_id,
    (select count(*) from public.post_likes l where l.post_id = p.id) as likes,
    (select count(*) from public.post_comments c
      where c.post_id = p.id and not c.hidden) as comments,
    p.comments_closed
  from public.creator_posts p;

-- No visitor_key, no hidden rows, and nothing from a locked post.
create or replace view public.public_post_comments as
  select c.id, c.post_id, c.author_name, c.body, c.created_at
  from public.post_comments c
  join public.creator_posts p on p.id = c.post_id
  where not c.hidden and not p.members_only;

grant select on public.public_post_engagement to anon, authenticated;
grant select on public.public_post_comments to anon, authenticated;
