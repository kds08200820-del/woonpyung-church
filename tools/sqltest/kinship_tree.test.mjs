/* 가계도 그림 시험 — node tools/sqltest/kinship_tree.test.mjs [저장소]  (jsdom, 지어낸 가족) */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';
import { family, make } from './kinship_family.mjs';
import { randomFamily } from './kinship_random.mjs';
const REPO = process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const KIN = require(path.join(REPO, 'js/kinship.js')), TREE = require(path.join(REPO, 'js/kinship-tree.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };

function check(L) {
  const e = { card: 0, over: 0, through: 0, touch: 0, cross: 0, split: 0 }, n = L.nodes;
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) if (n[i].x < n[j].x + n[j].w && n[j].x < n[i].x + n[i].w && n[i].y < n[j].y + n[j].h && n[j].y < n[i].y + n[i].h) e.card++;
  const S = L.lines.map((l) => ({ fam: l.fam, v: l.x1 === l.x2, a: Math.min(l.x1, l.x2), b: Math.max(l.x1, l.x2), c: Math.min(l.y1, l.y2), d: Math.max(l.y1, l.y2) }));
  S.forEach((s, i) => {
    n.forEach((c) => { if (s.b > c.x + 1 && s.a < c.x + c.w - 1 && s.d > c.y + 1 && s.c < c.y + c.h - 1) e.through++; });
    for (let j = i + 1; j < S.length; j++) {
      const t = S[j]; if (s.fam === t.fam) continue;
      if (s.v && t.v && Math.abs(s.a - t.a) < 2 && Math.min(s.d, t.d) > Math.max(s.c, t.c)) e.over++;
      if (!s.v && !t.v && Math.abs(s.c - t.c) < 2 && Math.min(s.b, t.b) >= Math.max(s.a, t.a)) e.over++;
      if (s.v !== t.v) { const [V, H] = s.v ? [s, t] : [t, s]; if (V.a >= H.a && V.a <= H.b && H.c >= V.c && H.c <= V.d) { if (V.a === H.a || V.a === H.b || H.c === V.c || H.c === V.d) e.touch++; else e.cross++; } }
    }
  });
  L.couples.forEach((c) => { if (!c.adjacent) e.split++; });
  return e;
}
const K = KIN.create(family), L = TREE.layout(K), at = (id) => L.nodes.find((n) => n.id === id);
console.log('1. 자리');
const e0 = check(L);
ok(L.nodes.length === family.persons.length && !e0.card, `${L.nodes.length}명 카드가 겹치지 않음`);
ok(!e0.over && !e0.through && !e0.touch, '다른 집의 선이 포개지거나 카드를 지나지 않음');
ok(!e0.split && L.couples.every((c) => L.nodes[c.a].y === L.nodes[c.b].y), `부부 ${L.couples.length}쌍이 같은 줄에 나란히`);
ok(family.relations.filter((r) => r.type === 'PARENT_CHILD').every((r) => at(r.parentId).y < at(r.childId).y) && L.generations === 5, '부모는 늘 자녀보다 위, 다섯 세대');
console.log('       선이 엇갈리는 곳 ' + e0.cross + '곳(양가 부모가 모두 있으면 생김)');
const t = { card: 0, over: 0, through: 0, touch: 0, cross: 0, split: 0 }; let people = 0;
for (let i = 1; i <= 120; i++) { const f = randomFamily(i, { depth: 3 + (i % 2) }); people += f.persons.length; const e = check(TREE.layout(KIN.create(f))); for (const k in e) t[k] += e[k]; }
ok(!t.card && !t.over && !t.through && !t.touch, `무작위 가족 120집 ${people}명도 겹침 없음 (엇갈림 한 집에 ${(t.cross / 120).toFixed(1)}곳)`);
const many = KIN.create(make([['a', 'M', 1940], ['b', 'F', 1941], ['c', 'F', 1945], ['d', 'F', 1950], ['x', 'M', 1970], ['y', 'M', 1980], ['z', 'M', 1990]], [['S', 'a', 'b', 'widowed', 1965], ['S', 'a', 'c', 'widowed', 1975], ['S', 'a', 'd', 'married', 1985], ['P', 'a', 'x'], ['P', 'b', 'x'], ['P', 'a', 'y'], ['P', 'c', 'y'], ['P', 'a', 'z'], ['P', 'd', 'z']]));
const e3 = check(TREE.layout(many)); ok(!e3.card && !e3.over && !e3.through && !e3.touch, '세 번 혼인한 분도 선이 포개지지 않음');
const cousin = KIN.create(make([['g', 'M', 1900], ['a', 'M', 1925], ['b', 'M', 1927], ['c', 'F', 1950], ['d', 'M', 1975], ['w', 'F', 1951]], [['P', 'g', 'a'], ['P', 'g', 'b'], ['P', 'a', 'c'], ['P', 'c', 'd'], ['S', 'b', 'w'], ['S', 'd', 'w', 'widowed']]));
const e4 = check(TREE.layout(cousin)); ok(!e4.card, '세대가 어긋난 혼인도 멈추지 않고 그림');
ok(TREE.layout(KIN.create({ persons: [], relations: [] })).nodes.length === 0 && TREE.layout(KIN.create(make([['a', 'M', 1980]], []))).nodes.length === 1, '아무도 없을 때 · 한 분일 때');

console.log('2. 보이는 것과 보이지 않는 것');
const all = TREE.svg(K, 'c1', {});
ok(family.persons.every((p) => all.includes('>' + p.name + '<')) && all.includes('>큰아버지<'), '모든 이름과 호칭이 있음');
const words = new Set([...all.matchAll(/>([^<]+)</g)].map((m) => m[1])), kin = K.relateAll('c1');
ok([...words].every((w) => w === '나' || family.persons.some((p) => p.name === w) || [...kin.values()].some((k) => k.refLabel === w)), '글자는 이름과 호칭뿐');
const secret = make([['비밀열쇠1', 'M', 1957], ['비밀열쇠2', 'F', 1983, { birthDate: '1983-04-19', note: '적어둔말' }]], [['P', '비밀열쇠1', '비밀열쇠2']]); secret.persons[0].name = '홍'; secret.persons[1].name = '홍이';
const dom = new JSDOM('<!doctype html><body><div id="t"></div></body>', { pretendToBeVisual: true }), doc = dom.window.document, box = doc.getElementById('t');
let v = TREE.mount(box, secret, { me: '비밀열쇠2' });
ok(!/비밀열쇠|1957|1983|04-19|적어둔말|gender|"M"|"F"/.test(box.innerHTML + v.toSVG() + TREE.svg(KIN.create(secret), '비밀열쇠2', { showChon: true })), '생년 · 생일 · 성별 · 구별 번호 · 메모가 화면과 저장 그림 어디에도 없음'); v.destroy();
ok(!/[0-9]촌|혈족|인척/.test(all) && /1촌 · 혈족/.test(TREE.svg(K, 'c1', { showChon: true })), '촌수 · 구분은 처음에 안 보이고 showChon 일 때만');
const evil = make([['a', 'M', 1950], ['b', 'M', 1980]], [['P', 'a', 'b']]); evil.persons[0].name = '<img src=x onerror=alert(1)>'; evil.persons[1].name = '"><script>1</script>';
v = TREE.mount(box, evil, { me: 'b' });
ok(!box.querySelector('img,script,foreignObject') && !/<img|<script/.test(v.toSVG()), '이름에 든 태그는 글자로만'); v.destroy();
const long = make([['a', 'M', 1950]], []); long.persons[0].name = '남궁아무개라는아주아주긴이름을가진사람'; ok(/…</.test(TREE.svg(KIN.create(long), 'a', {})), '긴 이름은 카드 안에서 줄임');

console.log('3. 누르기 · 필터');
let picked = []; v = TREE.mount(box, family, { me: 'c1', onSelect: (id) => picked.push(id) });
const idx = (id) => L.nodes.findIndex((n) => n.id === id), card = (id) => box.querySelectorAll('.wpk-node')[idx(id)], text = (id) => [...card(id).querySelectorAll('text')].map((x) => x.textContent).join('/');
const ev = (type, o = {}) => Object.assign(new dom.window.MouseEvent(type, { bubbles: true, button: 0, clientX: 5, clientY: 5, ...o }), { pointerId: 1 });
ok(text('f2') === '한이남/아버지' && text('c1') === '한민수/나', '처음: ' + text('f2'));
const place = card('f2').querySelector('rect').getAttribute('x');
card('c1w').querySelector('rect').dispatchEvent(ev('pointerdown')); dom.window.dispatchEvent(ev('pointerup'));
ok(text('f2') === '한이남/시아버지' && text('c1') === '한민수/남편' && picked[0] === 'c1w', '아내를 누르면 모두 다시 셈: ' + text('f2') + ', ' + text('c1'));
ok(card('f2').querySelector('rect').getAttribute('x') === place, '기준을 바꿔도 카드 자리는 그대로');
ok([...box.querySelectorAll('[data-f]')].map((b) => b.textContent).join() === '전체,친가,외가,시가,인척,사돈', '아내가 기준이면 처가 대신 시가 단추');
card('c1').querySelector('rect').dispatchEvent(ev('pointerdown')); dom.window.dispatchEvent(ev('pointermove', { clientX: 60 })); dom.window.dispatchEvent(ev('pointerup', { clientX: 60 }));
ok(v.getMe() === 'c1w', '끌어 옮길 때는 기준이 바뀌지 않음');
card('c1').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); ok(v.getMe() === 'c1', '자판으로도 고를 수 있음');
box.querySelector('[data-f="maternal"]').click();
ok(!card('u1').getAttribute('opacity') && !card('f2w').getAttribute('opacity') && card('f1').getAttribute('opacity') && !card('c1').getAttribute('opacity'), '외가만 또렷하게');
v.destroy(); ok(box.innerHTML === '', '치우면 남지 않음');
v = TREE.mount(box, make([['a', 'M'], ['b', 'M']], [['P', 'a', 'b'], ['P', 'b', 'a']]), {}); ok(!v.ok && box.querySelector('[role=alert]') && !box.querySelector('svg'), '연결이 잘못된 자료는 그리지 않고 알림'); v.destroy();
const src = ['js/kinship.js', 'js/kinship-terms.js', 'js/kinship-tree.js'].map((f) => fs.readFileSync(path.join(REPO, f), 'utf8')).join('');
ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/.test(src), '저장하거나 보내는 코드가 없음');

console.log(`\nkinship_tree: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
