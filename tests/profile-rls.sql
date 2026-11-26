begin;
select set_config('capry.photo_a',gen_random_uuid()::text,true),set_config('capry.photo_b',gen_random_uuid()::text,true),set_config('capry.photo_file',gen_random_uuid()::text||'.jpg',true);
insert into auth.users(id,aud,role,email) values
 (current_setting('capry.photo_a')::uuid,'authenticated','authenticated',current_setting('capry.photo_a')||'@example.invalid'),
 (current_setting('capry.photo_b')::uuid,'authenticated','authenticated',current_setting('capry.photo_b')||'@example.invalid');
select set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.photo_a'),'role','authenticated','is_anonymous',false)::text,true);
set local role authenticated;
do $$ begin
 insert into storage.objects(bucket_id,name,owner_id) values ('capry-avatars',auth.uid()::text||'/'||current_setting('capry.photo_file'),auth.uid()::text);
 if (select count(*) from storage.objects where bucket_id='capry-avatars') <> 1 then raise exception 'own photo unreadable'; end if;
 begin
  insert into storage.objects(bucket_id,name,owner_id) values ('capry-avatars',current_setting('capry.photo_b')||'/'||current_setting('capry.photo_file'),auth.uid()::text);
  raise exception 'foreign folder accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.photo_b'),'role','authenticated','is_anonymous',false)::text,true);
 if (select count(*) from storage.objects where bucket_id='capry-avatars') <> 0 then raise exception 'private photo leaked'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',current_setting('capry.photo_a'),'role','authenticated','is_anonymous',true)::text,true);
 if (select count(*) from storage.objects where bucket_id='capry-avatars') <> 0 then raise exception 'anonymous photo access'; end if;
end $$;
rollback;
select 'Private avatar ownership, cross-account isolation, folder validation and anonymous access verified; fixtures rolled back' as verification;
