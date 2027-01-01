-- ============================================================
--  운평장로교회 — 인쇄실 권한을 다른 분께도 주기 (2027-01-01 담임목사 지시)
--   "인쇄실의 권한을 다른 사람에게도 줄 수 있도록 해주세요. 권한 설정을 통해서."
--
--  · 교적관리 ▸ 권한 관리의 「+ 권한 추가」에 「인쇄실」이 생긴다. 주고 빼는 것은 인쇄실 주인(담임목사)만 한다
--    — 다른 관리자가 자기에게 주지 못하게, member_links 가 아니라 따로 둔 표에 적고 화면 · API 로는 못 고치게 한다.
--  · 받은 분은 목록 보기 · 인쇄 · 복사 · 내려받기만 된다. 올리기 · 지우기는 주인만(20270101_1900 정책 그대로).
--  비파괴: 표 1개 · 함수 3개 · 읽기 정책 2개 추가만. 빼는 것은 줄을 지우지 않고 active = false. 다시 실행해도 안전.
--  필요한 것: 20270101_1900_print_room.sql
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    update public.print_room_members set active = false;   (준 권한이 모두 꺼진다. 주인은 그대로)
-- ============================================================
begin;

create table if not exists public.print_room_members (
  uid        uuid primary key references auth.users(id) on delete cascade,
  active     boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.print_room_members enable row level security;
revoke all on public.print_room_members from public, anon, authenticated;

-- 볼 수 있는가 (주인 또는 받은 분)
create or replace function public.print_room_can_read()
returns boolean language sql stable security definer set search_path = public as $$
  select public.print_room_is_owner()
      or exists (select 1 from public.print_room_members m where m.uid = auth.uid() and m.active)
$$;
revoke all on function public.print_room_can_read() from public, anon;
grant execute on function public.print_room_can_read() to authenticated;

-- 화면이 쓸 내 권한. 누구에게 주었는지(uids)는 주인에게만 알려 준다
create or replace function public.print_room_access()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'owner', public.print_room_is_owner(),
    'read', public.print_room_can_read(),
    'me', auth.uid(),
    'uids', case when public.print_room_is_owner()
                 then (select coalesce(json_agg(m.uid), '[]'::json) from public.print_room_members m where m.active)
                 else '[]'::json end)
$$;
revoke all on function public.print_room_access() from public, anon;
grant execute on function public.print_room_access() to authenticated;

-- 주고 빼기 (주인만)
create or replace function public.set_print_room(p_uid uuid, p_on boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not public.print_room_is_owner() then
    return json_build_object('ok', false, 'error', '인쇄실 권한은 담임목사만 줄 수 있습니다.');
  end if;
  if not exists (select 1 from auth.users u where u.id = p_uid) then
    return json_build_object('ok', false, 'error', '가입한 회원이 아닙니다.');
  end if;
  insert into public.print_room_members(uid, active) values (p_uid, coalesce(p_on, false))
  on conflict (uid) do update set active = excluded.active, updated_at = now();
  return json_build_object('ok', true);
end $$;
revoke all on function public.set_print_room(uuid, boolean) from public, anon;
grant execute on function public.set_print_room(uuid, boolean) to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'print_docs' and policyname = 'print_docs_read') then
    create policy print_docs_read on public.print_docs for select to authenticated
      using ((select public.print_room_can_read()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'print_room_obj_read') then
    create policy print_room_obj_read on storage.objects for select to authenticated
      using (bucket_id = 'print-room' and (select public.print_room_can_read()));
  end if;
end $$;

insert into public.schema_log(file) values ('20270101_2100_print_room_members.sql') on conflict (file) do update set applied_at = now();

commit;

notify pgrst, 'reload schema';
