-- ============================================================
-- 공개 뷰는 읽기 전용으로 (2026-12-26)
--  · 홈페이지 화면은 이 뷰들을 읽기만 한다. 글을 쓰고 고치는 일은 원래 표(sermons · bulletins · album_photos)에서 권한을 보고 한다.
--  · 읽기(select) 권한은 건드리지 않는다. 자료도 바뀌지 않는다. 여러 번 실행해도 된다.
--
-- 되돌리는 방법(화면이 뷰에 쓰는 일은 없으므로 필요 없을 것임):
--   grant insert, update, delete on public.qt_published, public.bulletins_public, public.worship_schedule,
--     public.worship_published, public.album_feed to authenticated;
-- ============================================================

begin;

revoke insert, update, delete, truncate, references, trigger
  on public.qt_published, public.bulletins_public, public.worship_schedule,
     public.worship_published, public.album_feed
  from public, anon, authenticated;

insert into public.schema_log(file) values ('20261226_1300_public_views_readonly.sql')
  on conflict (file) do update set applied_at = now();

commit;
