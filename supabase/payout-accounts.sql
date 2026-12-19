-- Where a person's money goes, and the ID that proves it is theirs.
--
-- One row per account. They choose a bank account or a mobile wallet,
-- upload a government ID, and submit. An admin checks it and locks it.
-- Once locked they can still SEE every detail but cannot change it,
-- because a payout destination that can be edited after approval is a
-- payout destination that can be swapped for someone else's.
--
-- Nothing writes to this table directly. Both writes go through
-- security definer functions, so "locked" cannot be set by the person
-- it is meant to constrain.

create table if not exists public.payout_accounts (
  user_id             uuid primary key references auth.users(id) on delete cascade,

  method              text not null check (method in ('bank', 'bkash', 'nagad')),

  -- Bank
  bank_name           text,
  bank_branch         text,
  bank_account_name   text,
  bank_account_number text,

  -- bKash / Nagad
  wallet_number       text,

  -- Who this account belongs to, and the document that proves it
  holder_name         text not null,
  phone               text not null,
  id_doc_type         text not null check (id_doc_type in ('nid', 'passport', 'birth_certificate')),
  id_doc_path         text not null,
  id_doc_name         text,

  status              text not null default 'submitted'
                        check (status in ('submitted', 'locked', 'rejected')),
  admin_note          text,
  locked_at           timestamptz,
  locked_by           uuid references auth.users(id),

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists payout_accounts_status_idx
  on public.payout_accounts (status, updated_at desc);

alter table public.payout_accounts enable row level security;

-- Read: your own, or anything if you are an admin. No INSERT or UPDATE
-- policy exists at all, on purpose: the functions below are the only
-- way in.
drop policy if exists "Read own payout account" on public.payout_accounts;
create policy "Read own payout account"
  on public.payout_accounts for select
  using (user_id = auth.uid() or public.is_admin());

-- The person's own save. Always lands as 'submitted' — this function
-- has no way to express 'locked'.
create or replace function public.save_payout_account(
  p_method              text,
  p_holder_name         text,
  p_phone               text,
  p_id_doc_type         text,
  p_id_doc_path         text,
  p_id_doc_name         text default null,
  p_bank_name           text default null,
  p_bank_branch         text default null,
  p_bank_account_name   text default null,
  p_bank_account_number text default null,
  p_wallet_number       text default null
) returns public.payout_accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  me       uuid := auth.uid();
  existing public.payout_accounts;
  saved    public.payout_accounts;
begin
  if me is null then
    raise exception 'You need to be signed in.';
  end if;

  select * into existing from payout_accounts where user_id = me;
  if found and existing.status = 'locked' then
    raise exception 'These details are locked. Ask Shohay to unlock them before changing anything.';
  end if;

  if p_method = 'bank' then
    if coalesce(trim(p_bank_name), '') = ''
       or coalesce(trim(p_bank_account_name), '') = ''
       or coalesce(trim(p_bank_account_number), '') = '' then
      raise exception 'A bank payout needs the bank name, the name on the account and the account number.';
    end if;
  else
    if coalesce(trim(p_wallet_number), '') = '' then
      raise exception 'Give the number the money should go to.';
    end if;
  end if;

  if coalesce(trim(p_id_doc_path), '') = '' then
    raise exception 'Upload a photo or PDF of your ID first.';
  end if;

  insert into payout_accounts as pa (
    user_id, method,
    bank_name, bank_branch, bank_account_name, bank_account_number,
    wallet_number, holder_name, phone,
    id_doc_type, id_doc_path, id_doc_name,
    status, admin_note, locked_at, locked_by, updated_at
  ) values (
    me, p_method,
    nullif(trim(coalesce(p_bank_name, '')), ''),
    nullif(trim(coalesce(p_bank_branch, '')), ''),
    nullif(trim(coalesce(p_bank_account_name, '')), ''),
    nullif(trim(coalesce(p_bank_account_number, '')), ''),
    nullif(trim(coalesce(p_wallet_number, '')), ''),
    trim(p_holder_name), trim(p_phone),
    p_id_doc_type, p_id_doc_path, nullif(trim(coalesce(p_id_doc_name, '')), ''),
    'submitted', null, null, null, now()
  )
  on conflict (user_id) do update set
    method               = excluded.method,
    bank_name            = excluded.bank_name,
    bank_branch          = excluded.bank_branch,
    bank_account_name    = excluded.bank_account_name,
    bank_account_number  = excluded.bank_account_number,
    wallet_number        = excluded.wallet_number,
    holder_name          = excluded.holder_name,
    phone                = excluded.phone,
    id_doc_type          = excluded.id_doc_type,
    id_doc_path          = excluded.id_doc_path,
    id_doc_name          = excluded.id_doc_name,
    status               = 'submitted',
    admin_note           = null,
    locked_at            = null,
    locked_by            = null,
    updated_at           = now()
  returning * into saved;

  return saved;
end;
$$;

-- The admin's verdict. Locking records who locked it and when.
create or replace function public.set_payout_account_status(
  p_user   uuid,
  p_status text,
  p_note   text default null
) returns public.payout_accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  saved public.payout_accounts;
begin
  if not public.is_admin() then
    raise exception 'Only Shohay can do that.';
  end if;
  if p_status not in ('submitted', 'locked', 'rejected') then
    raise exception 'Unknown status.';
  end if;

  update payout_accounts set
    status     = p_status,
    admin_note = nullif(trim(coalesce(p_note, '')), ''),
    locked_at  = case when p_status = 'locked' then now() else null end,
    locked_by  = case when p_status = 'locked' then auth.uid() else null end,
    updated_at = now()
  where user_id = p_user
  returning * into saved;

  if not found then
    raise exception 'No payout details for that account.';
  end if;
  return saved;
end;
$$;

revoke all on function public.save_payout_account(
  text, text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.save_payout_account(
  text, text, text, text, text, text, text, text, text, text, text) to authenticated;

revoke all on function public.set_payout_account_status(uuid, text, text) from public;
grant execute on function public.set_payout_account_status(uuid, text, text) to authenticated;

-- campaign-docs had SELECT and INSERT policies but no DELETE, so a
-- document uploaded by mistake could never be removed by anyone.
-- Owners may now delete their own files, except the ID behind a payout
-- account that has already been checked and locked: that one is the
-- evidence for the lock, so it has to outlive second thoughts.
drop policy if exists "Owners delete own campaign docs" on storage.objects;
create policy "Owners delete own campaign docs"
  on storage.objects for delete
  using (
    bucket_id = 'campaign-docs'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and not exists (
      select 1 from public.payout_accounts pa
      where pa.id_doc_path = storage.objects.name
        and pa.status = 'locked'
    )
  );

-- The login email for an account. auth.users is not reachable through
-- the API, and nothing in public duplicates it, so notifying someone
-- needs this one lookup. An admin may ask for anyone's; anyone else may
-- only ask for their own, which they already know.
create or replace function public.account_email(p_user uuid)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() and auth.uid() is distinct from p_user then
    raise exception 'Not allowed.';
  end if;
  return (select u.email from auth.users u where u.id = p_user);
end;
$$;

revoke all on function public.account_email(uuid) from public;
grant execute on function public.account_email(uuid) to authenticated;
