/* kinship.js — 가계도의 호칭 · 촌수 셈 (2026-12-26)
 *  · 두 사람 사이의 길을 찾아 촌수, 혈족 · 인척 구분, 법정 친족 여부, 내가 부르는 말, 상대가 나를 부르는 말을 셈한다.
 *  · 촌수와 친족의 범위는 민법 제767조~제777조(law.go.kr 에서 확인), 낱말은 js/kinship-terms.js.
 *  · 화면 · 저장 · 통신은 하지 않는다. 받은 자료로 셈만 한다.
 *
 *  쓰는 법   var K = WPKin.create({ persons: [...], relations: [...] });   (JSON 글자를 넣어도 된다)
 *            K.check.errors   비어 있어야 셈한다
 *            K.relate(나, 상대) · K.relateAll(나)
 *
 * @typedef {Object} Person
 *  @property {string} id
 *  @property {string} name
 *  @property {'M'|'F'|null} [gender]     비면 배우자의 성별로 미루고, 그래도 모르면 넓은 말을 쓴다
 *  @property {number} [birthYear]        손위 · 손아래를 가리는 데 쓴다
 *  @property {string} [birthDate]        'YYYY-MM-DD'. 있으면 같은 해 형제도 가린다
 *  @property {number} [birthRank]        생년 대신 쓰는 「태어난 차례」(작을수록 먼저, 같은 날이면 같은 수). 서버가 날짜를 보내지 않을 때 쓴다
 *  @property {number} [birthOrder]       같은 부모의 형제 가운데 몇째인지(쌍둥이, 생년을 모를 때)
 *  @property {boolean} [isDeceased]
 *  @property {boolean} [married]         혼인한 적이 있는지. 비면 부부 연결이 있는지로 본다
 * @typedef {Object} Relation
 *  @property {'PARENT_CHILD'|'SPOUSE'} type
 *  @property {string} [parentId]  @property {string} [childId]
 *  @property {'biological'|'adoptive'|'step'} [subtype]
 *  @property {string} [personA]   @property {string} [personB]
 *  @property {'married'|'divorced'|'widowed'} [status]
 *  @property {number} [marriedYear]      여러 번 혼인한 분의 앞뒤를 가린다. 없으면 적힌 차례로 본다
 * @typedef {Object} Kin
 *  @property {string} label         카드에 적을 말(부르는 말이 이름 · 여보처럼 사람마다 다르면 가리키는 말)
 *  @property {string} callLabel  @property {string} refLabel  @property {string} formal  @property {string|null} altLabel
 *  @property {string} reverseLabel  상대가 나를 부르는 말(상대를 기준으로 다시 셈한 값)
 *  @property {number|null} chon     부부는 0, 친족이 아니면 null
 *  @property {'self'|'spouse'|'blood'|'inlaw'|'nonkin'|'none'} relationClass
 *  @property {boolean} legalKin     민법 제777조
 *  @property {boolean} needsOrder   손위 · 손아래(또는 나이)를 몰라 넓은 말을 썼음
 *  @property {boolean} needsGender  성별을 몰라 넓은 말을 썼음
 *  @property {boolean} ended        이혼 또는 사별 뒤 재혼으로 인척 관계가 끝남(제775조)
 *  @property {'table'|'generic'|'none'} source
 *  @property {string} side          home 직계 · 형제 / paternal 친가 / maternal 외가 / husband 시가 / wife 처가 / none
 *  @property {string[]} path        표준 낱말로 바꾼 길
 *  @property {string} description   길을 풀어 쓴 말
 *  @property {Object[]} alternatives  다른 길로 이어진 관계
 */
(function (root) {
  'use strict';
  var TERMS = root.WPKinTerms || (typeof require === 'function' ? require('./kinship-terms.js') : null);
  var MAX_STEPS = 16, MAX_KEEP = 12;
  var NUM = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  var TWO = ['남궁', '황보', '제갈', '사공', '선우', '서문', '독고', '동방'];
  function chonWord(n) { return (n >= 20 ? NUM[Math.floor(n / 10)] : '') + (n >= 10 ? '십' : '') + (n % 10 || n === 0 ? NUM[n % 10] : '') + '촌'; }
  function surname(n) { n = String(n || '').trim(); return n.length > 2 && TWO.indexOf(n.slice(0, 2)) >= 0 ? n.slice(0, 2) : n.slice(0, 1); }
  function given(n) { n = String(n || '').trim(); return /^[가-힣]{2,5}$/.test(n) ? n.slice(surname(n).length) || n : n; }
  function flip(g) { return g === 'M' ? 'F' : g === 'F' ? 'M' : null; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /* ── 1. 자료 검사 ── */
  function parse(data) {
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return { bad: '자료를 읽을 수 없습니다(JSON 모양이 아님).' }; } }
    if (!data || !Array.isArray(data.persons) || !Array.isArray(data.relations)) return { bad: 'persons 와 relations 목록이 있어야 합니다.' };
    return data;
  }
  function year(p) {
    var y = p.birthDate ? parseInt(String(p.birthDate).slice(0, 4), 10) : parseInt(p.birthYear, 10);
    return y > 1000 && y < 3000 ? y : null;
  }
  function validate(data) {
    var errors = [], warnings = [], ids = new Map(), real = new Map(), pairs = new Map(), seen = new Set();
    data = parse(data);
    if (data.bad) return { errors: [{ code: 'bad-data', message: data.bad, ids: [] }], warnings: [] };
    function err(c, m, i) { errors.push({ code: c, message: m, ids: i || [] }); }
    function warn(c, m, i) { warnings.push({ code: c, message: m, ids: i || [] }); }
    function nm(i) { var p = ids.get(i); return p ? p.name || '이름 없음' : '없는 사람'; }
    data.persons.forEach(function (p) {
      if (!p || p.id == null || p.id === '') return err('no-id', '구별 번호가 없는 사람이 있습니다.');
      if (ids.has(p.id)) return err('dup-id', '같은 구별 번호를 두 사람이 씁니다: ' + nm(p.id) + ', ' + (p.name || ''), [p.id]);
      ids.set(p.id, p);
      if (p.gender != null && p.gender !== '' && p.gender !== 'M' && p.gender !== 'F') err('bad-gender', '성별은 M 또는 F 여야 합니다: ' + nm(p.id), [p.id]);
      if (!p.gender) warn('no-gender', '성별이 비었습니다: ' + nm(p.id), [p.id]);
    });
    data.relations.forEach(function (r) {
      if (!r) return err('bad-relation', '빈 관계가 있습니다.');
      var a, b, k;
      if (r.type === 'PARENT_CHILD') {
        a = r.parentId; b = r.childId;
        if (r.subtype && ['biological', 'adoptive', 'step'].indexOf(r.subtype) < 0) err('bad-subtype', '부모 자녀의 갈래를 알 수 없습니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
      } else if (r.type === 'SPOUSE') {
        a = r.personA; b = r.personB;
        if (r.status && ['married', 'divorced', 'widowed'].indexOf(r.status) < 0) err('bad-status', '부부 상태를 알 수 없습니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
      } else return err('bad-type', '관계의 종류를 알 수 없습니다.');
      if (!ids.has(a) || !ids.has(b)) return err('missing-person', '관계가 없는 사람을 가리킵니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
      if (a === b) return err('self', '자기 자신과 이어져 있습니다: ' + nm(a), [a]);
      k = r.type + JSON.stringify(r.type === 'SPOUSE' ? [a, b].sort() : [a, b]);
      if (seen.has(k)) return warn('dup-relation', '같은 관계가 두 번 적혔습니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
      seen.add(k);
      if (r.type === 'SPOUSE') {
        pairs.set(JSON.stringify([a, b].sort()), r);
        if (ids.get(a).gender && ids.get(a).gender === ids.get(b).gender) warn('same-gender-couple', '부부의 성별이 같게 적혔습니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
        if (r.status === 'widowed' && !ids.get(a).isDeceased && !ids.get(b).isDeceased) warn('widowed-alive', '사별로 적혔으나 돌아가신 분 표시가 없습니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
      } else if (r.subtype !== 'step') {
        if (!real.has(b)) real.set(b, []);
        real.get(b).push({ id: a, sub: r.subtype || 'biological' });
        var ya = year(ids.get(a)), yb = year(ids.get(b));
        if (ya && yb && ya + 12 > yb) warn('parent-age', '부모와 자녀의 생년이 맞지 않습니다: ' + nm(a) + ' - ' + nm(b), [a, b]);
      }
    });
    real.forEach(function (ps, c) {
      ['biological', 'adoptive'].forEach(function (s) {
        var l = ps.filter(function (p) { return p.sub === s; });
        if (l.length > 2) err('too-many-parents', (s === 'adoptive' ? '양부모' : '친부모') + '가 셋 이상입니다: ' + nm(c), [c]);
        else if (l.length === 2) {
          if (ids.get(l[0].id).gender && ids.get(l[0].id).gender === ids.get(l[1].id).gender) warn('same-gender-parents', '부모 두 분의 성별이 같게 적혔습니다: ' + nm(c), [c]);
          if (!pairs.has(JSON.stringify([l[0].id, l[1].id].sort()))) warn('parents-not-linked', '부모 두 분 사이에 부부 연결이 없습니다: ' + nm(l[0].id) + ' - ' + nm(l[1].id), [l[0].id, l[1].id]);
        }
      });
    });
    /* 자기가 자기의 조상 */
    var state = new Map(), inLoop = new Set();
    ids.forEach(function (_, s) {
      if (state.get(s)) return;
      var stack = [[s, 0]]; state.set(s, 1);
      while (stack.length) {
        var top = stack[stack.length - 1], ps = real.get(top[0]) || [];
        if (top[1] >= ps.length) { state.set(top[0], 2); stack.pop(); continue; }
        var n = ps[top[1]++].id;
        if (state.get(n) === 1) inLoop.add(n); else if (!state.get(n)) { state.set(n, 1); stack.push([n, 0]); }
      }
    });
    inLoop.forEach(function (i) { err('own-ancestor', '자기가 자기의 조상으로 이어져 있습니다: ' + nm(i), [i]); });
    return { errors: errors, warnings: warnings };
  }

  /* ── 2. 셈 ── */
  function create(input) {
    var data = parse(input), check = validate(input), P = new Map(), cache = new Map(), scans = new Map();
    if (!check.errors.length) build();

    function build() {
      data.persons.forEach(function (p) {
        P.set(p.id, { id: p.id, name: p.name || '', g: p.gender || null, year: year(p), rank: p.birthRank == null ? null : +p.birthRank, date: /^\d{4}-\d{2}-\d{2}/.test(p.birthDate || '') ? p.birthDate.slice(0, 10) : null, order: p.birthOrder == null ? null : +p.birthOrder, dead: !!p.isDeceased, married: typeof p.married === 'boolean' ? p.married : null, up: [], down: [], sp: [] });
      });
      var sp = [], done = new Set();
      data.relations.forEach(function (r, i) {
        if (r.type !== 'SPOUSE') return;
        var k = JSON.stringify([r.personA, r.personB].sort()); if (done.has(k)) return; done.add(k);
        var a = P.get(r.personA), b = P.get(r.personB), st = r.status || 'married';
        if (st === 'married' && (a.dead || b.dead)) st = 'widowed';
        sp.push({ a: a, b: b, status: st, year: r.marriedYear || null, i: i, active: st !== 'divorced' });
      });
      /* 제775조 2항: 사별한 뒤 남은 배우자가 재혼하면 끝난다 */
      sp.forEach(function (e) {
        if (e.status !== 'widowed') return;
        sp.forEach(function (f) {
          if (f === e || (f.a !== e.a && f.a !== e.b && f.b !== e.a && f.b !== e.b)) return;
          var later = f.status === 'married' ? true : e.year && f.year ? f.year > e.year : f.status === 'widowed' && f.i > e.i;
          if (later) e.active = false;
        });
      });
      function wed(e) { e.a.sp.push({ to: e.b, active: e.active }); e.b.sp.push({ to: e.a, active: e.active }); }
      sp.forEach(wed);
      done.clear();
      var steps = [];
      data.relations.forEach(function (r) {
        if (r.type !== 'PARENT_CHILD') return;
        var k = JSON.stringify([r.parentId, r.childId]); if (done.has(k)) return; done.add(k);
        var p = P.get(r.parentId), c = P.get(r.childId);
        if (r.subtype === 'step') return steps.push([p, c]);
        c.up.push(p); p.down.push(c);
      });
      /* 새 부모: 친부모와 부부로 이어져 있으면 그 길로 셈한다. 부부 연결이 빠졌으면 보이지 않는 연결을 둔다 */
      steps.forEach(function (s, i) {
        var p = s[0], c = s[1];
        if (c.up.indexOf(p) >= 0 || c.up.some(function (u) { return p.sp.some(function (x) { return x.to === u; }); })) return;
        var mate = c.up.filter(function (u) { return !u.g || !p.g || u.g !== p.g; })[0] || c.up[0];
        if (!mate) { mate = { id: { ghost: i }, ghost: true, name: '', g: flip(p.g), year: null, rank: null, date: null, order: null, dead: true, married: true, up: [], down: [c], sp: [] }; c.up.push(mate); }
        wed({ a: p, b: mate, active: true });
      });
      /* 성별이 비면 배우자의 성별로 미룬다 */
      P.forEach(function (p) { if (!p.g) for (var i = 0; i < p.sp.length; i++) if (p.sp[i].to.g) { p.g = flip(p.sp[i].to.g); p.gInferred = true; break; } });
    }

    function isMarried(p) { return p.married != null ? p.married : p.sp.length > 0; }
    function cmpYear(a, b) {
      if (a.rank != null && b.rank != null) return a.rank < b.rank ? 'older' : a.rank > b.rank ? 'younger' : 'same';
      if (a.date && b.date) return a.date < b.date ? 'older' : a.date > b.date ? 'younger' : 'same';
      return a.year && b.year ? (a.year < b.year ? 'older' : a.year > b.year ? 'younger' : 'same') : '?';
    }
    function sameParents(a, b) { return a.up.length === b.up.length && a.up.every(function (u) { return b.up.indexOf(u) >= 0; }); }
    /** b 에 견준 a 의 손위 · 손아래. 모르면 '?' */
    function cmpSib(a, b) {
      if (a.rank != null && b.rank != null && a.rank !== b.rank) return a.rank < b.rank ? 'older' : 'younger';
      if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 'older' : 'younger';
      if (a.year && b.year && a.year !== b.year) return a.year < b.year ? 'older' : 'younger';
      if (a.order != null && b.order != null && a.order !== b.order && sameParents(a, b)) return a.order < b.order ? 'older' : 'younger';
      return '?';
    }

    /* 길 찾기: 한 사람에게서 너비 우선으로 퍼진다. 위로 가다 아래로 꺾는 것은 되고, 아래로 간 뒤 위로는 못 간다
     * (자녀의 다른 부모 · 양자의 친형제가 섞이지 않게). 부부를 건너면 새로 센다. */
    function scan(me, withEnded) {
      var found = new Map(), seen = new Map(), q = [{ p: me, prev: null, k: '', n: 0, s: 0, ph: 0, ended: false, sig: '' }], i = 0;
      while (i < q.length) {
        var c = q[i++];
        if (c.n) { if (!found.has(c.p)) found.set(c.p, []); found.get(c.p).push(c); }
        if (c.n >= MAX_STEPS) continue;
        if (c.ph === 0 || c.ph === 1) c.p.up.forEach(function (u) { go(c, u, 'U', 1, c.s, false); });
        c.p.down.forEach(function (d) {
          if (c.k === 'S' && c.prev.p.down.indexOf(d) >= 0) return;           /* 부부의 자녀는 바로 내려간다 */
          go(c, d, 'D', 2, c.s, false);
        });
        if (c.k !== 'S' && c.s < 2) c.p.sp.forEach(function (e) {
          if (!e.active && !withEnded) return;
          if (c.k === 'U' && c.prev.p.up.indexOf(e.to) >= 0) return;           /* 부모의 배우자가 내 부모면 바로 올라간다 */
          go(c, e.to, 'S', 0, c.s + 1, !e.active);
        });
      }
      function go(c, to, k, ph, s, ended) {
        for (var x = c; x; x = x.prev) if (x.p === to) return;
        var st = seen.get(to), sk = s + '/' + ph, sig = c.sig + k + (k === 'U' ? to.g : '') + (k === 'S' && ended ? 'x' : '');
        if (!st) seen.set(to, st = {});
        if (!st[sk]) st[sk] = 0;
        if (st[sk] >= MAX_KEEP) return;
        st[sk]++;
        q.push({ p: to, prev: c, k: k, n: c.n + 1, s: s, ph: ph, ended: c.ended || ended, sig: sig });
      }
      return found;
    }

    /* 찾은 길 하나를 갈래(혈족 덩이와 부부 고리)로 정리한다 */
    function shape(end) {
      var nodes = [], ks = [], x;
      for (x = end; x; x = x.prev) { nodes.unshift(x.p); if (x.k) ks.unshift(x.k); }
      var segs = [], cur = null, toks = [], i = 0;
      while (i < ks.length) {
        if (ks[i] === 'S') { toks.push({ t: 'sp', a: nodes[i], p: nodes[i + 1] }); segs.push('S'); cur = null; i++; continue; }
        if (!cur) segs.push(cur = { u: 0, d: 0, from: nodes[i], to: null });
        if (ks[i] === 'U' && ks[i + 1] === 'D') { toks.push({ t: 'sib', a: nodes[i], p: nodes[i + 2], via: nodes[i + 1] }); cur.u++; cur.d++; cur.to = nodes[i + 2]; i += 2; }
        else if (ks[i] === 'U') { toks.push({ t: 'up', a: nodes[i], p: nodes[i + 1] }); cur.u++; cur.to = nodes[i + 1]; i++; }
        else { toks.push({ t: 'down', a: nodes[i], p: nodes[i + 1] }); cur.d++; cur.to = nodes[i + 1]; i++; }
      }
      var blood = segs.filter(function (s) { return s !== 'S'; }), nS = segs.length - blood.length, cls, chon = null;
      if (!blood.length) { cls = 'spouse'; chon = 0; }
      else if (blood.length === 1) { cls = nS ? 'inlaw' : 'blood'; chon = blood[0].u + blood[0].d; }   /* 제769 · 770 · 771조 */
      else cls = 'nonkin';
      var ids = nodes.map(function (n) { return n.ghost ? '~' : String(n.id); });
      return { nodes: nodes, toks: toks, segs: segs, blood: blood, nS: nS, cls: cls, chon: chon, steps: ks.length, ended: end.ended, tie: [ids.join('\u0001'), ids.slice().reverse().join('\u0001')].sort()[0] };
    }
    var RANK = { spouse: 0, blood: 1, inlaw: 2, nonkin: 3 };
    /* 어느 쪽에서 보아도 같은 길이 뽑히도록, 앞뒤를 뒤집어도 같은 값만으로 차례를 정한다 */
    function better(a, b) {
      return RANK[a.cls] - RANK[b.cls] || (a.chon == null ? a.steps - b.steps : a.chon - b.chon) || a.nS - b.nS || a.steps - b.steps || (a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0);
    }

    /* 표준 낱말 */
    var G = { up: { M: 'father', F: 'mother', x: 'parent' }, down: { M: 'son', F: 'daughter', x: 'child' }, sib: { M: 'Bro', F: 'Sis', x: 'Sib' } };
    function word(t, g, ord) {
      if (t.t === 'sp') return 'spouse';
      if (t.t !== 'sib') return G[t.t][g || 'x'];
      return ord === '?' ? (g ? G.sib[g].toLowerCase() : 'sibling') : ord + G.sib[g || 'x'];
    }
    function wider(w) {
      if (w === 'father' || w === 'mother') return [w, 'parent'];
      if (w === 'son' || w === 'daughter') return [w, 'child'];
      if (w === 'bro' || w === 'sis') return [w, 'sibling'];
      var m = /^(older|younger)(Bro|Sis|Sib)$/.exec(w);
      if (m) return m[2] === 'Sib' ? [w, 'sibling'] : [w, m[2].toLowerCase(), m[1] + 'Sib', 'sibling'];
      return [w];
    }
    function combos(ws) {
      var out = [{ k: [], n: 0 }];
      ws.forEach(function (w) { var o = []; out.forEach(function (c) { wider(w).forEach(function (x, i) { o.push({ k: c.k.concat(x), n: c.n + i }); }); }); out = o; });
      return out.sort(function (a, b) { return a.n - b.n; }).map(function (c) { return c.k.join('.'); });
    }
    function find(ws, cx) {
      var keys = combos(ws), conds = [cx.married ? 'married' : 'single'], i, j, l, r;
      if (cx.ord) conds.push(cx.ord);
      if (cx.age === 'younger') conds.push('ageYounger'); else if (cx.age === '?') conds.push('age?');
      conds.push('');
      for (i = 0; i < keys.length; i++) for (j = 0; j < 4; j++) for (l = 0; l < conds.length; l++) {
        if (!(j & 1) && !cx.tg) continue;
        if (j < 2 && !cx.vg) continue;
        r = TERMS.byKey[(j < 2 ? cx.vg : '*') + '|' + keys[i] + (j & 1 ? '' : '^' + cx.tg) + (conds[l] ? '|' + conds[l] : '')];
        if (r) return r;
      }
      return null;
    }
    function context(me, s) {
      var t = s.nodes[s.nodes.length - 1], b = s.blood.length === 1 ? s.blood[0] : null, cx = { vg: me.g, tg: t.g, married: isMarried(t), age: cmpYear(t, me), ord: null };
      if (b && b.u === b.d && b.u >= 2) { cx.ord = cmpYear(b.to, b.from); if (cx.ord === 'same' && s.nS) cx.ord = '?'; }
      return cx;
    }
    function isStepSib(s) { return s.segs.length === 3 && s.segs[1] === 'S' && s.blood[0].u === 1 && !s.blood[0].d && s.blood[1].d === 1 && !s.blood[1].u; }
    function lookup(s, cx, gs, ords) {
      var ws = s.toks.map(function (t, i) { return word(t, gs[i], ords[i]); }), r = null, pre, post, o, g, last;
      if (isStepSib(s)) {
        o = cmpSib(s.nodes[s.nodes.length - 1], s.nodes[0]); g = gs[gs.length - 1];
        return o === '?' || !g ? TERMS.byKey['*|stepSib'] : find([o + 'Step' + G.sib[g]], cx);
      }
      r = find(ws, cx);
      if (!r && cx.ord && (cx.ord === 'older' || cx.ord === 'younger')) {          /* 사촌보다 먼 같은 항렬, 사촌의 배우자 … */
        pre = s.segs[0] === 'S'; post = s.segs[s.segs.length - 1] === 'S';
        last = s.toks.length - 1 - (post ? 1 : 0); g = gs[last];
        if (g) r = find((pre ? ['spouse'] : []).concat(cx.ord + 'Cousin' + G.sib[g], post ? ['spouse'] : []), cx);
      }
      return r;
    }

    /* 표에 없는 먼 관계 */
    var KO = { father: '아버지', mother: '어머니', parent: '부모', son: '아들', daughter: '딸', child: '자녀', bro: '형제', sis: '자매', sibling: '형제자매', olderSib: '손위 형제', youngerSib: '동생', youngerBro: '남동생', youngerSis: '여동생' };
    function describe(s) {
      var out = [];
      s.toks.forEach(function (t) {
        var w = word(t, t.p.g, t.t === 'sib' ? cmpSib(t.p, t.a) : null);
        out.push(t.t === 'sp' ? (t.p.g === 'M' ? '남편' : t.p.g === 'F' ? '아내' : '배우자') :
          w === 'olderBro' ? (t.a.g === 'F' ? '오빠' : '형') : w === 'olderSis' ? (t.a.g === 'F' ? '언니' : '누나') : w === 'bro' && t.a.g === 'F' ? '남자 형제' : w === 'sis' && t.a.g === 'M' ? '누이' : KO[w]);
      });
      return out.join('의 ');
    }
    function generic(me, s, cx) {
      var t = s.nodes[s.nodes.length - 1], g = t.g, by = function (m, f, x) { return g === 'M' ? m : g === 'F' ? f : x; };
      var gap = 0, call = '', ref = '', showRef = false, wide = false, word_;
      s.blood.forEach(function (b) { gap += b.u - b.d; });
      var pre = s.segs[0] === 'S', post = s.segs[s.segs.length - 1] === 'S', b = s.blood[0], half = me.g === 'F' ? '남편' : me.g === 'M' ? '아내' : '배우자';
      if (s.cls === 'blood' || s.cls === 'inlaw') {
        var cw = chonWord(s.chon);
        if (!b.d && gap >= 3) call = (gap === 3 ? '증조' : gap === 4 ? '고조' : gap + '대조 ') + by('할아버지', '할머니', '부모');
        else if (!b.u && gap <= -3) { showRef = true; ref = gap === -3 ? '증손주' : gap === -4 ? '고손주' : -gap + '대손'; if (!post && gap >= -4) ref = ref.replace('주', by('자', '녀', '주')); }
        else if (!b.u && gap === -2) { showRef = true; ref = post ? by('손녀사위', '손자며느리', '손주의 배우자') : by('손자', '손녀', '손주'); post = false; }
        else if (gap >= 2) call = by('할아버지', '할머니', '조부모 항렬 어른');
        else if (gap === 1) call = b.d ? by('아저씨', '아주머니', '부모 항렬 어른') : by('아버지', '어머니', '부모');
        else if (gap === -1) { if (b.u) { if (post) { showRef = true; ref = by('조카사위', '조카며느리', '조카의 배우자'); } else call = '조카'; } else { showRef = true; ref = post ? by('사위', '며느리', '자녀의 배우자') : by('아들', '딸', '자녀'); } post = false; }
        else if (gap <= -2) { showRef = true; ref = gap === -2 ? '조카' + (post ? '손주' : by('손자', '손녀', '손주')) : gap === -3 ? '조카증손주' : '조카의 자손'; }
        else {                                                                       /* 같은 항렬인데 손위 · 손아래나 성별을 모름 */
          wide = cx.ord !== 'same'; showRef = true; ref = b.u === 1 ? '형제자매' : cw;
          if (post) ref += by('의 남편', '의 아내', '의 배우자');
          if (pre) ref = half + '의 ' + ref;
          post = false;
        }
        if (showRef && post) ref += by('의 남편', '의 아내', '의 배우자');
        if (!showRef) {
          word_ = call;
          if (pre && /할아버지$|할머니$/.test(call) && s.cls === 'inlaw') call = call.replace('할아버지', '할아버님').replace('할머니', '할머님');
          ref = (pre ? half + '의 ' : '') + (b.d && b.u ? cw + ' ' : '') + word_;
        }
      } else if (s.blood[0].d > 0 && s.blood[1].u > 0) { call = gap > 0 ? '사장어른' : '사돈'; ref = call; }    /* 원칙: 사장은 위 항렬, 사돈은 같은 항렬 이하 */
      else { call = gap >= 2 ? by('할아버지', '할머니', '친척') : gap === 1 ? by('아저씨', '아주머니', '친척') : gap === -1 ? '조카' : '친척'; ref = call; }
      return {
        callLabel: showRef ? '{이름}' : call, refLabel: ref, formal: ref, altLabel: null, chon: s.chon, relationClass: s.cls, showRef: showRef, wide: wide, verified: false, basis: 'G',
        note: '셈으로 만든 말: 표에 없는 먼 관계라 촌수와 항렬로 지음', generic: true
      };
    }

    /* 모르는 손위 · 손아래와 성별을 모두 넣어 보아, 말이 하나로 모이면 그 말을 쓰고 갈리면 넓은 말을 쓴다 */
    function resolve(me, s) {
      var cx = context(me, s), gs = s.toks.map(function (t) { return t.p.g; }), ords = s.toks.map(function (t) { return t.t === 'sib' ? cmpSib(t.p, t.a) : null; });
      var row = lookup(s, cx, gs, ords), unkO = ords.indexOf('?') >= 0 || (cx.ord === '?'), unkG = !me.g || gs.some(function (g, i) { return !g; });
      var out = row || generic(me, s, cx), needO = false, needG = false;
      if (!row || row.wide || unkO || unkG) {
        var opts, trials = [{ vg: me.g, gs: gs, ords: ords, ord: cx.ord }];
        var spread = function (f) { var o = []; trials.forEach(function (x) { f(x).forEach(function (y) { o.push(y); }); }); if (o.length <= 256) trials = o; };
        var put = function (x, k, i, v) { var c = { vg: x.vg, gs: x.gs.slice(), ords: x.ords.slice(), ord: x.ord }; if (i == null) c[k] = v; else c[k][i] = v; return c; };
        var each = function (o) { return o.map(function (x) { var c = { vg: x.vg, tg: x.gs[x.gs.length - 1], married: cx.married, age: cx.age, ord: x.ord }; return lookup(s, c, x.gs, x.ords); }); };
        var same = function (rs) { return rs.length && rs.every(function (r) { return r && !r.wide && lab(r) === lab(rs[0]); }); };
        var base = trials;
        if (!me.g) spread(function (x) { return [put(x, 'vg', null, 'M'), put(x, 'vg', null, 'F')]; });
        gs.forEach(function (g, i) { if (!g) spread(function (x) { return [put(x, 'gs', i, 'M'), put(x, 'gs', i, 'F')]; }); });
        var gTrials = trials;
        ords.forEach(function (o, i) { if (o === '?') spread(function (x) { return [put(x, 'ords', i, 'older'), put(x, 'ords', i, 'younger')]; }); });
        if (cx.ord === '?') spread(function (x) { return [put(x, 'ord', null, 'older'), put(x, 'ord', null, 'younger')]; });
        opts = each(trials);
        if (trials !== base && same(opts)) {
          if (!row || row.wide) out = Object.assign({}, opts[0], opts.every(function (r) { return r.refLabel === opts[0].refLabel; }) ? {} : { refLabel: lab(opts[0]), formal: lab(opts[0]) });
          /* 상대가 나를 부르는 말은 모르는 칸에 따라 갈릴 수 있으니, 갈리면 표의 역호칭은 비워 둔다(다시 셈한 말만 쓴다) */
          var t = s.nodes[s.nodes.length - 1], back = opts.map(function (r) { return pickReverse(r.reverseLabel, me, t); });
          if (back.some(function (x) { return x !== back[0]; })) out = Object.assign({}, out, { reverseLabel: null });
        } else {
          /* 성별만 채웠을 때 갈리면 성별이, 손위 · 손아래만 채웠을 때 갈리면 차례가 모자란 것 */
          var vary = function (rs) { var a = rs.map(function (r) { return r ? lab(r) : null; }); return a.some(function (x) { return x !== a[0]; }); };
          needG = unkG && vary(each(gTrials));
          needO = (unkO && vary(opts)) || (!!out.wide && (unkO || !needG));
        }
      }
      return { row: out, cx: cx, needsOrder: needO, needsGender: needG };
    }
    function lab(r) { return r.showRef ? r.refLabel : r.callLabel; }

    function fill(text, me, t, chon) {
      if (text == null) return null;
      var bad = false;
      var out = String(text).replace(/\{(이름|성|자녀|촌)\}/g, function (_, k) {
        if (k === '촌') return chonWord(chon || 0);
        if (k === '이름') return given(t.name) || (bad = true, '');
        if (k === '성') return surname(t.name) || (bad = true, '');
        var kids = me.down.filter(function (c) { return c.name; }).slice().sort(function (a, b) { return cmpSib(a, b) === 'older' ? -1 : cmpSib(a, b) === 'younger' ? 1 : 0; });
        return kids.length ? given(kids[0].name) : (bad = true, '');
      });
      return bad ? null : out;
    }
    function firstAlt(row, me, t, chon) {
      var l = row.altLabel == null ? [] : [].concat(row.altLabel);
      for (var i = 0; i < l.length; i++) { var x = fill(l[i], me, t, chon); if (x) return x; }
      return null;
    }

    function sideOf(me, s) {
      var a = s.toks[0], b = s.toks[1];
      if (a.t === 'sp') return !b || b.t === 'down' ? 'home' : me.g === 'F' ? 'husband' : me.g === 'M' ? 'wife' : a.p.g === 'M' ? 'husband' : a.p.g === 'F' ? 'wife' : 'none';
      if (a.t === 'up' && b && !(b.t === 'sp' && s.toks.length === 2)) return a.p.g === 'M' ? 'paternal' : a.p.g === 'F' ? 'maternal' : 'none';
      return 'home';
    }

    /* 한쪽 방향만 셈한다(역호칭 없이) */
    function oneWay(aId, bId) {
      var k = aId + '\u0001' + bId; if (cache.has(k)) return cache.get(k);
      var me = P.get(aId), t = P.get(bId), out;
      if (me === t) out = { self: true };
      else {
        if (!scans.has(me)) scans.set(me, scan(me, false));
        var l = (scans.get(me).get(t) || []).map(shape).sort(better);
        if (l.length) {
          out = { s: l[0], r: resolve(me, l[0]), alts: [] };
          var keys = [l[0].toks.map(function (x) { return word(x, x.p.g, x.t === 'sib' ? cmpSib(x.p, x.a) : null); }).join('.')];
          l.slice(1).forEach(function (s) {
            var kk = s.toks.map(function (x) { return word(x, x.p.g, x.t === 'sib' ? cmpSib(x.p, x.a) : null); }).join('.');
            if (keys.indexOf(kk) < 0 && out.alts.length < 4) { keys.push(kk); out.alts.push(s); }
          });
        } else out = { none: true, ended: (scan(me, true).get(t) || []).some(function (e) { return e.ended; }) };
      }
      cache.set(k, out); return out;
    }
    function labelOf(aId, bId, opt) {
      var o = oneWay(aId, bId), me = P.get(aId), t = P.get(bId), row, x;
      if (o.self) return '나';
      if (o.none) return '';
      row = o.r.row;
      if (opt && opt.modern) { x = firstAlt(row, me, t, o.s.chon); if (x && x !== given(t.name)) return x; }
      return fill(opt && opt.mode === 'ref' ? row.refLabel : lab(row), me, t, o.s.chon) || fill(row.refLabel, me, t, o.s.chon) || '';
    }
    /** @returns {Kin|null} */
    function relate(aId, bId, opt) {
      if (check.errors.length || !P.has(aId) || !P.has(bId)) return null;
      var o = oneWay(aId, bId), me = P.get(aId), t = P.get(bId), base = { meId: aId, targetId: bId, label: labelOf(aId, bId, opt), reverseLabel: labelOf(bId, aId, opt), altLabel: null, needsOrder: false, needsGender: false, ended: false, path: [], alternatives: [], description: '', note: '', verified: false, tableReverse: null };
      if (o.self) return Object.assign(base, { callLabel: '나', refLabel: '나', formal: '나', chon: 0, relationClass: 'self', legalKin: false, source: 'none', side: 'home' });
      if (o.none) return Object.assign(base, { callLabel: '', refLabel: '', formal: '', chon: null, relationClass: 'none', legalKin: false, source: 'none', side: 'none', ended: o.ended });
      var s = o.s, row = o.r.row, back = oneWay(bId, aId), f = function (x) { return fill(x, me, t, s.chon); };
      return Object.assign(base, {
        callLabel: f(row.callLabel) || f(row.refLabel), refLabel: f(row.refLabel), formal: f(row.formal) || f(row.refLabel), altLabel: firstAlt(row, me, t, s.chon),
        reverseCallLabel: fill(back.r.row.callLabel, t, me, s.chon), reverseNeedsOrder: back.r.needsOrder,
        chon: s.chon, relationClass: s.cls, legalKin: s.cls === 'spouse' || (s.cls === 'blood' && s.chon <= 8) || (s.cls === 'inlaw' && s.chon <= 4),   /* 제777조 */
        source: row.generic ? 'generic' : 'table', note: row.note, verified: row.verified, wide: !!row.wide, key: row.key || null,
        needsOrder: o.r.needsOrder, needsGender: o.r.needsGender, side: sideOf(me, s),
        path: s.toks.map(function (x) { return word(x, x.p.g, x.t === 'sib' ? cmpSib(x.p, x.a) : null); }), description: describe(s),
        half: s.cls === 'blood' && s.toks.length === 1 && s.toks[0].t === 'sib' && me.up.length > 1 && t.up.length > 1 && !sameParents(me, t),
        tableReverse: row.generic ? null : pickReverse(row.reverseLabel, me, t),
        alternatives: o.alts.map(function (x) { var r = resolve(me, x).row; return { label: fill(lab(r), me, t, x.chon), refLabel: fill(r.refLabel, me, t, x.chon), chon: x.chon, relationClass: x.cls, description: describe(x) }; })
      });
    }
    /* 표에 손으로 적은 역호칭에서, 내 처지에 맞는 말을 고른다(견주는 시험에 씀) */
    function pickReverse(rev, me, t) {
      if (rev == null || typeof rev === 'string') return rev;
      var age = cmpYear(me, t), k;
      for (k in rev) if (has(rev, k)) if (k === me.g || k === (isMarried(me) ? 'married' : 'single') || (k === 'ageYounger' && age === 'younger') || (k === 'age?' && age === '?') || k === 'else') return pickReverse(rev[k], me, t);
      return null;
    }
    function relateAll(aId, opt) { var m = new Map(); P.forEach(function (_, id) { var r = relate(aId, id, opt); if (r) m.set(id, r); }); return m; }

    return { check: check, persons: data.persons || [], relations: data.relations || [], relate: relate, relateAll: relateAll, label: function (a, b, o) { return P.has(a) && P.has(b) ? labelOf(a, b, o) : ''; } };
  }

  /** 서버(my_kin_tree)가 보내는 묶음을 이 셈의 꼴로 바꾼다. 날짜는 오지 않고 태어난 차례(r)만 온다 */
  function fromServer(d) {
    d = d || {};
    return {
      me: d.me,
      persons: (d.people || []).map(function (p) { var o = { id: p.n, name: p.name || '', gender: p.sex || null }; if (p.r != null) o.birthRank = p.r; if (p.o != null) o.birthOrder = p.o; if (p.m) o.married = true; return o; }),
      relations: (d.couples || []).map(function (c) { return { type: 'SPOUSE', personA: c.a, personB: c.b }; })
        .concat((d.parents || []).map(function (l) { return { type: 'PARENT_CHILD', parentId: l.p, childId: l.c, subtype: l.k === 's' ? 'step' : l.k === 'a' ? 'adoptive' : 'biological' }; }))
    };
  }

  var api = { fromServer: fromServer, create: create, validate: validate, chonWord: chonWord };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WPKin = api;
})(typeof window !== 'undefined' ? window : globalThis);
