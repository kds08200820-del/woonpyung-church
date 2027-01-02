-- ============================================================
--  교적에 계정이 이어질 때 직분도 따라오게 (2027-01-02 담임목사 "로그인하면 직분이 나와야 돼")
--
--  [왜] 화면의 이름 옆 직분은 profiles.role 에서 읽는다. 교적에는 집사인데 아직 가입하지 않은 분이
--       나중에 가입하고 교적 인증을 받으면 profiles.role 이 비어 있어 직분 없이 이름만 나온다.
--  [무엇] member_links 에 교적(member_key)이 새로 이어지거나 바뀌면, 교적의 직분이 아래 목록에 있고
--         계정의 직분이 비어 있거나 '성도'일 때만 profiles.role 을 교적의 직분으로 채운다.
--         목사 · 전도사는 넣지 않는다(관리자가 지정). 이미 다른 직분이 있는 계정은 그대로 둔다.
--         실패해도 교적 연결은 늘 된다. 지금 있는 줄은 건드리지 않는다.
--
--  [되돌리는 방법]  alter table public.member_links disable trigger member_links_role_aiu;
-- ============================================================
begin;

create or replace function public.member_link_role_tg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  begin
    if coalesce(new.member_key, '') <> '' then
      select btrim(g.role) into v_role from public.gyojeok g where g.member_key = new.member_key limit 1;
      if v_role in ('원로장로', '장로', '안수집사', '권사', '은퇴권사', '명예권사', '집사', '권찰') then
        update public.profiles p set role = v_role
         where p.id = new.user_id and btrim(coalesce(p.role, '')) in ('', '성도');
      end if;
    end if;
  exception when others then null;   -- 교적 연결은 늘 된다
  end;
  return new;
end $$;
revoke all on function public.member_link_role_tg() from public, anon, authenticated;

create or replace trigger member_links_role_aiu
  after insert or update of member_key on public.member_links
  for each row execute function public.member_link_role_tg();

insert into public.schema_log(file) values ('20270102_1530_link_role_from_gyojeok.sql') on conflict (file) do update set applied_at = now();
commit;
