// 연말 봉투 일괄 제작(2027-01-01): 십일조 · 건축 = 부부 명단, 선교 · 차량 = 개인 명단 — 가짜 자료만(PGlite · jsdom)
//   node tools/sqltest/env_bulk_list.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite'; import { JSDOM } from 'jsdom'; import fs from 'fs';
const ROOT = process.argv[2];
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? '  ok' : '  FAIL', m); };
const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));
// ── 1) SQL
const sql = fs.readFileSync(ROOT + '/supabase/20270101_1630_env_bulk_list.sql', 'utf8');
const db = new PGlite();
await db.exec(`create table gyojeok(id bigint primary key, name text);
  create table app_settings(key text primary key, value text, updated_at timestamptz default now());
  create table schema_log(file text primary key, applied_at timestamptz default now());
  insert into gyojeok select i, '가짜' || i from generate_series(1,100) i;`);
const get = async k => { const r = await db.query('select value from app_settings where key=$1', [k]); return r.rows[0] && JSON.parse(r.rows[0].value); };
let err = ''; try { await db.exec(sql); } catch (e) { err = e.message; await db.exec('rollback'); }
ok(/저장된 봉투 명단이 없습니다/.test(err), '저장된 명단이 없으면 고치지 않는다');
const old = { '2027|tithe': [{ id: '1', n1: '옛줄', n2: '', q: 1 }], '2027|h2': [{ id: '9', n1: '회비', n2: '', q: 1 }] };
await db.query('insert into app_settings(key,value) values ($1,$2)', ['fin_env_bulk', JSON.stringify(old)]);
await db.exec('update gyojeok set id=1000 where id=1'); err = '';
try { await db.exec(sql); } catch (e) { err = e.message; await db.exec('rollback'); }
ok(/예상과 다릅니다/.test(err) && (await get('fin_env_bulk'))['2027|tithe'].length === 1, '없는 번호가 있으면 고치지 않는다');
await db.exec('update gyojeok set id=1 where id=1000');
await db.exec(sql);
const v = await get('fin_env_bulk'), t = v['2027|tithe'], m = v['2027|mission'];
ok(t.length === 39 && t.filter(x => x.n2).length === 15, '부부 명단 39줄 · 부부 15');
ok(m.length === 54 && m.every(x => !x.n2) && new Set(m.map(x => x.n1)).size === 54, '개인 명단 54줄, 겹침 없음');
ok(t[0].n1 === '가짜1' && t[0].n2 === '가짜84' && m[1].n1 === '가짜84' && m[1].id === '84', '순서 · 번호');
ok(t.filter(x => !x.id).length === 1 && m.filter(x => !x.id).length === 1, '확인 안 된 한 분은 번호 없음');
ok(v['2027|h2'][0].n1 === '회비' && JSON.stringify(await get('fin_env_bulk_before_20270101')) === JSON.stringify(old), '다른 명단 그대로 · 이전 값 보관');
// 이름이 같은 분 확인(20270101_1640): 번호가 빈 한 줄에만 46
const sql2 = fs.readFileSync(ROOT + '/supabase/20270101_1640_env_bulk_qr.sql', 'utf8');
await db.exec(sql2); const v2 = await get('fin_env_bulk');
const want = JSON.parse(JSON.stringify(v)); for (const k of ['2027|tithe', '2027|mission']) want[k].find(x => !x.id).id = '46';
const flat = o => Object.keys(o).sort().map(k => k + o[k].map(x => [x.id, x.n1, x.n2, x.q].join()).join('/')).join();
ok(flat(v2) === flat(want) && v2['2027|tithe'].find(x => x.id === '46').n1 === '가짜46', '번호 46 을 두 명단에 넣고 나머지는 그대로');
err = ''; try { await db.exec(sql2); } catch (e) { err = e.message; await db.exec('rollback'); }
ok(/하나가 아닙니다/.test(err) && flat(await get('fin_env_bulk')) === flat(want), '다시 실행하면 멈추고 그대로');
// 권사회 회비 명단(20270101_1720)
const sql3 = fs.readFileSync(ROOT + '/supabase/20270101_1720_env_bulk_gwonsa.sql', 'utf8');
await db.exec(sql3); const v3 = await get('fin_env_bulk');
ok(v3['2027|h1'].length === 21 && v3['2027|h1'].every(x => x.n1 === '가짜' + x.id && !x.n2) && new Set(v3['2027|h1'].map(x => x.id)).size === 21, '권사회 21줄');
ok(flat(Object.assign({}, v3, { '2027|h1': [] })) === flat(Object.assign({}, want, { '2027|h1': [] })), '다른 명단은 그대로');
err = ''; try { await db.exec(sql3); } catch (e) { err = e.message; await db.exec('rollback'); }
ok(/이미 있습니다/.test(err), '이미 있으면 멈춘다');
// 권사회에서 네 줄 빼기(20270101_1815)
const sql4 = fs.readFileSync(ROOT + '/supabase/20270101_1815_env_bulk_gwonsa_minus4.sql', 'utf8');
await db.exec(sql4); const v4 = await get('fin_env_bulk');
ok(flat(v4) === flat(Object.assign({}, v3, { '2027|h1': v3['2027|h1'].filter(x => !['41', '34', '44', '82'].includes(x.id)) })) && v4['2027|h1'].length === 17, '권사회 네 줄만 빠져 17줄, 나머지는 그대로');
err = ''; try { await db.exec(sql4); } catch (e) { err = e.message; await db.exec('rollback'); }
ok(/찾지 못했습니다/.test(err) && flat(await get('fin_env_bulk')) === flat(v4), '다시 실행하면 멈춘다');
await db.exec("update app_settings set value='{}' where key='fin_env_bulk'"); await db.exec(sql);
ok(JSON.stringify(await get('fin_env_bulk')) === '{}', '두 번째 실행은 건너뛴다');
// ── 2) 화면
const w = new JSDOM('<!doctype html><body><div id="p"></div></body>', { url: 'http://localhost/', runScripts: 'dangerously' }).window;
w.confirm = () => true; w.scrollTo = () => { }; w.console.log = () => { };
w.eval(fs.readFileSync(ROOT + '/js/finance-sticker.js', 'utf8')); w.eval(fs.readFileSync(ROOT + '/js/finance-reports.js', 'utf8'));
const members = [{ id: 1, name: '가짜남', key: 'a', rel: '신앙세대주', head: '가짜남', spouse: '가짜녀' }, { id: 2, name: '가짜녀', key: 'b', rel: '배우자', head: '가짜남', spouse: '가짜남' },
  { id: 3, name: '가짜홀', key: 'c', rel: '신앙세대주', head: '가짜홀' }, { id: 4, name: '가짜자', key: 'd', rel: '장남', head: '가짜남' }];
let saved = null; const P = w.document.getElementById('p');
const ctx = { M: { members, settings: {}, accounts: [] }, esc: s => String(s == null ? '' : s), msgCard: (a, b) => a + b, loading() { }, call: () => Promise.resolve({}), saveSetting: (k, x) => { saved = JSON.parse(x); return Promise.resolve(); } };
const open = settings => w.FinReports.render('envprint', P, Object.assign({}, ctx, { M: Object.assign({}, ctx.M, { fy: 2027, settings }) }));
w.fetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve(fs.readFileSync(ROOT + '/data/envelopes/monthly.html', 'utf8')) });
open({});
const choose = v => { const r = P.querySelector('input[name=ep_k][value="' + v + '"]'); r.checked = true; r.onchange(); };
const pick = k => { if (!/^h\d$/.test(k)) return choose('b:' + k); choose('b:hoebi'); P.querySelector('[data-org="' + k + '"]').onclick(); };
pick('tithe');
const names = f => [...P.querySelectorAll(`[data-f="${f}"]`)].map(x => x.value);
P.querySelector('#eb_make').onclick();
ok(names('n1').length === 2 && names('n2').includes('가짜녀'), '십일조: 부부 한 줄');
pick('build'); ok(names('n1').length === 2, '건축: 십일조와 같은 명단');
pick('mission'); ok(names('n1').length === 0, '선교: 명단이 따로');
P.querySelector('#eb_make').onclick();
ok(names('n1').join() === '가짜남,가짜녀,가짜홀' && names('n2').length === 0, '선교: 한 분씩, 배우자 칸 없음');
P.querySelector('#eb_save').onclick(); await tick();
const ks = Object.keys(saved), y = ks[0].split('|')[0];
ok(ks.sort().join() === [y + '|mission', y + '|tithe'].join() && String(saved[y + '|mission'][1].id) === '2', '저장: 두 명단 · 배우자 번호');
// ── 3) 차량헌금(2027-01-01): 선교헌금과 같은 명단 · 차량헌금 봉투로 한 분씩 인쇄
pick('car'); ok(names('n1').join() === '가짜남,가짜녀,가짜홀' && names('n2').length === 0, '차량: 선교헌금과 같은 명단');
const tpl = fs.readFileSync(ROOT + '/data/envelopes/monthly.html', 'utf8');
w.FinSticker._t.payload = () => Promise.resolve('X');
w.qrcode = () => ({ addData() { }, make() { }, createSvgTag: () => '<svg></svg>' });
const print = async html => {
  w.fetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve(html) });
  P.querySelector('#eb_print').onclick(); await tick(200);
  const f = w.document.getElementById('er_printframe');
  return f ? [...new w.DOMParser().parseFromString(f.srcdoc, 'text/html').querySelectorAll('.sheet')].map(x => x.querySelector('.title .it').textContent + ':' + [...x.querySelectorAll('.stk-nm div')].map(y => y.textContent).join('+')) : [];
};
ok((await print(tpl.split('차량헌금</span>').join('없는항목</span>'))).length === 0 && /새로고침/.test(P.querySelector('#eb_msg').textContent), '차량 시안이 없으면 다른 봉투로 찍지 않는다');
w.eval(fs.readFileSync(ROOT + '/js/finance-reports.js', 'utf8'));   // 화면을 새로 연 것처럼
open({ fin_env_bulk: JSON.stringify(saved) });
pick('car');
ok((await print(tpl)).join() === '차량헌금:가짜남,차량헌금:가짜녀,차량헌금:가짜홀', '차량 봉투 석 장, 봉투마다 한 분');
pick('tithe');
ok((await print(tpl)).join() === '십일조:가짜남+가짜녀,십일조:가짜홀', '십일조는 그대로 부부 한 장');
// ── 4) 이름 없는 빈 봉투(2027-01-01): 명단이 없어도 장수만큼
const blank = async (k, env, n) => {
  pick(k); w.document.getElementById('er_printframe')?.remove();
  w.fetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve(fs.readFileSync(ROOT + '/data/envelopes/' + env + '.html', 'utf8')) });
  const i = P.querySelector('#eb_bn'); i.value = n; i.oninput({ target: i }); P.querySelector('#eb_blank').onclick(); await tick(200);
  return [...new w.DOMParser().parseFromString(w.document.getElementById('er_printframe').srcdoc, 'text/html').querySelectorAll('.sheet')];
};
let b4 = await blank('h4', 'hoebi', 3);
ok(names('n1').length === 0 && b4.length === 3 && b4.every(x => x.querySelector('.hb-org').textContent === '구제선교위원회' && !x.querySelector('.nb') && x.querySelector('.hb-name').textContent === ''), '구제선교위원회 회비: 명단 없이 이름 빈칸 3장');
ok(!b4[0].querySelector('.boxes') && b4[0].querySelector('.hb-yr').textContent === '', '회비 봉투: 네모칸도 연도도 없다');
const hy = P.querySelector('#eb_hy'); hy.checked = true; hy.onchange(); b4 = await blank('h4', 'hoebi', 1);
ok(b4[0].querySelector('.hb-yr').textContent === y + '년' && !b4[0].querySelector('.boxes'), '「연도 넣기」를 고르면 글자로만');
P.querySelector('#eb_hy').checked = false; P.querySelector('#eb_hy').onchange();
let asked = 0; w.confirm = () => { asked++; return true; };
b4 = await blank('h1', 'hoebi', 30);
ok(b4.length === 30 && asked === 0 && b4[0].querySelector('.band').textContent.trim() === '권사회 회비', '권사회 회비 30장, 묻지 않고 바로');
b4 = await blank('h0', 'hoebi', 2);
ok(b4.length === 2 && b4[0].querySelector('.band').textContent.trim() === '회비', '모임 이름 없는 회비');
const hx = P.querySelector('#eb_hx'); hx.value = '찬양팀'; hx.oninput(); b4 = await blank('h0', 'hoebi', 1);
ok(b4[0].querySelector('.band').textContent.trim() === '찬양팀 회비', '다른 기관은 이름을 적어서');
for (const [k, title] of [['h2', '남전도회 회비'], ['h3', '여전도회 회비'], ['h5', '안수집사회 회비'], ['h6', '청년회 회비'], ['h7', '성가대 회비']]) {
  b4 = await blank(k, 'hoebi', 4); ok(b4.length === 4 && b4.every(x => x.querySelector('.band').textContent.trim() === title && !x.querySelector('.hb-name').textContent), title + ': 이름 없이 4장');
}
// 그 밖의 봉투는 흰 칸(개별)에서 이름을 비우고 장수만
for (const [env, title] of [['baptism', '세례교인 의무금'], ['common', '감사헌금'], ['special', '특별헌금'], ['season', '절기헌금'], ['ilcheon', '일천번기도 봉헌']]) {
  w.document.getElementById('ep_printframe')?.remove();
  w.fetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve(fs.readFileSync(ROOT + '/data/envelopes/' + env + '.html', 'utf8')) });
  choose(env); const i = P.querySelector('#ep_n'); i.value = 4; i.oninput(); P.querySelector('#ep_print').onclick(); await tick(200);
  b4 = [...new w.DOMParser().parseFromString(w.document.getElementById('ep_printframe').srcdoc, 'text/html').querySelectorAll('.sheet')];
  ok(b4.length === 4 && b4.every(x => x.querySelector('.band').textContent.trim() === title && [...x.querySelectorAll('.nb i, .who .boxes i')].every(c => !c.textContent)), title + ': 이름 없이 4장');
}
ok(asked === 0, '수량만 정하면 묻지 않고 나온다');
for (const k of ['tithe', 'build', 'mission', 'car']) { pick(k); ok(!P.querySelector('#eb_blank') && P.querySelector('#eb_list') && P.querySelector('#eb_flip'), k + ': 이름 명단으로 인쇄'); }
// ── 5) 권사회 회비: 명단이 펼쳐져 보이고, 빈 봉투도 뽑는다
saved[y + '|h1'] = [{ id: '2', n1: '가짜녀', n2: '', q: 1 }, { id: '3', n1: '가짜홀', n2: '', q: 1 }];
w.eval(fs.readFileSync(ROOT + '/js/finance-reports.js', 'utf8'));
open({ fin_env_bulk: JSON.stringify(saved) });
pick('h1');
ok(names('n1').length === 2 && !P.querySelector('#eb_make') && P.querySelector('#eb_blank') && P.querySelectorAll('#eb_flip').length === 1, '권사회: 명단 + 빈 봉투 단추');
await blank('h1', 'hoebi', 1);
w.document.getElementById('er_printframe')?.remove(); P.querySelector('#eb_print').onclick(); await tick(200);
b4 = [...new w.DOMParser().parseFromString(w.document.getElementById('er_printframe').srcdoc, 'text/html').querySelectorAll('.sheet')];
ok(b4.map(x => x.querySelector('.band').textContent.trim() + x.querySelector('.hb-name').textContent).join() === '권사회 회비가짜녀,권사회 회비가짜홀', '권사회: 이름 넣어 한 분에 한 장');
// ── 6) 「헌금봉투 인쇄」 한 화면: 흰 칸 개별 · 검은 칸 일괄(2027-01-01)
open({ fin_env_bulk: JSON.stringify(saved) });
const shown = id => P.querySelector(id).style.display !== 'none';
ok(P.querySelectorAll('[data-bcell]').length === 5 && shown('#ep_one') && !shown('#ep_bulk') && !P.querySelector('input[name=ep_k][value=hoebi]'), '처음은 개별, 검은 칸 다섯(회비는 한 곳)');
ok(/명단 2줄/.test(P.querySelector('[data-bn=tithe]').textContent), '검은 칸에 줄 수');
choose('b:hoebi');
ok(!shown('#ep_one') && shown('#ep_bulk') && !P.querySelector('#ep_bulk select[id=eb_k]') && P.querySelectorAll('[data-org]').length === 8 && P.querySelector('[data-org=h1]').getAttribute('aria-pressed') === 'true' && names('n1').length === 2, '회비: 기관 단추 여덟, 권사회 명단이 바로 보인다');
const q0 = P.querySelector('[data-f="n1"][data-i="0"]'); q0.value = '고친분'; q0.onchange();
pick('h3'); ok(names('n1').length === 0 && P.querySelector('#eb_make') && P.querySelector('#eb_blank'), '여전도회: 명단이 없으면 만들기 · 빈 봉투');
choose('common'); ok(shown('#ep_one') && !shown('#ep_bulk'), '개별로 돌아온다');
choose('b:hoebi'); ok(P.querySelector('[data-org=h3]').getAttribute('aria-pressed') === 'true', '보던 기관이 그대로');
pick('h1'); ok(names('n1')[0] === '고친분', '저장 안 한 고침도 남아 있다');
console.log(fail ? 'FAIL ' + fail : '모두 통과'); process.exit(fail ? 1 : 0);
