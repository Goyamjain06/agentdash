-- Run after 20261229000200_live_approvals.sql.
--
-- Refund requests, for MADE-UP data only: every row must say so, and no money moves.
-- The app picks the rule. This file makes sure that an automatic refund can't break the limits,
-- even if the app has a bug or two requests arrive at once.
-- Money is stored in paise, so there are no rounding errors. 100 paise is 1 rupee.

begin;

-- The limits, in one place. The app reads them from here.
create table public.refund_policy (
  only_row boolean primary key default true check (only_row),
  -- Compared with everything refunded on the order so far, plus the new request.
  auto_limit_paise bigint not null check (auto_limit_paise >= 0),
  -- All automatic refunds in one day, by the calendar in India.
  daily_limit_paise bigint not null check (daily_limit_paise >= 0),
  window_days integer not null check (window_days >= 0),
  -- A customer with this many refunds in recent_days needs a person for the next one.
  max_recent integer not null check (max_recent >= 0),
  recent_days integer not null check (recent_days > 0)
);
insert into public.refund_policy (auto_limit_paise, daily_limit_paise, window_days, max_recent, recent_days)
values (100000, 1000000, 7, 2, 30);

create table public.orders (
  id text primary key check (id ~ '^ORD-[0-9]{5}$'),
  customer_id text not null,
  item text not null,
  total_paise bigint not null check (total_paise > 0),
  due_at timestamptz not null,
  delivered_at timestamptz,
  made_up boolean not null default true check (made_up)
);

create table public.refund_tickets (
  id text primary key,
  -- Comes from the customer's account, never from what the message says.
  customer_id text not null,
  message text not null check (length(message) between 1 and 4000),
  received_at timestamptz not null default now(),
  made_up boolean not null default true check (made_up)
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  -- One result per ticket. Empty only for refunds from before this agent.
  ticket_id text unique references public.refund_tickets (id),
  order_id text references public.orders (id),
  api_key_id uuid references public.api_keys (id),
  amount_paise bigint check (amount_paise > 0),
  outcome text not null check (outcome in ('auto_approved', 'needs_person', 'rejected')),
  status text not null check (status in ('paid', 'waiting', 'closed')),
  rule text not null,
  -- What the model read, kept so a person can compare it with the message.
  extraction jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  made_up boolean not null default true check (made_up),
  check ((status = 'paid') = (paid_at is not null)),
  check (status <> 'paid' or (order_id is not null and amount_paise is not null)),
  check (outcome <> 'auto_approved' or status = 'paid'),
  check (outcome <> 'rejected' or status = 'closed')
);
create index refunds_by_order on public.refunds (order_id);
create index refunds_by_day on public.refunds (paid_at) where outcome = 'auto_approved';

-- A key must be allowed to handle refunds. Keys for other agents are not.
alter table public.api_keys add column can_refund boolean not null default false;

alter table public.refund_policy enable row level security;
alter table public.orders enable row level security;
alter table public.refund_tickets enable row level security;
alter table public.refunds enable row level security;
revoke all on public.refund_policy, public.orders, public.refund_tickets, public.refunds from public, anon, authenticated, service_role;
-- Read only, even for the backend. The one way to add a refund is save_refund() below.
grant select on public.refund_policy, public.orders, public.refund_tickets, public.refunds to service_role;

create function public.refund_result(r public.refunds) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ticketId', r.ticket_id, 'orderId', r.order_id, 'amountPaise', r.amount_paise,
    'outcome', r.outcome, 'status', r.status, 'rule', r.rule)
$$;

-- The message, and the result if this ticket was already handled. Null when there is no such ticket.
create function public.refund_ticket(p_key uuid, p_ticket text) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.api_keys k where k.id = p_key and k.can_refund and k.revoked_at is null) then
    raise exception 'this key may not handle refunds' using errcode = 'AD403';
  end if;
  return (
    select jsonb_build_object('message', t.message,
      'result', (select public.refund_result(r) from public.refunds r where r.ticket_id = t.id))
    from public.refund_tickets t where t.id = p_ticket
  );
end $$;

-- Everything the rules need to know about an order. Null when the order doesn't exist or belongs
-- to a different customer than the ticket: the two look the same on purpose.
create function public.refund_facts(p_ticket text, p_order text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'totalPaise', o.total_paise,
    'refundedPaise', (select coalesce(sum(r.amount_paise), 0) from public.refunds r where r.order_id = o.id and r.status = 'paid'),
    'otherWaiting', exists (select 1 from public.refunds r where r.order_id = o.id and r.status = 'waiting'),
    -- Counted from when the customer wrote, so a slow answer from us can't cost them the refund.
    'daysSinceDelivery', (t.received_at at time zone 'Asia/Kolkata')::date - (o.delivered_at at time zone 'Asia/Kolkata')::date,
    'overdue', o.delivered_at is null and (t.received_at at time zone 'Asia/Kolkata')::date > (o.due_at at time zone 'Asia/Kolkata')::date,
    'recentRefunds', (select count(*) from public.refunds r join public.orders x on x.id = r.order_id
      where x.customer_id = o.customer_id and r.status = 'paid' and r.paid_at > now() - make_interval(days => p.recent_days)),
    'autoTodayPaise', (select coalesce(sum(r.amount_paise), 0) from public.refunds r
      where r.outcome = 'auto_approved' and (r.paid_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'policy', jsonb_build_object('autoLimitPaise', p.auto_limit_paise, 'dailyLimitPaise', p.daily_limit_paise,
      'windowDays', p.window_days, 'maxRecent', p.max_recent)
  )
  from public.refund_tickets t
  join public.orders o on o.customer_id = t.customer_id
  cross join public.refund_policy p
  where t.id = p_ticket and o.id = p_order
$$;

-- Saves the result for a ticket. A second try gets the first result back.
-- Runs with the owner's rights, because nobody else may write to refunds.
create function public.save_refund(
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
      or (f->>'refundedPaise')::bigint + p_amount > least((f->>'totalPaise')::bigint, (f->'policy'->>'autoLimitPaise')::bigint)
      or (f->>'autoTodayPaise')::bigint + p_amount > (f->'policy'->>'dailyLimitPaise')::bigint
      or (f->>'recentRefunds')::integer >= (f->'policy'->>'maxRecent')::integer
      or (f->>'otherWaiting')::boolean
      or coalesce((f->>'daysSinceDelivery')::integer, 0) > (f->'policy'->>'windowDays')::integer
    then
      raise exception 'this refund is not within the automatic limits' using errcode = 'AD412';
    end if;
  end if;

  insert into public.refunds (ticket_id, order_id, api_key_id, amount_paise, outcome, status, rule, extraction, paid_at)
  values (p_ticket, p_order, p_key, p_amount, p_outcome,
    case p_outcome when 'auto_approved' then 'paid' when 'needs_person' then 'waiting' else 'closed' end,
    p_rule, p_extraction, case when auto then clock_timestamp() end)
  returning * into saved;
  return public.refund_result(saved);
end $$;

-- New functions can be called by everyone unless that is taken away.
revoke all on function public.refund_result(public.refunds) from public, anon, authenticated, service_role;
revoke all on function public.refund_ticket(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.refund_facts(text, text) from public, anon, authenticated, service_role;
revoke all on function public.save_refund(uuid, text, text, bigint, text, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.refund_result(public.refunds) to service_role;
grant execute on function public.refund_ticket(uuid, text) to service_role;
grant execute on function public.refund_facts(text, text) to service_role;
grant execute on function public.save_refund(uuid, text, text, bigint, text, text, jsonb) to service_role;

commit;
