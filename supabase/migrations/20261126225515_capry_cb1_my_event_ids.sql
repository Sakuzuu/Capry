create function private.my_event_ids() returns table(id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Authentication required' using errcode='42501'; end if;
 return query select e.id from public.events e where e.creator_id = auth.uid() order by e.created_at desc, e.id desc limit 50;
end; $$;
revoke all on function private.my_event_ids() from public, anon;
grant execute on function private.my_event_ids() to authenticated;
create function public.my_event_ids() returns table(id uuid)
language sql stable security invoker set search_path = '' as $$ select * from private.my_event_ids(); $$;
revoke all on function public.my_event_ids() from public, anon;
grant execute on function public.my_event_ids() to authenticated;
