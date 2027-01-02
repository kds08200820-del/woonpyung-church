/* david-duel-engine.js — 다윗의 돌 던지기 대결: 규칙과 물리. 화면 없이 돈다.
 * 같은 씨앗(seed)과 같은 던지기 목록이면 어느 기기에서든 같은 결과가 나온다(고정 시간 간격 · 씨앗 난수 · 반올림한 각도).
 * 던지기 한 번 = [번호, 각도, 힘, 돌 번호, x, y, 방향]. 힘 0 은 건너뛰기, 샘물은 힘 1. */
(function () {
  'use strict';
  var D = window.DUEL, W = 2600, H = 1100, CS = 4, GW = W / CS, GH = H / CS, G = 300, DT = 1 / 120;
  function rng(a) { a = a >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function trig(deg) { var r = deg * 3.141592653589793 / 180; return [Math.round(Math.cos(r) * 1e6) / 1e6, Math.round(Math.sin(r) * 1e6) / 1e6]; }
  function dist(a, b) { return Math.sqrt(a * a + b * b); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function by(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function line(pts) {   // 꺾은 점들을 부드럽게 이어 2칸 간격 높이로
    var out = [], j = 0; for (var x = 0; x <= W; x += 2) { while (j < pts.length - 2 && x > pts[j + 1][0]) j++; var a = pts[j], b = pts[j + 1], t = (x - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t); out.push(a[1] + (b[1] - a[1]) * s); } return out;
  }

  /* 한 사람의 수치: 무기 · 돌 · 장비 단계가 더해진 값 */
  function gear(p, id) { var g = by(D.GEAR, id), l = p.gear && p.gear[id] || 0; return g.base + g.per * l; }
  function weaponStat(w, l) { var v = w.v * (1 + D.UP.wV * l); return { v: v, range: Math.round(v * v / G), dmg: w.dmg * (1 + D.UP.wDmg * l), area: w.area, aim: w.aim, lo: w.lo, hi: w.hi, n: w.n2 || 1 }; }
  function stoneStat(s, l) { return { dmg: s.dmg * (1 + D.UP.sDmg * l), r: s.r * (1 + D.UP.sR * l), ammo: s.ammo, w: s.w, wind: s.wind, wall: s.wall, heal: s.heal ? s.heal + 4 * l : 0 }; }

  function Match(o) {
    var me = this, M = this.map = D.MAPS[o.map]; this.o = o; this.R = rng(o.seed); this.t = 0; this.turn = -1; this.ev = []; this.projs = []; this.fires = []; this.eagles = []; this.whirls = []; this.beasts = []; this.basket = null; this.over = false; this.winner = -1; this.wind = 0; this.busy = false; this.first = o.first || 0;
    this.grid = new Uint8Array(GW * GH); this.top = line(M.pts); this.ceil = M.ceil ? line(M.ceil) : null;
    var flat = function (x, hw) { var h = me.top[Math.round(x / 2)]; for (var i = Math.max(0, Math.round((x - hw - 46) / 2)); i <= Math.min(W / 2, Math.round((x + hw + 46) / 2)); i++) { var d = Math.abs(i * 2 - x) - hw, t = d <= 0 ? 1 : 1 - d / 46; t = t * t * (3 - 2 * t); me.top[i] = me.top[i] * (1 - t) + h * t; } };
    M.obj.forEach(function (b) { if (!b[2] && b[3] == null) flat(b[1], D.OBJ[b[0]].w / 2 + 4); }); M.sp.forEach(function (x) { flat(x, 34); });
    for (var gx = 0; gx < GW; gx++) { var x = gx * CS + 2, t = this.top[gx * 2 + 1], c = this.ceil ? this.ceil[gx * 2 + 1] : -1; for (var gy = 0; gy < GH; gy++) { var y = gy * CS + 2; if (y > t || y < c) this.grid[gy * GW + gx] = 1; } }
    (M.cut || []).forEach(function (e) { me.ell(e, 0); }); (M.add || []).forEach(function (e) { me.ell(e, 1); });
    this.objs = []; M.obj.forEach(function (b) { var k = D.OBJ[b[0]], y = me.ground(b[1]) - (b[2] || 0) * k.h; me.objs.push({ t: b[0], x: b[1], y: y, w: k.w, h: k.h, hp: k.hp, max: k.hp, vy: 0 }); });
    this.P = o.players.map(function (p, i) {
      var hp = (p.hp || 100) + (gear(p, 'vest') - 100), q = { i: i, name: p.name, im: p.im, x: M.sp[i], y: 0, dir: i ? -1 : 1, h: p.im === 'goliath' ? 124 : p.im === 'lion' ? 66 : /^guard/.test(p.im) ? 98 : 80, hw: p.im === 'goliath' ? 26 : 18, hp: hp, max: hp, w: by(D.WEAPONS, p.w), wl: p.wl || 0, mul: p.mul || 1, gear: p.gear || {}, bag: {}, sl: {}, order: p.st.slice(), ang: 45, pow: 0, vy: 0, fell: 0, dust: 0, salt: 0, dbl: 0, move: 0, hits: 0, shots: 0 };
      p.st.forEach(function (id) { var s = by(D.STONES, id), b = gear(p, 'bag'), l = p.sl && p.sl[id] || 0; q.sl[id] = l; q.bag[id] = s.ammo === 0 ? -1 : s.ammo + (l >= 3 ? 1 : 0) + (s.ammo === 1 ? (b >= 3 ? 1 : 0) : b); });
      q.y = me.ground(q.x); return q;
    });
    this.nextTurn();
  }
  var A = Match.prototype;
  A.say = function (k, o) { o = o || {}; o.k = k; this.ev.push(o); };
  A.ell = function (e, v) { var x0 = Math.max(0, Math.floor((e[0] - e[2]) / CS)), x1 = Math.min(GW - 1, Math.ceil((e[0] + e[2]) / CS)), y0 = Math.max(0, Math.floor((e[1] - e[3]) / CS)), y1 = Math.min(GH - 1, Math.ceil((e[1] + e[3]) / CS)); for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) { var a = (i * CS + 2 - e[0]) / e[2], b = (j * CS + 2 - e[1]) / e[3]; if (a * a + b * b <= 1) this.grid[j * GW + i] = v; } };
  A.solid = function (x, y) { if (y < 0 || x < 0 || x >= W) return false; if (y >= H - 12) return true; return this.grid[(y / CS | 0) * GW + (x / CS | 0)] === 1; };
  A.ground = function (x, from) { var y = from == null ? (this.ceil ? this.ceil[Math.round(clamp(x, 0, W) / 2)] + 12 : 0) : from; x = clamp(x, 0, W - 1); while (y < H && !this.solid(x, y)) y += 2; while (y > 0 && this.solid(x, y - 1)) y--; return y; };

  A.nextTurn = function () {
    if (this.over) return; var me = this, n = ++this.turn, M = this.map, R = this.R, q;
    this.cur = (this.first + n) % 2; q = this.P[this.cur]; q.move = q.salt ? 0 : gear(q, 'shoes'); q.blind = q.dust > 0; if (q.dust) q.dust--; if (q.salt) { q.salt--; }
    var mx = M.wind; this.wind = M.haz.indexOf('storm') >= 0 || n === 0 ? Math.round((R() * 2 - 1) * mx) : clamp(this.wind + Math.round((R() * 2 - 1) * 2.4), -mx, mx);
    this.eagles = []; this.whirls = [];
    if (M.haz.indexOf('eagle') >= 0) for (var i = 0; i < 2; i++) this.eagles.push({ x: 600 + R() * 1400, y: 120 + R() * 260, r: 34 });
    if (M.haz.indexOf('whirl') >= 0 && n % 2 === 0) this.whirlAt = 800 + R() * 1000; if (this.whirlAt) this.whirls.push({ x: this.whirlAt, w: 62 });
    if (n === 0) { if (M.haz.indexOf('sheep') >= 0) [0, 1, 2].forEach(function () { var x = 500 + R() * 1600; me.beasts.push({ t: 'sheep', x: x, y: me.ground(x), vy: 0, hp: 1 }); }); if (M.haz.indexOf('lion') >= 0) me.beasts.push({ t: 'lion', x: 1300, y: me.ground(1300), vy: 0, hp: 30, d: R() < .5 ? -1 : 1 }); }
    else this.beasts.forEach(function (b) { if (b.t === 'sheep') { b.x = clamp(b.x + (R() * 2 - 1) * 70, 420, 2180); b.y = me.ground(b.x); } else { b.x = clamp(b.x + b.d * 190, 120, 2480); b.y = me.ground(b.x); me.P.forEach(function (p) { if (Math.abs(p.x - b.x) < 100) { me.hurt(p, 12, 'lion'); b.d = -b.d; } }); } });
    if (n && n % 4 === 0 && !this.basket) { var bx = 500 + R() * 1600; this.basket = { x: bx, y: this.ground(bx), g: ['heal', 'double', 'more'][R() * 3 | 0] }; }
    if (M.haz.indexOf('rain') >= 0 && n > 1 && n % 3 === 0) { for (i = 0; i < 3; i++) { var rx = 250 + R() * 2100; this.projs.push({ x: rx, y: this.ceil ? this.ceil[Math.round(rx / 2)] + 24 : -120 - i * 160, vx: 0, vy: 40, own: -1, s: { id: 'rain', c: '#8B8378', s: 1.5 }, st: { dmg: 12, r: 46, w: 1, wind: 0, wall: 1 }, t: 1 }); } this.busy = true; this.say('rain'); }
    this.say('turn', { cur: this.cur });
  };
  A.hurt = function (p, d, why) { if (this.over || p.hp <= 0) return 0; d = Math.max(1, Math.round(d * (1 - gear(p, 'shield') / 100))); p.hp = Math.max(0, p.hp - d); this.say('hurt', { p: p.i, d: d, why: why }); return d; };

  /* 걷기: 한 걸음 2. 못 가면 false */
  A.walk = function (dir) {
    var p = this.P[this.cur], x = p.x + dir * 2; p.dir = dir; if (p.move < 2 || x < 24 || x > W - 24) return false;
    var y = p.y; if (this.solid(x, y - 9) || this.block(p, x, y - 4)) return false; while (this.solid(x, y - 1) && y > p.y - 9) y--; if (!this.solid(x, y + 1) && !this.onObj(x, y)) { var n = 0; while (n < 8 && !this.solid(x, y + 1) && !this.onObj(x, y)) { y++; n++; } }
    p.x = x; p.y = y; p.move -= 2; if (!this.solid(x, y + 1) && !this.onObj(x, y)) { this.busy = true; this.walkFall = true; } this.take(p); return true;
  };
  A.block = function (p, x, y) { return this.objs.some(function (o) { return x + p.hw - 8 > o.x - o.w / 2 && x - p.hw + 8 < o.x + o.w / 2 && y > o.y - o.h && y - p.h * .8 < o.y; }); };
  A.onObj = function (x, y, skip) { return this.objs.some(function (o) { return o !== skip && x > o.x - o.w / 2 - 6 && x < o.x + o.w / 2 + 6 && y >= o.y - o.h - 1 && y <= o.y - o.h + 5; }); };
  A.take = function (p) { var b = this.basket; if (!b || Math.abs(b.x - p.x) > 34 || Math.abs(b.y - p.y) > 90) return; this.gift(p); };
  A.gift = function (p) { var b = this.basket; this.basket = null; if (b.g === 'heal') p.hp = Math.min(p.max, p.hp + 20); if (b.g === 'double') p.dbl = 1; if (b.g === 'more') p.order.forEach(function (id) { if (p.bag[id] > 0) p.bag[id]++; }); this.say('gift', { p: p.i, g: b.g }); };

  /* 던지기 */
  A.fire = function (s) {
    var p = this.P[this.cur], S = D.STONES[s[3]], l, st, w, T, v, i, n; if (s[4] != null) { p.x = s[4]; p.y = s[5]; p.dir = s[6]; }
    this.busy = true; this.t = 0; this.did = { hit: 0, dmg: 0, wall: 0 }; if (!s[2] || !S || p.bag[S.id] === 0 || p.bag[S.id] == null) { this.say('skip'); return; }
    l = p.sl[S.id] || 0; st = stoneStat(S, l); if (p.bag[S.id] > 0) p.bag[S.id]--; p.shots++;
    if (S.sp === 'heal') { p.hp = Math.min(p.max, p.hp + st.heal); this.say('heal', { p: p.i, d: st.heal }); return; }
    w = weaponStat(p.w, p.wl); T = trig(s[1]); v = w.v * st.w * s[2] / 100; n = w.n; st.dmg *= w.dmg * p.mul * (p.dbl ? 1.5 : 1); st.r *= w.area; p.dbl = 0;
    for (i = 0; i < n; i++) { var k = 1 - i * .045; this.projs.push({ x: p.x + p.dir * 20, y: p.y - p.h * .82, vx: T[0] * v * p.dir * k, vy: -T[1] * v * k, own: p.i, s: S, st: st, t: 0, hop: S.sp === 'hop' ? 3 : 0 }); }
    this.say('throw', { f: p.w.f });
  };
  A.move = function (q, d) {   // 날아가는 돌 한 칸. 부딪힌 것을 돌려준다
    q.t += d; q.vy += G * d; q.vx += this.wind * 7 * q.st.wind * d; for (var i = 0; i < this.whirls.length; i++) { var h = this.whirls[i]; if (Math.abs(q.x - h.x) < h.w && q.y > 60 && (q.up = (q.up || 0) + d) < 1.1) { q.vy -= 620 * d; q.vx *= 1 - .3 * d; } }
    q.x += q.vx * d; q.y += q.vy * d; var b, p, o;
    for (i = 0; i < 2; i++) { p = this.P[i]; if ((i !== q.own || q.t > .35) && q.x > p.x - p.hw && q.x < p.x + p.hw && q.y > p.y - p.h && q.y < p.y) return p; }
    for (i = 0; i < this.objs.length; i++) { o = this.objs[i]; if (q.x > o.x - o.w / 2 && q.x < o.x + o.w / 2 && q.y > o.y - o.h && q.y < o.y && q.skip !== o) return o; }
    for (i = 0; i < this.eagles.length; i++) { b = this.eagles[i]; if (q.own >= 0 && dist(q.x - b.x, q.y - b.y) < b.r) return b; }
    if (this.solid(q.x, q.y)) return 1; if (this.map.water && q.y > this.map.water) return 2; if (q.x < -150 || q.x > W + 150 || q.y > H || q.t > 16) return 3; return 0;
  };
  A.boom = function (q, direct) {
    var me = this, r = q.st.r, x = q.x, y = q.y, own = this.P[q.own], sp = q.s.sp; this.say('boom', { x: x, y: y, r: r, s: q.s });
    if (sp === 'mud') { this.ell([x, y, r * 1.15, r * .8], 1); this.say('mud', { x: x, y: y, r: r }); this.P.forEach(function (p) { var n = 0; while (me.solid(p.x, p.y - 3) && n++ < 160) p.y--; }); }
    else { var c = r * .82; this.ell([x, y, c, c], 0); this.say('carve', { x: x, y: y, r: c }); }
    this.objs.forEach(function (o) { var dx = Math.max(Math.abs(x - o.x) - o.w / 2, 0), dy = Math.max(o.y - o.h - y, y - o.y, 0), d = dist(dx, dy); if (d < r) { var h = Math.round(q.st.dmg * 1.3 * q.st.wall * (1 - .6 * d / r)); if (h > 0) { o.hp -= h; o.shake = 1; if (me.did) me.did.wall += h; if (o.hp <= 0) me.say('break', { x: o.x, y: o.y - o.h / 2, t: o.t, w: o.w, h: o.h }); } } });
    this.objs = this.objs.filter(function (o) { return o.hp > 0; });
    this.P.forEach(function (p) {
      var dx = Math.max(Math.abs(x - p.x) - p.hw, 0), dy = Math.max(p.y - p.h - y, y - p.y, 0), d = dist(dx, dy); if (d >= r || (sp === 'mud' && d > 10)) return; var hit = direct === p, head = hit && y < p.y - p.h * .68;
      var k = hit ? (head ? 1.5 : 1.25) : 1 - .65 * d / r, a = q.st.dmg * k * (p === own ? .5 : 1); a = me.hurt(p, a, head ? 'head' : hit ? 'hit' : ''); if (p !== own && own) { own.hits++; me.did.hit = Math.max(me.did.hit, head ? 3 : hit ? 2 : 1); me.did.dmg += a; if (sp === 'dust') { p.dust = 1; me.say('dust', { p: p.i }); } if (sp === 'salt') { p.salt = 1; me.say('salt', { p: p.i }); } }
      var push = (sp === 'push' ? 130 : 16) * (1 - gear(p, 'staff') / 100), s = p.x >= x ? 1 : -1, n = 0; while (n < push) { var nx = p.x + s * 2; if (nx < 24 || nx > W - 24 || me.solid(nx, p.y - 16) || me.block(p, nx, p.y - 4)) break; p.x = nx; var u = 0; while (me.solid(nx, p.y - 1) && u++ < 16) p.y--; n += 2; }
    });
    this.beasts = this.beasts.filter(function (b) { if (dist(x - b.x, y - b.y + 22) > r + 20) return true; if (b.t === 'sheep') { if (own) { me.hurt(own, 8, 'sheep'); } me.say('sheep', { x: b.x, y: b.y }); return false; } b.hp -= q.st.dmg; if (b.hp > 0) { b.d = -b.d; return true; } me.say('lion', { x: b.x, y: b.y }); return false; });
    if (this.basket && own && dist(x - this.basket.x, y - this.basket.y + 15) < r + 18) this.gift(own);
    if (sp === 'fire') this.fires.push({ x: x, y: y, r: r * 1.2, n: 4 });
    if (sp === 'hail' && !q.kid) for (var i = 0; i < 5; i++) this.projs.push({ x: x - 90 + i * 45, y: -60 - i * 90, vx: 0, vy: 120, own: q.own, s: q.s, st: q.st, t: 1, kid: 1 });
  };
  A.step = function () {
    var me = this, d = DT, list = this.projs, keep = [], fall = false; this.projs = []; this.t += d;
    list.forEach(function (q) {
      var sp = q.s.sp, h;
      if (q.mode === 'roll') {
        q.life -= d; var x = q.x + q.vx * d, y = q.y; if (me.solid(x, y - 22) || q.life < 0 || Math.abs(q.vx) < 14) { me.boom(q); return; } var n = 0; while (me.solid(x, y - 1) && n++ < 24) y--; var f = 0; while (!me.solid(x, y + 1) && f++ < 10) y++; if (f > 9) { q.mode = ''; q.vy = 40; q.x = x; q.y = y; q.rolled = 1; keep.push(q); return; }
        q.vx += (y - q.y) * 26 * (q.vx > 0 ? 1 : -1) * (y > q.y ? 1 : .8); q.vx *= 1 - .25 * d; q.x = x; q.y = y; q.a = (q.a || 0) + q.vx * d * .05; var hit = null; me.P.forEach(function (p) { if (Math.abs(p.x - x) < p.hw + 8 && Math.abs(y - p.y) < 40 && (p.i !== q.own || q.t > .5)) hit = p; }); me.objs.forEach(function (o) { if (x > o.x - o.w / 2 - 8 && x < o.x + o.w / 2 + 8 && y > o.y - o.h && y < o.y + 8) hit = hit || o; }); q.t += d; if (hit) { q.y -= 14; me.boom(q, hit); return; } if (me.map.water && y > me.map.water) { me.say('splash', { x: x, y: me.map.water }); return; } if (x < 0 || x > W) return; keep.push(q); return;
      }
      if (q.mode === 'drill') { q.life -= d; q.x += q.vx * d; q.y += q.vy * d; if (((q.n = (q.n || 0) + 1) % 5) === 0) { me.ell([q.x, q.y, 13, 13], 0); me.say('carve', { x: q.x, y: q.y, r: 13, q: 1 }); } var near = me.P.some(function (p) { return p.i !== q.own && Math.abs(p.x - q.x) < p.hw && q.y > p.y - p.h && q.y < p.y + 6; }); if (q.life < 0 || near || q.y > H - 20) { me.boom(q); return; } keep.push(q); return; }
      var v0 = q.vy; h = me.move(q, d);
      if (sp === 'split' && !q.kid && v0 < 0 && q.vy >= 0) { var k = q.s.k; for (var i = 0; i < k; i++) keep.push({ x: q.x, y: q.y, vx: q.vx * (1 + (i - (k - 1) / 2) * (k > 2 ? .07 : .11)), vy: q.vy, own: q.own, s: q.s, st: q.st, t: q.t, kid: 1 }); me.say('split', { x: q.x, y: q.y }); return; }
      if (!h) { keep.push(q); return; } if (h === 3) { me.say('out'); return; } if (h === 2) { me.say('splash', { x: q.x, y: q.y }); return; }
      if (h.r && h !== 1 && !h.t) { me.eagles = me.eagles.filter(function (e) { return e !== h; }); q.vx *= .1; q.vy = 40; me.say('eagle', { x: q.x, y: q.y }); keep.push(q); return; }
      if (h.t && sp === 'pierce' && !q.through) { q.through = 1; q.skip = h; h.hp -= q.st.dmg * 1.3; h.shake = 1; me.say('pierce', { x: q.x, y: q.y }); if (h.hp <= 0) { me.say('break', { x: h.x, y: h.y - h.h / 2, t: h.t, w: h.w, h: h.h }); me.objs = me.objs.filter(function (o) { return o !== h; }); } keep.push(q); return; }
      if (h === 1 && sp === 'roll' && !q.rolled) { q.mode = 'roll'; q.life = 2.6; q.vx = q.vx * .62 + (q.vx > 0 ? 40 : -40); q.x -= q.vx * d; var c = 0; while (me.solid(q.x, q.y - 1) && c++ < 40) q.y--; if (c >= 40) { me.boom(q); return; } keep.push(q); return; }
      if (h === 1 && sp === 'drill') { q.mode = 'drill'; q.life = .55; var m = dist(q.vx, q.vy) || 1; q.vx = q.vx / m * 300; q.vy = q.vy / m * 300; keep.push(q); return; }
      if (h === 1 && q.hop > 1) { q.hop--; var nx = 0, ny = 0; for (var a = -3; a <= 3; a++) for (var b = -3; b <= 3; b++) if (!me.solid(q.x + a * 5, q.y + b * 5)) { nx += a; ny += b; } var nm = dist(nx, ny); if (nm < .5) { nx = 0; ny = -1; nm = 1; } nx /= nm; ny /= nm; var dot = q.vx * nx + q.vy * ny; if (dot < 0) { q.vx = (q.vx - 2 * dot * nx) * .68; q.vy = (q.vy - 2 * dot * ny) * .68; } q.x += nx * 8; q.y += ny * 8; me.say('hop', { x: q.x, y: q.y }); keep.push(q); return; }
      me.boom(q, h === 1 ? null : h);
    });
    this.projs = keep.concat(this.projs);
    this.objs.forEach(function (o) { if (o.shake) o.shake = Math.max(0, o.shake - d * 3); var on = me.solid(o.x, o.y + 2) || me.solid(o.x - o.w * .36, o.y + 2) || me.solid(o.x + o.w * .36, o.y + 2) || me.objs.some(function (b) { return b !== o && Math.abs(b.x - o.x) < (b.w + o.w) / 2 - 6 && b.y - b.h >= o.y - 5 && b.y - b.h <= o.y + 5; }); if (on || o.y > H - 14) { o.vy = 0; return; } o.vy += 900 * d; o.y += Math.min(o.vy * d, 4); fall = true; });
    this.P.forEach(function (p) {
      if (me.solid(p.x, p.y + 1) || me.onObj(p.x, p.y)) { if (p.vy) { var dr = p.y - p.fell; p.vy = 0; if (dr > 130) me.hurt(p, Math.min(30, (dr - 130) * .1 + 4) * (1 - gear(p, 'staff') / 100), 'fall'); } var n = 0; while (me.solid(p.x, p.y - 2) && n++ < 30) p.y--; }
      else { if (!p.vy) p.fell = p.y; p.vy += 900 * d; p.y += Math.min(p.vy * d, 4); fall = true; }
      if (me.map.water && p.y > me.map.water + 18) { me.say('splash', { x: p.x, y: me.map.water }); me.hurt(p, 28, 'water'); p.vy = 0; for (var s = 0; s < W; s += 10) { var l = p.x - s, r = p.x + s; if (l > 30 && me.ground(l) < me.map.water - 20) { p.x = l; break; } if (r < W - 30 && me.ground(r) < me.map.water - 20) { p.x = r; break; } } p.y = me.ground(p.x); }
    });
    this.beasts.forEach(function (b) { var g = me.ground(b.x, Math.max(0, b.y - 30)); if (b.y < g) b.y = Math.min(g, b.y + 5); });
    if (this.basket) this.basket.y = this.ground(this.basket.x);
    if (this.busy && !this.projs.length && !fall && (this.t > .5 || this.walkFall)) { this.busy = false; this.walkFall = false; this.check(); return true; }
    return false;
  };
  A.check = function () { if (this.over) return; var a = this.P[0].hp <= 0, b = this.P[1].hp <= 0; if (a || b) { this.over = true; this.winner = a && b ? -1 : a ? 1 : 0; this.say('over', { w: this.winner }); } };
  /* 던진 뒤 모두 멈추면 부른다: 불자리 → 다음 차례 */
  A.endTurn = function () { var me = this; this.fires.forEach(function (f) { me.P.forEach(function (p) { if (Math.abs(p.x - f.x) < f.r && Math.abs(p.y - f.y) < f.r + 50) me.hurt(p, 7, 'fire'); }); f.n--; }); this.fires = this.fires.filter(function (f) { return f.n > 0; }); this.check(); if (!this.over) this.nextTurn(); };
  /* 시험 삼아 던져 보기: 아무것도 바꾸지 않고 떨어질 자리만 */
  A.trace = function (ang, pow, sid, max) { var p = this.P[this.cur], S = by(D.STONES, sid), st = stoneStat(S, p.sl[sid] || 0), w = weaponStat(p.w, p.wl), T = trig(ang), v = w.v * st.w * pow / 100, q = { x: p.x + p.dir * 20, y: p.y - p.h * .82, vx: T[0] * v * p.dir, vy: -T[1] * v, own: p.i, st: st, t: 0 }, pts = [], h = 0, n = 0; max = max || 12; while (q.t < max && !h) { h = this.move(q, DT * 2); if (n++ % 6 === 0) pts.push([q.x, q.y]); } return { x: q.x, y: q.y, h: h, pts: pts }; };
  /* 컴퓨터 상대의 생각 */
  A.think = function (err, R) {
    R = R || Math.random; var p = this.P[this.cur], e = this.P[1 - this.cur], w = p.w, ids = p.order.filter(function (id) { return p.bag[id] !== 0; }), sid = ids[R() * ids.length | 0], best = null, a, v; p.dir = e.x > p.x ? 1 : -1;
    for (a = Math.max(w.lo, 15); a <= Math.min(w.hi, 80); a += 5) for (v = 40; v <= 100; v += 3) { var r = this.trace(a, v, sid), d = r.h === e ? 0 : dist(r.x - e.x, r.y - e.y + 30) + (r.h && r.h.t ? -40 : 0); if (!best || d < best.d) best = { a: a, v: v, d: d }; }
    for (a = best.a - 4; a <= best.a + 4; a += 2) for (v = best.v - 3; v <= best.v + 3; v++) { if (a < w.lo || a > w.hi || v > 100) continue; r = this.trace(a, v, sid); d = r.h === e ? 0 : dist(r.x - e.x, r.y - e.y + 30); if (d < best.d) best = { a: a, v: v, d: d }; }
    var g = function () { return (R() + R() + R()) / 1.5 - 1; }, k = err * Math.max(.45, 1 - this.turn * .06); return { ang: clamp(Math.round(best.a + g() * k * 40), w.lo, w.hi), pow: clamp(Math.round(best.v * (1 + g() * k)), 15, 100), st: sid };
  };
  window.DuelEngine = { Match: Match, W: W, H: H, DT: DT, weaponStat: weaponStat, stoneStat: stoneStat, gear: gear, by: by, rng: rng };
})();
