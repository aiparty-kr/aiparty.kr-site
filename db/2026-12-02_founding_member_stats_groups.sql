-- Additive follow-up to 2026-10-09_founding_member_stats.sql. Run in Supabase SQL Editor.
-- 대시보드에 직업군·연령대 집계를 더한다. 개인 행은 내보내지 않고 숫자만 돌려준다.
-- 직업은 자유 입력이라 키워드로 묶는다(위 그룹부터 먼저 맞는 것 하나). 연령은 오늘(한국 시간) 기준 만 나이.
begin;

create or replace function public.founding_member_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with regions (position, region, aliases) as (
    values
      (1, '서울', array['서울', '서울시', '서울특별시']),
      (2, '부산', array['부산', '부산시', '부산광역시']),
      (3, '대구', array['대구', '대구시', '대구광역시']),
      (4, '인천', array['인천', '인천시', '인천광역시']),
      (5, '광주', array['광주', '광주시', '광주광역시']),
      (6, '대전', array['대전', '대전시', '대전광역시']),
      (7, '울산', array['울산', '울산시', '울산광역시']),
      (8, '세종', array['세종', '세종시', '세종특별자치시']),
      (9, '경기', array['경기', '경기도']),
      (10, '강원', array['강원', '강원도', '강원특별자치도']),
      (11, '충북', array['충북', '충청북도']),
      (12, '충남', array['충남', '충청남도']),
      (13, '전북', array['전북', '전라북도', '전북특별자치도']),
      (14, '전남', array['전남', '전라남도']),
      (15, '경북', array['경북', '경상북도']),
      (16, '경남', array['경남', '경상남도']),
      (17, '제주', array['제주', '제주도', '제주특별자치도'])
  ), counts as (
    select coalesce(regions.region, '기타') as region, pg_catalog.count(*) as count
    from public.founding_members as members
    left join regions on
      (pg_catalog.regexp_match(members.address, '^[[:space:]]*([^[:space:]]+)'))[1]
      = any (regions.aliases)
    group by coalesce(regions.region, '기타')
  ), rows as (
    select regions.position, regions.region, coalesce(counts.count, 0) as count
    from regions
    left join counts using (region)
    union all
    select 18, counts.region, counts.count from counts where counts.region = '기타'
  ), occupation_groups (position, label, pattern) as (
    values
      (1, '무직·구직', '(^무직|백수|쉬었|고시|취준|구직|미기재)'),
      (2, '개발·IT', '(개발|엔지니어|engineer|프로그래머|\mswe\M|devrel|보안|데이터|\mpm\M|\mpo\M|\mit)'),
      (3, '창업·경영', '(창업|대표|\mceo\M|co-?founder|스타트업|사업|자영업|소상공인)'),
      (4, '투자·금융', '(투자|심사역|\mvc\M|운용|금융|부동산)'),
      (5, '전문직·연구', '(변호사|변리사|회계사|세무사|노무사|의사|약사|컨설턴트|연구)'),
      (6, '학생', '(학생|대학|재학|휴학)'),
      (7, '창작·미디어', '(\mpd\M|크리에이터|디자인|디자이너|작가|콘텐츠|마케터|마케팅|강사|기자|영상)'),
      (8, '직장인', '(직장|회사원|사무|임직원|인턴|공무원|산업기능)'),
      (9, '프리랜서', '(프리랜서)')
  ), occupation_counts as (
    select coalesce(matched.label, '기타') as label, coalesce(matched.position, 10) as position,
      pg_catalog.count(*) as count
    from public.founding_members as members
    left join lateral (
      select groups.label, groups.position from occupation_groups as groups
      where pg_catalog.lower(coalesce(members.occupation, '')) ~ groups.pattern
      order by groups.position limit 1
    ) as matched on true
    group by 1, 2
  ), occupation_rows as (
    select groups.position, groups.label, coalesce(occupation_counts.count, 0) as count
    from occupation_groups as groups left join occupation_counts using (label)
    union all
    select 10, '기타', coalesce((select occupation_counts.count from occupation_counts where occupation_counts.label = '기타'), 0)
  ), age_groups (position, label, low, high) as (
    values (1, '10대', 0, 19), (2, '20대', 20, 29), (3, '30대', 30, 39),
      (4, '40대', 40, 49), (5, '50대', 50, 59), (6, '60대 이상', 60, 200)
  ), ages as (
    select pg_catalog.date_part('year', pg_catalog.age(
      (pg_catalog.now() at time zone 'Asia/Seoul')::date, members.birth_date))::int as age
    from public.founding_members as members
  ), age_rows as (
    select age_groups.position, age_groups.label,
      (select pg_catalog.count(*) from ages where ages.age between age_groups.low and age_groups.high) as count
    from age_groups
    union all
    select 7, '미상', (select pg_catalog.count(*) from ages where ages.age is null or ages.age < 0 or ages.age > 200)
  )
  select pg_catalog.jsonb_build_object(
    'total', (select coalesce(pg_catalog.sum(counts.count), 0) from counts),
    'regions', (select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('region', rows.region, 'count', rows.count)
      order by rows.position) from rows),
    'occupations', (select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('group', occupation_rows.label, 'count', occupation_rows.count)
      order by occupation_rows.position) from occupation_rows),
    'ages', (select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('group', age_rows.label, 'count', age_rows.count)
      order by age_rows.position) from age_rows where age_rows.position < 7 or age_rows.count > 0),
    'updated_at', pg_catalog.statement_timestamp()
  );
$function$;

comment on function public.founding_member_stats() is
  'All founding-member submissions grouped by address province, occupation group (keyword match on free text) and age band (KST today). Aggregate only; updated_at is the snapshot query time.';

revoke all on function public.founding_member_stats() from public;
grant execute on function public.founding_member_stats() to anon, authenticated;

notify pgrst, 'reload schema';
commit;
