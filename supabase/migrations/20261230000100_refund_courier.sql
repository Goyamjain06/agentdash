-- Run after 20261229000300_refunds.sql. MADE-UP data only, like that file.
--
-- An approved refund is no longer paid at once. It is held until the courier reports back:
--   delivered order   pickup_pending   picked_up -> paid        nothing_to_collect -> a person
--   lost parcel       trace_pending    confirmed_lost -> paid   found_delivered -> a person
-- With no report it stays on hold. Our own delivery record picks the row, never the agent.

begin;

alter table public.refunds drop constraint refunds_status_check;
-- This one said that an automatic approval is always paid.
alter table public.refunds drop constraint refunds_check2;
alter table public.refunds
  add column courier_report text check (courier_report in ('picked_up', 'nothing_to_collect', 'confirmed_lost', 'found_delivered')),
  add column courier_at timestamptz,
  add constraint refunds_status_check check (status in ('pickup_pending', 'trace_pending', 'paid', 'waiting', 'closed')),
  add constraint refunds_held_check check (status not in ('pickup_pending', 'trace_pending') or (outcome = 'auto_approved' and order_id is not null and amount_paise is not null)),
  add constraint refunds_courier_check check ((courier_report is null) = (courier_at is null)),
  -- A refund that went through save_refund() is only paid after one of these two reports.
  add constraint refunds_release_check check (ticket_id is null or outcome <> 'auto_approved' or status <> 'paid' or courier_report in ('picked_up', 'confirmed_lost') is true);

create or replace function public.refund_facts(p_ticket text, p_order text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'totalPaise', o.total_paise,
    'refundedPaise', (select coalesce(sum(r.amount_paise), 0) from public.refunds r where r.order_id = o.id and r.status = 'paid'),
    'heldPaise', (select coalesce(sum(r.amount_paise), 0) from public.refunds r where r.order_id = o.id and r.status in ('pickup_pending', 'trace_pending')),
    'otherWaiting', exists (select 1 from public.refunds r where r.order_id = o.id and r.status = 'waiting'),
    -- Counted from when the customer wrote, so a slow answer from us can't cost them the refund.
    'daysSinceDelivery', (t.received_at at time zone 'Asia/Kolkata')::date - (o.delivered_at at time zone 'Asia/Kolkata')::date,
    'overdue', o.delivered_at is null and (t.received_at at time zone 'Asia/Kolkata')::date > (o.due_at at time zone 'Asia/Kolkata')::date,
    -- Refunds on hold count as well, or a customer could send many before the first pickup.
    'recentRefunds', (select count(*) from public.refunds r join public.orders x on x.id = r.order_id
      where x.customer_id = o.customer_id and r.status in ('paid', 'pickup_pending', 'trace_pending')
        and coalesce(r.paid_at, r.created_at) > now() - make_interval(days => p.recent_days)),
    -- Counted on the day of the approval, whether or not the courier has been yet.
    'autoTodayPaise', (select coalesce(sum(r.amount_paise), 0) from public.refunds r
      where r.outcome = 'auto_approved' and r.status in ('paid', 'pickup_pending', 'trace_pending')
        and (r.created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'policy', jsonb_build_object('autoLimitPaise', p.auto_limit_paise, 'dailyLimitPaise', p.daily_limit_paise,
      'windowDays', p.window_days, 'maxRecent', p.max_recent)
  )
  from public.refund_tickets t
  join public.orders o on o.customer_id = t.customer_id
  cross join public.refund_policy p
  where t.id = p_ticket and o.id = p_order
$$;

create or replace function public.save_refund(
  p_key uuid, p_ticket text, p_order text, p_amount bigint, p_outcome text, p_rule text, p_extraction jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved public.refunds;
  f jsonb;
  auto constant boolean := p_outcome = 'auto_approved';
begin
  if not exists (select 1 from public.api_keys k where k.id = p_key and k.can_refund and k.revoked_at is null) then
    raise exception 'this key may not handle refunds' using errcode = 'AD403';
  end if;
  perform 1 from public.refund_tickets t where t.id = p_ticket for update;
  select * into saved from public.refunds r where r.ticket_id = p_ticket;
  if found then return public.refund_result(saved); end if;

  if auto then
    -- One automatic refund at a time, so two can't both fit under the same limit.
    perform pg_advisory_xact_lock(hashtext('agentdash.auto_refund'));
    perform 1 from public.orders o where o.id = p_order for update;
    f := public.refund_facts(p_ticket, p_order);
    if f is null or p_amount is null
      or (f->>'refundedPaise')::bigint + (f->>'heldPaise')::bigint + p_amount > least((f->>'totalPaise')::bigint, (f->'policy'->>'autoLimitPaise')::bigint)
      or (f->>'autoTodayPaise')::bigint + p_amount > (f->'policy'->>'dailyLimitPaise')::bigint
      or (f->>'recentRefunds')::integer >= (f->'policy'->>'maxRecent')::integer
      or (f->>'otherWaiting')::boolean
      or coalesce((f->>'daysSinceDelivery')::integer, 0) > (f->'policy'->>'windowDays')::integer
    then
      raise exception 'this refund is not within the automatic limits' using errcode = 'AD412';
    end if;
  end if;

  insert into public.refunds (ticket_id, order_id, api_key_id, amount_paise, outcome, status, rule, extraction, created_at)
  values (p_ticket, p_order, p_key, p_amount, p_outcome,
    case p_outcome
      when 'auto_approved' then case when f->>'daysSinceDelivery' is null then 'trace_pending' else 'pickup_pending' end
      when 'needs_person' then 'waiting' else 'closed' end,
    p_rule, p_extraction, clock_timestamp())
  returning * into saved;
  return public.refund_result(saved);
end $$;

-- What the courier found. The only way an approved refund is paid. No API route leads here, so an
-- agent can't release its own refund. For now only the simulated courier in evals/refunds calls it.
create function public.courier_report(p_ticket text, p_report text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.refunds;
  release constant boolean := p_report in ('picked_up', 'confirmed_lost');
begin
  select * into r from public.refunds x where x.ticket_id = p_ticket for update;
  if not found then return null; end if;
  -- The same report twice changes nothing.
  if r.courier_report = p_report then return public.refund_result(r); end if;
  if not (r.status = 'pickup_pending' and p_report in ('picked_up', 'nothing_to_collect')
       or r.status = 'trace_pending' and p_report in ('confirmed_lost', 'found_delivered')) is true then
    raise exception 'this report does not fit a refund that is %', r.status using errcode = 'AD409';
  end if;
  update public.refunds x set courier_report = p_report, courier_at = clock_timestamp(),
    status = case when release then 'paid' else 'waiting' end,
    paid_at = case when release then clock_timestamp() end
  where x.id = r.id returning * into r;
  return public.refund_result(r);
end $$;
revoke all on function public.courier_report(text, text) from public, anon, authenticated, service_role;

commit;
