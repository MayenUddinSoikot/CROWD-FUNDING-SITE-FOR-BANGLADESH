-- Deleting your own account.
--
-- Both app stores require this of any app you can sign up to, and it
-- is the right thing to offer anyway. The care is in what must NOT go
-- with it: a donation is somebody else's record of money they gave,
-- and donations cascade from campaigns, so a campaign that has taken
-- money is never deleted. The person is erased; the money's history
-- stays, with nobody's name on it.
--
-- What goes: the profile and everything hanging off it — posts, club
-- messages, tiers, memberships, payout details and the ID behind them
-- — plus the identity documents attached to their campaigns.
-- What stays, de-identified: donation rows, and any campaign that
-- raised money, frozen and stripped of the organiser's details.
-- A campaign that never raised anything is deleted outright.

create or replace function public.delete_my_account(p_confirm text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me      uuid := auth.uid();
  owed    numeric;
  kept    integer := 0;
  removed integer := 0;
begin
  if me is null then
    raise exception 'You need to be signed in.';
  end if;
  if p_confirm is distinct from 'DELETE' then
    raise exception 'Type DELETE to confirm.';
  end if;

  /* Money raised and not yet paid out. We cannot pay somebody whose
     payout details we have just deleted, so this one case stops and
     says so rather than quietly stranding the money. */
  select coalesce(sum(c.raised_amount), 0)
       - coalesce((select sum(p.amount) from payouts p
                    where p.campaign_id in (select id from campaigns
                                             where creator_id = me)), 0)
    into owed
    from campaigns c
   where c.creator_id = me;

  if owed > 0 then
    raise exception 'You have % taka raised that has not been paid out yet. Write to Shohay through Help & FAQ so we can pay you first, then delete the account.', round(owed);
  end if;

  -- The rows that hold an NID number, a phone and bank details, and
  -- the documents behind them.
  delete from campaign_verifications
   where campaign_id in (select id from campaigns where creator_id = me);
  delete from campaign_documents
   where campaign_id in (select id from campaigns where creator_id = me);

  -- A campaign nobody gave to is just a draft of theirs: it goes.
  with gone as (
    delete from campaigns c
     where c.creator_id = me
       and not exists (select 1 from donations d where d.campaign_id = c.id)
    returning 1
  )
  select count(*) into removed from gone;

  /* One that did take money stays as the record of it, frozen, with
     the organiser's details taken off. The story and the amount are
     what a donor gave against; the names and the district are not
     needed to keep that true. */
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

  -- Everything else hangs off the profile or the login and follows it:
  -- posts, club messages, tiers, memberships, payout details.
  delete from auth.users where id = me;

  return jsonb_build_object('deleted_campaigns', removed, 'kept_frozen', kept);
end;
$$;

revoke all on function public.delete_my_account(text) from public;
grant execute on function public.delete_my_account(text) to authenticated;
/* Supabase grants EXECUTE on a new public function to anon by
   default, and revoking from PUBLIC does not take that with it. The
   function refuses a caller with no auth.uid() anyway, but a signed-
   out role should not be able to reach it at all. */
revoke execute on function public.delete_my_account(text) from anon;
