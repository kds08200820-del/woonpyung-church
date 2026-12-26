-- ============================================================
-- 주일학교 아이들의 이름과 인증 사진은 로그인한 교인만 (2026-12-26 담임목사 지시)
--  · 교인 = 정회원(교적과 이어진 계정) · 주일학교 교사단 · 관리자. 가입만 한 준회원과 비회원은 보지 못한다.
--  1) ss_growth_viewer()  : 볼 수 있는 사람인지
--  2) ss_growth_feed()    : 비회원은 부를 수 없고, 준회원은 거절(42501). 내용과 넘김(p_limit, p_offset)은 그대로
--  3) album_photos        : 갤러리에 올린 인증 사진(주소에 /f/ss-cert/)은 교인과 올린 본인만. 다른 사진은 그대로 공개
--  4) album_feed          : 보는 사람의 권한으로 읽는 뷰(security_invoker)로 바꾸어 3)이 뷰에도 듣게
--  자료는 바뀌지 않는다. 여러 번 실행해도 된다.
--
-- 되돌리는 방법:
--   grant execute on function public.ss_growth_feed(int, int) to anon;
--   supabase/20260904_0130_ss_growth_feed_paging.sql 의 create or replace function public.ss_growth_feed 부분만 다시 실행
--   alter policy album_ss_cert_members on public.album_photos using (true);
--   alter view public.album_feed reset (security_invoker);
-- ============================================================

begin;

create or replace function public.ss_growth_viewer()
returns boolean language sql security definer stable
set search_path = public as $$
  select auth.uid() is not null
     and (exists(select 1 from public.member_links l where l.user_id = auth.uid() and l.member_status = '정회원')
          or public.is_ss_teacher())
$$;
grant execute on function public.ss_growth_viewer() to anon, authenticated;

create or replace function public.ss_growth_feed(p_limit int default 60, p_offset int default 0)
returns json language plpgsql security definer stable
set search_path = public as $$
begin
  if not public.ss_growth_viewer() then
    raise exception '교인만 볼 수 있습니다.' using errcode = '42501';
  end if;
  return (
    select coalesce(json_agg(json_build_object(
             'id', t.id, 'name', t.child_name, 'stype', t.stype, 'date', t.sub_date,
             'photo', t.photo_url, 'photos', t.photo_urls,
             'likes', t.likes, 'confirmed', t.confirmed, 'mine', t.mine)
           order by t.sub_date desc, t.id desc), '[]'::json)
    from (
      select s.id, s.child_name, s.stype, s.sub_date, s.photo_url,
             (select json_agg(p->>'url')
                from jsonb_array_elements(coalesce(s.photos, '[]'::jsonb)) p
               where coalesce(p->>'url', '') <> '') as photo_urls,
             coalesce(jsonb_array_length(s.liked_by), 0) as likes,
             (s.confirmed_by is not null) as confirmed,
             (coalesce(s.liked_uids, '[]'::jsonb) ? auth.uid()::text) as mine
      from public.ss_submissions s
      where coalesce(s.photo_url, '') <> ''
      order by s.sub_date desc, s.id desc
      limit least(greatest(coalesce(p_limit, 60), 1), 200)
      offset greatest(coalesce(p_offset, 0), 0)
    ) t
  );
end $$;
revoke execute on function public.ss_growth_feed(int, int) from public, anon;
grant  execute on function public.ss_growth_feed(int, int) to authenticated;

-- 다른 정책과 '그리고'로 묶이는 정책(restrictive) — 있던 정책은 건드리지 않는다
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'album_photos' and policyname = 'album_ss_cert_members') then
    create policy album_ss_cert_members on public.album_photos as restrictive for select using (true);
  end if;
end $$;
alter policy album_ss_cert_members on public.album_photos
  using (coalesce(url, '') not like '%/f/ss-cert/%' or user_id = (select auth.uid()) or (select public.ss_growth_viewer()));

alter view public.album_feed set (security_invoker = true);

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20261226_1500_ss_growth_members.sql')
  on conflict (file) do update set applied_at = now();

commit;
