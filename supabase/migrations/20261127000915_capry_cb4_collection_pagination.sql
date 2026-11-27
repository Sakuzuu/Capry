-- Limit and order the account's rows before calculating public aggregates.
-- Ownership always comes from the verified JWT, never a request parameter.
create index if not exists events_creator_page_idx on public.events (creator_id, created_at desc, id desc);
create index if not exists saved_events_user_page_idx on public.saved_events (user_id, created_at desc, event_id desc);

create function private.collection_event_page(p_kind text, p_before_at timestamptz default null, p_before_id uuid default null, p_limit integer default 13)
returns table (
 id uuid, latitude double precision, longitude double precision, event_date date,
 start_time time without time zone, end_time time without time zone, end_day_offset smallint,
 status text, created_at timestamptz, updated_at timestamptz,
 planned_count bigint, low_count bigint, medium_count bigint, full_count bigint,
 last_report_at timestamptz, publication_count bigint, cursor_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
 if account_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
  raise exception 'Authentication required' using errcode='42501';
 end if;
 if p_kind not in ('mine','saved') or p_kind is null or (p_before_at is null) <> (p_before_id is null) then
  raise exception 'Invalid collection or cursor' using errcode='22023';
 end if;
 return query
 with candidates as materialized (
  select e.id as event_id, e.created_at as sort_at from public.events e
   where p_kind='mine' and e.creator_id=account_id
    and (p_before_at is null or (e.created_at,e.id) < (p_before_at,p_before_id))
  union all
  select s.event_id, s.created_at as sort_at from public.saved_events s
   where p_kind='saved' and s.user_id=account_id
    and (p_before_at is null or (s.created_at,s.event_id) < (p_before_at,p_before_id))
  order by sort_at desc, event_id desc
  limit least(greatest(coalesce(p_limit,13),1),25)
 )
 select d.*, c.sort_at from candidates c
 cross join lateral private.event_details(c.event_id) d
 order by c.sort_at desc,c.event_id desc;
end; $$;
revoke all on function private.collection_event_page(text,timestamptz,uuid,integer) from public, anon;
grant execute on function private.collection_event_page(text,timestamptz,uuid,integer) to authenticated;

create function public.collection_event_page(p_kind text, p_before_at timestamptz default null, p_before_id uuid default null, p_limit integer default 13)
returns table (
 id uuid, latitude double precision, longitude double precision, event_date date,
 start_time time without time zone, end_time time without time zone, end_day_offset smallint,
 status text, created_at timestamptz, updated_at timestamptz,
 planned_count bigint, low_count bigint, medium_count bigint, full_count bigint,
 last_report_at timestamptz, publication_count bigint, cursor_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
 select * from private.collection_event_page(p_kind,p_before_at,p_before_id,p_limit);
$$;
revoke all on function public.collection_event_page(text,timestamptz,uuid,integer) from public, anon;
grant execute on function public.collection_event_page(text,timestamptz,uuid,integer) to authenticated;
