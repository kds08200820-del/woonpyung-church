/* 가계도 시험용 무작위 가족(모두 지어낸 자료). 같은 씨앗이면 늘 같은 가족이 나온다.
   gone: 생년이 빈 비율 · nog: 성별이 빈 비율 · 이혼 · 재혼 · 데려온 자녀 · 입양 · 사돈댁이 섞인다. */
export function randomFamily(seed, { depth = 3, gone = 0, nog = 0, max = 70 } = {}) {
  let s = seed * 7919 + 17; for (let i = 0; i < 5; i++) s = (s * 1103515245 + 12345) % 2147483648;
  const R = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, sex = () => (R() < .5 ? 'M' : 'F');
  const persons = [], relations = [], real = new Map();
  const add = (g, y) => { const o = { id: 'p' + persons.length, name: '가' + (persons.length + 1), gender: R() < nog ? null : g, isDeceased: R() < .15 }; if (R() >= gone) o.birthYear = y; real.set(o, { g, y }); persons.push(o); return o; };
  const wed = (a, b, status = R() < .08 ? 'divorced' : 'married') => relations.push({ type: 'SPOUSE', personA: a.id, personB: b.id, status });
  const kid = (ps, c, subtype = 'biological') => ps.forEach((p) => relations.push({ type: 'PARENT_CHILD', parentId: p.id, childId: c.id, subtype }));
  const grow = (p, d) => {
    if (d > 0 && R() < .25) return;
    const { g, y } = real.get(p), o = g === 'M' ? 'F' : 'M', sp = add(o, y + Math.floor(R() * 7) - 3), sy = real.get(sp).y;
    if (R() < .5) wed(p, sp); else wed(sp, p);
    if (d <= 0) return;
    let at = y + 25; const n = Math.floor(R() * 4);
    for (let i = 0; i < n; i++) { const c = add(sex(), at); at += Math.floor(R() * 4); kid([p, sp], c, R() < .05 ? 'adoptive' : 'biological'); grow(c, d - 1); }
    if (R() < .12) { const s2 = add(o, y); wed(p, s2); if (R() < .7) kid([p, s2], add(sex(), at)); if (R() < .6) kid([s2], add(sex(), at - 3)); }
    if (d < 3 && persons.length < max && R() < .35) {
      const pa = add('M', sy - 27), mo = add('F', sy - 25); wed(pa, mo, 'married'); kid([pa, mo], sp);
      for (let i = 0; i < 2; i++) { const c = add(sex(), sy + Math.floor(R() * 9) - 4); kid([pa, mo], c); if (d > 1) grow(c, 1); }
    }
  };
  const root = sex(); grow(add(root, 1900 + Math.floor(R() * 9)), depth);
  return { persons, relations };
}
