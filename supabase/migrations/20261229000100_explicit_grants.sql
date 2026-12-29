-- Run after 20261228000100_init.sql.
--
-- Written for projects where automatic API grants are off: every role starts with nothing here
-- and gets only what is listed. It also removes broader grants if they were on before.
--   anon          the publishable key, used by the browser and the sign-up form
--   authenticated nothing yet, because AgentDash has no sign-in
--   service_role  the secret key, for your own backend. It skips RLS but still needs grants.

begin;

grant usage on schema public to anon, service_role;

-- Sign-ups: the form adds an email. Only a backend can read them.
revoke all on public.waitlist from public, anon, authenticated, service_role;
grant insert (email) on public.waitlist to anon;
grant select on public.waitlist to service_role;

-- Agent activity: a backend writes it, and browsers read the rows marked public.
revoke all on public.agent_events from public, anon, authenticated, service_role;
grant select on public.agent_events to anon;
grant select, insert on public.agent_events to service_role;

-- An event can carry a whole approval in its payload, diff included. Those never reach the
-- browser, even when marked public, or anon could read approvals through this table.
drop policy "public events are readable" on public.agent_events;
create policy "public events are readable" on public.agent_events
  for select to anon
  using (is_public and not coalesce(payload ? 'approval', false));

-- Approvals: same fields as POST /api/v1/approvals in the docs. Backend only.
create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  agent text not null,
  title text not null,
  risk text not null check (risk in ('low', 'medium', 'high', 'critical')),
  category text not null check (category in ('code', 'security', 'architecture', 'external')),
  reason text not null,
  file text,
  diff text,
  created_at timestamptz not null default now(),
  decision text check (decision in ('approved', 'rejected')),
  decided_by text,
  decided_at timestamptz,
  note text,
  -- A decision always says who made it and when.
  check (num_nonnulls(decision, decided_by, decided_at) in (0, 3))
);
create index approvals_waiting on public.approvals (created_at) where decision is null;

-- No policies on purpose: with RLS on, that means no access for anon or authenticated.
alter table public.approvals enable row level security;
revoke all on public.approvals from public, anon, authenticated, service_role;
grant select, insert on public.approvals to service_role;
-- The request itself can't be edited after it is raised, only decided.
grant update (decision, decided_by, decided_at, note) on public.approvals to service_role;

-- API keys: only a SHA-256 hash is stored, so a leaked table gives no usable key. Backend only.
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

alter table public.api_keys enable row level security;
revoke all on public.api_keys from public, anon, authenticated, service_role;
grant select, insert on public.api_keys to service_role;
-- A key can be revoked, but its hash can't be swapped for another.
grant update (name, last_used_at, revoked_at) on public.api_keys to service_role;

commit;
