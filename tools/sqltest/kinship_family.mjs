// 가계도 시험에 쓰는 가짜 가족(모두 지어낸 이름) — kinship.test.mjs · kinship_tree.test.mjs · kinship-demo.html 이 함께 쓴다.
//   다섯 세대, 친가 · 외가 · 시가 · 처가 · 사돈 · 쌍둥이 · 나이가 뒤바뀐 동서가 들어 있다. 재혼 · 입양 · 이혼은 make() 로 따로 만들어 시험한다.
const persons = [], relations = [];
const p = (id, name, gender, birthYear, more = {}) => { persons.push({ id, name, gender, birthYear, ...more }); return id; };
const wed = (personA, personB, status = 'married', marriedYear) => relations.push({ type: 'SPOUSE', personA, personB, status, ...(marriedYear ? { marriedYear } : {}) });
const kid = (childId, father, mother, subtype = 'biological') => [father, mother].forEach((parentId) => parentId && relations.push({ type: 'PARENT_CHILD', parentId, childId, subtype }));

// 1대
p('g1', '한태산', 'M', 1925, { isDeceased: true }); p('g2', '윤복순', 'F', 1928, { isDeceased: true }); wed('g1', 'g2', 'widowed');
p('g3', '한태강', 'M', 1930, { isDeceased: true }); p('g4', '조말순', 'F', 1933); wed('g3', 'g4', 'widowed');
p('g0', '한시조', 'M', 1900, { isDeceased: true }); kid('g1', 'g0'); kid('g3', 'g0');
p('m1', '오상철', 'M', 1927, { isDeceased: true }); p('m2', '배옥분', 'F', 1931); wed('m1', 'm2', 'widowed');
// 2대: 한씨네
p('f1', '한일남', 'M', 1950); p('f1w', '서정자', 'F', 1953); wed('f1', 'f1w'); kid('f1', 'g1', 'g2');
p('f2', '한이남', 'M', 1954); p('f2w', '오영희', 'F', 1957); wed('f2', 'f2w'); kid('f2', 'g1', 'g2');
p('f3', '한삼순', 'F', 1957); p('f3h', '임재호', 'M', 1955); wed('f3', 'f3h'); kid('f3', 'g1', 'g2');
p('f4', '한사남', 'M', 1960); p('f4w', '문경아', 'F', 1963); wed('f4', 'f4w'); kid('f4', 'g1', 'g2');
p('f5', '한오남', 'M', 1963); kid('f5', 'g1', 'g2');                                   // 혼인하지 않은 삼촌
p('d1', '한당숙', 'M', 1958); p('d1w', '노은주', 'F', 1960); wed('d1', 'd1w'); kid('d1', 'g3', 'g4');
// 2대: 오씨네(외가)
p('u1', '오영수', 'M', 1953); p('u1w', '채선희', 'F', 1955); wed('u1', 'u1w'); kid('u1', 'm1', 'm2'); kid('f2w', 'm1', 'm2');
p('u2', '오영미', 'F', 1961); p('u2h', '구본식', 'M', 1959); wed('u2', 'u2h'); kid('u2', 'm1', 'm2');
// 3대: 한이남의 자녀 다섯
p('c1', '한민수', 'M', 1980); p('c1w', '강지은', 'F', 1982); wed('c1', 'c1w'); kid('c1', 'f2', 'f2w');
p('c2', '한민지', 'F', 1982); p('c2h', '남궁혁', 'M', 1979); wed('c2', 'c2h'); kid('c2', 'f2', 'f2w');
p('c3', '한민호', 'M', 1985); p('c3w', '유소라', 'F', 1983); wed('c3', 'c3w'); kid('c3', 'f2', 'f2w');
p('c4', '한민재', 'M', 1989, { birthOrder: 4 }); p('c5', '한민아', 'F', 1989, { birthOrder: 5 }); kid('c4', 'f2', 'f2w'); kid('c5', 'f2', 'f2w'); // 쌍둥이
// 3대: 사촌
p('x1', '한준혁', 'M', 1978); p('x1w', '심유리', 'F', 1980); wed('x1', 'x1w'); kid('x1', 'f1', 'f1w');
p('x2', '한준희', 'F', 1986); p('x2h', '방성훈', 'M', 1984); wed('x2', 'x2h'); kid('x2', 'f1', 'f1w');
p('x3', '임가람', 'M', 1981); kid('x3', 'f3', 'f3h'); p('x4', '임나래', 'F', 1984); kid('x4', 'f3', 'f3h');
p('x5', '한도윤', 'M', 1992); kid('x5', 'f4', 'f4w');
p('y1', '오세훈', 'M', 1979); p('y2', '오세라', 'F', 1985); kid('y1', 'u1', 'u1w'); kid('y2', 'u1', 'u1w');
p('z1', '구하늘', 'F', 1988); kid('z1', 'u2', 'u2h');
p('s1', '한재종', 'M', 1984); kid('s1', 'd1', 'd1w');
// 강지은(한민수의 아내)의 친정
p('k1', '강만호', 'M', 1950); p('k2', '신옥자', 'F', 1954); wed('k1', 'k2');
p('k0', '강노옹', 'M', 1922, { isDeceased: true }); kid('k1', 'k0'); p('k3', '강만석', 'M', 1955); kid('k3', 'k0');
p('ka', '강지훈', 'M', 1978); p('kaw', '홍미래', 'F', 1981); wed('ka', 'kaw'); kid('ka', 'k1', 'k2');
p('kb', '강지영', 'F', 1980); p('kbh', '표진우', 'M', 1983); wed('kb', 'kbh'); kid('kb', 'k1', 'k2'); // 나이가 뒤바뀐 동서(손위인데 한민수보다 어림)
kid('c1w', 'k1', 'k2');
p('kc', '강지민', 'M', 1986); p('kcw', '탁수진', 'F', 1988); wed('kc', 'kcw'); kid('kc', 'k1', 'k2');
p('kd', '강지수', 'F', 1990); p('kdh', '공유찬', 'M', 1977); wed('kd', 'kdh'); kid('kd', 'k1', 'k2');
// 유소라의 오빠: 한민호보다 어림(나이가 뒤바뀐 처남은 아래 v 로)
p('v1', '유병철', 'M', 1955); p('v2', '도경숙', 'F', 1958); wed('v1', 'v2'); kid('c3w', 'v1', 'v2');
p('v3', '유승우', 'M', 1981); kid('v3', 'v1', 'v2');
// 4대
p('e1', '한서준', 'M', 2008); p('e2', '한서연', 'F', 2011); kid('e1', 'c1', 'c1w'); kid('e2', 'c1', 'c1w');
p('e3', '남궁솔', 'F', 2010); kid('e3', 'c2h', 'c2'); p('e4', '한시우', 'M', 2014); kid('e4', 'c3', 'c3w');
p('e5', '한지호', 'M', 2006); kid('e5', 'x1', 'x1w'); p('e6', '방하린', 'F', 2013); kid('e6', 'x2h', 'x2');
p('e7', '강예준', 'M', 2009); kid('e7', 'ka', 'kaw'); p('e8', '표하은', 'F', 2012); kid('e8', 'kbh', 'kb');

export const family = { persons, relations };
export const make = (ps, rs) => ({
  persons: ps.map(([id, gender, birthYear, more]) => ({ id, name: '가' + id, gender, birthYear, ...(more || {}) })),
  relations: rs.map(([t, a, b, x, y]) => (t === 'S' ? { type: 'SPOUSE', personA: a, personB: b, status: x || 'married', ...(y ? { marriedYear: y } : {}) } : { type: 'PARENT_CHILD', parentId: a, childId: b, subtype: x || 'biological' })),
});
