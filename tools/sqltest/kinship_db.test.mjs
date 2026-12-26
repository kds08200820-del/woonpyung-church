/* 가계도 DB(20261226_2200) 시험 — 권한 · 보내는 값 · 범위 · 끊기 · 순환 거절 · 교적에서 채우기 · my_family. 모두 지어낸 자료(PGlite) */
import { openDb } from './kinship_dbkit.mjs';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { family, make } from './kinship_family.mjs';
import { randomFamily } from './kinship_random.mjs';
const root = path.resolve(process.argv[2] || '.'), rd = (f) => fs.readFileSync(root + '/' + f, 'utf8').replace(/\r\n/g, '\n');
const KIN = createRequire(import.meta.url)(root + '/js/kinship.js');
let pass = 0, fail = 0; const ok = (m, c, x) => { if (c) pass++; else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 700)); } };
const { db, id, as, one, office, gj, login } = await openDb(root);
const link = (a, role, b, kind, year = null) => office('select public.kin_link($1,$2,$3,$4,$5)', [a, role, b, kind, year]);
const tree = (u) => one(u, 'select public.my_kin_tree()');
const engine = (d) => { const f = KIN.fromServer(d); return { me: f.me, k: KIN.create(f) }; };

const F = rd('supabase/20261226_2200_kinship.sql');
await db.exec(F); await db.exec(F);
ok('두 번 실행해도 되고, 자료를 넣지 않음', Number((await db.query('select count(*) c from public.kin_people')).rows[0].c) === 0);
ok('자료를 지우는 문장이 없음', !/\b(drop|truncate|delete\s+from)\b/i.test(F.replace(/--[^\n]*/g, '')));

/* ── 큰 가족을 DB 에 넣고, 모든 분이 저마다 본 가계도를 셈과 견준다 ── */
const day = (p, i) => (p.birthDate || (p.birthYear ? `${p.birthYear}-${String(1 + (i * 5) % 12).padStart(2, '0')}-${String(1 + (i * 7) % 28).padStart(2, '0')}` : null));
async function load(f, tag) {
  const g = new Map(), dated = { persons: [], relations: f.relations };
  for (const [i, p] of f.persons.entries()) {
    const b = p.id === 'c5' ? g.get('c4b') : day(p, i); if (p.id === 'c4') g.set('c4b', b);                         // 쌍둥이는 같은 날
    dated.persons.push({ ...p, name: p.name + tag, birthDate: b, birthYear: undefined });
    g.set(p.id, await gj(p.name + tag, b, p.gender === 'M' ? '남' : p.gender === 'F' ? '여' : null));
    if (p.birthOrder || p.isDeceased) await office('select public.kin_save_person($1,$2)', ['g' + g.get(p.id), { ord: p.birthOrder || '', dead: !!p.isDeceased }]);
  }
  for (const r of f.relations) { const e = r.type === 'SPOUSE' ? await link('g' + g.get(r.personA), 'spouse', 'g' + g.get(r.personB), r.status, r.marriedYear) : await link('g' + g.get(r.parentId), 'child', 'g' + g.get(r.childId), { biological: 'birth', adoptive: 'adopted', step: 'step' }[r.subtype || 'biological']); if (e && e.err) throw new Error(e.err); }
  return { g, dated };
}
const tally = { pairs: 0, bad: [], leak: [], far: [], miss: [] };
async function compare(f, tag) {
  const { g, dated } = await load(f, tag), K = KIN.create(dated), byName = new Map(dated.persons.map((p) => [p.name, p.id]));
  for (const p of dated.persons) {
    const raw = await tree(await login(g.get(p.id))), txt = JSON.stringify(raw);
    if (/\d{4}/.test(txt.replace(/"name":"[^"]*"/g, '')) || /\|/.test(txt) || /birth|member|gyojeok|phone|role/.test(txt)) tally.leak.push(txt.slice(0, 200));
    const keys = new Set(raw.people.flatMap((x) => Object.keys(x))); if ([...keys].some((k) => !['n', 'name', 'sex', 'r', 'o', 'm'].includes(k))) tally.leak.push([...keys].join());
    const e = engine(raw), seen = new Set();
    if (e.k.check.errors.length) { tally.bad.push(e.k.check.errors[0].message); continue; }
    for (const q of raw.people) {
      const qid = byName.get(q.name); seen.add(qid); if (qid === p.id) continue; tally.pairs++;
      const a = e.k.relate(e.me, q.n, { mode: 'ref' }), b = K.relate(p.id, qid, { mode: 'ref' });
      if (a.label !== b.label || a.reverseLabel !== b.reverseLabel || a.chon !== b.chon || a.relationClass !== b.relationClass) tally.bad.push(`${p.name}→${q.name} 서버=${a.label}/${a.reverseLabel} 생년=${b.label}/${b.reverseLabel}`);
      if (a.relationClass === 'none' || (a.chon || 0) > 4) tally.far.push(`${p.name}→${q.name} ${a.label} ${a.chon}`);
    }
    for (const q of dated.persons) { const r = K.relate(p.id, q.id); if (r.relationClass === 'blood' && r.chon <= 4 && !seen.has(q.id)) tally.miss.push(`${p.name}→${q.name} ${r.refLabel}`); }
  }
  return { g, dated, K };
}
const big = await compare(family, '');
for (let i = 1; i <= 6; i++) await compare(randomFamily(i * 7, { depth: 3, max: 40, gone: i > 4 ? .15 : 0, nog: i > 4 ? .1 : 0 }), 'r' + i);
const odd = make([['f', 'M', 1950], ['m', 'F', 1952], ['n', 'F', 1955], ['i', 'M', 1980], ['h', 'M', 1990], ['s', 'F', 1978], ['z', 'M', 1951], ['zz', 'M', 1985], ['g', 'M', 1920], ['w', 'F', 1949], ['v', 'M', 1948], ['u', 'M', 1946]],
  [['S', 'f', 'm', 'divorced', 1975], ['S', 'f', 'n', 'married', 1988], ['P', 'f', 'i'], ['P', 'm', 'i'], ['P', 'n', 'i', 'adoptive'], ['P', 'f', 'h'], ['P', 'n', 'h'], ['P', 'n', 's'], ['S', 'm', 'z'], ['P', 'z', 'zz'], ['P', 'm', 'zz'], ['P', 'g', 'f'], ['P', 'g', 'v'], ['S', 'v', 'w', 'widowed', 1970], ['S', 'u', 'w', 'married', 1999]]);
odd.persons.find((p) => p.id === 'v').isDeceased = true;
const O = await compare(odd, 'x');
ok(`서버의 차례 숫자로 셈한 호칭 = 생년으로 셈한 호칭 (${tally.pairs}짝)`, tally.pairs > 3000 && !tally.bad.length, [...tally.bad.slice(0, 6), tally.bad.length]);
ok('보내는 값에 날짜 · 매칭키 · 교적 번호가 없고 정한 칸만', !tally.leak.length, tally.leak.slice(0, 3));
ok('혈족은 4촌까지 모두, 그보다 먼 분과 관계가 끝난 분은 없음', !tally.miss.length && !tally.far.length, [tally.miss.slice(0, 4), tally.far.slice(0, 4)]);
const oe = async (a) => { const t = await tree(await login(O.g.get(a))), e = engine(t); return Object.fromEntries(t.people.map((p) => [p.name.replace(/^가|x$/g, ''), e.k.relate(e.me, p.n, { mode: 'ref' }).label])); };
const oi = await oe('i'), oz = await oe('w'), of = await oe('f');
ok('재혼 + 입양: 친어머니도 양어머니도 어머니, 이복 · 의붓 · 동복 형제', oi.m === '어머니' && oi.n === '어머니' && /동생/.test(oi.h) && oi.s === '누나' && /동생/.test(oi.zz), oi);
ok('이혼한 배우자는 보내지 않음', !('m' in of) && of.n === '아내', of);
ok('사별 뒤 재혼하면 전 시가는 보내지 않음', !('g' in oz) && !('v' in oz) && oz.u === '남편', oz);
const oiRaw = await tree(await login(O.g.get('i'))); ok('이혼했다는 사실과 연도를 보내지 않음', !/divorced|widowed|1975|1988|year|status/.test(JSON.stringify(oiRaw)) && oiRaw.couples.every((c) => Object.keys(c).join() === 'a,b'));
const adj = make([['p', 'M', 1950], ['q', 'F', 1952], ['a', 'M', 1980]], [['S', 'p', 'q'], ['P', 'p', 'a', 'adoptive'], ['P', 'q', 'a', 'adoptive']]), A = await load(adj, 'y');
ok('입양은 드러나지 않음', !/"k"/.test(JSON.stringify(await tree(await login(A.g.get('a'))))));

/* ── 권한 ── */
const c1 = big.g.get('c1'), mine = await login(c1), g1 = 'g' + c1;
ok('비회원은 부르지 못함', (await tree('')).code === '42501' && (await one('', 'select public.kin_person($1)', [g1])).code === '42501' && (await one('', 'select * from public.my_family()')).code === '42501');
ok('준회원에게는 빈 값', (await tree(await login(c1, '준회원'))) === null && (await tree(id(77))) === null);
for (const f of ["kin_person('g1')", 'kin_others()', "kin_save_person(null,'{\"name\":\"가\"}')", "kin_link('g1','parent','g2','birth')", "kin_cut('parent',1)", 'kin_fill_preview()', "kin_fill('x')", "kin_skip('x')"]) ok('정회원도 사무실 함수는 거절 ' + f, (await one(mine, `select public.${f}`)).code === '42501');
for (const f of ['kin_view(1)', 'kin_persons()', "kin_need('g1')", "kin_put('parent',1,2,'birth',null,'office')", 'kin_fill_plan()', 'kin_live_couples()', "kin_find('g1')"]) ok('속 함수는 아무도 직접 못 부름 ' + f, (await one(mine, `select public.${f}`)).code === '42501' && (await one(id(1), `select public.${f}`)).code === '42501');
for (const t of ['kin_people', 'kin_parents', 'kin_couples', 'kin_skips']) {
  ok('표 직접 읽기 ' + t, (await as(mine, `select * from public.${t}`)).length === 0 && (await as('', `select * from public.${t}`)).code === '42501' && (t === 'kin_skips' || (await as(id(2), `select * from public.${t}`)).length > 0));
  ok('표 지우기는 사무실도 못 함 ' + t, (await as(id(1), `delete from public.${t}`)).code === '42501');
}
ok('정회원은 표에 쓰지 못함', !!(await as(mine, "insert into public.kin_people(name) values ('가')")).err && (await as(mine, 'update public.kin_parents set cut_at = now() returning id')).length === 0);
ok('재정 권한자(교적을 고칠 수 있는 분)는 됨', (await one(id(2), 'select public.kin_person($1)', [g1])).name === '한민수');
const other = await login(await gj('외톨이', '1990-01-01', '남')); ok('다른 집 · 이어지지 않은 분은 빈 묶음', (await tree(other)).people.length === 0);
await gj('한민수', '1980-01-01', '남', { member_key: (await db.query('select member_key from public.gyojeok where id=$1', [c1])).rows[0].member_key });
ok('매칭키가 겹치면 아무것도 보내지 않음', (await tree(mine)).people.length === 0);
await db.query("update public.gyojeok set member_key = '겹침|' where id = (select max(id) from public.gyojeok)");

/* ── 매칭키 바뀜 · 교적 삭제와 되살리기 · 이름 가림 ── */
const n0 = (await tree(mine)).people.length;
await db.query("update public.gyojeok set member_key='한민수|19800202', name='한민쑤' where id=$1", [c1]); await db.query("update public.member_links set member_key='한민수|19800202' where user_id=$1", [mine]);
let t = await tree(mine); ok('매칭키와 이름이 바뀌어도 그대로 이어지고 새 이름이 나옴', t.people.length === n0 && t.people.some((p) => p.name === '한민쑤'));
const g2 = big.g.get('f1'), x1 = big.g.get('x5');
ok('교적 삭제(보관)', (await office('select public.delete_gyojeok($1,null,true)', [g2])).ok && (await office('select public.delete_gyojeok($1,null,true)', [x1])).ok);
t = await tree(mine); let e = engine(t);
ok('지운 큰아버지는 이름 없이 선만 남아 사촌이 끊기지 않음', !t.people.some((p) => p.name === '한일남') && t.people.some((p) => p.name === '한준혁' && e.k.relate(e.me, p.n).refLabel === '사촌 형'));
ok('끝에 있는 지운 분은 빠짐', !t.people.some((p) => p.name === '한도윤') && t.people.length === n0 - 1, [t.people.length, n0]);
await office('select public.restore_gyojeok($1)', [g2]); await office('select public.restore_gyojeok($1)', [x1]);
t = await tree(mine); ok('되살리면 그대로 돌아옴', t.people.length === n0 && t.people.some((p) => p.name === '한일남'));
await office('select public.kin_save_person($1,$2)', ['g' + g2, { hide: true }]);
ok('이름 가림이면 빈칸, 본인에게는 보임', !JSON.stringify(await tree(mine)).includes('한일남') && JSON.stringify(await tree(await login(g2))).includes('한일남'));
await office('select public.kin_save_person($1,$2)', ['g' + g2, { hide: false }]);

/* ── 잇기 · 끊기 · 거절 ── */
const P = await office('select public.kin_person($1)', [g1]);
ok('사무실이 보는 한 분', P.parents.length === 2 && P.couples.length === 1 && P.kids.length === 2 && P.tree.people.length === n0 && P.parents[0].name === '한이남', P.parents);
const G = (k) => 'g' + big.g.get(k), msg = async (...a) => (await link(...a)).err || '';
ok('자기가 자기의 조상이 되는 것 거절', /조상/.test(await msg(G('e1'), 'child', G('g1'), 'birth')) && /조상/.test(await msg(G('g1'), 'parent', G('e1'), 'step')));
ok('친부모 셋 거절', /친부모/.test(await msg(G('c1'), 'parent', G('u1'), 'birth'))); ok('자기 자신 거절', /같은 분/.test(await msg(G('c1'), 'spouse', G('c1'), 'married')));
ok('부모와 자녀를 부부로 · 부부를 부모로 잇는 것 거절', /부모와 자녀/.test(await msg(G('g1'), 'spouse', G('c1'), 'married')) && /부부/.test(await msg(G('c1'), 'parent', G('c1w'), 'step')));
ok('표에 바로 넣어도 거절', /조상/.test((await as(id(1), 'insert into public.kin_parents(parent_id,child_id) select a.id, b.id from public.kin_people a, public.kin_people b where a.gyojeok_id=$1 and b.gyojeok_id=$2', [big.g.get('e1'), big.g.get('g1')])).err || ''));
ok('없는 사람 · 이상한 갈래 거절', /찾을 수/.test(await msg('g999999', 'child', G('c1'), 'birth')) && /찾을 수/.test(await msg("k1' or 1=1", 'child', G('c1'), 'birth')) && /갈래/.test(await msg(G('c1'), 'child', G('x5'), '친')));
const out = await office('select public.kin_save_person(null,$1)', [{ name: ' 바깥 어른 ', sex: 'M', ord: 2 }]);
ok('교인 아닌 분 더하기', /^k\d+$/.test(out) && (await office('select public.kin_others()')).some((o) => o.ref === out && o.name === '바깥 어른') && /이름/.test((await office('select public.kin_save_person(null,$1)', [{ name: ' ' }])).err));
await link(G('k0'), 'parent', out, 'birth'); const w = await login(big.g.get('k1')); ok('교인 아닌 분도 가계도에 나옴', (await tree(w)).people.some((p) => p.name === '바깥 어른' && p.o === 2));
const ng = await gj('바깥어른', '1895-03-03', '남'); ok('뒤에 교적과 잇기, 두 번은 거절', await office('select public.kin_save_person($1,$2)', [out, { g: ng }]) === 'g' + ng && /이미/.test((await office('select public.kin_save_person($1,$2)', [out, { g: c1 }])).err || ''));
const n1 = (await tree(mine)).people.length, cpl = P.couples[0].link; ok('끊기', (await office("select public.kin_cut('couple',$1)", [cpl])) === true);
t = await tree(mine); ok('끊으면 아내와 처가가 모두 빠지고 자녀는 남음', !t.people.some((p) => /^강/.test(p.name)) && t.people.some((p) => p.name === '한서준') && !t.couples.some((c) => c.a === t.me || c.b === t.me));
ok('다시 이으면 돌아오고 줄은 하나', await link(G('c1'), 'spouse', G('c1w'), 'married') === cpl && (await tree(mine)).people.length === n1);

/* ── 교적에서 채우기 ── */
const H = {}, hs = async (k, name, birth, sex, head, relation, more = {}) => { H[k] = await gj(name, birth, sex, { head, relation, ...more }); };
await hs('a1', '노아범', '1950-01-01', '남', '노아범', '세대주', { spouse: '신옥순' }); await hs('a2', '신옥순', '1952-01-01', '여', '노아범', '배우자', { spouse: '노아범' }); await hs('a3', '노막내', '1985-01-01', '여', '노아범', '장녀');
await hs('a4', '노노인', '1920-01-01', '남', '노아범', '부'); await hs('a5', '구노모', '1925-01-01', '여', '노아범', '모'); await hs('a6', '노며늘', '1983-01-01', '여', '노아범', '며느리', { spouse: '노둘째' }); await hs('a7', '노둘째', '1981-01-01', '남', '노아범', '차남'); await hs('a8', '노손주', '2010-01-01', '남', '노아범', '손자'); await hs('a9', '노아우', '1955-01-01', '남', '노아범', '형제');
await hs('b1', '노분가', '1978-01-01', '남', '노분가', '세대주', { origin_head: '노아범', spouse: '채새댁' }); await hs('b2', '채새댁', '1980-01-01', '여', '노분가', '배우자', { spouse: '노분가' });
await hs('c1', '진사위', '1976-01-01', '남', '진사위', '세대주', { origin_head: '노아범', spouse: '노큰딸' }); await hs('c2', '노큰딸', '1977-01-01', '여', '진사위', '배우자', { spouse: '진사위' });
await hs('d1', '홍재혼', '1960-01-01', '남', '홍재혼', '세대주', { marriage: '재혼' }); await hs('d2', '백새', '1970-01-01', '여', '홍재혼', '배우자'); await hs('d3', '홍전처애', '1988-01-01', '남', '홍재혼', '장남');
await hs('e1', '같은이', '1950-01-01', '남', '같은이', '세대주'); await hs('e2', '같은이', '1980-01-01', '남', '같은이', '세대주'); await hs('e3', '같은애', '2005-01-01', '남', '같은이', '장남'); await hs('e4', '같은분가', '1975-01-01', '남', '같은분가', '세대주', { origin_head: '같은이' });
await hs('f1', '민형님', '1970-01-01', '남', '민형님', '세대주'); await hs('f2', '민동생', '1975-01-01', '남', '민동생', '세대주', { origin_head: '민형님' });
await hs('g1', '표가장', '1970-01-01', '남', '표가장', '세대주'); await hs('g2', '남장인', '1940-01-01', '남', '표가장', '부'); await hs('g3', '표모름', null, '남', '표가장', '');
const view = async () => { const p = await office('select public.kin_fill_preview()'); const nm = (l) => l.map((x) => `${x.what}:${x.an}>${x.bn || ''}`); return { p, sure: nm(p.sure).filter((x) => !/^couple:.*r\d|x|y$/.test(x)), ask: Object.fromEntries(p.ask.map((x) => [`${x.what}:${x.an}>${x.bn || ''}`, x.why])) }; };
const cnt = async () => Number((await db.query('select count(*) c from public.kin_parents')).rows[0].c) + Number((await db.query('select count(*) c from public.kin_couples')).rows[0].c);
const before = await cnt(); let v = await view(); ok('미리 보기는 아무것도 바꾸지 않음', await cnt() === before);
const want = ['couple:노아범>신옥순', 'couple:노분가>채새댁', 'couple:진사위>노큰딸', 'couple:홍재혼>백새', 'parent:노아범>노막내', 'parent:신옥순>노막내', 'parent:노아범>노둘째', 'parent:신옥순>노둘째', 'parent:노노인>노아범', 'parent:구노모>노아범', 'parent:노아범>노분가', 'parent:신옥순>노분가'];
ok('분명한 것', want.slice().sort().join() === v.sure.slice().sort().join(), [v.sure.filter((x) => !want.includes(x)), want.filter((x) => !v.sure.includes(x))]);
const why = (k, re) => ok('확인할 것 ' + k, re.test(v.ask[k] || ''), v.ask);
why('parent:노아범>노큰딸', /배우자 쪽/); why('couple:노둘째>노며늘', /며느리/); why('person:노손주>노아범', /손자/); why('person:노아우>노아범', /형제/); why('couple:노노인>구노모', /부모/);
why('parent:홍재혼>홍전처애', /재혼/); why('parent:백새>홍전처애', /재혼/); why('person:같은애>', /같은 세대주/); why('person:같은분가>', /같은 세대주/); why('parent:민형님>민동생', /나이|쪽/); why('parent:남장인>표가장', /성이/); why('person:표모름>표가장', /비어/);
ok('이름이 같은 세대주의 집은 아무도 저절로 잇지 않음', !v.sure.some((x) => /같은/.test(x)));
await link('g' + H.a3, 'parent', 'g' + H.a2, 'step'); const cutId = await link('g' + H.a7, 'parent', 'g' + H.a1, 'birth'); await office("select public.kin_cut('parent',$1)", [cutId]);
ok('옛 미리 보기로는 채우지 못함', /바뀐/.test((await office('select public.kin_fill($1)', [v.p.stamp])).err || ''));
v = await view(); ok('사람이 이은 것과 끊은 것은 미리 보기에서 빠짐', !v.sure.includes('parent:신옥순>노막내') && !v.sure.includes('parent:노아범>노둘째') && v.sure.length === want.length - 2);
const done = await office('select public.kin_fill($1)', [v.p.stamp]); ok('채우기', done.done === v.p.sure.length && done.refused === 0, done);
ok('덮지 않음', (await db.query("select kind from public.kin_parents k join public.kin_people a on a.id=k.parent_id join public.kin_people b on b.id=k.child_id where a.gyojeok_id=$1 and b.gyojeok_id=$2", [H.a2, H.a3])).rows[0].kind === 'step' && (await db.query('select cut_at from public.kin_parents where id=$1', [cutId])).rows[0].cut_at);
const v2 = await view(); ok('채운 뒤에는 남은 것이 없고 확인할 것은 그대로', !v2.p.sure.length && /배우자 쪽/.test(v2.ask['parent:노아범>노큰딸']));
const key = v2.p.ask.find((x) => x.an === '노아우').key; await office('select public.kin_skip($1)', [key]); await link('g' + H.a8, 'parent', 'g' + H.a7, 'birth');
const v3 = await view(); ok('넘긴 것과 이은 것은 목록에서 빠짐', !v3.ask['person:노아우>노아범'] && !v3.ask['person:노손주>노아범']);
const te = engine(await tree(await login(H.b1))); ok('채운 뒤 분가한 아들이 보는 가계도', te.k.persons.filter((p) => ['노아범', '신옥순', '채새댁', '노노인'].includes(p.name)).map((p) => te.k.relate(te.me, p.id).refLabel).sort().join() === '아내,아버지,어머니,할아버지');

/* ── my_family: 자기 세대만, 칸은 그대로 ── */
const fam = async (k) => as(await login(H[k]), 'select * from public.my_family()');
let r = await fam('b1'); ok('자기 세대만(부모 세대의 생년월일이 오지 않음)', r.map((x) => x.name).sort().join() === '노분가,채새댁' && Object.keys(r[0]).join() === 'name,member_key,head,relation,spouse,spouse_key,origin_head,birth,role', r);
r = await fam('a1'); ok('부모도 분가한 자녀의 세대를 받지 않음', r.length === 9 && !r.some((x) => /분가|새댁/.test(x.name)));
r = await fam('e2'); ok('이름이 같은 세대주가 둘이면 섞지 않음', r.length === 1 && r[0].name === '같은이' && r[0].member_key === '같은이|19800101');
ok('schema_log', (await db.query("select 1 from public.schema_log where file='20261226_2200_kinship.sql'")).rows.length === 1);
if (process.env.SHOW) console.log(JSON.stringify(await tree(await login(H.b1)), null, 1));
console.log(`\nkinship_db: ${pass} 통과, ${fail} 실패`); await db.close(); process.exit(fail ? 1 : 0);
