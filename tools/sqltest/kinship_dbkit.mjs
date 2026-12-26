/* 가계도 시험이 함께 쓰는 가짜 교적 DB(PGlite). 모두 지어낸 자료. 20261226_2200 은 부르는 쪽이 실행한다 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
export async function openDb(root) {
  const rd = (f) => fs.readFileSync(root + '/' + f, 'utf8').replace(/\r\n/g, '\n');
  const db = new PGlite(), id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; grant usage on schema public, auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.admins(uid uuid); create table public.schema_log(file text primary key, applied_at timestamptz default now());
    create table public.member_links(user_id uuid primary key, member_status text default '준회원', member_name text, member_key text, member_id text, spouse_key text, can_finance boolean default false, updated_at timestamptz);
    create table public.offerings(member_key text);`);
  await db.exec(rd('supabase/gyojeok.sql') + rd('supabase/gyojeok_origin_head.sql') + 'alter table public.gyojeok add column if not exists ss_role text;');
  await db.exec(rd('supabase/20260817_2330_gyojeok_delete_archive.sql') + rd('supabase/20261201_0900_gyojeok_ohjic.sql'));
  await db.exec(rd('supabase/finance_migration.sql').match(/create or replace function public\.my_member_keys\(\)[\s\S]*?\n\$\$;/)[0] + rd('supabase/my_family.sql'));
  await db.query('insert into public.admins values ($1)', [id(1)]); await db.query('insert into public.member_links(user_id, can_finance) values ($1, true)', [id(2)]);
  let nextUser = 100, line = Promise.resolve();
  /* 한 분으로 로그인해 실행(차례대로 하나씩) */
  function as(uid, q, a) {
    const run = async () => {
      await db.query("select set_config('test.uid', $1, false)", [uid || '']); await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
      try { return (await db.query(q, a)).rows; } catch (e) { return { err: e.message, code: e.code }; } finally { await db.exec('reset role'); }
    };
    return (line = line.then(run, run));
  }
  const one = async (uid, q, a) => { const r = await as(uid, q, a); return r.err ? r : Object.values(r[0])[0]; };
  const office = (q, a) => one(id(1), q, a);
  async function gj(name, birth, sex, more = {}) {
    const o = { name, birth, sex, member_key: birth ? name + '|' + birth.replace(/-/g, '') : name + '|', ...more }, k = Object.keys(o);
    return Number((await db.query(`insert into public.gyojeok(${k}) values (${k.map((_, i) => '$' + (i + 1))}) returning id`, k.map((x) => o[x]))).rows[0].id);
  }
  async function login(gid, status = '정회원') {
    const u = id(nextUser++), g = (await db.query('select name, member_key, spouse_key from public.gyojeok where id=$1', [gid])).rows[0];
    await db.query('insert into public.member_links(user_id,member_status,member_name,member_key,spouse_key) values ($1,$2,$3,$4,$5)', [u, status, g.name, g.member_key, g.spouse_key]); return u;
  }
  /* PostgREST 흉내: rpc/함수 → { status, body } */
  async function rpc(uid, fn, args) {
    const p = (await db.query("select proname, proretset, proargnames from pg_proc where pronamespace='public'::regnamespace and proname=$1", [fn])).rows[0];
    if (!p) return { status: 404, body: { code: 'PGRST202', message: 'Could not find the function' } };
    const k = Object.keys(args || {}), r = await as(uid, `select ${p.proretset ? '*' : `public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`)}) as v`}${p.proretset ? ` from public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`)})` : ''}`, k.map((x) => args[x]));
    if (r.err) return { status: r.code === '42501' ? 403 : 400, body: { code: r.code, message: r.err } };
    return { status: 200, body: p.proretset ? r : r[0].v };
  }
  /* finance-api.js 의 listGyojeok 이 돌려주는 꼴 */
  const list = async () => ({ members: (await db.query('select * from public.gyojeok order by id')).rows.map((g) => ({ '교적ID': Number(g.id), '이름': g.name, '생년월일': g.birth ? new Date(g.birth).toISOString().slice(0, 10) : '', '매칭키': g.member_key, '세대주': g.head || '', '관계': g.relation || '', '배우자': g.spouse || '', '배우자매칭키': g.spouse_key || '', '성별': g.sex || '', '부모세대': g.origin_head || '' })) });
  return { db, id, as, one, office, gj, login, rpc, list, rd };
}
/* 화면 시험과 그림에 쓰는 한 집안(지어낸 이름) */
export async function village(k) {
  const H = {}, a = async (key, name, birth, sex, head, relation, more = {}) => { H[key] = await k.gj(name, birth, sex, { head, relation, ...more }); };
  await a('gf', '노아범', '1950-01-01', '남', '노아범', '세대주', { spouse: '신옥순' }); await a('gm', '신옥순', '1952-01-01', '여', '노아범', '배우자', { spouse: '노아범' });
  await a('yo', '노막내', '1985-01-01', '여', '노아범', '차녀'); await a('un', '노아우', '1955-01-01', '남', '노아범', '형제'); await a('gg', '노노인', '1926-01-01', '남', '노아범', '부');
  await a('me', '노분가', '1978-01-01', '남', '노분가', '세대주', { origin_head: '노아범', spouse: '채새댁' }); await a('wi', '채새댁', '1980-01-01', '여', '노분가', '배우자', { spouse: '노분가' });
  await a('s1', '노하준', '2008-03-01', '남', '노분가', '장남'); await a('s2', '노하린', '2011-05-01', '여', '노분가', '장녀');
  await a('sl', '진사위', '1976-01-01', '남', '진사위', '세대주', { origin_head: '노아범', spouse: '노큰딸' }); await a('si', '노큰딸', '1977-01-01', '여', '진사위', '배우자', { spouse: '진사위' }); await a('ni', '진서아', '2006-01-01', '여', '진사위', '장녀');
  await a('fl', '채장인', '1948-01-01', '남', '채장인', '세대주', { spouse: '윤장모' }); await a('ml', '윤장모', '1951-01-01', '여', '채장인', '배우자', { spouse: '채장인' }); await a('bl', '채처남', '1983-01-01', '남', '채장인', '장남');
  return H;
}
