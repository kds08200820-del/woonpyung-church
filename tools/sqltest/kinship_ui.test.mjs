/* 가계도 화면 시험(jsdom + 가짜 교적 PGlite): 사무실 js/kinship-admin.js · 교적관리 탭 · 대시보드 js/dashboard.js(SQL 있을 때와 없을 때) */
import { JSDOM } from 'jsdom';
import fs from 'fs';
import path from 'path';
import { openDb, village } from './kinship_dbkit.mjs';
const root = path.resolve(process.argv[2] || '.'), js = (f) => fs.readFileSync(`${root}/js/${f}`, 'utf8');
let pass = 0, fail = 0; const ok = (m, c, x) => { if (c) pass++; else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); } };
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 6000) { for (const t = Date.now(); Date.now() - t < ms; await nap(15)) { let v; try { v = f(); } catch { } if (v) return v; } return null; }
const kit = await openDb(root), sql = kit.rd('supabase/20261226_2200_kinship.sql'), H = await village(kit);

function win(body, uid, extra = {}) {
  const dom = new JSDOM('<!doctype html><body>' + body + '</body>', { url: 'http://localhost/x.html', runScripts: 'dangerously', pretendToBeVisual: true }), w = dom.window;
  w.console.log = () => { }; w.__calls = []; w.__errors = []; w.addEventListener('error', (e) => w.__errors.push(e.message)); w.SUPABASE_URL = 'http://db'; w.SUPABASE_ANON_KEY = 'k'; w.FINANCE_API_URL = 'x';
  w.fetch = async (u, o = {}) => {
    const m = String(u).match(/rpc\/(\w+)/), fn = m && m[1]; if (fn) w.__calls.push([fn, JSON.parse(o.body || '{}')]);
    if (w.__slow) await nap(w.__slow);
    const r = fn && (/^(my_kin_tree|my_family|kin_)/.test(fn)) ? w.__down ? { status: 500, body: { message: 'x' } } : await kit.rpc(uid, fn, JSON.parse(o.body || '{}')) : { status: 404, body: { code: 'PGRST205', message: 'none' } };
    return { ok: r.status < 300, status: r.status, text: async () => JSON.stringify(r.body ?? null), json: async () => r.body };
  };
  w.WPF = { token: () => 't', call: async (a, b) => { if (a === 'listGyojeok') return kit.list(); if (a === 'updateGyojeok') { const F = { '세대주': 'head', '관계': 'relation', '배우자': 'spouse', '배우자매칭키': 'spouse_key', '부모세대': 'origin_head' }; for (const k in b.fields) await kit.db.query(`update public.gyojeok set ${F[k]} = $1 where id = $2`, [b.fields[k], b.id]); return { ok: true }; } if (a === 'myFamily') { const r = await kit.rpc(uid, 'my_family', {}); return { members: r.body }; } if (a === 'me') return extra.me; throw new Error('404 ' + a); } };
  return w;
}
const type = (w, el, v) => { el.focus(); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const key = (w, el, k) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

/* ── SQL 을 실행하기 전 ── */
const uMe = await kit.login(H.me), me = { status: '정회원', memberName: '노분가', memberKey: '노분가|19780101', spouseKey: '' };
async function dash(uid, opt = {}) {
  const w = win('<div id="dashRoot"></div>', uid, { me: opt.me || me }); w.__down = opt.down;
  const add = w.document.body.appendChild.bind(w.document.body); w.document.body.appendChild = (s) => { const r = s.tagName === 'SCRIPT' && s.getAttribute('src').match(/^js\/(kinship[\w-]*\.js)\?v=/); if (r) { (w.__got ||= []).push(r[1]); if (opt.noFile) setTimeout(() => s.onerror(), 0); else { w.eval(js(r[1])); setTimeout(() => s.onload(), 0); } return s; } return s.tagName === 'SCRIPT' ? s : add(s); };
  const ids = js('dashboard.js').match(/getElementById\('(dash\w*)'\)/); w.document.body.firstChild.id = ids[1];
  w.eval(js('dashboard.js')); const el = await until(() => w.document.getElementById('familyTree')); await until(() => el.textContent || opt.empty, 4000); await nap(150); return { w, el };
}
let d = await dash(uMe); ok('대시보드: SQL 이 없으면 옛 화면', /교적에 등록된 우리 가족 관계/.test(d.el.textContent) && /노아범/.test(d.el.textContent) && !d.w.__got, d.el.textContent);
let w = win('<div id="p"></div>', kit.id(1)); w.eval(js('kinship-admin.js')); w.WPKinAdmin.mount(w.document.getElementById('p'));
ok('사무실: SQL 이 없으면 한 줄', !!await until(() => /아직 준비되지/.test(w.document.getElementById('p').textContent)));

/* ── 실행한 뒤, 아직 이은 것이 없을 때 ── */
await kit.db.exec(sql);
d = await dash(uMe); ok('대시보드: 이어진 분이 없으면 짧은 한 줄', d.el.querySelectorAll('p').length === 1 && /아직 이어진 가족이 없습니다/.test(d.el.textContent) && !d.w.__got, d.el.textContent);
d = await dash(uMe, { down: true }); ok('대시보드: 잠깐 오류면 생일이 있는 옛 화면으로 돌아가지 않음', /불러오지 못했습니다/.test(d.el.textContent) && !/1978/.test(d.el.innerHTML));

/* ── 교적관리 탭 ── */
w = win('<div id="gjRoot"></div>', kit.id(1)); for (const f of ['kinship-terms.js', 'kinship.js', 'kinship-tree.js', 'kinship-admin.js', 'gyojeok.js']) w.eval(js(f));
const D = w.document, $ = (s, e = D) => e.querySelector(s), $$ = (s, e = D) => [...e.querySelectorAll(s)];
await until(() => $('[data-t="kin"]')); ok('탭: 가족관계 옆에 가계도', $$('.fin-tabs button').map((b) => b.textContent).join().includes('가족관계,가계도'));
$('[data-t="family"]').click(); ok('가족관계 화면은 그대로 열림', !!await until(() => $('#fam_msg') || /노아범/.test($('#gjPanel').textContent)));
$('[data-t="kin"]').click(); await until(() => $('.ka-find input'));
const pick = async (n) => { const i = $('.ka-find input'); type(w, i, n); key(w, i, 'Enter'); return until(() => $('.ka-one h3') && $('.ka-one h3').textContent.startsWith(n)); };
{ const i = $('.ka-find input'); type(w, i, '노'); ok('찾기: 목록과 화살표', $$('.ka-pop li').length >= 6 && $('[aria-selected=true]').textContent.startsWith($$('.ka-pop li')[0].textContent)); key(w, i, 'ArrowDown'); ok('찾기: 아래 화살표', $$('.ka-pop li')[1].getAttribute('aria-selected') === 'true'); key(w, i, 'Escape'); ok('찾기: Esc 로 목록 닫힘', $('.ka-pop').hidden); }
ok('찾아서 열기: 아직 없음', !!await pick('노분가') && $$('.ka-col').length === 3 && $$('.ka-p').length === 0 && !$('.wpk'));

/* 채우기 */
const cnt = async () => Number((await kit.db.query('select (select count(*) from public.kin_parents) + (select count(*) from public.kin_couples) c')).rows[0].c);
$('.ka-fill').focus(); $('.ka-fill').click(); await until(() => $('.ka-go')); const n = $$('.ka-dlg .ka-item:not([data-i])').length;
ok('미리 보기: 채울 것과 확인할 것, 아직 바뀐 것 없음', n > 10 && $('.ka-go').textContent === n + '건 채우기' && $$('.ka-item[data-i]').length >= 2 && await cnt() === 0, [n, $('.ka-body').textContent.slice(0, 200)]);
ok('창: dialog 이고 배경 스크롤이 잠김', $('.ka-dlg').getAttribute('role') === 'dialog' && $('.ka-dlg').getAttribute('aria-modal') === 'true' && D.body.style.overflow === 'hidden');
{ const ov = $('.ka-ov'), ev = (t, x) => t.dispatchEvent(new w.MouseEvent(x, { bubbles: true })); ev($('.ka-dlg'), 'mousedown'); ev(ov, 'click'); ok('창: 안에서 눌러 밖에서 떼면 닫히지 않음', !!$('.ka-ov')); }
w.__slow = 40; const go = $('.ka-go'); go.click(); go.click(); ok('채우는 동안 단추가 막힘', go.disabled && go.textContent === '채우는 중…'); key(w, D.body, 'Escape'); ok('보내는 동안은 닫히지 않음', !!$('.ka-ov'));
await until(() => $('.ka-go') && $('.ka-go').textContent === '채울 것 없음'); w.__slow = 0;
ok('채우기는 한 번만 보냄', w.__calls.filter((c) => c[0] === 'kin_fill').length === 1 && await cnt() === n && /채웠습니다/.test($('#kaToast').textContent) && $$('.ka-toast').length === 1);
{ const rows = $$('.ka-item[data-i]'), one = rows.find((r) => /노아범 → 노큰딸/.test(r.textContent)), k0 = rows.length; ok('확인할 것: 까닭과 함께', one && /배우자 쪽/.test(one.textContent)); $('.ka-join', one).click(); await until(() => $$('.ka-item[data-i]').length < k0); const two = $$('.ka-item[data-i]').find((r) => /신옥순 → 노큰딸/.test(r.textContent)), k1 = $$('.ka-item[data-i]').length; $('.ka-join', two).click(); await until(() => $$('.ka-item[data-i]').length < k1);
  const u = $$('.ka-item[data-i]').find((r) => /노아우/.test(r.textContent)), k2 = $$('.ka-item[data-i]').length; $('.ka-skip', u).click(); ok('넘기기', !!await until(() => $$('.ka-item[data-i]').length < k2)); }
key(w, D.body, 'Escape'); ok('Esc 로 닫히고 초점이 돌아오고 스크롤이 풀림', !$('.ka-ov') && D.activeElement === $('.ka-fill') && D.body.style.overflow === '');
await until(() => $('.wpk')); const cards = () => $$('.wpk-node').map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent).join('/'));
ok('그 자리에서 그림', cards().includes('노분가/나') && cards().includes('노아범/아버지') && cards().includes('노큰딸/누나'), cards());
/* 아내의 친정은 교적에 단서가 없어 손으로 잇는다 */
await pick('채새댁'); $('.ka-add[data-role="parent"]').click(); { const i = $('.ka-nm'); type(w, i, '채장인'); key(w, i, 'Enter'); $('.ka-ok').click(); await until(() => !$('.ka-ov') && /채장인/.test($$('.ka-col')[0].textContent)); }
await pick('노분가'); await until(() => cards().includes('채장인/장인어른')); ok('손으로 이은 처가가 바로 나옴', cards().includes('채장인/장인어른'), cards());
await kit.office('select public.kin_link($1,$2,$3,$4)', ['g' + H.wi, 'parent', 'g' + H.ml, 'birth']);

/* 교인 아닌 분을 자녀 · 부모로 더하기, 고치기, 끊기 */
$('.ka-add[data-role="child"]').click(); await until(() => $('.ka-nm')); ok('자녀 더하기: 배우자의 자녀로도', /채새댁의 자녀로도/.test($('.ka-both').parentNode.textContent) && $('.ka-both').checked);
ok('숨긴 칸은 보이지 않음', $('.ka-outl').hidden && $('.ka-sexl').hidden && $('#ka-css').textContent.includes('.ka-dlg [hidden]{display:none!important}'));
$('.ka-ok').click(); ok('빈칸이면 알림', /이름을/.test($('.ka-err').textContent) && !!$('.ka-ov')); type(w, $('.ka-nm'), '노바깥'); $('.ka-ok').click(); ok('목록에 없으면 고르게 함', /목록에서/.test($('.ka-dlg .ka-err').textContent));
$('.ka-dlg').parentNode.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true })); $('.ka-ov').click(); ok('적던 중에 닫으려 하면 물음', $$('.ka-ov').length === 2 && /버릴까요/.test($$('.ka-ov')[1].textContent)); key(w, D.body, 'Escape'); ok('Esc 는 맨 위 창만 닫음', $$('.ka-ov').length === 1);
$('.ka-out').click(); $('.ka-sex').value = 'M'; $('.ka-ok').click(); await until(() => !$('.ka-ov')); ok('교인 아닌 자녀가 이어짐', !!await until(() => cards().includes('노바깥/아들')) && /교인 아님/.test($$('.ka-col')[2].textContent), cards());
{ const c = (await kit.db.query("select count(*) c from public.kin_parents p join public.kin_people k on k.id = p.child_id where k.name = '노바깥'")).rows[0].c; ok('부부 모두의 자녀', Number(c) === 2); }
$$('.ka-col')[2].querySelectorAll('.ka-cut')[2].click(); ok('끊기 전에 물음', /끊을까요/.test($('.ka-ov').textContent) && D.activeElement === $('.ka-no')); $('.ka-yes').click(); ok('끊으면 목록에서 빠짐', !!await until(() => $$('.ka-col')[2].querySelectorAll('.ka-p').length === 2));
$$('.ka-col')[1].querySelector('.ka-edit').click(); ok('고치기: 이름은 그대로', $('.ka-nm').readOnly); type(w, $('.ka-year'), '20x4'); $('.ka-ok').click(); ok('연도 확인', /연도/.test($('.ka-dlg .ka-err').textContent)); $('.ka-year').value = '2004'; $('.ka-ok').click(); ok('혼인 연도', !!await until(() => /혼인 2004/.test($$('.ka-col')[1].textContent)));
$('.ka-add[data-role="parent"]').click(); { const i = $('.ka-nm'); type(w, i, '노하준'); key(w, i, 'Enter'); $('.ka-ok').click(); await until(() => $('.ka-dlg .ka-err').textContent); ok('자기 조상이 되는 것은 서버의 말로 알림, 창은 그대로', /조상/.test($('.ka-dlg .ka-err').textContent) && !$('.ka-ok').disabled && $('.ka-ok').textContent === '잇기'); key(w, D.body, 'Escape'); $$('.ka-yes').pop().click(); }
/* 자녀 여러 명을 체크해 한 번에 */
{ const kid = () => $('.ka-add[data-role="child"]').click(), nm = () => $('.ka-dlg .ka-nm'), opt = (n) => $$('.ka-dlg .ka-list li').find((l) => l.textContent.startsWith(n)), gots = () => $$('.ka-got li').map((l) => l.querySelector('span').firstChild.textContent).join();
  const outs = async (names) => Number((await kit.db.query('select count(*) c from public.kin_people where name = any($1)', [names])).rows[0].c), kids = () => $$('.ka-col')[2].textContent;
  const out = (n, how) => { type(w, nm(), n); $('.ka-out').click(); if (how === 'more') $('.ka-more').click(); if (how === 'enter') key(w, nm(), 'Enter'); };
  kid(); type(w, nm(), '노'); opt('노막내').click(); opt('노아우').click();
  ok('체크: 목록이 열린 채 여러 명', !$('.ka-dlg .ka-list').hidden && opt('노막내').getAttribute('aria-checked') === 'true' && gots() === '노막내,노아우' && nm().value === '노' && $('.ka-ok').textContent === '2명 잇기');
  nm().blur(); ok('체크: 단추를 누르러 가도 목록이 닫혀 밀리지 않음', !$('.ka-dlg .ka-list').hidden);
  opt('노막내').click(); ok('체크: 다시 누르면 풀림', opt('노막내').getAttribute('aria-checked') === 'false' && gots() === '노아우'); $('.ka-got button').click(); ok('체크: 아래에서 빼도 풀림', gots() === '' && opt('노아우').getAttribute('aria-checked') === 'false' && $('.ka-got').hidden);
  ok('체크: 이미 자녀인 분은 잠김', opt('노하준').getAttribute('aria-disabled') === 'true' && /이어짐/.test(opt('노하준').textContent)); opt('노하준').click(); ok('체크: 잠긴 분은 담기지 않음', gots() === '');
  $('.ka-ok').click(); ok('체크: 아무도 없으면 알림', /목록에서/.test($('.ka-dlg .ka-err').textContent));
  out('하나들', 'more'); out('두리들', 'enter'); out('세찌들');
  ok('교인 아닌 분도 여러 명', gots() === '하나들,두리들' && $('.ka-ok').textContent === '2명 잇기' && await outs(['하나들']) === 0);
  w.__slow = 15; const k0 = w.__calls.length; $('.ka-ok').click(); $('.ka-ok').click(); await until(() => !$('.ka-ov')); w.__slow = 0; await until(() => /세찌들/.test(kids()));
  ok('한 번에 세 분, 부부 모두의 자녀로', /하나들/.test(kids()) && /두리들/.test(kids()) && /3명을 이었습니다/.test($('#kaToast').textContent) && w.__calls.slice(k0).filter((c) => c[0] === 'kin_link').length === 6 && await outs(['하나들', '두리들', '세찌들']) === 3);
  kid(); out('네찌들', 'more'); type(w, nm(), '노아범'); opt('노아범').click(); out('오찌들'); $('.ka-ok').click(); await until(() => $('.ka-dlg .ka-err').textContent);
  ok('막히면 누구인지 알리고 남은 분은 그대로', /^노아범: .*조상/.test($('.ka-dlg .ka-err').textContent) && gots() === '노아범,오찌들' && $('.ka-ok').textContent === '2명 잇기' && !$('.ka-ok').disabled, [$('.ka-dlg .ka-err').textContent, gots()]);
  $('.ka-got button').click(); $('.ka-ok').click(); await until(() => !$('.ka-ov')); await until(() => /오찌들/.test(kids())); ok('빼고 이으면 나머지가 이어지고 두 번 만들지 않음', /네찌들/.test(kids()) && /오찌들/.test(kids()) && !/노아범/.test(kids()) && await outs(['네찌들', '오찌들']) === 2);
  kid(); type(w, nm(), '노막내'); opt('노막내').click(); key(w, nm(), 'Escape'); ok('체크한 채 닫으면 물음', /버릴까요/.test($$('.ka-ov').pop().textContent)); $$('.ka-yes').pop().click(); }
ok('모두 닫힘', !$('.ka-ov') && D.body.style.overflow === '');
$('.ka-info').click(); $('.ka-hide').click(); $('.ka-ord').value = '2'; $('.ka-ok').click(); ok('정보: 이름 가림과 순서', !!await until(() => /형제 순서 2 · 이름 가림/.test($('.ka-one h3').textContent)));
$('.ka-info').click(); $('.ka-hide').click(); $('.ka-ord').value = ''; $('.ka-ok').click(); await until(() => !/가림/.test($('.ka-one h3').textContent));
/* 「가족관계」에서 이름을 누르면 가정과 가계도 */
{ const nid = await kit.gj('노하늘', '2015-02-01', '여', { head: '노하늘', relation: '' });
  $('[data-t="family"]').click(); await until(() => $$('.fam-chip').length > 5); const chip = (n) => $$('.fam-chip').find((x) => x.querySelector('b').textContent === n), right = () => $('#fam_right').textContent;
  chip('노하준').click(); await until(() => $('#fam_kin .wpk')); ok('가족관계: 자녀를 누르면 그 집과 그분의 가계도', /노분가님 가정/.test(right()) && /채새댁/.test(right()) && cards().includes('노하준/나') && cards().includes('노분가/아버지'), cards());
  chip('노분가').click(); await until(() => cards().includes('노분가/나')); ok('가족관계: 다른 이름을 누르면 가계도가 바뀜', $$('#fam_kin .wpk').length === 1 && cards().includes('노하준/아들'));
  ok('가족관계: 열린 가정에 없는 분만 더하기', !!$('.fam-add', chip('노하늘')) && !$('.fam-add', chip('노하준')));
  $('.fam-add', chip('노하늘')).click(); await until(() => $('#pr_rel')); $('#pr_rel').value = '차녀'; $('#pr_ok').click(); await until(() => /노하늘/.test(right())); ok('가족관계: 더해도 가계도 그림은 그대로 있음', $$('#fam_kin .wpk').length === 1 && /\(1\)/.test($('#fam_save').textContent));
  $('#fam_save').click(); await until(() => /저장되었습니다/.test($('#fam_msg') && $('#fam_msg').textContent)); await until(() => cards().includes('노하늘/딸'));
  ok('가족관계: 저장하면 가계도에도 이어짐(부부 모두)', /가계도에도 2건/.test($('#fam_msg').textContent) && cards().includes('노하늘/딸') && Number((await kit.db.query('select count(*) c from public.kin_parents p join public.kin_people k on k.id = p.child_id where k.gyojeok_id = $1 and p.cut_at is null', [nid])).rows[0].c) === 2, [$('#fam_msg').textContent, cards()]);
  $('#fam_kin .ka-go2').click(); await until(() => $('.ka-one h3')); ok('가족관계: 가계도 고치기는 그분으로 열림', $('.fin-tabs .active').textContent === '가계도' && $('.ka-one h3').textContent.startsWith('노분가') && $('.ka-find input').value === '노분가'); await until(() => $('.ka-one .wpk'));
}
type(w, $('.ka-find input'), '<img src=x>'); ok('적은 글이 태그가 되지 않음', !$('.ka img')); ok('이모지가 없음', !/\p{Extended_Pictographic}/u.test($('.ka').textContent + js('kinship-admin.js'))); ok('사무실 화면 오류 없음', !w.__errors.length, w.__errors);

/* ── 대시보드: 새 가계도 ── */
d = await dash(uMe); const texts = [...d.el.querySelectorAll('.wpk-node')].map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent).join('/'));
ok('대시보드: 새 가계도, 가리키는 말', texts.includes('노분가/나') && texts.includes('노막내/여동생') && texts.includes('채처남/처남') && texts.includes('윤장모/장모님'), texts);
ok('대시보드: 생년월일 · 직분 · 매칭키가 없음', !/19\d\d|20\d\d|\||세대주/.test(d.el.textContent)); ok('대시보드: 저장 단추 하나', [...d.el.querySelectorAll('[data-a]')].map((b) => b.textContent).join().endsWith('나에게로,그림 저장'));
ok('대시보드: 그림 파일은 필요할 때만', d.w.__got.join() === 'kinship-terms.js,kinship.js,kinship-tree.js');
d.el.querySelectorAll('.wpk-node')[texts.indexOf('채새댁/아내')].dispatchEvent(new d.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); ok('누르면 그분이 보는 관계', [...d.el.querySelectorAll('.wpk-node')].some((g) => /노아범시아버지/.test(g.textContent)));
d.el.querySelector('[data-a=me]').click(); ok('나에게로', [...d.el.querySelectorAll('.wpk-node')].some((g) => g.textContent === '노분가나'));
d = await dash(uMe, { noFile: true }); ok('그림 파일을 못 받으면 한 줄', /불러오지 못했습니다/.test(d.el.textContent));
d = await dash(await kit.login(H.me, '준회원'), { empty: true }); ok('준회원이면 빈칸', d.el.innerHTML === '');
/* 주일학교 안내(ssGuardianHint)는 my_family 의 같은 세대 자녀를 그대로 받는다 */
{ const r = (await kit.rpc(uMe, 'my_family', {})).body; ok('주일학교 안내가 쓰는 같은 세대 자녀가 그대로 옴', r.filter((m) => /장남|장녀/.test(m.relation)).map((m) => m.name).join() === '노하준,노하린' && r.every((m) => (m.head || m.name) === '노분가')); }
{ const v = (f, n) => fs.readFileSync(`${root}/${f}`, 'utf8').match(new RegExp(`js/${n}\\.js\\?v=(\\w+)`))?.[1], dj = js('dashboard.js').match(/kinship[\s\S]{0,400}?\?v=(\w+)/)?.[1]; ok('판 번호가 서로 같음', ['kinship-terms', 'kinship', 'kinship-tree', 'kinship-admin'].every((n) => v('gyojeok.html', n) === dj), dj); }
console.log(`\nkinship_ui: ${pass} 통과, ${fail} 실패`); process.exit(fail ? 1 : 0);
