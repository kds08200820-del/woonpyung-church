-- ============================================================
--  2027년 2부 예배 기도: 2 · 4 · 5주 차례를 한 자리씩 뒤로 (2026-12-27 담임목사 지시 "1월 2주 기도를 바꾸고 나머지도 전체 수정")
--
--  [무엇]
--    · 설정 → 연간 봉사위원(church_settings 'committees')의 2027년 2 · 4 · 5주 기도자를 한 자리씩 뒤로 민다.
--      1월 2주에는 2026년 12월 4주 기도자가 들어가고, 원래 1월 2주이던 분은 1월 4주로, 그다음도 차례대로. 마지막(12월 4주) 분이 맨 앞으로 오는 것과 같다.
--    · 1 · 3주 기도, 헌금 · 안내 · 주차, 2026년 명단은 그대로
--    · 이미 저장된 2027년 기도문은 그 주일에 남기고 기도자만 새 차례로 맞춘다(20261224_0800 의 교체와 같은 원칙)
--    · 바꾸기 전 명단은 church_settings 'committees_before_20261227' 에 남긴다(관리자만 읽는다)
--  [안전] 저장소가 공개라 이름은 적지 않는다. 명단 모양이 생각과 다르거나 이미 바꾼 뒤면 아무것도 고치지 않는다(두 번 실행해도 한 번만 민다).
--
--  [되돌리는 방법] (그 사이 명단을 따로 고치지 않았을 때)
--    update public.church_settings c set data = b.data, updated_at = clock_timestamp() from public.church_settings b
--     where c.key = 'committees' and b.key = 'committees_before_20261227';
--    그다음 이 파일의 「저장된 기도문」 update 를 다시 실행(기도문의 기도자가 명단을 따라간다)
-- ============================================================
begin;

do $$
declare doc jsonb; r record; v_who text[]; v_n int; v_first text; i int := 0;
begin
  if exists (select 1 from public.church_settings where key = 'committees_before_20261227') then
    raise notice '이미 바꾼 명단입니다. 건너뜁니다.'; return;
  end if;
  select data into strict doc from public.church_settings where key = 'committees' for update;

  select array_agg(btrim(p.v->>'person') order by m.v->>'month', p.v->>'week'), count(*) into v_who, v_n
    from jsonb_array_elements(doc->'months') m(v), jsonb_array_elements(m.v->'prayer') p(v)
   where m.v->>'month' like '2027-%' and p.v->>'week' in ('2주', '4주', '5주');
  select btrim(p.v->>'person') into v_first
    from jsonb_array_elements(doc->'months') m(v), jsonb_array_elements(m.v->'prayer') p(v)
   where m.v->>'month' = '2026-12' and p.v->>'week' = '4주';
  if v_n <> 28 or v_first is null or v_who[28] is distinct from v_first or exists (select 1 from unnest(v_who) w where coalesce(w, '') = '') then
    raise exception '2027년 기도 명단이 예상과 다릅니다(% 칸). 고치지 않았습니다.', v_n;
  end if;

  insert into public.church_settings (key, data, updated_at) values ('committees_before_20261227', doc, clock_timestamp());

  for r in select m.i - 1 as mi, p.i - 1 as pi
             from jsonb_array_elements(doc->'months') with ordinality m(v, i), jsonb_array_elements(m.v->'prayer') with ordinality p(v, i)
            where m.v->>'month' like '2027-%' and p.v->>'week' in ('2주', '4주', '5주')
            order by m.v->>'month', p.v->>'week'
  loop
    doc := jsonb_set(doc, array['months', r.mi::text, 'prayer', r.pi::text, 'person'], to_jsonb(case when i = 0 then v_who[28] else v_who[i] end), false);
    i := i + 1;
  end loop;
  update public.church_settings set data = doc, updated_at = clock_timestamp() where key = 'committees';
end $$;

-- ── 저장된 기도문: 글은 그 주일에 두고 기도자만 명단에 맞춘다 ──
update public.worship_prayers w
   set gen_person = coalesce(nullif(btrim(w.gen_person), ''), case when btrim(coalesce(w.body, '')) <> '' then w.person end),
       person = x.person, person_key = null, updated_at = clock_timestamp()
  from (select m.v->>'month' as ym, left(p.v->>'week', 1)::int as wk, btrim(p.v->>'person') as person
          from public.church_settings cs, jsonb_array_elements(cs.data->'months') m(v), jsonb_array_elements(m.v->'prayer') p(v)
         where cs.key = 'committees' and m.v->>'month' like '2027-%' and p.v->>'week' in ('2주', '4주', '5주')) x
 where w.service = '주일 낮 예배' and to_char(w.sdate, 'YYYY-MM') = x.ym and (extract(day from w.sdate)::int - 1) / 7 + 1 = x.wk
   and w.person is distinct from x.person;

insert into public.schema_log(file) values ('20261227_2120_prayer_rota_2027_shift.sql') on conflict (file) do update set applied_at = now();
commit;
