-- ============================================================
--  놀이터에 「다윗의 돌 던지기」 더하기 — 방을 열어 다른 기기끼리 겨룬다 (2027-01-03 담임목사 지시)
--   · opts 의 첫째는 아무 데나, 둘째부터는 js/david-duel-data.js 의 맵 차례와 같다
--  [먼저 실행할 것] 20270103_0010_playground.sql
--  [되돌리기] update public.play_games set active = false where id = 'david';
--  여러 번 실행해도 안전.
-- ============================================================
begin;
insert into public.play_games (id, title, info, sort) values
  ('david', '다윗의 돌 던지기', '{"page": "david.html", "img": "images/ssgame/d_cheer.webp", "opts": ["아무 데나", "베들레헴 들판", "시냇가", "엘라 골짜기", "엔게디 들염소 바위", "아둘람 굴", "십 광야", "사울의 진영", "그일라 성", "별이 뜬 들판", "헐몬산", "가드 성문", "시온 산성"], "titles": [[0, "목동"], [3, "물맷돌 던지는 이"], [10, "용사"], [25, "천부장"], [50, "이스라엘의 왕"]]}', 2)
on conflict (id) do update set title = excluded.title, info = excluded.info, sort = excluded.sort;
insert into public.schema_log(file) values ('20270103_0120_play_david.sql') on conflict (file) do update set applied_at = now();
commit;
