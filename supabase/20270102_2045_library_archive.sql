-- ============================================================
--  운평장로교회 — 자료실 · 인쇄실: 지우지 않고 목록에서 내리기 (2027-01-02 담임목사 지시)
--   "중고등부 교사용 교제 PDF는 중고등부 교사 자료실에 올라가야 합니다. 인쇄 하지 않습니다."
--   "PDF로 올리고 docx로 올릴 필요는 없습니다."
--
--  · resources · print_docs 에 archived_at 칸을 더한다. 값이 있으면 누구의 화면에도 나오지 않는다(줄과 파일은 그대로 남는다).
--  · 화면 코드는 고치지 않는다 — 읽기 정책이 가린다(restrictive: 지금 정책에 「내리지 않은 것만」을 더하는 것이라 넓어지지 않는다).
--  · 내릴 때 print_docs 는 이름 뒤에 (내림)을 붙인다. 같은 이름을 나중에 다시 올릴 수 있게.
--  · 1월 3일 중고등부 교사용: 인쇄실 4줄, 교사 자료실의 Word 2줄을 내린다. 교사 자료실의 PDF 2줄이 있을 때만.
--  비파괴: 칸 2개 · 정책 2개 추가, 6줄 표시. 다시 실행해도 안전.
--
--  ── 되돌리는 방법 ──
--    다시 보이게: update public.resources set archived_at = null where id in (358, 359);
--                 update public.print_docs set archived_at = null, file_name = replace(file_name, ' (내림)', '') where service_date = '2027-01-03' and archived_at is not null;
--    기능을 끄기: alter policy resources_not_archived on public.resources using (true);
--                 alter policy print_docs_not_archived on public.print_docs using (true);
-- ============================================================
begin;

alter table public.resources  add column if not exists archived_at timestamptz;
alter table public.print_docs add column if not exists archived_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'resources' and policyname = 'resources_not_archived') then
    create policy resources_not_archived on public.resources as restrictive for select to authenticated using (archived_at is null);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'print_docs' and policyname = 'print_docs_not_archived') then
    create policy print_docs_not_archived on public.print_docs as restrictive for select to authenticated using (archived_at is null);
  end if;
end $$;

-- 교사 자료실에 PDF 가 있는 부서만 내린다
update public.print_docs p set archived_at = now(), file_name = p.file_name || ' (내림)'
 where p.service_date = '2027-01-03' and p.section = 'youth' and p.archived_at is null
   and p.file_name in ('중등부 교사용.docx', '중등부 교사용.pdf', '고등부 교사용.docx', '고등부 교사용.pdf')
   and exists (select 1 from public.resources r where r.category = 'teacher-youth' and r.archived_at is null
                and r.title = '2027-01-03/' || split_part(p.file_name, '.', 1) || '.pdf');
update public.resources d set archived_at = now()
 where d.category = 'teacher-youth' and d.archived_at is null
   and d.title in ('2027-01-03/중등부 교사용.docx', '2027-01-03/고등부 교사용.docx')
   and exists (select 1 from public.resources r where r.category = 'teacher-youth' and r.archived_at is null
                and r.title = replace(d.title, '.docx', '.pdf'));

insert into public.schema_log(file) values ('20270102_2045_library_archive.sql') on conflict (file) do update set applied_at = now();
commit;
