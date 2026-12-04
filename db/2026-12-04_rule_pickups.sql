-- 낡은 규제 줍기(rule pickups)와 소식 받기(supporter contacts).
-- Additive and re-runnable. Apply after 2026-10-09_community.sql.
--
-- A pickup carries no personal data: only the rule text, an optional field and
-- province, and the random browser id the referral system already uses. The
-- browser id lets an invite link be credited (북극성: 전도자 수) and lets the
-- database rate-limit a single browser.
-- A supporter contact is personal data that also reveals a political leaning, so
-- it needs the privacy, sensitive-data and age confirmations. Both tables stay
-- private; every read and write goes through the functions below.

create table if not exists private.rule_pickups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  rule_text text not null check (char_length(rule_text) between 10 and 1000),
  field text check (field is null or field in ('창업·사업','일·노동','교육','의료·건강','금융·세금','집·부동산','교통·이동','데이터·AI','문화·콘텐츠','행정·민원','기타')),
  region text check (region is null or region in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주','기타')),
  publish_ok boolean not null default false,
  status text not null default 'new' check (status in ('new','approved','hidden')),
  reviewed_at timestamptz,
  visitor_id uuid not null,
  submitted_by uuid references auth.users(id) on delete set null,
  referrer_id uuid references public.community_profiles(user_id) on delete set null,
  link_id uuid references private.community_links(id) on delete set null
);
create index if not exists rule_pickups_created_idx on private.rule_pickups(created_at desc);
create index if not exists rule_pickups_visitor_idx on private.rule_pickups(visitor_id, created_at);
create index if not exists rule_pickups_referrer_idx on private.rule_pickups(referrer_id) where referrer_id is not null;

create table if not exists private.supporter_contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text check (email is null or (char_length(email) <= 254 and email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  phone text check (phone is null or phone ~ '^01[016789][0-9]{7,8}$'),
  region text check (region is null or region in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주','기타')),
  privacy_agreed boolean not null check (privacy_agreed),
  sensitive_agreed boolean not null check (sensitive_agreed),
  age14_confirmed boolean not null check (age14_confirmed),
  source text not null check (source in ('pick','home')),
  pickup_id uuid references private.rule_pickups(id) on delete set null,
  visitor_id uuid not null,
  referrer_id uuid references public.community_profiles(user_id) on delete set null,
  link_id uuid references private.community_links(id) on delete set null,
  check (email is not null or phone is not null)
);
create unique index if not exists supporter_contacts_email_key on private.supporter_contacts(email) where email is not null;
create unique index if not exists supporter_contacts_phone_key on private.supporter_contacts(phone) where phone is not null;
create index if not exists supporter_contacts_visitor_idx on private.supporter_contacts(visitor_id, created_at);
create index if not exists supporter_contacts_referrer_idx on private.supporter_contacts(referrer_id) where referrer_id is not null;

revoke all on private.rule_pickups, private.supporter_contacts from public, anon, authenticated;
alter table private.rule_pickups enable row level security;
alter table private.supporter_contacts enable row level security;

-- The invite link that first brought this browser in the last 30 days, never the
-- signed-in member themself. Same window as founding-consent attribution.
create or replace function private.rule_pickup_attribution(p_visitor_id uuid, out o_owner uuid, out o_link uuid)
language sql stable security definer set search_path = ''
as $$
  select t.owner_id, t.link_id from private.community_first_touch t
  where t.visitor_id = p_visitor_id and t.touched_at >= now() - interval '30 days'
    and t.owner_id is distinct from auth.uid()
$$;
revoke all on function private.rule_pickup_attribution(uuid) from public, anon, authenticated;

create or replace function public.rule_pickup_submit(p_rule_text text, p_field text, p_region text, p_publish boolean, p_visitor_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_text text := btrim(replace(coalesce(p_rule_text,''), E'\r\n', E'\n'));
  v_owner uuid; v_link uuid; v_id uuid;
begin
  if p_visitor_id is null then raise exception 'INVALID_VISITOR' using errcode = '22023'; end if;
  if char_length(v_text) < 10 or char_length(v_text) > 1000 then raise exception 'INVALID_RULE_TEXT' using errcode = '22023'; end if;
  if p_field is not null and not p_field = any(array['창업·사업','일·노동','교육','의료·건강','금융·세금','집·부동산','교통·이동','데이터·AI','문화·콘텐츠','행정·민원','기타']) then
    raise exception 'INVALID_FIELD' using errcode = '22023';
  end if;
  if p_region is not null and not p_region = any(array['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주','기타']) then
    raise exception 'INVALID_REGION' using errcode = '22023';
  end if;
  if p_publish is null then raise exception 'INVALID_PUBLISH' using errcode = '22023'; end if;
  -- One browser: 5 an hour. Whole site: 120 a minute, so a script cannot bury moderation.
  if (select count(*) from private.rule_pickups where visitor_id = p_visitor_id and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from private.rule_pickups where created_at > now() - interval '1 minute') >= 120 then
    raise exception 'RATE_LIMITED' using errcode = '22023';
  end if;
  select a.o_owner, a.o_link into v_owner, v_link from private.rule_pickup_attribution(p_visitor_id) a;
  insert into private.rule_pickups(rule_text, field, region, publish_ok, visitor_id, submitted_by, referrer_id, link_id)
  values(v_text, p_field, p_region, p_publish, p_visitor_id, auth.uid(), v_owner, v_link)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'total', (select count(*) from private.rule_pickups where status <> 'hidden'));
end $$;
revoke all on function public.rule_pickup_submit(text,text,text,boolean,uuid) from public;
grant execute on function public.rule_pickup_submit(text,text,text,boolean,uuid) to anon, authenticated;

create or replace function public.supporter_subscribe(p_email text, p_phone text, p_region text, p_privacy boolean, p_sensitive boolean, p_age14 boolean, p_source text, p_pickup_id uuid, p_visitor_id uuid)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_email text := nullif(lower(btrim(coalesce(p_email,''))), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g'), '');
  v_pickup uuid; v_owner uuid; v_link uuid;
begin
  if p_visitor_id is null then raise exception 'INVALID_VISITOR' using errcode = '22023'; end if;
  if v_email is null and v_phone is null then raise exception 'CONTACT_REQUIRED' using errcode = '22023'; end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'INVALID_EMAIL' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^01[016789][0-9]{7,8}$' then raise exception 'INVALID_PHONE' using errcode = '22023'; end if;
  if p_region is not null and not p_region = any(array['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주','기타']) then
    raise exception 'INVALID_REGION' using errcode = '22023';
  end if;
  if p_privacy is not true or p_sensitive is not true or p_age14 is not true then raise exception 'CONSENT_REQUIRED' using errcode = '22023'; end if;
  if p_source is null or p_source not in ('pick','home') then raise exception 'INVALID_SOURCE' using errcode = '22023'; end if;
  if (select count(*) from private.supporter_contacts where visitor_id = p_visitor_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'RATE_LIMITED' using errcode = '22023';
  end if;
  -- A browser can only link the pickup it made itself.
  if p_pickup_id is not null then
    select id into v_pickup from private.rule_pickups where id = p_pickup_id and visitor_id = p_visitor_id;
  end if;
  select a.o_owner, a.o_link into v_owner, v_link from private.rule_pickup_attribution(p_visitor_id) a;
  -- An address already on the list is left as it is. The answer is the same
  -- either way, so nobody can test whether someone else has subscribed.
  insert into private.supporter_contacts(email, phone, region, privacy_agreed, sensitive_agreed, age14_confirmed, source, pickup_id, visitor_id, referrer_id, link_id)
  values(v_email, v_phone, p_region, true, true, true, p_source, v_pickup, p_visitor_id, v_owner, v_link)
  on conflict do nothing;
  return true;
end $$;
revoke all on function public.supporter_subscribe(text,text,text,boolean,boolean,boolean,text,uuid,uuid) from public;
grant execute on function public.supporter_subscribe(text,text,text,boolean,boolean,boolean,text,uuid,uuid) to anon, authenticated;

-- Stopping is one step and deletes the contact. Same answer whether or not it existed.
create or replace function public.supporter_unsubscribe(p_email text, p_phone text)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_email text := nullif(lower(btrim(coalesce(p_email,''))), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g'), '');
begin
  if v_email is null and v_phone is null then raise exception 'CONTACT_REQUIRED' using errcode = '22023'; end if;
  delete from private.supporter_contacts where (v_email is not null and email = v_email) or (v_phone is not null and phone = v_phone);
  return true;
end $$;
revoke all on function public.supporter_unsubscribe(text,text) from public;
grant execute on function public.supporter_unsubscribe(text,text) to anon, authenticated;

-- Public counter: everything not hidden by an operator, so spam can be removed.
create or replace function public.rule_pickup_stats()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'total', (select count(*) from private.rule_pickups where status <> 'hidden'),
    'week', (select count(*) from private.rule_pickups where status <> 'hidden' and created_at > now() - interval '7 days'),
    'fields', coalesce((select jsonb_agg(jsonb_build_object('field', s.field, 'count', s.n) order by s.n desc, s.field)
      from (select coalesce(field,'기타') as field, count(*) as n from private.rule_pickups where status <> 'hidden' group by 1) s), '[]'::jsonb),
    'updated_at', now()
  )
$$;
revoke all on function public.rule_pickup_stats() from public;
grant execute on function public.rule_pickup_stats() to anon, authenticated;

-- Only text the writer allowed to publish and an operator approved. Day, not time.
create or replace function public.rule_pickup_public_list(p_limit int default 30)
returns table(id uuid, rule_text text, field text, region text, picked_on date)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.rule_text, p.field, p.region, (p.created_at at time zone 'Asia/Seoul')::date
  from private.rule_pickups p
  where p.status = 'approved' and p.publish_ok
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;
revoke all on function public.rule_pickup_public_list(int) from public;
grant execute on function public.rule_pickup_public_list(int) to anon, authenticated;

create or replace function public.rule_pickup_admin_list(p_status text default 'new', p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_site_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('new','approved','hidden') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'created_at', p.created_at, 'rule_text', p.rule_text, 'field', p.field, 'region', p.region,
      'publish_ok', p.publish_ok, 'status', p.status, 'signed_in', p.submitted_by is not null, 'referrer', pr.username
    ) order by p.created_at desc)
    from (select * from private.rule_pickups where status = p_status order by created_at desc limit least(greatest(coalesce(p_limit,200),1),500)) p
    left join public.community_profiles pr on pr.user_id = p.referrer_id), '[]'::jsonb);
end $$;
revoke all on function public.rule_pickup_admin_list(text,int) from public;
grant execute on function public.rule_pickup_admin_list(text,int) to authenticated;

create or replace function public.rule_pickup_admin_set_status(p_id uuid, p_status text)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_site_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('new','approved','hidden') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  update private.rule_pickups set status = p_status, reviewed_at = now() where id = p_id;
  return found;
end $$;
revoke all on function public.rule_pickup_admin_set_status(uuid,text) from public;
grant execute on function public.rule_pickup_admin_set_status(uuid,text) to authenticated;

-- Contact list for sending news. Operators only.
create or replace function public.supporter_admin_list()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_site_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'created_at', s.created_at, 'email', s.email, 'phone', s.phone, 'region', s.region, 'source', s.source, 'referrer', pr.username
    ) order by s.created_at desc)
    from private.supporter_contacts s left join public.community_profiles pr on pr.user_id = s.referrer_id), '[]'::jsonb);
end $$;
revoke all on function public.supporter_admin_list() from public;
grant execute on function public.supporter_admin_list() to authenticated;

-- 북극성 전도자 수: members whose invite link brought at least one person who
-- picked up a rule, asked for news, or submitted founding consent.
create or replace function public.aip_north_star()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_site_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return (with brought as (
      select referrer_id, created_at from private.rule_pickups where referrer_id is not null and status <> 'hidden'
      union all select referrer_id, created_at from private.supporter_contacts where referrer_id is not null
      union all select r.referrer_id, r.created_at from private.community_referrals r join auth.users u on u.id = r.signup_user_id where u.email_confirmed_at is not null
    )
    select jsonb_build_object(
      'evangelists', (select count(distinct referrer_id) from brought),
      'evangelists_week', (select count(distinct referrer_id) from brought where created_at > now() - interval '7 days'),
      'pickups', (select count(*) from private.rule_pickups where status <> 'hidden'),
      'pickups_new', (select count(*) from private.rule_pickups where status = 'new'),
      'supporters', (select count(*) from private.supporter_contacts),
      'updated_at', now()));
end $$;
revoke all on function public.aip_north_star() from public;
grant execute on function public.aip_north_star() to authenticated;

-- What my own invite links brought, beyond founding consent.
create or replace function public.community_my_action_referrals()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid := private.community_require_verified();
begin
  return jsonb_build_object(
    'pickups', (select count(*) from private.rule_pickups where referrer_id = v_user and status <> 'hidden'),
    'supporters', (select count(*) from private.supporter_contacts where referrer_id = v_user));
end $$;
revoke all on function public.community_my_action_referrals() from public;
grant execute on function public.community_my_action_referrals() to authenticated;
