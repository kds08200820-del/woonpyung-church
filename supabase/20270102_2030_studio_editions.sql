-- ============================================================
--  주보 편집본을 서버에 보관 (2027-01-02 담임목사)
--   "집에서 작성 하든 교회에서 작성 하든 저장은 서버에 되어야 합니다. 어디서 만들든지 동일 하게 열려야 합니다."
--
--  [왜] 편집실(studio.html)의 저장은 그 브라우저 안에만 남아, 집에서 만든 주보가 교회 컴퓨터에서 열리지 않았다.
--  [무엇] 저장할 때마다 한 줄씩 쌓는다. 고치거나 지우지 않으므로 예전 저장본이 남는다.
--     bases : 이 저장본이 이어받은 앞 저장본들. 아무도 이어받지 않은 저장본이 둘이면 두 컴퓨터에서 따로 고친 것이라
--             편집실이 저장 시각을 보여 주고 고르게 한다.
--  [누가] 헌금 명단이 들어 있어 관리자(admins)만 읽고 넣는다. 로그인하지 않은 사람과 일반 교인은 읽지 못한다.
--         공개되는 bulletins · bulletins_public 과는 이어지지 않는다.
--
--  [되돌리기] 화면을 앞 판으로 되돌리면 쓰이지 않는다. 표는 지우지 말고
--             alter table public.studio_editions rename to studio_editions_archived;
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.studio_editions (
  id         uuid primary key,
  bdate      date not null,
  kind       text not null default '주일' check (kind in ('주일', '전도용')),
  saved_at   timestamptz not null default now(),
  bases      uuid[] not null default '{}',
  device     text,
  data       jsonb not null check (coalesce(jsonb_typeof(data -> 'pages') = 'array', false)),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists studio_editions_date on public.studio_editions (bdate desc, saved_at desc);

alter table public.studio_editions enable row level security;
revoke all on public.studio_editions from public, anon, authenticated;
grant select, insert on public.studio_editions to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'studio_editions' and policyname = 'studio_editions_read') then
    create policy studio_editions_read on public.studio_editions for select to authenticated
      using (exists (select 1 from public.admins a where a.uid = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'studio_editions' and policyname = 'studio_editions_add') then
    create policy studio_editions_add on public.studio_editions for insert to authenticated
      with check (created_by = (select auth.uid()) and exists (select 1 from public.admins a where a.uid = (select auth.uid())));
  end if;
end $$;

insert into public.schema_log(file) values ('20270102_2030_studio_editions.sql') on conflict (file) do update set applied_at = now();
commit;
