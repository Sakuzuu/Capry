-- CB1: saved events belong exclusively to the authenticated account.
create table public.saved_events (
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id uuid not null references public.events(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id, event_id)
);
alter table public.saved_events enable row level security;
revoke all on public.saved_events from public, anon, authenticated;
grant select, insert, delete on public.saved_events to authenticated;
create index saved_events_user_created_idx on public.saved_events(user_id, created_at desc);
create index saved_events_event_idx on public.saved_events(event_id);
create policy saved_events_read_own on public.saved_events for select to authenticated
 using ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
create policy saved_events_add_own on public.saved_events for insert to authenticated
 with check ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
create policy saved_events_remove_own on public.saved_events for delete to authenticated
 using ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
