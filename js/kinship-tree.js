/* kinship-tree.js — 가계도 그림 (2026-12-26)
 *  · 세대마다 한 줄, 부부는 나란히, 부모와 자녀는 꺾은 선으로 잇는다. 누르면 그분이 기준이 되어 모든 호칭을 다시 셈한다.
 *  · 카드에는 이름과 호칭만 적는다. 생년 · 성별 · 구별 번호는 그림(SVG)의 어디에도 넣지 않는다.
 *    촌수와 구분은 showChon: true 일 때만 적는다(처음 값 false).
 *  · 아무것도 저장하거나 보내지 않는다. 그림 저장은 사용자가 단추를 눌렀을 때 그 기기에만 내려받는다.
 *  쓰는 법   var t = WPKinTree.mount(칸, { persons, relations }, { me: 구별번호, onSelect: function (id) {} });
 *            t.setMe(id) · t.setFilter('paternal') · t.fit() · t.toSVG() · t.destroy()
 *            옵션: showChon(false) · labelMode('ref' 가리키는 말 | 'call' 부르는 말) · modern(false, 2020년 자료의 대안 말)
 *                  save(['svg','png'] 저장 단추) · maxHeight(620)
 */
(function (root) {
  'use strict';
  var KIN = root.WPKin || (typeof require === 'function' ? require('./kinship.js') : null);
  var W = 120, H = 54, HC = 70, MATE = 22, GAP = 18, LANE = 11, TOP = 24, PAD = 24;
  var FONT = "'Pretendard Variable',Pretendard,'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif";
  function esc(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* ── 1. 세대별 자리 잡기 ── */
  function layout(K, opt) {
    var cardH = opt && opt.showChon ? HC : H, N = [], at = new Map(), fams = new Map(), i;
    K.persons.forEach(function (p) { var n = { i: N.length, id: p.id, name: p.name || '', g: p.gender === 'M' ? 0 : 1, y0: p.birthRank != null ? +p.birthRank : p.birthDate ? +String(p.birthDate).replace(/\D/g, '').slice(0, 8) : (p.birthYear || 0) * 1e4, ord: p.birthOrder || 0, up: [], fam: [], mates: [], lv: 0, x: 0 }; at.set(p.id, n); N.push(n); });
    var par = N.map(function () { return []; }), step = [], couples = new Map();
    function pk(a, b) { return a.i < b.i ? a.i + '-' + b.i : b.i + '-' + a.i; }
    K.relations.forEach(function (r) {
      if (r.type !== 'PARENT_CHILD') return;
      var p = at.get(r.parentId), c = at.get(r.childId), sub = r.subtype || 'biological';
      if (sub === 'step') step.push([p, c]); else if (!par[c.i].some(function (x) { return x.p === p; })) par[c.i].push({ p: p, sub: sub });
    });
    step.forEach(function (s) { if (!par[s[1].i].length || par[s[1].i][0].sub === 'step') par[s[1].i].push({ p: s[0], sub: 'step' }); });
    N.forEach(function (c) {
      ['biological', 'adoptive', 'step'].forEach(function (s) {
        var ps = par[c.i].filter(function (x) { return x.sub === s; }).map(function (x) { return x.p; }).sort(function (a, b) { return a.i - b.i; }).slice(0, 2);
        if (!ps.length) return;
        var k = ps.map(function (p) { return p.i; }).join('-'), f = fams.get(k);
        if (!f) { fams.set(k, f = { ps: ps, kids: [] }); ps.forEach(function (p) { p.fam.push(f); }); if (ps.length === 2) couples.set(pk(ps[0], ps[1]), { a: ps[0], b: ps[1], fam: f }); }
        if (f.kids.indexOf(c) < 0) f.kids.push(c);
        c.up.push(f);
      });
    });
    K.relations.forEach(function (r) {
      if (r.type !== 'SPOUSE' || r.status === 'divorced') return;                 /* 자녀 없이 헤어진 사이는 잇지 않는다 */
      var a = at.get(r.personA), b = at.get(r.personB), k = pk(a, b);
      if (!couples.has(k)) couples.set(k, { a: a, b: b, fam: null });
    });
    fams = Array.from(fams.values()); couples = Array.from(couples.values());
    fams.forEach(function (f) { f.kids.sort(function (a, b) { return a.y0 - b.y0 || a.ord - b.ord || a.i - b.i; }); });

    /* 세대: 부부는 같은 줄, 자녀는 부모보다 아래. 부부를 같은 줄에 두면 앞뒤가 꼬이는 때만 그 부부는 따로 둔다 */
    var grp = N.map(function (_, j) { return j; });
    function g(j) { while (grp[j] !== j) j = grp[j]; return j; }
    function levels() {
      var lv = N.map(function () { return 0; }), ch = true, n = 0;
      while (ch) {
        if (n++ > N.length + 1) return null;
        ch = false;
        fams.forEach(function (f) { f.ps.forEach(function (p) { f.kids.forEach(function (c) { var a = g(p.i), b = g(c.i); if (lv[b] < lv[a] + 1) { lv[b] = lv[a] + 1; ch = true; } }); }); });
      }
      return lv;
    }
    couples.forEach(function (c) {
      var save = grp.slice(); grp[g(c.a.i)] = g(c.b.i);
      if (!levels()) { grp = save; return; }
      c.same = true; c.a.mates.push(c.b); c.b.mates.push(c.a);
    });
    var lv = levels() || N.map(function () { return 0; }), moved = true, guard = 0;
    while (moved && guard++ < N.length + 2) {                                        /* 부모가 없는 집은 자녀 바로 위로 내린다 */
      moved = false;
      var min = {}, hasUp = {};
      N.forEach(function (n) { if (n.up.length) hasUp[g(n.i)] = 1; });
      fams.forEach(function (f) { f.ps.forEach(function (p) { f.kids.forEach(function (c) { var a = g(p.i), v = lv[g(c.i)] - 1; min[a] = min[a] == null ? v : Math.min(min[a], v); }); }); });
      Object.keys(min).forEach(function (a) { if (!hasUp[a] && lv[a] < min[a]) { lv[a] = min[a]; moved = true; } });
    }
    N.forEach(function (n) { n.lv = lv[g(n.i)]; });

    /* 한 줄 안의 덩이: 부부로 이어진 사람들. 세대를 건너뛴 자녀에게는 지나갈 자리(빈 칸)를 둔다 */
    var depth = N.reduce(function (m, n) { return Math.max(m, n.lv + 1); }, 0), layers = [], units = [];
    for (i = 0; i < depth; i++) layers.push([]);
    N.forEach(function (n) {
      if (n.unit) return;
      var mem = [], q = [n], seen = new Set([n]);
      while (q.length) { var x = q.shift(); mem.push(x); x.mates.forEach(function (m) { if (!seen.has(m)) { seen.add(m); q.push(m); } }); }
      var start = mem.filter(function (m) { return m.mates.length < 2; }).sort(function (a, b) { return a.g - b.g || a.i - b.i; })[0] || mem[0], row = [], used = new Set();
      (function walk(m) {
        if (used.has(m)) return; used.add(m); row.push(m);
        m.mates.slice().sort(function (a, b) { return a.mates.length - b.mates.length; }).forEach(walk);
      })(start);
      var u = { mem: row, lv: n.lv, w: row.length * W + (row.length - 1) * MATE, x: 0 };
      row.forEach(function (m) { m.unit = u; }); units.push(u);
    });
    var links = [];
    fams.forEach(function (f) {
      f.lv = Math.max.apply(null, f.ps.map(function (p) { return p.lv; }));
      f.kids.forEach(function (c) {
        var l = { f: f, c: c, via: [] };
        for (var v = f.lv + 1; v < c.lv; v++) { var d = { dummy: true, name: '', up: [], fam: [], mates: [], lv: v }; d.unit = { mem: [d], lv: v, w: 12, x: 0, dummy: true }; units.push(d.unit); l.via.push(d); }
        links.push(l);
      });
    });

    /* 처음 차례: 윗세대부터 나이순으로 내려가며 놓는다 */
    var put = new Set();
    function place(u) { if (put.has(u)) return; put.add(u); layers[u.lv].push(u); }
    function down(n) {
      if (n.done) return; n.done = true; place(n.unit);
      n.unit.mem.forEach(function (m) {
        if (!m.dummy && !m.done) { m.done = true; }
        m.fam.forEach(function (f) { f.kids.forEach(function (c) { links.forEach(function (l) { if (l.f === f && l.c === c) l.via.forEach(function (d) { place(d.unit); }); }); down(c); }); });
      });
    }
    N.filter(function (n) { return !n.up.length; }).sort(function (a, b) { return a.lv - b.lv || a.y0 - b.y0 || a.i - b.i; }).forEach(function (n) { if (n.unit.mem.every(function (m) { return !m.up.length; })) down(n); });
    N.forEach(down);

    /* 차례 다듬기: 선이 엇갈리는 수를 줄인다 */
    function flat() { layers.forEach(function (l) { var k = 0; l.forEach(function (u) { u.mem.forEach(function (m) { m.pos = k++; }); k += .2; }); }); }
    function segsOf() {
      var out = layers.map(function () { return []; });
      links.forEach(function (l) {
        var a = 0, chain = l.via.concat(l.c); l.f.ps.forEach(function (p) { a += p.pos; }); a /= l.f.ps.length;
        chain.forEach(function (n, j) { out[l.f.lv + j].push([j ? chain[j - 1].pos : a, n.pos, l.f]); });
      });
      return out;
    }
    function cost() {
      flat(); var c = 0;
      segsOf().forEach(function (s) { for (var a = 0; a < s.length; a++) for (var b = a + 1; b < s.length; b++) { if (s[a][2] !== s[b][2] && (s[a][0] - s[b][0]) * (s[a][1] - s[b][1]) < 0) c += 10; if (s[a][2] !== s[b][2]) continue; } });
      fams.forEach(function (f) {
        for (var a = 1; a < f.kids.length; a++) if (f.kids[a].pos < f.kids[a - 1].pos && f.kids[a].lv === f.kids[a - 1].lv) c += 1;
        var mid = 0, m2 = 0; f.ps.forEach(function (p) { mid += p.pos / f.ps.length; }); f.kids.forEach(function (k) { m2 += Math.abs(k.pos - mid); }); c += m2 * .02;
      });
      return c;
    }
    function snap() { return layers.map(function (l) { return l.map(function (u) { return [u, u.mem.slice()]; }); }); }
    function back(s) { layers = s.map(function (l) { return l.map(function (x) { x[0].mem = x[1].slice(); return x[0]; }); }); }
    function sweep(dn) {
      flat();
      var ls = layers.map(function (_, j) { return j; }); if (!dn) ls.reverse();
      ls.forEach(function (j) {
        layers[j].forEach(function (u, k) {
          var s = 0, n = 0;
          links.forEach(function (l) {
            var chain = l.via.concat(l.c), a = l.f.ps.reduce(function (t, p) { return t + p.pos; }, 0) / l.f.ps.length;
            chain.forEach(function (c, q) {
              if (dn && c.unit === u) { s += q ? chain[q - 1].pos : a; n++; }
              if (!dn && (q ? chain[q - 1].unit === u : l.f.ps[0].unit === u)) { s += c.pos; n++; }
            });
          });
          u.key = n ? s / n : u.mem[0].pos; u.k = k;
        });
        layers[j].sort(function (a, b) { return a.key - b.key || a.k - b.k; }); flat();
      });
    }
    function polish() {
      var best = cost(), ok = true, t = 0;
      while (ok && t++ < 12) {
        ok = false;
        layers.forEach(function (l) {
          for (var a = 0; a < l.length; a++) {
            var c, u = l[a];
            if (u.mem.length > 1) { u.mem.reverse(); c = cost(); if (c < best - 1e-9) { best = c; ok = true; } else u.mem.reverse(); }
            for (var span = 1; span <= 3 && a + span < l.length; span++) { l.splice(a, 1); l.splice(a + span, 0, u); c = cost(); if (c < best - 1e-9) { best = c; ok = true; u = l[a]; } else { l.splice(a + span, 1); l.splice(a, 0, u); } }
          }
        });
      }
      return best;
    }
    if (N.length > 1) {
      var bestC = polish(), bestS = snap();
      for (i = 0; i < 6 && bestC >= 1; i++) { sweep(i % 2 === 0); var c1 = N.length > 160 ? cost() : polish(); if (c1 < bestC - 1e-9) { bestC = c1; bestS = snap(); } }
      back(bestS);
    }

    /* 가로 자리: 차례를 지키면서 부모는 자녀의 가운데로, 자녀는 부모의 아래로 */
    function off(m) { return m.unit.mem.indexOf(m) * (W + MATE) + (m.dummy ? 6 : W / 2); }
    function cx(m) { return m.unit.x + off(m); }
    function mid(f) { var a = f.ps.map(cx).sort(function (a, b) { return a - b; }); return a.length > 1 ? (a[0] + a[1]) / 2 : a[0]; }
    function space(a, b) { return a.dummy || b.dummy ? 12 : GAP; }
    function settle(l, want) {                                                       /* 바라는 자리에서 가장 덜 벗어나게 밀어 놓기 */
      var acc = 0, blocks = [];
      l.forEach(function (u, k) {
        if (k) acc += l[k - 1].w + space(l[k - 1], u);
        var b = { s: want[k] - acc, n: 1, from: k }; blocks.push(b); u.acc = acc;
        while (blocks.length > 1 && blocks[blocks.length - 2].s / blocks[blocks.length - 2].n > blocks[blocks.length - 1].s / blocks[blocks.length - 1].n) { var z = blocks.pop(), y = blocks[blocks.length - 1]; y.s += z.s; y.n += z.n; }
      });
      var k = 0; blocks.forEach(function (b) { for (var j = 0; j < b.n; j++) { l[k].x = b.s / b.n + l[k].acc; k++; } });
    }
    layers.forEach(function (l) { settle(l, l.map(function () { return 0; })); });
    for (i = 0; i < 80; i++) (i % 2 ? layers.slice().reverse() : layers).forEach(function (l) {
      settle(l, l.map(function (u) {
        var s = 0, n = 0;
        links.forEach(function (k) {
          var chain = k.via.concat(k.c);
          chain.forEach(function (c, q) { if (c.unit === u) { s += (q ? cx(chain[q - 1]) : mid(k.f)) - off(c); n++; } if (q && chain[q - 1].unit === u) { s += cx(c) - off(chain[q - 1]); n++; } });
        });
        u.mem.forEach(function (m) { m.fam.forEach(function (f) { if (f.ps[0] !== m) return; var t = 0; f.kids.forEach(function (c) { var l0 = links.filter(function (z) { return z.f === f && z.c === c; })[0]; t += cx(l0.via[0] || c); }); s += (t / f.kids.length - mid(f) + u.x) * 2; n += 2; }); });
        return n ? s / n : u.x;
      }));
    });
    var minX = Infinity, maxX = -Infinity;
    units.forEach(function (u) { minX = Math.min(minX, u.x); maxX = Math.max(maxX, u.x + u.w); });
    units.forEach(function (u) { u.x = Math.round(u.x - minX + PAD); });
    var width = N.length ? maxX - minX + PAD * 2 : PAD * 2;

    /* 선: 줄과 줄 사이에서 겹치는 가로선은 높이를 달리한다 */
    var gaps = layers.map(function () { return []; }), under = layers.map(function () { return 0; });
    couples.forEach(function (c) {
      if (!c.same) return;
      var a = c.a.unit.mem.indexOf(c.a), b = c.b.unit.mem.indexOf(c.b); c.next = Math.abs(a - b) === 1;
      if (!c.next) c.sub = under[c.a.lv]++;                                          /* 나란히 설 수 없는 둘째 · 셋째 배우자는 카드 아래로 잇는다 */
    });
    fams.forEach(function (f) {
      var c = couples.filter(function (x) { return x.fam === f; })[0];
      f.cp = c; f.px = mid(f);
      gaps[f.lv].push({ f: f, tops: f.kids.map(function (k) { var l = links.filter(function (z) { return z.f === f && z.c === k; })[0]; return l.via[0] || k; }), px: f.px });
    });
    links.forEach(function (l) { l.via.forEach(function (d, q) { gaps[d.lv].push({ f: l.f, pass: d, tops: [l.via[q + 1] || l.c], px: cx(d) }); }); });
    gaps.forEach(function (gs) {
      gs.forEach(function (b) { b.xs = b.tops.map(cx); });
      /* 부모에게서 내려오는 세로선이 다른 집 자녀의 세로선과 한 줄로 겹치면 조금 비킨다 */
      gs.forEach(function (b) {
        if (b.pass) return;
        var room = b.f.ps.length === 1 ? 40 : b.f.cp && b.f.cp.next ? MATE / 2 - 4 : 40, x0 = b.px, own = b.xs.filter(function (x) { return Math.abs(x - x0) < 5; })[0];
        if (own != null && Math.abs(own - x0) <= room) x0 = own;
        var free = function (x) { return gs.every(function (o) { return o === b || (o.xs.every(function (z) { return Math.abs(z - x) >= 4; }) && Math.abs(o.px - x) >= 4); }); };
        for (var d = 0; d <= room; d += 1) { if (free(x0 + d)) { b.px = x0 + d; return; } if (free(x0 - d)) { b.px = x0 - d; return; } }
      });
      gs.forEach(function (b) { b.lo = Math.min.apply(null, b.xs.concat(b.px)); b.hi = Math.max.apply(null, b.xs.concat(b.px)); b.flat = b.hi - b.lo < 1; });
      var bars = gs.filter(function (b) { return !b.flat; }).sort(function (a, b) { return a.lo - b.lo || a.hi - b.hi; });
      function hits(a, b) { return a.lo < b.hi + 10 && b.lo < a.hi + 10; }
      bars.forEach(function (b) { b.lane = 0; while (bars.some(function (o) { return o !== b && o.lane === b.lane && o.set && hits(o, b); })) b.lane++; b.set = true; });
      function crossings() {
        var n = 0;
        bars.forEach(function (b) { gs.forEach(function (o) { if (o === b) return; var L = o.flat ? null : o.lane; if (o.px > b.lo && o.px < b.hi && (L == null || L > b.lane)) n++; if (L != null) o.xs.forEach(function (x) { if (x > b.lo && x < b.hi && L < b.lane) n++; }); }); });
        return n;
      }
      var cur = crossings(), better = true, t = 0, top = bars.reduce(function (m, b) { return Math.max(m, b.lane); }, 0);
      while (better && t++ < 8) {
        better = false;
        bars.forEach(function (b) { for (var L = 0; L <= top; L++) { var was = b.lane; if (L === was) continue; var clash = bars.filter(function (o) { return o !== b && o.lane === L && hits(o, b); }); b.lane = L; clash.forEach(function (o) { o.lane = was; }); var fine = clash.every(function (o) { return bars.every(function (z) { return z === o || z.lane !== o.lane || !hits(z, o); }); }), c = fine ? crossings() : Infinity; if (c < cur) { cur = c; better = true; } else { b.lane = was; clash.forEach(function (o) { o.lane = L; }); } } });
      }
      gs.lanes = bars.reduce(function (m, b) { return Math.max(m, b.lane + 1); }, 0);
    });
    var y = PAD, ys = [];
    layers.forEach(function (_, j) { ys.push(y); y += cardH + (j < depth - 1 || under[j] ? TOP + under[j] * 8 + Math.max(0, (gaps[j].lanes || 0) - 1) * LANE + 22 : 0); });
    var lines = [];
    function line(own, x1, y1, x2, y2) { if (x1 !== x2 || y1 !== y2) lines.push({ own: own, x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2) }); }
    couples.forEach(function (c, k) {
      c.who = [c.a.i, c.b.i];
      var a = cx(c.a) < cx(c.b) ? c.a : c.b, b = a === c.a ? c.b : c.a, own = c.fam || c;
      if (!c.same) { line(own, cx(a) + W / 2, ys[a.lv] + cardH / 2, cx(b) - W / 2, ys[b.lv] + cardH / 2); return; }
      if (c.next) line(own, cx(a) + W / 2, ys[a.lv] + cardH / 2, cx(b) - W / 2, ys[a.lv] + cardH / 2);
      else { var yy = ys[a.lv] + cardH + 8 + c.sub * 8, sh = 14 + c.sub * 6; line(own, cx(a) + sh, ys[a.lv] + cardH, cx(a) + sh, yy); line(own, cx(b) - sh, ys[a.lv] + cardH, cx(b) - sh, yy); line(own, cx(a) + sh, yy, cx(b) - sh, yy); c.yy = yy; }
    });
    gaps.forEach(function (gs, j) {
      gs.forEach(function (b) {
        var f = b.f, from = b.pass ? ys[j] : f.cp && f.cp.same ? (f.cp.next ? ys[j] + cardH / 2 : f.cp.yy) : ys[j] + cardH, by = ys[j] + cardH + TOP + under[j] * 8 + (b.lane || 0) * LANE;
        if (b.flat) { line(f, b.px, from, b.px, ys[j + 1]); return; }
        line(f, b.px, from, b.px, by); line(f, b.lo, by, b.hi, by);
        b.xs.forEach(function (x) { line(f, x, by, x, ys[j + 1]); });
      });
    });
    lines.forEach(function (l) { l.who = l.own.ps ? l.own.ps.concat(l.own.kids).map(function (n) { return n.i; }) : l.own.who; l.fam = fams.indexOf(l.own); if (l.fam < 0) l.fam = 'c' + couples.indexOf(l.own); delete l.own; });
    return {
      nodes: N.map(function (n) { return { id: n.id, name: n.name, gen: n.lv, x: cx(n) - W / 2, y: ys[n.lv], w: W, h: cardH }; }),
      couples: couples.map(function (c) { return { a: c.a.i, b: c.b.i, adjacent: !!c.next }; }), lines: lines, width: r1(width), height: r1(y + PAD), generations: depth
    };
  }

  /* ── 2. 그리기 ── */
  function textW(s, size) { var w = 0; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); w += c > 0x2E7F ? 1 : c === 32 ? .3 : c >= 65 && c <= 90 ? .7 : .57; } return w * size; }
  function fitText(s, max, size, least) {
    s = String(s || '');
    while (size > least && textW(s, size) > max) size -= .5;
    if (textW(s, size) > max) { while (s.length > 1 && textW(s + '…', size) > max) s = s.slice(0, -1); s += '…'; }
    return { s: s, size: size };
  }
  var CLS = { spouse: '배우자', blood: '혈족', inlaw: '인척', nonkin: '사돈' };
  function inFilter(f, k) {
    if (!f || f === 'all' || k.relationClass === 'self') return true;
    if (f === 'inlaw') return k.relationClass === 'inlaw';
    if (f === 'sadon') return k.relationClass === 'nonkin';
    if (k.side === f) return true;
    return (f === 'paternal' && k.path.length === 1 && k.path[0] === 'father') || (f === 'maternal' && k.path.length === 1 && k.path[0] === 'mother') || ((f === 'husband' || f === 'wife') && k.relationClass === 'spouse');
  }
  function draw(K, L, me, opt) {
    var kin = K.relateAll(me, { mode: opt.labelMode || 'ref', modern: opt.modern }), on = L.nodes.map(function (n) { return inFilter(opt.filter, kin.get(n.id) || { path: [] }); });
    var out = '<g fill="none" stroke="#8A8A86" stroke-width="1.4" stroke-linecap="square">';
    L.lines.forEach(function (l) { out += '<path d="M' + l.x1 + ' ' + l.y1 + 'L' + l.x2 + ' ' + l.y2 + '"' + (l.who.filter(function (i) { return on[i]; }).length > 1 ? '' : ' opacity=".2"') + '/>'; });
    out += '</g>';
    L.nodes.forEach(function (n, i) {
      var k = kin.get(n.id), self = n.id === me, lab = self ? '나' : k ? k.label : '', nm = fitText(n.name || (lab ? '' : '이름 없음'), n.w - 14, 15, 11), lb = fitText(lab, n.w - 12, 13, 10), c = n.x + n.w / 2, sub = '';
      if (opt.showChon && k && !self) sub = [k.chon ? k.chon + '촌' : '', k.relationClass === 'nonkin' && !/^사/.test(k.callLabel) ? '' : CLS[k.relationClass] || ''].filter(Boolean).join(' · ');
      out += '<g class="wpk-node"' + (opt.live ? ' role="button" tabindex="0" aria-pressed="' + self + '" aria-label="' + esc([n.name || (lab ? '' : '이름 없음'), lab].filter(Boolean).join(', ') + (self ? '' : '. 누르면 이분을 기준으로 봅니다')) + '"' : '') + (on[i] ? '' : ' opacity=".22"') + '>' +
        '<rect x="' + r1(n.x) + '" y="' + r1(n.y) + '" width="' + n.w + '" height="' + n.h + '" rx="2" fill="' + (self ? '#111111' : '#FFFFFF') + '" stroke="' + (self ? '#111111' : '#BDBCB8') + '"/>' +
        (!nm.s ? '' : '<text x="' + r1(c) + '" y="' + r1(n.y + (lab ? 23 : 32)) + '" font-size="' + nm.size + '" font-weight="600" fill="' + (self ? '#FFFFFF' : '#111111') + '">' + esc(nm.s) + '</text>') +
        (lab ? '<text x="' + r1(c) + '" y="' + r1(n.y + (nm.s ? 42 : 32)) + '" font-size="' + lb.size + '" fill="' + (self ? '#FFFFFF' : '#555555') + '">' + esc(lb.s) + '</text>' : '') +
        (sub ? '<text x="' + r1(c) + '" y="' + r1(n.y + 60) + '" font-size="11" fill="#6F6E6B">' + esc(sub) + '</text>' : '') + '</g>';
    });
    return { body: out, kin: kin };
  }
  function svg(K, me, opt) {
    opt = Object.assign({}, opt, { live: false });
    var L = layout(K, opt), d = draw(K, L, me, opt);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + L.width + '" height="' + L.height + '" viewBox="0 0 ' + L.width + ' ' + L.height + '" font-family="' + esc(FONT) + '" text-anchor="middle"><rect width="100%" height="100%" fill="#FFFFFF"/>' + d.body + '</svg>';
  }

  /* ── 3. 화면에 얹기 ── */
  var CSS = '.wpk{border:1px solid #E1E0DD;border-radius:2px;background:#fff;color:#111;font-family:' + FONT + '}' +
    '.wpk-bar{display:flex;flex-wrap:wrap;gap:6px;padding:10px;border-bottom:1px solid #E6E5E1;align-items:center}' +
    '.wpk-bar button{font:inherit;font-size:.86rem;min-height:40px;min-width:40px;padding:6px 12px;border:1px solid #D9D8D5;border-radius:2px;background:#fff;color:#111;cursor:pointer}' +
    '.wpk-bar button[aria-pressed="true"]{background:#111;border-color:#111;color:#fff}.wpk-bar button:focus-visible{outline:2px solid #111;outline-offset:2px}' +
    '.wpk-sp{flex:1 1 0}.wpk-box{overflow:hidden}.wpk-box svg{display:block;width:100%;height:100%;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}' +
    '.wpk-node{cursor:pointer;outline:none}.wpk-node:hover rect{stroke:#111}.wpk-node:focus-visible rect{stroke:#111;stroke-width:3}.wpk-msg{padding:16px;font-size:.92rem}.wpk-err{padding:0 12px 10px;margin:0;font-size:.86rem;color:#A33A2A}.wpk-err:empty{display:none}@media(max-width:640px){.wpk-sp{flex:0 0 100%}.wpk-bar button{padding:6px 10px;font-size:.82rem}}';
  function mount(el, data, opt) {
    opt = Object.assign({ showChon: false, labelMode: 'ref', modern: false, filter: 'all', live: true, save: ['svg', 'png'], maxHeight: 620 }, opt);
    var doc = el.ownerDocument, win = doc.defaultView, K = data && data.relate ? data : KIN.create(data), me = opt.me, view = { x: 0, y: 0, s: 1 }, off = [];
    if (!doc.getElementById('wpk-css')) { var st = doc.createElement('style'); st.id = 'wpk-css'; st.textContent = CSS; doc.head.appendChild(st); }
    if (K.check.errors.length || !K.persons.length) {
      el.innerHTML = '<div class="wpk"><div class="wpk-msg" role="alert">' + (K.check.errors.length ? '가족 연결에 바로잡을 곳이 있어 가계도를 그리지 못했습니다.' : '아직 이어진 가족이 없습니다.') + '</div></div>';
      return { ok: false, check: K.check, setMe: function () { }, setFilter: function () { }, fit: function () { }, toSVG: function () { return ''; }, destroy: function () { el.innerHTML = ''; } };
    }
    if (!K.persons.some(function (p) { return p.id === me; })) me = K.persons[0].id;
    var L = layout(K, opt), last, first = me;
    el.innerHTML = '<div class="wpk"><div class="wpk-bar" role="toolbar" aria-label="가계도 보기"></div><p class="wpk-err" role="alert"></p><div class="wpk-box"><svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="가계도" text-anchor="middle"><g class="wpk-in"></g></svg></div></div>';
    var bar = el.querySelector('.wpk-bar'), box = el.querySelector('.wpk-box'), S = el.querySelector('svg'), IN = el.querySelector('.wpk-in'), errEl = el.querySelector('.wpk-err');
    S.setAttribute('font-family', FONT);
    function on(t, e, f, o) { t.addEventListener(e, f, o); off.push(function () { t.removeEventListener(e, f, o); }); }
    function size() { var r = S.getBoundingClientRect(); return { w: r.width || 800, h: r.height || 500, l: r.left, t: r.top }; }
    /* 칸 높이는 그림에 맞춘다. 그림이 위아래로 다 들어가면 세로로 미는 손짓은 화면을 넘기는 데 쓴다(휴대폰에서 갇히지 않게) */
    function fitBox() { var vh = win.innerHeight || 800; box.style.height = Math.round(Math.max(200, Math.min(L.height * (size().w < 520 ? .86 : 1) + 8, opt.maxHeight, vh * .7))) + 'px'; }
    function apply() {
      var z = size(), m = 60;
      view.x = Math.min(z.w - m, Math.max(m - L.width * view.s, view.x)); view.y = L.height * view.s <= z.h + 1 ? (z.h - L.height * view.s) / 2 : Math.min(z.h - m, Math.max(m - L.height * view.s, view.y));
      IN.setAttribute('transform', 'translate(' + r1(view.x) + ' ' + r1(view.y) + ') scale(' + Math.round(view.s * 1000) / 1000 + ')');
      S.style.touchAction = L.height * view.s <= z.h + 1 ? 'pan-y' : 'none';
    }
    function node(id) { return L.nodes.filter(function (n) { return n.id === id; })[0]; }
    function minS() { var z = size(); return Math.min(1, z.w / L.width, z.h / L.height) * .98; }
    function zoom(k, x, y) { var z = size(), s = Math.max(Math.min(minS(), .3), Math.min(2.5, view.s * k)); if (x == null) { x = z.w / 2; y = z.h / 2; } view.x = x - (x - view.x) * s / view.s; view.y = y - (y - view.y) * s / view.s; view.s = s; apply(); }
    function fit() { var z = size(); view.s = minS(); view.x = (z.w - L.width * view.s) / 2; view.y = (z.h - L.height * view.s) / 2; apply(); }
    function home() { var z = size(), n = node(me); view.s = Math.max(minS(), Math.min(1, z.w < 520 ? .86 : 1)); view.x = L.width * view.s <= z.w ? (z.w - L.width * view.s) / 2 : z.w / 2 - (n.x + n.w / 2) * view.s; view.y = L.height * view.s <= z.h ? (z.h - L.height * view.s) / 2 : z.h / 2 - (n.y + n.h / 2) * view.s; apply(); }
    function sides() {
      var g = (K.persons.filter(function (p) { return p.id === me; })[0] || {}).gender, a = [['all', '전체'], ['paternal', '친가'], ['maternal', '외가']];
      if (g !== 'M') a.push(['husband', '시가']); if (g !== 'F') a.push(['wife', '처가']);
      var kin = K.relateAll(me);
      a = a.concat([['inlaw', '인척'], ['sadon', '사돈']]).filter(function (x) {                /* 볼 분이 있는 단추만 */
        if (x[0] === 'all') return true; var n = 0; kin.forEach(function (k) { if (k.relationClass !== 'self' && k.relationClass !== 'none' && inFilter(x[0], k)) n++; }); return n > 0;
      });
      return a.length > 1 ? a : [];
    }
    function paintBar() {
      var f = sides(); if (!f.some(function (x) { return x[0] === opt.filter; })) opt.filter = 'all';
      bar.innerHTML = f.map(function (x) { return '<button type="button" data-f="' + x[0] + '" aria-pressed="' + (opt.filter === x[0]) + '">' + x[1] + '</button>'; }).join('') + '<span class="wpk-sp"></span>' +
        [['out', '−', '작게'], ['in', '+', '크게'], ['fit', '한눈에', ''], ['me', '나에게로', ''], ['svg', opt.save.length > 1 ? 'SVG 저장' : '그림 저장', ''], ['png', opt.save.length > 1 ? 'PNG 저장' : '그림 저장', '']].filter(function (x) { return (x[0] !== 'svg' && x[0] !== 'png') || opt.save.indexOf(x[0]) >= 0; }).map(function (x) { return '<button type="button" data-a="' + x[0] + '"' + (x[2] ? ' aria-label="' + x[2] + '"' : '') + '>' + x[1] + '</button>'; }).join('');
    }
    function paint() { last = draw(K, L, me, opt); IN.innerHTML = last.body; }
    function setMe(id, focus) {
      if (!node(id)) return; me = id; paintBar(); paint();
      if (focus) { var e = IN.querySelectorAll('.wpk-node')[L.nodes.indexOf(node(id))]; if (e && e.focus) e.focus({ preventScroll: true }); }
      if (opt.onSelect) opt.onSelect(id, last.kin);
    }
    function idOf(t) { var g = t && t.closest ? t.closest('.wpk-node') : null; if (!g) return null; var i = Array.prototype.indexOf.call(IN.querySelectorAll('.wpk-node'), g); return i < 0 ? null : L.nodes[i].id; }
    function whole() { return svg(K, me, opt); }
    function save(blob, name) { var u = win.URL.createObjectURL(blob), a = doc.createElement('a'); a.href = u; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); win.setTimeout(function () { win.URL.revokeObjectURL(u); }, 4000); }
    /** @returns {Promise<Blob>} */
    function toPNG() {
      return new win.Promise(function (ok, no) {
        var img = new win.Image(), k = Math.min(2, 8000 / L.width, 8000 / L.height), u = win.URL.createObjectURL(new win.Blob([whole()], { type: 'image/svg+xml;charset=utf-8' }));
        img.onload = function () { var c = doc.createElement('canvas'); c.width = Math.round(L.width * k); c.height = Math.round(L.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); win.URL.revokeObjectURL(u); c.toBlob(function (b) { if (b) ok(b); else no(new Error('png')); }, 'image/png'); };
        img.onerror = function () { win.URL.revokeObjectURL(u); no(new Error('png')); };
        img.src = u;
      });
    }
    on(bar, 'click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var a = b.getAttribute('data-a'), f = b.getAttribute('data-f'); errEl.textContent = '';
      if (f) { opt.filter = f; Array.prototype.forEach.call(bar.querySelectorAll('[data-f]'), function (x) { x.setAttribute('aria-pressed', x === b); }); paint(); }
      else if (a === 'in') zoom(1.25); else if (a === 'out') zoom(.8); else if (a === 'fit') fit(); else if (a === 'me') { setMe(first); home(); }
      else if (a === 'svg') save(new win.Blob([whole()], { type: 'image/svg+xml;charset=utf-8' }), '가계도.svg');
      else if (a === 'png') { b.disabled = true; toPNG().then(function (x) { save(x, '가계도.png'); }, function () { errEl.textContent = '그림으로 저장하지 못했습니다.' + (opt.save.indexOf('svg') >= 0 ? ' SVG 저장을 써 보세요.' : ''); }).then(function () { b.disabled = false; }); }
    });
    /* 끌어 옮기기 · 두 손가락 확대 · 누르기 */
    var pts = new Map(), moved = 0, downId = null, dist = 0;
    function two() { var a = Array.from(pts.values()); return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; }
    on(S, 'pointerdown', function (e) { if (e.button) return; if (!pts.size) { moved = 0; downId = idOf(e.target); } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { dist = two(); moved = 99; } });
    on(win, 'pointermove', function (e) {
      var p = pts.get(e.pointerId); if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { view.x += dx; view.y += dy; apply(); } }
      else if (pts.size === 2) { var t = two(), z = size(); view.x += t.x - dist.x; view.y += t.y - dist.y; if (dist.d > 0) zoom(t.d / dist.d, t.x - z.l, t.y - z.t); dist = t; }
    });
    function up(e) { if (!pts.delete(e.pointerId)) return; if (!pts.size && e.type === 'pointerup' && moved <= 6 && downId != null) setMe(downId, true); if (!pts.size) downId = null; }
    on(win, 'pointerup', up); on(win, 'pointercancel', up);
    on(S, 'wheel', function (e) { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); var z = size(); zoom(Math.exp(-e.deltaY * .004), e.clientX - z.l, e.clientY - z.t); }, { passive: false });
    on(S, 'keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var id = idOf(e.target); if (id != null) { e.preventDefault(); setMe(id, true); } });
    on(IN, 'focusin', function (e) {
      var id = idOf(e.target), n = id != null && node(id), z = size(); if (!n || pts.size) return;
      var x = view.x + n.x * view.s, y = view.y + n.y * view.s, w = n.w * view.s, h = n.h * view.s;
      if (x < 8) view.x += 8 - x; else if (x + w > z.w - 8) view.x -= x + w - z.w + 8; if (y < 8) view.y += 8 - y; else if (y + h > z.h - 8) view.y -= y + h - z.h + 8; apply();
    });
    on(win, 'resize', function () { fitBox(); apply(); });
    paintBar(); paint(); fitBox(); home();
    /* 숨은 탭 안에서 그려졌으면 보일 때 자리를 다시 잡는다 */
    if (win.ResizeObserver) { var seen = S.getBoundingClientRect().width > 0, ro = new win.ResizeObserver(function () { var w = S.getBoundingClientRect().width > 0; if (w && !seen) { fitBox(); home(); } seen = w; }); ro.observe(el); off.push(function () { ro.disconnect(); }); }
    return { ok: true, check: K.check, setMe: function (id) { setMe(id); }, getMe: function () { return me; }, setFilter: function (f) { opt.filter = f; paintBar(); paint(); }, fit: fit, home: home, toSVG: whole, toPNG: toPNG, destroy: function () { off.forEach(function (f) { f(); }); el.innerHTML = ''; } };
  }

  var api = { mount: mount, layout: layout, svg: svg };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WPKinTree = api;
})(typeof window !== 'undefined' ? window : globalThis);
