-- Settling a donation, once the gateway has confirmed it.
--
-- The app asks SSLCommerz, server to server, what a val_id is worth.
-- It then brings the answer here, and this decides. The amount owed
-- lives in this row, so the comparison belongs here too: the app
-- never gets to say what a donation was supposed to cost.
--
-- Marking paid is idempotent. SSLCommerz calls the success URL and
-- the IPN separately, and may retry either, so the update only ever
-- moves a row out of 'initiated'. A second arrival changes nothing
-- and is not an error.

create or replace function public.settle_donation(
  p_tran_id     text,
  p_val_id      text,
  p_paid_amount numeric,
  p_method      text default null,
  p_bank_tran   text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  d      public.donations;
  owed   numeric;
begin
  if coalesce(trim(p_tran_id), '') = '' then
    raise exception 'No transaction id.';
  end if;

  select * into d from public.donations where tran_id = p_tran_id;
  if not found then
    raise exception 'No donation for that transaction.';
  end if;

  if d.status = 'paid' then
    -- Already settled: the IPN and the browser both arrived.
    return jsonb_build_object('status', 'paid', 'changed', false);
  end if;

  owed := coalesce(d.amount, 0) + coalesce(d.tip_amount, 0);

  -- A paisa of rounding is the gateway's; anything more is a shortfall
  -- and the donation stays unpaid.
  if coalesce(p_paid_amount, 0) + 0.01 < owed then
    raise exception 'Paid % against % owed.', p_paid_amount, owed;
  end if;

  update public.donations set
    status         = 'paid',
    paid_at        = now(),
    val_id         = p_val_id,
    payment_method = coalesce(p_method, payment_method)
  where id = d.id and status = 'initiated';

  return jsonb_build_object('status', 'paid', 'changed', true, 'amount', owed);
end;
$$;

-- A payment that failed or was abandoned. Never touches one that has
-- already been paid: a late failure notice after a good payment must
-- not undo it.
create or replace function public.fail_donation(p_tran_id text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.donations
     set status = 'failed'
   where tran_id = p_tran_id and status = 'initiated';
  return jsonb_build_object('status', 'failed', 'changed', found);
end;
$$;

revoke all on function public.settle_donation(text, text, numeric, text, text) from public;
revoke all on function public.fail_donation(text, text) from public;
grant execute on function public.settle_donation(text, text, numeric, text, text) to anon, authenticated;
grant execute on function public.fail_donation(text, text) to anon, authenticated;

-- Donations are written by the gateway round trip, so the transaction
-- id has to be unique and quick to find.
create unique index if not exists donations_tran_id_key
  on public.donations (tran_id) where tran_id is not null;
