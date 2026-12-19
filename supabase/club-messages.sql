-- Chat between a creator and their exclusive club.
--
-- Run after audiences-and-pay-per-view.sql.
--
-- One thread per membership. Members have no account, so their side
-- goes through functions keyed by the same secret access_key that gets
-- them to their supporter page; the creator's side is ordinary RLS.
-- Both sides re-check that the membership is active and on the club
-- tier, because letting a lapsed member keep the thread open would be
-- a quiet way of giving away what the club is for.

create table if not exists public.club_messages (
  id            uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships(id) on delete cascade,
  creator_id    uuid not null references public.profiles(id) on delete cascade,
  from_creator  boolean not null,
  body          text not null check (length(btrim(body)) between 1 and 2000),
  created_at    timestamptz not null default now(),
  read_at       timestamptz
);

create index if not exists club_messages_thread_idx
  on public.club_messages (membership_id, created_at);
create index if not exists club_messages_creator_idx
  on public.club_messages (creator_id, created_at desc);

alter table public.club_messages enable row level security;

drop policy if exists "Creators read their club messages" on public.club_messages;
create policy "Creators read their club messages"
  on public.club_messages for select
  using (creator_id = auth.uid());

create or replace function public.club_membership(p_key text)
returns public.memberships
language sql stable security definer set search_path to 'public'
as $$
  select m.*
    from public.memberships m
    join public.membership_tiers t on t.id = m.tier_id
   where length(coalesce(p_key, '')) >= 24
     and m.access_key = p_key
     and m.status = 'active'
     and t.is_exclusive;
$$;

/* RETURNS TABLE names the output columns, so an unqualified
   `from_creator` or `read_at` in the body could mean either those or
   the table's own and Postgres refuses to guess. Every reference below
   is qualified through an alias. */

create or replace function public.club_thread(p_key text, p_limit integer default 200)
returns table (id uuid, from_creator boolean, body text,
               created_at timestamptz, read_at timestamptz)
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  m public.memberships;
begin
  m := public.club_membership(p_key);
  if m.id is null then raise exception 'The club chat is for exclusive members.'; end if;

  update public.club_messages cm
     set read_at = now()
   where cm.membership_id = m.id and cm.from_creator and cm.read_at is null;

  return query
    select cm.id, cm.from_creator, cm.body, cm.created_at, cm.read_at
      from public.club_messages cm
     where cm.membership_id = m.id
     order by cm.created_at
     limit greatest(1, least(coalesce(p_limit, 200), 500));
end;
$$;

create or replace function public.send_club_message(p_key text, p_body text)
returns uuid
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  m      public.memberships;
  body   text := btrim(coalesce(p_body, ''));
  fresh  uuid;
  recent integer;
begin
  m := public.club_membership(p_key);
  if m.id is null then raise exception 'The club chat is for exclusive members.'; end if;
  if length(body) = 0 then raise exception 'Write something first.'; end if;
  if length(body) > 2000 then
    raise exception 'That message is too long — 2000 characters at most.';
  end if;

  select count(*) into recent
    from public.club_messages cm
   where cm.membership_id = m.id and not cm.from_creator
     and cm.created_at > now() - interval '1 minute';
  if recent >= 10 then
    raise exception 'Slow down a moment — too many messages at once.';
  end if;

  insert into public.club_messages (membership_id, creator_id, from_creator, body)
  values (m.id, m.creator_id, false, body)
  returning id into fresh;
  return fresh;
end;
$$;

create or replace function public.my_club_threads()
returns table (membership_id uuid, supporter_name text, tier_name text,
               amount numeric, started_at timestamptz,
               last_body text, last_at timestamptz, last_from_creator boolean,
               unread integer, access_key text)
language sql stable security definer set search_path to 'public'
as $$
  select m.id, coalesce(m.supporter_name, 'A supporter'), t.name, m.amount, m.started_at,
         last.body, last.created_at, last.from_creator,
         coalesce(un.n, 0)::integer, m.access_key
  from public.memberships m
  join public.membership_tiers t on t.id = m.tier_id
  left join lateral (
    select cm.body, cm.created_at, cm.from_creator
      from public.club_messages cm
     where cm.membership_id = m.id
     order by cm.created_at desc limit 1
  ) last on true
  left join lateral (
    select count(*) as n from public.club_messages cm
     where cm.membership_id = m.id and not cm.from_creator and cm.read_at is null
  ) un on true
  where m.creator_id = auth.uid() and m.status = 'active' and t.is_exclusive
  order by coalesce(last.created_at, m.started_at) desc;
$$;

create or replace function public.creator_thread(p_membership uuid, p_limit integer default 200)
returns table (id uuid, from_creator boolean, body text,
               created_at timestamptz, read_at timestamptz)
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  owner uuid;
begin
  select m.creator_id into owner from public.memberships m where m.id = p_membership;
  if owner is null or owner is distinct from auth.uid() then
    raise exception 'That is not your conversation.';
  end if;

  update public.club_messages cm
     set read_at = now()
   where cm.membership_id = p_membership and not cm.from_creator and cm.read_at is null;

  return query
    select cm.id, cm.from_creator, cm.body, cm.created_at, cm.read_at
      from public.club_messages cm
     where cm.membership_id = p_membership
     order by cm.created_at
     limit greatest(1, least(coalesce(p_limit, 200), 500));
end;
$$;

create or replace function public.send_creator_message(p_membership uuid, p_body text)
returns uuid
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  m     public.memberships;
  excl  boolean;
  body  text := btrim(coalesce(p_body, ''));
  fresh uuid;
begin
  select mm.* into m from public.memberships mm where mm.id = p_membership;
  if m.id is null or m.creator_id is distinct from auth.uid() then
    raise exception 'That is not your conversation.';
  end if;
  select t.is_exclusive into excl from public.membership_tiers t where t.id = m.tier_id;
  if not coalesce(excl, false) or m.status <> 'active' then
    raise exception 'That supporter is not in your exclusive club.';
  end if;
  if length(body) = 0 then raise exception 'Write something first.'; end if;
  if length(body) > 2000 then
    raise exception 'That message is too long — 2000 characters at most.';
  end if;

  insert into public.club_messages (membership_id, creator_id, from_creator, body)
  values (m.id, m.creator_id, true, body)
  returning id into fresh;
  return fresh;
end;
$$;

revoke all on function public.club_membership(text) from public;
grant execute on function public.club_thread(text, integer)       to anon, authenticated;
grant execute on function public.send_club_message(text, text)    to anon, authenticated;
grant execute on function public.my_club_threads()                to authenticated;
grant execute on function public.creator_thread(uuid, integer)    to authenticated;
grant execute on function public.send_creator_message(uuid, text) to authenticated;

-- ---------------------------------------------------------------
-- Who to tell, after something happened in an anonymous action
-- ---------------------------------------------------------------
--
-- A member writing to their creator, and a buyer unlocking a post,
-- both run with the anon key, which cannot read auth.users. These two
-- functions do that lookup — but each demands the caller's own secret
-- key first, so the only person who can learn a creator's address is
-- the member or buyer who just acted, about their own action. Nobody
-- can walk the table.

create or replace function public.club_message_alert(p_key text, p_message uuid)
returns table (to_email text, creator_name text, member_name text,
               preview text, notify boolean)
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
declare
  m       public.memberships;
  msg     public.club_messages;
  pending integer;
begin
  m := public.club_membership(p_key);
  if m.id is null then raise exception 'The club chat is for exclusive members.'; end if;

  select * into msg from public.club_messages cm
   where cm.id = p_message and cm.membership_id = m.id and not cm.from_creator;
  if not found then raise exception 'No such message.'; end if;

  -- One email per burst, not per message. If something of theirs is
  -- already sitting unread, the creator has been told; a second email
  -- would only teach them to ignore the first.
  select count(*) into pending
    from public.club_messages cm
   where cm.membership_id = m.id and not cm.from_creator
     and cm.read_at is null and cm.id <> p_message;

  return query
    select u.email::text,
           coalesce(p.display_name, p.username)::text,
           coalesce(m.supporter_name, 'A club member')::text,
           left(msg.body, 300),
           pending = 0
      from auth.users u
      join public.profiles p on p.id = u.id
     where u.id = m.creator_id;
end;
$$;

create or replace function public.purchase_alert(p_key text)
returns table (to_email text, creator_name text, creator_username text,
               buyer_name text, post_title text, amount numeric)
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
declare
  un public.post_unlocks;
begin
  select * into un from public.post_unlocks pu
   where pu.access_key = p_key and pu.status = 'paid';
  if not found then raise exception 'No such purchase.'; end if;

  return query
    select u.email::text,
           coalesce(p.display_name, p.username)::text,
           p.username::text,
           coalesce(un.buyer_name, 'Someone')::text,
           cp.title::text,
           un.amount
      from public.creator_posts cp
      join public.profiles p on p.id = cp.creator_id
      join auth.users u on u.id = cp.creator_id
     where cp.id = un.post_id;
end;
$$;

revoke all on function public.club_message_alert(text, uuid) from public;
revoke all on function public.purchase_alert(text) from public;
grant execute on function public.club_message_alert(text, uuid) to anon, authenticated;
grant execute on function public.purchase_alert(text) to anon, authenticated;
