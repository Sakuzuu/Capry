-- Disposable fixtures in one rolled-back transaction; no production rows remain.
begin;
select set_config('capry.test_a', gen_random_uuid()::text, true),
       set_config('capry.test_b', gen_random_uuid()::text, true),
       set_config('capry.test_event', gen_random_uuid()::text, true);
insert into auth.users(id, aud, role, email) values
 (current_setting('capry.test_a')::uuid, 'authenticated', 'authenticated', current_setting('capry.test_a') || '@example.invalid'),
 (current_setting('capry.test_b')::uuid, 'authenticated', 'authenticated', current_setting('capry.test_b') || '@example.invalid');
select set_config('request.jwt.claims', json_build_object('sub',current_setting('capry.test_a'),'role','authenticated','is_anonymous',false)::text, true);
insert into public.events(id, creator_id, latitude, longitude, event_date, start_time, status)
 values(current_setting('capry.test_event')::uuid, current_setting('capry.test_a')::uuid, -0.2, -78.48, (now() at time zone 'America/Guayaquil')::date + 1, '21:00', 'planned');
set local role authenticated;
do $$
declare n integer;
begin
 insert into public.saved_events(user_id,event_id) values(auth.uid(),current_setting('capry.test_event')::uuid);
 insert into public.saved_events(user_id,event_id) values(auth.uid(),current_setting('capry.test_event')::uuid) on conflict do nothing;
 if (select count(*) from public.saved_events) <> 1 then raise exception 'save/read/idempotency failed'; end if;
 begin
  insert into public.saved_events(user_id,event_id) values(current_setting('capry.test_b')::uuid,current_setting('capry.test_event')::uuid);
  raise exception 'forged ownership accepted';
 exception when insufficient_privilege then null; end;
 if (select count(*) from public.my_event_ids()) <> 1 then raise exception 'own publication unavailable'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.test_b'),'role','authenticated','is_anonymous',false)::text,true);
 if (select count(*) from public.saved_events) <> 0 then raise exception 'saved events leaked between accounts'; end if;
 delete from public.saved_events where user_id=current_setting('capry.test_a')::uuid;
 get diagnostics n = row_count;
 if n <> 0 then raise exception 'foreign delete succeeded'; end if;
 if (select count(*) from public.my_event_ids()) <> 0 then raise exception 'foreign publication selected as own'; end if;
 insert into public.saved_events(user_id,event_id) values(auth.uid(),current_setting('capry.test_event')::uuid);
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.test_b'),'role','authenticated','is_anonymous',true)::text,true);
 if (select count(*) from public.saved_events) <> 0 then raise exception 'anonymous auth user accessed saved events'; end if;
 begin
  insert into public.saved_events(user_id,event_id) values(auth.uid(),current_setting('capry.test_event')::uuid);
  raise exception 'anonymous auth user wrote a saved event';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.test_a'),'role','authenticated','is_anonymous',false)::text,true);
 delete from public.saved_events where event_id=current_setting('capry.test_event')::uuid;
 if (select count(*) from public.saved_events) <> 0 then raise exception 'own bookmark was not removed'; end if;
 if has_table_privilege('anon','public.saved_events','select') then raise exception 'public role can read saved events'; end if;
end $$;
rollback;
select 'CB1 ownership, idempotency, isolation, anonymous access and removal verified; fixtures rolled back' as verification;
