-- Run only in a disposable, empty PostgreSQL database as its owner:
-- psql -X -v ON_ERROR_STOP=1 -f tests/founding-member-stats-groups.sql DATABASE
\set ON_ERROR_STOP on

do $test$
begin
  if not exists (select from pg_catalog.pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_catalog.pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end;
$test$;

create table public.founding_members (address text, occupation text, birth_date date);
alter table public.founding_members enable row level security;

\ir ../db/2026-12-02_founding_member_stats_groups.sql
\ir ../db/2026-12-02_founding_member_stats_groups.sql

create temporary table fixtures (occupation text, grp text);
insert into fixtures values
  ('무직', '무직·구직'), ('백수', '무직·구직'), ('쉬었음 청년', '무직·구직'), ('고시생?', '무직·구직'), ('미기재', '무직·구직'),
  ('개발자', '개발·IT'), ('SW Engineer', '개발·IT'), ('SWE(개발자)', '개발·IT'), ('IT스타트업 PM', '개발·IT'),
  ('스타트업 PO', '개발·IT'), ('정보보안 컨설턴트', '개발·IT'), ('DevRel', '개발·IT'), ('레드팀 엔지니어', '개발·IT'),
  ('창업가', '창업·경영'), ('스타트업 대표', '창업·경영'), ('CEO', '창업·경영'), ('AI 스타트업 Co-founder', '창업·경영'),
  ('자영업', '창업·경영'), ('개인사업자', '창업·경영'), ('창업자(학생)', '창업·경영'), ('소상공인', '창업·경영'),
  ('벤처투자자', '투자·금융'), ('VC 심사역', '투자·금융'), ('주식운용역', '투자·금융'), ('부동산', '투자·금융'),
  ('변호사', '전문직·연구'), ('변리사', '전문직·연구'), ('연구자', '전문직·연구'), ('AX 컨설턴트', '전문직·연구'),
  ('학생', '학생'), ('대학원생', '학생'), ('휴학생', '학생'), ('대학 재학', '학생'), ('학생/인턴', '학생'),
  ('광주대학교 시각영상디자인학과 대학생', '학생'),
  ('PD', '창작·미디어'), ('크리에이터', '창작·미디어'), ('프리랜서 작가', '창작·미디어'), ('마케터(직장인)', '창작·미디어'),
  ('직장인', '직장인'), ('회사원', '직장인'), ('사무직', '직장인'), ('플랜튜터 임직원', '직장인'), ('산업기능요원', '직장인'),
  ('프리랜서', '프리랜서'), ('사회복무요원', '기타'), ('', '무직·구직'), (null, '무직·구직');
-- Empty or null occupation never happens for real rows (blank → 미기재), but must not crash: it falls to 기타.
update fixtures set grp = '기타' where occupation is null or occupation = '';

insert into public.founding_members (address, occupation, birth_date)
select '서울', occupation, date '2000-01-01' from fixtures;

do $test$
declare
  stats jsonb := public.founding_member_stats();
  bad text;
begin
  select string_agg(format('%s→%s', f.occupation, f.grp), ', ') into bad
  from fixtures f
  where (select count(*) from fixtures g where g.grp = f.grp)
     <> (select (item ->> 'count')::int from jsonb_array_elements(stats -> 'occupations') item where item ->> 'group' = f.grp);
  assert bad is null, 'occupation grouping mismatch: ' || coalesce(bad, '');
  assert (select sum((item ->> 'count')::int) from jsonb_array_elements(stats -> 'occupations') item) = (stats ->> 'total')::int,
    'occupation counts add up to total';
  assert jsonb_array_length(stats -> 'occupations') = 10, 'all occupation groups present';
end;
$test$;

truncate public.founding_members;
insert into public.founding_members (address, occupation, birth_date) values
  ('서울', '학생', ((now() at time zone 'Asia/Seoul')::date - interval '18 years')::date),
  ('서울', '학생', ((now() at time zone 'Asia/Seoul')::date - interval '20 years')::date),
  ('서울', '학생', ((now() at time zone 'Asia/Seoul')::date - interval '20 years' + interval '1 day')::date),
  ('서울', '학생', ((now() at time zone 'Asia/Seoul')::date - interval '39 years')::date),
  ('서울', '학생', ((now() at time zone 'Asia/Seoul')::date - interval '70 years')::date);

do $test$
declare
  stats jsonb := public.founding_member_stats();
  got text;
begin
  select string_agg(format('%s=%s', item ->> 'group', item ->> 'count'), ',' order by ord) into got
  from jsonb_array_elements(stats -> 'ages') with ordinality as t(item, ord);
  assert got = '10대=2,20대=1,30대=1,40대=0,50대=0,60대 이상=1', 'age bands: ' || got;
  assert (stats ->> 'total')::int = 5 and jsonb_array_length(stats -> 'regions') = 17, 'regions unchanged';
  assert pg_catalog.has_function_privilege('anon', 'public.founding_member_stats()', 'EXECUTE'), 'anon execute';
  assert not pg_catalog.has_table_privilege('anon', 'public.founding_members', 'SELECT'), 'no anon PII read';
end;
$test$;
\echo founding-member-stats-groups OK
