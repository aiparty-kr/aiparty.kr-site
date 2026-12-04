\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages to warning;
-- Minimal Supabase stand-ins (roles, auth schema, broad public defaults), then the
-- community migration that owns the referral tables, then this migration twice
-- to prove it is re-runnable. The runner starts a fresh local cluster.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (
 id uuid primary key, email text, email_confirmed_at timestamptz,
 raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
insert into auth.users(id,email,email_confirmed_at) values ('bfc7ee84-daa3-4519-9316-cee48712f193','operator@example.invalid',now());
\ir ../db/2026-10-09_community.sql
\ir ../db/2026-12-04_rule_pickups.sql
\ir ../db/2026-12-04_rule_pickups.sql
begin;
create function pg_temp.assert(ok boolean,label text) returns void language plpgsql as $$ begin
 if ok is distinct from true then raise exception 'ASSERTION FAILED: %',label; end if;
end $$;
create function pg_temp.expect_error(statement text,expected_state text,label text) returns void language plpgsql as $$
declare rejected boolean := false; begin
 begin execute statement;
 exception when others then
  if sqlstate <> expected_state then raise exception 'WRONG ERROR [%] expected %, got %: %',label,expected_state,sqlstate,sqlerrm; end if;
  rejected := true;
 end;
 if not rejected then raise exception 'EXPECTED ERROR MISSING: %',label; end if;
end $$;

-- Fixtures: an inviter with a profile, a member, and the operator. Signup
-- triggers belong to other suites, so profiles are inserted directly here.
alter table auth.users disable trigger user;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-0000-0000-0000000000a1','inviter@example.invalid',now()),
 ('00000000-0000-0000-0000-0000000000a2','member@example.invalid',now());
alter table auth.users enable trigger user;
insert into public.community_profiles(user_id,username,display_name) values
 ('00000000-0000-0000-0000-0000000000a1','inviter','Inviter'),
 ('00000000-0000-0000-0000-0000000000a2','member','Member'),
 ('bfc7ee84-daa3-4519-9316-cee48712f193','operator','Operator')
on conflict do nothing;

-- Tables are closed to client roles, even with the project's broad defaults.
select pg_temp.assert(not has_table_privilege('anon','private.rule_pickups','SELECT'),'anon cannot read pickups');
select pg_temp.assert(not has_table_privilege('authenticated','private.supporter_contacts','SELECT'),'members cannot read contacts');
select pg_temp.assert(not has_function_privilege('anon','private.rule_pickup_attribution(uuid)','EXECUTE'),'attribution helper private');

-- An invite visit, then an anonymous pickup from that browser.
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.assert(public.community_track_visit('inviter',null,'10000000-0000-0000-0000-0000000000b1'),'invite visit recorded');
select pg_temp.expect_error($q$select public.rule_pickup_submit('짧음',null,null,false,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','text too short');
select pg_temp.expect_error($q$select public.rule_pickup_submit(repeat('가',1001),null,null,false,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','text too long');
select pg_temp.expect_error($q$select public.rule_pickup_submit('사업자 등록에 서류가 너무 많았어요','없는분야',null,false,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','unknown field');
select pg_temp.expect_error($q$select public.rule_pickup_submit('사업자 등록에 서류가 너무 많았어요',null,'뉴욕',false,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','unknown region');
select pg_temp.expect_error($q$select public.rule_pickup_submit('사업자 등록에 서류가 너무 많았어요',null,null,null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','publish choice required');
select pg_temp.expect_error($q$select public.rule_pickup_submit('사업자 등록에 서류가 너무 많았어요',null,null,false,null)$q$,'22023','browser id required');
select (public.rule_pickup_submit(E'  가게를 열려는데\r\n서류를 세 군데에 따로 냈어요  ','행정·민원','경기',true,'10000000-0000-0000-0000-0000000000b1') ->> 'id') as pickup_id \gset
select pg_temp.assert((public.rule_pickup_stats() ->> 'total')::int = 1,'counter includes new pickup');
select pg_temp.assert((select count(*) = 0 from public.rule_pickup_public_list()),'unapproved text is not public');
select pg_temp.expect_error('select * from private.rule_pickups','42501','anon cannot read the table');
select pg_temp.expect_error('select public.rule_pickup_admin_list()','42501','anon cannot moderate');
select pg_temp.expect_error('select public.aip_north_star()','42501','anon cannot see north star');
reset role;
select pg_temp.assert((select rule_text = E'가게를 열려는데\n서류를 세 군데에 따로 냈어요' from private.rule_pickups where id = :'pickup_id'),'text trimmed and newlines normalized');
select pg_temp.assert((select referrer_id = '00000000-0000-0000-0000-0000000000a1' and submitted_by is null from private.rule_pickups where id = :'pickup_id'),'invite credited, no account stored');

-- 소식 받기: consents, validation, linking only one's own pickup, duplicates.
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.expect_error($q$select public.supporter_subscribe(null,null,null,true,true,true,'pick',null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','contact required');
select pg_temp.expect_error($q$select public.supporter_subscribe('not-an-email',null,null,true,true,true,'pick',null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','email validated');
select pg_temp.expect_error($q$select public.supporter_subscribe(null,'02-123-4567',null,true,true,true,'pick',null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','mobile number validated');
select pg_temp.expect_error($q$select public.supporter_subscribe('a@example.invalid',null,null,true,false,true,'pick',null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','sensitive-data consent required separately');
select pg_temp.expect_error($q$select public.supporter_subscribe('a@example.invalid',null,null,true,true,false,'pick',null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','age confirmation required');
select pg_temp.expect_error($q$select public.supporter_subscribe('a@example.invalid',null,null,true,true,true,'ad',null,'10000000-0000-0000-0000-0000000000b1')$q$,'22023','source validated');
select pg_temp.assert(public.supporter_subscribe(' A@Example.Invalid ','010-1234-5678','경기',true,true,true,'pick',:'pickup_id','10000000-0000-0000-0000-0000000000b1'),'subscribe');
select pg_temp.assert(public.supporter_subscribe('a@example.invalid',null,null,true,true,true,'home',null,'10000000-0000-0000-0000-0000000000b9'),'duplicate answers the same');
select pg_temp.assert(public.supporter_subscribe('b@example.invalid',null,null,true,true,true,'home',:'pickup_id','10000000-0000-0000-0000-0000000000b9'),'other browser subscribes');
reset role;
select pg_temp.assert((select count(*) = 2 from private.supporter_contacts),'duplicate address stored once');
select pg_temp.assert((select email = 'a@example.invalid' and phone = '01012345678' and pickup_id = :'pickup_id'::uuid and referrer_id = '00000000-0000-0000-0000-0000000000a1' from private.supporter_contacts where email = 'a@example.invalid'),'normalized, linked to own pickup, credited');
select pg_temp.assert((select pickup_id is null and referrer_id is null from private.supporter_contacts where email = 'b@example.invalid'),'cannot link another browser''s pickup; no invite');

-- A signed-in member never credits their own invite link.
set local role anon;
select pg_temp.assert(public.community_track_visit('member',null,'10000000-0000-0000-0000-0000000000b2'),'member link visited by own browser');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',true);
select (public.rule_pickup_submit('혼자 줍는 낡은 규제 예시 문장','기타',null,false,'10000000-0000-0000-0000-0000000000b2') ->> 'id') as self_id \gset
reset role;
select pg_temp.assert((select referrer_id is null and submitted_by = '00000000-0000-0000-0000-0000000000a2' from private.rule_pickups where id = :'self_id'),'no self credit');

-- Rate limit per browser.
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select public.rule_pickup_submit('반복 제출 테스트 문장입니다 ' || n,null,null,false,'10000000-0000-0000-0000-0000000000b3') from generate_series(1,5) n;
select pg_temp.expect_error($q$select public.rule_pickup_submit('여섯 번째 제출 테스트 문장',null,null,false,'10000000-0000-0000-0000-0000000000b3')$q$,'22023','browser rate limit');
reset role;

-- Members see their own invite results only; operators moderate.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',true);
select pg_temp.assert(public.community_my_action_referrals() = '{"pickups":1,"supporters":1}'::jsonb,'inviter sees what the link brought');
select pg_temp.expect_error('select public.rule_pickup_admin_list()','42501','member cannot moderate');
select pg_temp.expect_error($q$select public.rule_pickup_admin_set_status('00000000-0000-0000-0000-000000000000','hidden')$q$,'42501','member cannot change status');
select pg_temp.expect_error('select public.supporter_admin_list()','42501','member cannot read contacts');
select set_config('request.jwt.claim.sub','bfc7ee84-daa3-4519-9316-cee48712f193',true);
select pg_temp.assert(jsonb_array_length(public.rule_pickup_admin_list('new')) = 7,'operator sees new pickups');
select pg_temp.assert((select e ->> 'referrer' from jsonb_array_elements(public.rule_pickup_admin_list('new')) e where e ->> 'id' = :'pickup_id') = 'inviter','operator sees referrer username');
select pg_temp.expect_error($q$select public.rule_pickup_admin_set_status(gen_random_uuid(),'deleted')$q$,'22023','status validated');
select pg_temp.assert(public.rule_pickup_admin_set_status(:'pickup_id','approved'),'approve');
select pg_temp.assert(public.rule_pickup_admin_set_status(:'self_id','approved'),'approve one not allowed for publishing');
select pg_temp.assert(jsonb_array_length(public.supporter_admin_list()) = 2,'operator reads contact list');
select pg_temp.assert((public.aip_north_star() ->> 'evangelists')::int = 1,'one evangelist');
select pg_temp.assert((public.aip_north_star() ->> 'supporters')::int = 2,'two supporters');
reset role;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.assert((select count(*) = 1 from public.rule_pickup_public_list()),'only approved and publishable text is public');
select pg_temp.assert((select field = '행정·민원' and region = '경기' and picked_on is not null from public.rule_pickup_public_list()),'public row has no account or time detail');
select pg_temp.assert((public.rule_pickup_stats() ->> 'total')::int = 7,'counter before hiding');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','bfc7ee84-daa3-4519-9316-cee48712f193',true);
select pg_temp.assert(public.rule_pickup_admin_set_status(:'pickup_id','hidden'),'hide spam');
select pg_temp.assert((public.aip_north_star() ->> 'evangelists')::int = 1,'hidden pickup no longer counts, contact still does');
reset role;
set local role anon;
select pg_temp.assert((public.rule_pickup_stats() ->> 'total')::int = 6,'hidden pickup leaves the counter');
select pg_temp.assert((select count(*) = 0 from public.rule_pickup_public_list()),'hidden pickup leaves the public list');

-- Stopping news deletes the contact.
select pg_temp.assert(public.supporter_unsubscribe('A@example.invalid',null),'unsubscribe by email');
select pg_temp.assert(public.supporter_unsubscribe('nobody@example.invalid',null),'unknown address answers the same');
reset role;
select pg_temp.assert((select count(*) = 1 from private.supporter_contacts),'contact deleted');
rollback;
\echo 'Rule pickup PostgreSQL tests passed: privacy boundaries, validation, invite credit, rate limits, moderation, public list, north star, unsubscribe.'
