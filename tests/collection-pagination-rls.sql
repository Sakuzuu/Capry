-- Exercise collections larger than the old 50-card limit, then roll back all fixtures.
begin;
select set_config('capry.page_a',gen_random_uuid()::text,true),set_config('capry.page_b',gen_random_uuid()::text,true);
insert into auth.users(id,aud,role,email) values
 (current_setting('capry.page_a')::uuid,'authenticated','authenticated',current_setting('capry.page_a')||'@example.invalid'),
 (current_setting('capry.page_b')::uuid,'authenticated','authenticated',current_setting('capry.page_b')||'@example.invalid');
insert into public.events(id,creator_id,latitude,longitude,event_date,start_time,status,created_at)
 select gen_random_uuid(),current_setting('capry.page_a')::uuid,-0.2,-78.48,(now() at time zone 'America/Guayaquil')::date+1,'21:00','planned',
  now()-((n/20)::text||' minutes')::interval from generate_series(1,130) n;
insert into public.events(id,creator_id,latitude,longitude,event_date,start_time,status,created_at)
 select gen_random_uuid(),current_setting('capry.page_b')::uuid,-0.2,-78.48,(now() at time zone 'America/Guayaquil')::date+1,'21:00','planned',now() from generate_series(1,7);
select set_config('capry.page_target',(select id::text from public.events where creator_id=current_setting('capry.page_a')::uuid order by created_at desc,id desc limit 1),true);
insert into public.planned_attendance(event_id,user_id)
 values(current_setting('capry.page_target')::uuid,current_setting('capry.page_a')::uuid),
       (current_setting('capry.page_target')::uuid,current_setting('capry.page_b')::uuid);
insert into public.saved_events(user_id,event_id,created_at)
 select current_setting('capry.page_a')::uuid,e.id,now() from public.events e
 where e.creator_id in(current_setting('capry.page_a')::uuid,current_setting('capry.page_b')::uuid);
-- Store only fixture IDs for comparison; no real account rows are read in the assertions.
select set_config('capry.expected_mine',(select jsonb_agg(id order by created_at desc,id desc)::text from public.events where creator_id=current_setting('capry.page_a')::uuid),true);
select set_config('capry.expected_saved',(select jsonb_agg(event_id order by created_at desc,event_id desc)::text from public.saved_events where user_id=current_setting('capry.page_a')::uuid),true);
select set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.page_a'),'role','authenticated','is_anonymous',false)::text,true);
set local role authenticated;
do $$
declare
 kind text; seen uuid[]; expected uuid[]; row record; before_at timestamptz; before_id uuid;
 batch_count integer; pages integer; started timestamptz; elapsed numeric;
begin
 foreach kind in array array['mine','saved'] loop
  seen:='{}';before_at:=null;before_id:=null;pages:=0;
  select array_agg(value::uuid order by ord) into expected from jsonb_array_elements_text(current_setting('capry.expected_'||kind)::jsonb) with ordinality as t(value,ord);
  started:=clock_timestamp();
  loop
   batch_count:=0;
   for row in select * from public.collection_event_page(kind,before_at,before_id,12) loop
    if row.id=any(seen) then raise exception 'Repeated card at a timestamp tie'; end if;
    seen:=array_append(seen,row.id);before_at:=row.cursor_at;before_id:=row.id;batch_count:=batch_count+1;
    if row.id=current_setting('capry.page_target')::uuid and row.planned_count<>2 then raise exception 'Attendance aggregate changed'; end if;
   end loop;
   pages:=pages+1;
   if pages>20 then raise exception 'Cursor did not advance'; end if;
   exit when batch_count<12;
  end loop;
  elapsed:=extract(epoch from clock_timestamp()-started)*1000;
  if seen<>expected then raise exception 'Collection %, missing/foreign/reordered cards: % expected %',kind,cardinality(seen),cardinality(expected); end if;
  perform set_config('capry.verified_'||kind,cardinality(seen)::text||' cards; '||pages::text||' pages; '||round(elapsed,2)::text||' ms SQL',true);
 end loop;
 if (select count(*) from public.collection_event_page('mine',null,null,5000))<>25 then raise exception 'Unbounded page size'; end if;
 if exists(select 1 from public.collection_event_page('mine') x where to_jsonb(x)?'creator_id') then raise exception 'Author ID exposed'; end if;
 if (select has_column_privilege('authenticated','public.events','creator_id','SELECT')) then raise exception 'Author column permission expanded'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.page_b'),'role','authenticated','is_anonymous',false)::text,true);
 if (select count(*) from public.collection_event_page('mine'))<>7 then raise exception 'Another account saw foreign publications'; end if;
 if (select count(*) from public.collection_event_page('saved'))<>0 then raise exception 'Another account saw foreign bookmarks'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.page_a'),'role','authenticated','is_anonymous',true)::text,true);
 begin
  perform * from public.collection_event_page('mine');raise exception 'Anonymous account accessed a collection';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select current_setting('capry.verified_mine') as mine,current_setting('capry.verified_saved') as saved;
set local role anon;
do $$ begin
 begin perform * from public.collection_event_page('mine');raise exception 'Public access accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'Pagination, timestamp ties, aggregate parity, page limits, private ownership, anonymous access verified; all fixtures rolled back' as verification;
