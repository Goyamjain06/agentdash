-- Early-access sign-ups. The browser can add a row but can never read one.
create table public.waitlist (
  id bigint generated always as identity primary key,
  email text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now()
);
create unique index waitlist_email_key on public.waitlist (lower(email));

alter table public.waitlist enable row level security;
create policy "anyone can join" on public.waitlist for insert to anon with check (true);
revoke all on public.waitlist from anon, authenticated;
grant insert (email) on public.waitlist to anon;

-- Agent activity. Write to it from your own backend with the service role key.
create table public.agent_events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in
    ('pr_opened', 'pr_approved', 'pr_merged', 'task_done', 'message', 'blocked', 'decision')),
  actor_id text not null,
  target_id text,
  body text not null,
  pr integer,
  payload jsonb,
  -- AgentDash has no sign-in yet, so only rows marked public reach the browser.
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.agent_events enable row level security;
create policy "public events are readable" on public.agent_events
  for select to anon using (is_public);
revoke all on public.agent_events from anon, authenticated;
grant select on public.agent_events to anon;

alter publication supabase_realtime add table public.agent_events;
