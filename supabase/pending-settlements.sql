-- Money still owed to somebody who has closed their account.
--
-- Run after account-deletion.sql; it replaces delete_my_account.
--
-- Closing an account no longer refuses when there is unpaid money.
-- But the money belongs to the campaign's beneficiary, not to Shohay,
-- and deleting the payout details would make it unpayable. So the
-- obligation outlives the account: just enough to pay them is copied
-- here, and everything else about them still goes.
--
-- Deliberately not copied: the identity document. It was checked
-- before the details were locked; paying out does not need it again.

create table if not exists public.pending_settlements (
  id             uuid primary key default gen_random_uuid(),
  amount         numeric not null check (amount > 0),
  campaign_ids   uuid[] not null default '{}',

  holder_name    text,
  phone          text,
  contact_email  text,
  method         text,
  bank_name      text,
  bank_branch    text,
  bank_account_name   text,
  bank_account_number text,
  wallet_number  text,

  note           text,
  created_at     timestamptz not null default now(),
  settled_at     timestamptz,
  settled_note   text
);

create index if not exists pending_settlements_open_idx
  on public.pending_settlements (created_at desc) where settled_at is null;

alter table public.pending_settlements enable row level security;

-- Admins only. The person it concerns no longer has an account.
drop policy if exists "Admins read settlements" on public.pending_settlements;
create policy "Admins read settlements"
  on public.pending_settlements for select using (public.is_admin());

drop policy if exists "Admins update settlements" on public.pending_settlements;
create policy "Admins update settlements"
  on public.pending_settlements for update using (public.is_admin());

create or replace function public.delete_my_account(p_confirm text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me      uuid := auth.uid();
  owed    numeric;
  pay     public.payout_accounts;
  mine    uuid[];
  kept    integer := 0;
  removed integer := 0;
  settle  uuid;
begin
  if me is null then
    raise exception 'You need to be signed in.';
  end if;
  if p_confirm is distinct from 'DELETE' then
    raise exception 'Type DELETE to confirm.';
  end if;

  select array_agg(id) into mine from campaigns where creator_id = me;

  select coalesce(sum(c.raised_amount), 0)
       - coalesce((select sum(p.amount) from payouts p
                    where p.campaign_id = any (coalesce(mine, '{}'))), 0)
    into owed
    from campaigns c
   where c.creator_id = me;

  /* Money we still owe them. Keep only what it takes to pay it, and
     flag it for an admin; everything else about them still goes. */
  if owed > 0 then
    select * into pay from payout_accounts where user_id = me;
    insert into pending_settlements (
      amount, campaign_ids, holder_name, phone, contact_email, method,
      bank_name, bank_branch, bank_account_name, bank_account_number,
      wallet_number, note
    ) values (
      owed, coalesce(mine, '{}'),
      pay.holder_name, pay.phone,
      (select u.email from auth.users u where u.id = me),
      pay.method, pay.bank_name, pay.bank_branch, pay.bank_account_name,
      pay.bank_account_number, pay.wallet_number,
      'Account closed by the person while this was unpaid.'
    ) returning id into settle;
  end if;

  delete from campaign_verifications where campaign_id = any (coalesce(mine, '{}'));
  delete from campaign_documents     where campaign_id = any (coalesce(mine, '{}'));

  with gone as (
    delete from campaigns c
     where c.creator_id = me
       and not exists (select 1 from donations d where d.campaign_id = c.id)
    returning 1
  )
  select count(*) into removed from gone;

  with frozen as (
    update campaigns set
      status                 = 'frozen',
      beneficiary_name       = null,
      organizer_name         = null,
      organizer_relationship = null,
      district               = null,
      social_links           = null,
      creator_id             = null
    where creator_id = me
    returning 1
  )
  select count(*) into kept from frozen;

  delete from auth.users where id = me;

  return jsonb_build_object(
    'deleted_campaigns', removed,
    'kept_frozen', kept,
    'owed', coalesce(owed, 0),
    'settlement', settle
  );
end;
$$;

revoke all on function public.delete_my_account(text) from public;
grant execute on function public.delete_my_account(text) to authenticated;
revoke execute on function public.delete_my_account(text) from anon;

-- What a person is still owed, so the page can warn them by name and
-- number before they confirm. Their own figure only.
create or replace function public.my_unpaid_total()
returns numeric
language sql stable security definer set search_path = public
as $$
  select greatest(
    coalesce((select sum(c.raised_amount) from campaigns c where c.creator_id = auth.uid()), 0)
    - coalesce((select sum(p.amount) from payouts p
                 where p.campaign_id in (select id from campaigns where creator_id = auth.uid())), 0),
    0);
$$;

revoke all on function public.my_unpaid_total() from public;
grant execute on function public.my_unpaid_total() to authenticated;
