-- Three audiences, a price per post, and the club chat.
--
-- Run after post-media.sql and post-likes-comments.sql.
--
-- A post is for everyone, for anyone paying monthly, or for the
-- exclusive club — a tier the creator marks as such. A locked post can
-- also carry a price, so somebody who does not want a monthly
-- commitment can buy that one post. Club members, and only club
-- members, can message the creator.
--
-- Buyers and supporters have no Shohay account, so both are identified
-- the way the rest of this site already does it: a secret key.

-- ---------------------------------------------------------------
-- Posts: who they are for, and what one costs
-- ---------------------------------------------------------------

alter table public.creator_posts
  add column if not exists audience text not null default 'everyone',
  add column if not exists price numeric;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'creator_posts_audience_check') then
    alter table public.creator_posts
      add constraint creator_posts_audience_check
      check (audience in ('everyone', 'fans', 'exclusive'));
  end if;
  -- A post everyone can read cannot also be for sale, and nothing is
  -- sold for less than it costs to collect.
  if not exists (select 1 from pg_constraint where conname = 'creator_posts_price_check') then
    alter table public.creator_posts
      add constraint creator_posts_price_check
      check (price is null or (price >= 10 and audience <> 'everyone'));
  end if;
end $$;

update public.creator_posts set audience = 'fans'
 where members_only and audience = 'everyone';

-- members_only stays, kept in step by a trigger, so anything still
-- reading it keeps telling the truth.
create or replace function public.sync_post_members_only()
returns trigger language plpgsql as $$
begin
  new.members_only := new.audience <> 'everyone';
  return new;
end;
$$;

drop trigger if exists creator_posts_sync_members_only on public.creator_posts;
create trigger creator_posts_sync_members_only
  before insert or update on public.creator_posts
  for each row execute function public.sync_post_members_only();

alter table public.membership_tiers
  add column if not exists is_exclusive boolean not null default false;

-- ---------------------------------------------------------------
-- Pay per view
-- ---------------------------------------------------------------

create table if not exists public.post_unlocks (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.creator_posts(id) on delete cascade,
  buyer_name  text,
  buyer_email text,
  buyer_phone text,
  amount      numeric not null check (amount >= 0),
  status      text not null default 'paid' check (status in ('initiated', 'paid', 'failed')),
  access_key  text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at  timestamptz not null default now(),
  paid_at     timestamptz
);

create index if not exists post_unlocks_post_idx on public.post_unlocks (post_id, created_at desc);
alter table public.post_unlocks enable row level security;

drop policy if exists "Creators read unlocks on their posts" on public.post_unlocks;
create policy "Creators read unlocks on their posts"
  on public.post_unlocks for select
  using (exists (select 1 from public.creator_posts cp
                  where cp.id = post_unlocks.post_id and cp.creator_id = auth.uid()));

-- ---------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------

create or replace view public.public_creator_posts as
  select id, creator_id, title, body, image_url, video_url, created_at,
         image_urls, video_seconds
    from public.creator_posts
   where audience = 'everyone';

drop view if exists public.public_creator_post_teasers;
create view public.public_creator_post_teasers as
  select
    id, creator_id, title,
    case when audience = 'everyone' then body          else null end as body,
    case when audience = 'everyone' then image_url     else null end as image_url,
    case when audience = 'everyone' then image_urls    else null end as image_urls,
    case when audience = 'everyone' then video_url     else null end as video_url,
    case when audience = 'everyone' then video_seconds else null end as video_seconds,
    audience <> 'everyone' as locked,
    audience,
    price,
    -- How much is behind the lock, so a teaser can say "3 photos and a
    -- video" without handing any of it over.
    case when audience = 'everyone' then null
         else coalesce(array_length(image_urls, 1),
                       case when image_url is null then 0 else 1 end)
    end as locked_photos,
    case when audience = 'everyone' then null else (video_url is not null) end as locked_video,
    created_at
  from public.creator_posts;

create or replace view public.public_membership_tiers as
  select id, creator_id, name, name_bn, amount, perks, "position", is_exclusive
    from public.membership_tiers
   where active;

-- ---------------------------------------------------------------
-- Who may read what
-- ---------------------------------------------------------------

create or replace function public.audience_allowed(p_audience text, p_exclusive boolean)
returns boolean language sql immutable as $$
  select case p_audience
           when 'everyone'  then true
           when 'fans'      then true
           when 'exclusive' then coalesce(p_exclusive, false)
           else false
         end;
$$;

drop function if exists public.supporter_posts(text, integer);
create function public.supporter_posts(access_key text, max_rows integer default 30)
returns table (
  id uuid, title text, body text, image_url text, image_urls text[],
  video_url text, video_seconds integer, audience text, price numeric,
  locked boolean, created_at timestamptz
)
language sql stable security definer set search_path to 'public'
as $$
  with me as (
    select m.creator_id, coalesce(t.is_exclusive, false) as exclusive
      from public.memberships m
      left join public.membership_tiers t on t.id = m.tier_id
     where length(coalesce(supporter_posts.access_key, '')) >= 24
       and m.access_key = supporter_posts.access_key
       and m.status = 'active'
  )
  select
    cp.id, cp.title,
    case when public.audience_allowed(cp.audience, me.exclusive) then cp.body else null end,
    case when public.audience_allowed(cp.audience, me.exclusive) then cp.image_url else null end,
    case when public.audience_allowed(cp.audience, me.exclusive) then cp.image_urls else null end,
    case when public.audience_allowed(cp.audience, me.exclusive) then cp.video_url else null end,
    case when public.audience_allowed(cp.audience, me.exclusive) then cp.video_seconds else null end,
    cp.audience, cp.price,
    not public.audience_allowed(cp.audience, me.exclusive),
    cp.created_at
  from public.creator_posts cp
  join me on me.creator_id = cp.creator_id
  order by cp.created_at desc
  limit greatest(1, least(coalesce(max_rows, 30), 100));
$$;

drop function if exists public.supporter_view(text);
create function public.supporter_view(access_key text)
returns table (
  creator_username text, creator_name text, creator_avatar text,
  tier_name text, amount numeric, started_at timestamptz,
  next_due_at timestamptz, status text, is_exclusive boolean
)
language sql stable security definer set search_path to 'public'
as $$
  select p.username, coalesce(p.display_name, p.username), p.avatar_url,
         t.name, m.amount, m.started_at, m.next_due_at, m.status,
         coalesce(t.is_exclusive, false)
    from public.memberships m
    join public.profiles p on p.id = m.creator_id
    left join public.membership_tiers t on t.id = m.tier_id
   where length(coalesce(supporter_view.access_key, '')) >= 24
     and m.access_key = supporter_view.access_key;
$$;

create or replace function public.buy_post_access(
  p_post uuid, p_name text, p_email text default null, p_phone text default null
) returns text
language plpgsql security definer set search_path to 'public'
as $$
declare
  post public.creator_posts;
  key  text;
begin
  select * into post from public.creator_posts where id = p_post;
  if not found then raise exception 'That post no longer exists.'; end if;
  if post.price is null then raise exception 'That post is not for sale.'; end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Give a name, so the creator knows who bought it.';
  end if;

  insert into public.post_unlocks (post_id, buyer_name, buyer_email, buyer_phone,
                                   amount, status, paid_at)
  values (p_post, trim(p_name),
          nullif(trim(coalesce(p_email, '')), ''),
          nullif(trim(coalesce(p_phone, '')), ''),
          post.price, 'paid', now())
  returning access_key into key;
  return key;
end;
$$;

-- Returns the key that opened each post too: it is the buyer's own,
-- and handing it back is what lets the page show them the permanent
-- link that outlives a cleared cookie.
drop function if exists public.unlocked_posts(text[]);
create function public.unlocked_posts(p_keys text[])
returns table (
  id uuid, creator_id uuid, title text, body text, image_url text,
  image_urls text[], video_url text, video_seconds integer,
  created_at timestamptz, access_key text
)
language sql stable security definer set search_path to 'public'
as $$
  select distinct on (cp.id)
         cp.id, cp.creator_id, cp.title, cp.body, cp.image_url,
         cp.image_urls, cp.video_url, cp.video_seconds, cp.created_at,
         u.access_key
    from public.post_unlocks u
    join public.creator_posts cp on cp.id = u.post_id
   where u.status = 'paid'
     and u.access_key = any (coalesce(p_keys, array[]::text[]))
     and array_length(p_keys, 1) between 1 and 60
   order by cp.id, u.created_at desc;
$$;

grant execute on function public.audience_allowed(text, boolean) to anon, authenticated;
grant execute on function public.supporter_posts(text, integer)  to anon, authenticated;
grant execute on function public.supporter_view(text)            to anon, authenticated;
grant execute on function public.buy_post_access(uuid, text, text, text) to anon, authenticated;
grant execute on function public.unlocked_posts(text[])          to anon, authenticated;
