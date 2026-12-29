-- Run after 20261229000100_explicit_grants.sql.
--
-- Makes the approval rules true in the database itself, so they hold even if the app has a bug:
--   an approval always starts undecided, is decided at most once, and only before it expires.
-- Every time below comes from the database clock. Nothing a caller sends can move it.

begin;

alter table public.approvals
  -- Which key raised it. A key may only read its own approvals.
  add column api_key_id uuid not null references public.api_keys (id),
  add column timeout_seconds integer not null default 900 check (timeout_seconds between 10 and 86400),
  -- Always replaced by the trigger below.
  add column expires_at timestamptz not null default now();

create index approvals_by_key on public.approvals (api_key_id);

create function public.guard_approval() returns trigger
language plpgsql set search_path = '' as $$
declare
  decision_fields constant text[] := array['decision', 'decided_by', 'decided_at', 'note'];
begin
  if tg_op = 'INSERT' then
    if num_nonnulls(new.decision, new.decided_by, new.decided_at, new.note) > 0 then
      raise exception 'an approval must start undecided' using errcode = 'AD400';
    end if;
    new.created_at := clock_timestamp();
    new.expires_at := new.created_at + make_interval(secs => new.timeout_seconds);
    return new;
  end if;

  if old.decision is not null then
    raise exception 'this approval was already decided' using errcode = 'AD409';
  end if;
  if clock_timestamp() >= old.expires_at then
    raise exception 'this approval has expired' using errcode = 'AD410';
  end if;
  if new.decision is null or (to_jsonb(new) - decision_fields) is distinct from (to_jsonb(old) - decision_fields) then
    raise exception 'an approval can only be decided, not edited' using errcode = 'AD400';
  end if;
  new.decided_at := clock_timestamp();
  return new;
end $$;

create trigger guard_approval before insert or update on public.approvals
  for each row execute function public.guard_approval();

-- Lets the API ask how long is left by the same clock. 0 means expired.
create function public.seconds_left(a public.approvals) returns integer
language sql stable set search_path = '' as $$
  select greatest(0, ceil(extract(epoch from a.expires_at - clock_timestamp())))::integer
$$;

-- New functions can be called by everyone unless that is taken away.
revoke all on function public.guard_approval() from public, anon, authenticated, service_role;
revoke all on function public.seconds_left(public.approvals) from public, anon, authenticated, service_role;
grant execute on function public.seconds_left(public.approvals) to service_role;

-- The trigger sets the time of the decision, so no one needs to write it.
revoke update (decided_at) on public.approvals from service_role;

commit;
