/* 가계도 호칭 · 촌수 시험 — node tools/sqltest/kinship.test.mjs [저장소]
   가장 중요한 것: 내가 상대를 부르는 말과, 상대가 나를 부르는 말이 어느 쪽에서 셈해도 맞는가(모든 짝). 자료는 모두 지어낸 가족이다. */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { family, make } from './kinship_family.mjs';
import { randomFamily } from './kinship_random.mjs';
const REPO = process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const KIN = require(path.join(REPO, 'js/kinship.js')), TERMS = require(path.join(REPO, 'js/kinship-terms.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const K = KIN.create(family);
/* say: 짝 하나를 양쪽에서 — 기대 [내가 부르는 말, 상대가 나를 부르는 말, 촌수, 구분] */
const say = (k, a, b, want, m) => { const r = k.relate(a, b), q = k.relate(b, a), got = [r.label, q.label, r.chon, r.relationClass]; ok(want.every((w, i) => w === got[i]) && r.reverseLabel === q.label, `${m}: ${got.join(' / ')}${want.every((w, i) => w === got[i]) ? '' : ' ← 기대 ' + want.join(' / ')}`); };

console.log('1. 친가 · 외가');
say(K, 'c1', 'f2', ['아버지', '아들', 1, 'blood'], '아버지');
say(K, 'c1', 'c3', ['동생', '형', 2, 'blood'], '남동생');
say(K, 'c2', 'c1', ['오빠', '동생', 2, 'blood'], '여동생이 본 오빠');
say(K, 'c1', 'f1', ['큰아버지', '조카', 3, 'blood'], '아버지의 형');
say(K, 'c1', 'f4', ['작은아버지', '조카', 3, 'blood'], '아버지의 남동생(혼인)');
say(K, 'c1', 'f5', ['삼촌', '조카', 3, 'blood'], '아버지의 남동생(미혼)');
say(K, 'c1', 'f3h', ['고모부', '조카', 3, 'inlaw'], '고모부');
say(K, 'c1', 'u1', ['외삼촌', '조카', 3, 'blood'], '외삼촌');
say(K, 'c1', 'u2h', ['이모부', '조카', 3, 'inlaw'], '이모부');
say(K, 'c1', 'm1', ['외할아버지', '외손자', 2, 'blood'], '외할아버지');
say(K, 'c1', 'x1', ['형', '동생', 4, 'blood'], '사촌 형');
say(K, 'c1', 'd1', ['당숙', '조카', 5, 'blood'], '당숙');
say(K, 'c1', 's1', ['동생', '형', 6, 'blood'], '육촌 동생');
ok(K.relate('c1', 's1').refLabel === '육촌 동생' && K.relate('c1', 'x3').refLabel === '고종사촌 동생' && K.relate('c1', 'z1').refLabel === '이종사촌 동생' && K.relate('c1', 'y1').refLabel === '외사촌 형', '가리키는 말로 사촌의 갈래를 가린다');

console.log('2. 시가 · 처가 (부르는 분의 성별에 따라 갈리는 말)');
say(K, 'c1w', 'f2', ['아버님', '며느리', 1, 'inlaw'], '시아버지');
say(K, 'c1w', 'c4', ['도련님', '형수님', 2, 'inlaw'], '미혼 시동생');
say(K, 'c1w', 'c3', ['서방님', '형수님', 2, 'inlaw'], '혼인한 시동생');
say(K, 'c1w', 'c3w', ['동서', '형님', 2, 'inlaw'], '시동생의 아내');
say(K, 'c1w', 'c2', ['아가씨', '새언니', 2, 'inlaw'], '남편의 여동생');
say(K, 'c1w', 'f1', ['큰아버님', '조카며느리', 3, 'inlaw'], '시큰아버지');
say(K, 'c1', 'k1', ['장인어른', '사위', 1, 'inlaw'], '장인');
say(K, 'c1', 'kc', ['처남', '매형', 2, 'inlaw'], '아내의 남동생');
say(K, 'c1', 'kb', ['처형', '제부', 2, 'inlaw'], '아내의 언니');
say(K, 'c1', 'kd', ['처제', '형부', 2, 'inlaw'], '아내의 여동생');
say(K, 'c1', 'kbh', ['동서', '동서', 2, 'inlaw'], '나이가 뒤바뀐 동서(아내 언니의 남편이 나보다 어림)');
const old = KIN.create(make([['w1', 'F', 1980], ['w2', 'F', 1984], ['h1', 'M', 1975], ['h2', 'M', 1983], ['o', 'M', 1982], ['p', 'M', 1950], ['h3', 'M', 1979], ['w3', 'F', 1986]], [['S', 'w1', 'h1'], ['S', 'w2', 'h2'], ['S', 'w3', 'h3'], ['P', 'p', 'w1'], ['P', 'p', 'w2'], ['P', 'p', 'w3'], ['P', 'p', 'o']]));
say(old, 'h2', 'h1', ['형님', '동서', 2, 'inlaw'], '아내 언니의 남편이 나보다 위');
ok(old.relate('h2', 'o').label === '형님' && old.relate('h3', 'o').label !== '형님' && old.relate('h3', 'o').reverseLabel === old.relate('o', 'h3').label, '아내의 오빠: 나보다 위면 형님, 나보다 어리면 다른 말 → ' + old.relate('h3', 'o').label);

console.log('3. 사돈');
say(K, 'f2', 'k1', ['사돈어른', '사돈어른', null, 'nonkin'], '바깥사돈끼리');
say(K, 'c1', 'v1', ['사장어른', '사돈', null, 'nonkin'], '남동생의 장인');
say(K, 'c2', 'ka', ['사돈', '사돈', null, 'nonkin'], '오빠의 처남');

console.log('4. 재혼 · 입양 · 이혼 · 사별');
const re = KIN.create(make([['f', 'M', 1950], ['m', 'F', 1952], ['n', 'F', 1955], ['i', 'M', 1980], ['h', 'M', 1990], ['s', 'F', 1978]], [['S', 'f', 'm', 'divorced'], ['S', 'f', 'n'], ['P', 'f', 'i'], ['P', 'm', 'i'], ['P', 'f', 'h'], ['P', 'n', 'h'], ['P', 'n', 's']]));
say(re, 'i', 'm', ['어머니', '아들', 1, 'blood'], '부모가 헤어져도 어머니는 어머니');
say(re, 'i', 'n', ['어머니', '아들', 1, 'inlaw'], '새어머니는 1촌 인척');
say(re, 'i', 'h', ['동생', '형', 2, 'blood'], '이복동생'); ok(re.relate('i', 'h').half === true, '이복 · 동복 표시(half)');
say(re, 'i', 's', ['누나', '동생', null, 'nonkin'], '새어머니가 데려온 누나는 법으로는 친족이 아님');
ok(re.relate('f', 'm').label === '' && re.relate('f', 'm').ended && !re.relate('f', 'm').legalKin, '이혼한 부부는 관계가 끝남');
const mar = (...ws) => KIN.create(make([['g', 'M', 1920], ['f', 'M', 1950, { isDeceased: true }], ['m', 'F', 1952], ['i', 'M', 1980], ['z', 'M', 1949]], [['P', 'g', 'f'], ['P', 'f', 'i'], ['P', 'm', 'i'], ...ws]));
ok(mar(['S', 'f', 'm', 'widowed']).relate('m', 'g').label === '아버님', '사별해도 시아버지는 그대로');
const rm = mar(['S', 'f', 'm', 'widowed', 1975], ['S', 'm', 'z', 'married', 1995]);
ok(rm.relate('m', 'g').ended && rm.relate('g', 'm').label === '', '사별 뒤 다시 혼인하면 전 시가와의 인척은 끝남(민법 제775조)');
say(rm, 'i', 'g', ['할아버지', '손자', 2, 'blood'], '그래도 자녀와 할아버지는 그대로');
const div = mar(['S', 'f', 'm', 'divorced']);
ok(div.relate('m', 'g').relationClass === 'none' && div.relate('m', 'g').ended, '이혼하면 시아버지와의 인척도 끝남');
const ad = KIN.create(make([['f', 'M', 1950], ['a', 'M', 1985], ['b', 'F', 1980]], [['P', 'f', 'a', 'adoptive'], ['P', 'f', 'b']]));
say(ad, 'a', 'b', ['누나', '동생', 2, 'blood'], '입양한 자녀는 친자녀와 같게');

console.log('5. 외동 · 쌍둥이 · 모르는 칸');
const tw = KIN.create(make([['f', 'M', 1950], ['a', 'M', 1980], ['b', 'M', 1980], ['c', 'F', 1980, { birthOrder: 4 }], ['d', 'F', 1980, { birthOrder: 3 }]], [['P', 'f', 'a'], ['P', 'f', 'b'], ['P', 'f', 'c'], ['P', 'f', 'd']]));
ok(tw.relate('a', 'b').label === '형제' && tw.relate('a', 'b').needsOrder && tw.relate('b', 'a').needsOrder, '쌍둥이인데 순서를 모르면 넓은 말 + needsOrder');
say(tw, 'c', 'd', ['언니', '동생', 2, 'blood'], '쌍둥이라도 순서가 있으면 가림');
const un = KIN.create(make([['f', 'M'], ['i', 'M'], ['u', 'M'], ['g', 'M'], ['q', null, 1990]], [['P', 'g', 'f'], ['P', 'g', 'u'], ['P', 'f', 'i'], ['P', 'f', 'q']]));
ok(un.relate('i', 'u').needsOrder && un.relate('i', 'u').chon === 3, '아버지 형제의 순서를 모르면 needsOrder: ' + un.relate('i', 'u').label);
ok(un.relate('i', 'q').needsGender && un.relate('i', 'q').label === '형제자매', '성별이 비면 형제자매 + needsGender');
const only = KIN.create(make([['f', 'M', 1950], ['i', 'M', 1980]], [['P', 'f', 'i']]));
ok(only.relate('i', 'f').label === '아버지' && only.relateAll('i').size >= 1, '외동');

console.log('6. 법정 친족(민법 제777조)과 길');
ok(K.relate('c1', 's1').legalKin && K.relate('c1', 'x1w').legalKin && !K.relate('c1', 'd1w').legalKin && !K.relate('c1', 'v1').legalKin, '8촌 혈족 · 4촌 인척까지, 5촌 인척과 사돈은 밖');
const line = (n) => { const ps = [['r', 'M', 1700]], rs = []; for (const s of ['a', 'b']) for (let i = 1; i <= n; i++) { ps.push([s + i, 'M', 1700 + i * 25 + (s === 'b' ? 1 : 0)]); rs.push(['P', i > 1 ? s + (i - 1) : 'r', s + i]); } return KIN.create(make(ps, rs)); };
const L5 = line(5);
ok(L5.relate('a4', 'b4').chon === 8 && L5.relate('a4', 'b4').legalKin && L5.relate('a5', 'b5').chon === 10 && !L5.relate('a5', 'b5').legalKin, '8촌은 안, 10촌은 밖');
const far = L5.relate('a4', 'b3'); ok(far.source === 'generic' && far.chon === 7 && far.description.length > 0, `표에 없는 먼 친척은 설명하는 말: ${far.refLabel} / ${far.description}`);
const two = KIN.create(make([['p', 'M', 1950], ['a', 'M', 1980], ['b', 'M', 1982], ['q', 'M', 1951], ['c', 'F', 1981], ['d', 'F', 1983]], [['P', 'p', 'a'], ['P', 'p', 'b'], ['P', 'q', 'c'], ['P', 'q', 'd'], ['S', 'a', 'c'], ['S', 'b', 'd']]));
ok(two.relate('a', 'b').relationClass === 'blood' && two.relate('a', 'b').alternatives.length > 0, '겹사돈: 혈족을 먼저, 다른 길도 알려 줌');

console.log('7. 자료 검사');
const bad = (ps, rs, code) => { const c = KIN.validate(make(ps, rs)); ok(c.errors.some((e) => e.code === code), '오류를 잡음: ' + code); };
bad([['a', 'M'], ['a', 'M']], [], 'dup-id'); bad([['a', 'M']], [['P', 'a', 'x']], 'missing-person'); bad([['a', 'M']], [['S', 'a', 'a']], 'self');
bad([['a', 'M'], ['b', 'M'], ['c', 'M']], [['P', 'a', 'b'], ['P', 'b', 'c'], ['P', 'c', 'a']], 'own-ancestor');
bad([['a', 'M'], ['b', 'F'], ['c', 'M'], ['d', 'M']], [['P', 'a', 'd'], ['P', 'b', 'd'], ['P', 'c', 'd']], 'too-many-parents');
ok(KIN.create('{그냥 글').check.errors[0].code === 'bad-data' && KIN.create(JSON.stringify(family)).relate('c1', 'f2').label === '아버지', 'JSON 글자를 받고, 깨진 글자는 오류로');

console.log('8. 호칭 표');
const need = ['callLabel', 'refLabel', 'formal', 'altLabel', 'reverseLabel', 'chon', 'relationClass', 'note'];
ok(TERMS.rows.length >= 150 && TERMS.rows.every((r) => need.every((c) => c in r)), `줄 ${TERMS.rows.length}개, 요구한 칸을 모두 갖춤`);
ok(new Set(TERMS.rows.map((r) => r.key)).size === TERMS.rows.length, '열쇠가 겹치지 않음');
ok(TERMS.rows.every((r) => r.verified === true || r.verified === false) && TERMS.rows.filter((r) => !r.verified).every((r) => /^(확인 못 함|미룸)/.test(r.note)), `자료에서 확인한 말 ${TERMS.rows.filter((r) => r.verified).length}개, 확인 못 한 말에는 그렇다고 적음`);

console.log('9. 모든 짝을 양쪽에서');
/* 표에 손으로 적은 「상대가 나를 부르는 말」 = 상대를 기준으로 다시 셈한 말, 그리고 촌수 · 구분 · 길이가 양쪽에서 같아야 한다 */
const byKey = new Map(TERMS.rows.map((r) => [r.key, r]));
function both(k, persons, T) {
  for (const a of persons) for (const b of persons) {
    if (a === b) continue;
    const r = k.relate(a.id, b.id), q = k.relate(b.id, a.id); T.all++;
    if (r.reverseLabel !== q.label || r.chon !== q.chon || r.relationClass !== q.relationClass || r.legalKin !== q.legalKin || r.ended !== q.ended || r.path.length !== q.path.length) T.asym.push(r.path.join('.') + ' ↔ ' + q.path.join('.'));
    if (r.relationClass !== 'none' && !r.label) T.empty.push(r.path.join('.'));
    if (r.tableReverse != null) { T.cmp++; T.keys.add(r.key); if (r.tableReverse !== q.label) T.bad.push(`${r.key} 표=${r.tableReverse} 셈=${q.label}`); }
    const row = byKey.get(r.key); if (row && row.chon != null && (row.chon !== r.chon || row.relationClass !== r.relationClass)) T.row.push(`${r.key} 표=${row.chon}${row.relationClass} 셈=${r.chon}${r.relationClass}`);
  }
  return T;
}
const fresh = () => ({ all: 0, cmp: 0, asym: [], empty: [], bad: [], row: [], keys: new Set() });
const report = (T, m) => { ok(!T.bad.length, `${m}: 표와 견준 ${T.cmp}짝, 어긋남 ${T.bad.length} ${[...new Set(T.bad)].slice(0, 5).join(' | ')}`); ok(!T.asym.length && !T.empty.length, `${m}: ${T.all}짝 모두 역호칭 · 촌수 · 구분이 양쪽에서 같음 ${T.asym.slice(0, 3).join(' | ')}`); ok(!T.row.length, `${m}: 표의 촌수 · 구분과 셈이 같음 ${[...new Set(T.row)].slice(0, 5).join(' | ')}`); };
report(both(K, family.persons, fresh()), `가족 ${family.persons.length}명(다섯 세대)`);
const A = fresh(); for (let i = 1; i <= 60; i++) { const f = randomFamily(i, { depth: 3 + (i % 2) }); both(KIN.create(f), f.persons, A); } report(A, '무작위 가족 60집');
const B = fresh(); for (let i = 101; i <= 160; i++) { const f = randomFamily(i, { depth: 3, gone: .2, nog: .15 }); both(KIN.create(f), f.persons, B); } report(B, '생년 · 성별이 군데군데 빈 가족 60집');
const all = new Set([...A.keys, ...B.keys]); console.log(`       표의 ${TERMS.rows.length}줄 가운데 ${all.size}줄이 이 견주기에서 쓰임`);
ok(all.size > TERMS.rows.length * .85, '표의 줄 대부분을 견주기에서 거침');

console.log(`\nkinship: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
