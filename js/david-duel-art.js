/* david-duel-art.js — 다윗의 돌 던지기 대결: 그림. 인물은 images/ssgame 의 그림을 쓰고, 땅 · 장애물 · 무기 · 돌은 코드로 그린다 */
(function () {
  'use strict';
  var D = window.DUEL, E = window.DuelEngine, IM = {}, SRC = window.DUEL_IMG || function (n) { return 'images/ssgame/' + n + '.webp?v=20270102wg1'; };
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hex(h, k) { var n = parseInt(h.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, f = function (v) { return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); }; return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')'; }
  function prep(img, fx) {   // 여백을 재고, 필요하면 옷 색을 바꾼다
    var c = mk(img.naturalWidth, img.naturalHeight), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); var d = x.getImageData(0, 0, c.width, c.height), a = d.data, t = 1e9, b = 0, l = 1e9, r = 0;
    for (var i = 0; i < a.length; i += 4) { if (a[i + 3] > 40) { var px = i / 4 % c.width, py = i / 4 / c.width | 0; if (py < t) t = py; if (py > b) b = py; if (px < l) l = px; if (px > r) r = px; } if (fx) fx(a, i); }
    if (fx) x.putImageData(d, 0, 0); return { c: c, t: t, b: b + 1, l: l, r: r + 1, w: c.width, h: c.height };
  }
  var red = function (a, i) { var r = a[i], g = a[i + 1], b = a[i + 2]; if (b > r + 14 && b > g) { var s = b - r; a[i] = Math.min(255, b + 30); a[i + 1] = Math.max(0, r + s * .12); a[i + 2] = Math.max(0, r + s * .05); } };
  var iron = function (a, i) { var r = a[i], g = a[i + 1], b = a[i + 2], y = .3 * r + .59 * g + .11 * b; if (r > g * 1.9 && r > 60) { a[i] = b * 1.1; a[i + 1] = g * 1.3; a[i + 2] = Math.min(255, r * 1.05); } else if (y < 120 && r > b) { a[i] = y * .92; a[i + 1] = y * .97; a[i + 2] = y * 1.08; } };
  var olive = function (a, i) { var r = a[i], g = a[i + 1], b = a[i + 2]; if (r > g * 1.9 && r > 60) { a[i] = r * .45; a[i + 1] = r * .62; a[i + 2] = b * .9; } };
  var NAMES = ['d_idle', 'd_aim', 'd_release', 'd_cheer', 'g_stand', 'g_hit', 'g_laugh', 'g_down', 'lion', 'sheep', 'boy_cheer', 'girl_cheer', 'box'];
  function load() {
    return Promise.all(NAMES.map(function (n) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { try { IM[n] = prep(i); if (/^d_/.test(n)) IM['r' + n] = prep(i, red); if (/^g_/.test(n)) { IM['i' + n] = prep(i, iron); IM['o' + n] = prep(i, olive); } } catch (e) { console.warn(n, e); } ok(); }; i.onerror = ok; i.src = SRC(n); }); }));
  }
  var SET = { david: ['d_idle', 'd_aim', 'd_release', 'd_cheer'], red: ['rd_idle', 'rd_aim', 'rd_release', 'rd_cheer'], goliath: ['g_stand', 'g_stand', 'g_stand', 'g_laugh', 'g_hit', 'g_down'], guard1: ['ig_stand', 'ig_stand', 'ig_stand', 'ig_laugh', 'ig_hit', 'ig_down'], guard2: ['og_stand', 'og_stand', 'og_stand', 'og_laugh', 'og_hit', 'og_down'], lion: ['lion'], sheep: ['sheep'], boy: ['boy_cheer'], girl: ['girl_cheer'] };
  /* pose 0 서기 1 겨눔 2 던짐 3 기쁨 4 맞음 5 넘어짐 */
  function man(c, im, x, y, h, dir, pose) {
    var set = SET[im] || SET.david, n = set[pose] || set[0], i = IM[n], b = IM[set[0]]; if (!i || !b) return; var k = h / (b.b - b.t); if (/g_down$/.test(n)) k *= .95; if (/g_hit$/.test(n)) k = h / (i.b - i.t) * 1.04;
    var cx = /^r?d_/.test(n) ? i.w / 2 : (i.l + i.r) / 2, face = /^(david|red|boy|girl)$/.test(im) ? 1 : -1; c.save(); c.translate(x, y + 2); if (dir !== face && im !== 'boy' && im !== 'girl') c.scale(-1, 1);
    if (pose === 4 && !/g_hit$/.test(n)) c.rotate(-.18); if (pose === 5 && !/g_down$/.test(n)) { c.rotate(-1.45); c.translate(0, -6); } c.drawImage(i.c, -cx * k, -i.b * k, i.w * k, i.h * k); c.restore();
  }

  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function stone(c, s, x, y, r, a) {
    c.save(); c.translate(x, y); c.rotate(a || 0); var k = s.sp;
    if (k === 'heal') { c.fillStyle = s.c; c.beginPath(); c.moveTo(0, -r * 1.3); c.bezierCurveTo(r * .9, -r * .2, r, r, 0, r); c.bezierCurveTo(-r, r, -r * .9, -r * .2, 0, -r * 1.3); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(-r * .3, r * .25, r * .14, r * .3, .3, 0, 7); c.fill(); c.restore(); return; }
    if ((k === 'split') && !a) { var n = Math.min(s.k, 5); c.restore(); for (var j = 0; j < n; j++) stone(c, { c: s.c, id: 'k' }, x + (n === 2 ? (j ? .6 : -.6) : Math.cos(j * 1.257 - 1.57) * .85) * r, y + (n === 2 ? 0 : Math.sin(j * 1.257 - 1.57) * .8) * r, r * (n === 2 ? .72 : .5), .01); return; }
    var P = k === 'pierce' ? [[-1.2, .1], [-.2, -.7], [1.3, 0], [.1, .65]] : k === 'hail' ? [[0, -1.1], [.95, -.5], [.95, .5], [0, 1.1], [-.95, .5], [-.95, -.5]] : s.id === 'flint' ? [[-.9, -.4], [0, -1.1], [.8, -.5], [1, .5], [.1, 1], [-.9, .6]] : null;
    c.beginPath(); if (P) { P.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0] * r, p[1] * r); }); c.closePath(); } else if (s.id === 'feather') c.ellipse(0, 0, r * 1.25, r * .6, -.3, 0, 7); else if (k === 'dust') { c.moveTo(-r * .3, -r); c.quadraticCurveTo(-r * 1.3, r * .2, -r * .8, r); c.lineTo(r * .8, r); c.quadraticCurveTo(r * 1.3, r * .2, r * .3, -r); c.closePath(); } else c.ellipse(0, 0, r * 1.08, r * .88, 0, 0, 7);
    var g = c.createRadialGradient(-r * .35, -r * .45, r * .1, 0, 0, r * 1.25); g.addColorStop(0, hex(s.c, .45)); g.addColorStop(.55, s.c); g.addColorStop(1, hex(s.c, -.4)); c.fillStyle = g; c.fill();
    c.lineWidth = r * .1; c.strokeStyle = hex(s.c, -.55); c.globalAlpha = .55; c.stroke(); c.globalAlpha = 1; c.strokeStyle = hex(s.c, -.5); c.lineWidth = r * .13; c.lineCap = 'round';
    if (k === 'roll') { c.beginPath(); c.arc(0, 0, r * .5, .4, 4.9); c.stroke(); } if (k === 'hop') { c.beginPath(); c.arc(0, r * .1, r * .6, 3.5, 5.9); c.stroke(); } if (k === 'push') { [.35, .65].forEach(function (q) { c.beginPath(); c.arc(-r * .25, 0, r * q, -1, 1); c.stroke(); }); } if (k === 'drill') { c.beginPath(); c.moveTo(-r * .6, -r * .3); c.lineTo(r * .5, r * .1); c.moveTo(-r * .6, r * .2); c.lineTo(r * .2, r * .45); c.stroke(); }
    if (k === 'dust') { c.beginPath(); c.moveTo(-r * .45, -r * .55); c.lineTo(r * .45, -r * .55); c.stroke(); } if (s.id === 'rock' || s.id === 'big') { c.beginPath(); c.moveTo(-r * .2, -r * .6); c.lineTo(r * .1, -r * .1); c.lineTo(-r * .15, r * .3); c.stroke(); } if (k === 'fire') { c.fillStyle = '#FFD15C'; c.beginPath(); c.arc(r * .1, r * .1, r * .28, 0, 7); c.fill(); } if (s.id === 'iron') { c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-r * .35, -r * .4, r * .28, r * .15, -.6, 0, 7); c.fill(); }
    c.restore();
  }
  /* 무기: 원점은 손 · 받침 가운데, +x 쪽을 본다. a 는 올려본 각도 */
  function weapon(c, w, a, k) {
    var p = w.c[0], q = w.c[1], t = -a * Math.PI / 180; c.save(); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round';
    var L = function (pts, wd, col) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); pts.forEach(function (o, i) { c[i ? 'lineTo' : 'moveTo'](o[0], o[1]); }); c.stroke(); };
    if (w.f === 'sling' || w.f === 'staff') {
      if (w.f === 'staff') { L([[-30, 34], [22, -26]], 7, q); L([[-30, 34], [22, -26]], 4, p); } var x = w.f === 'staff' ? 22 : -22, y = w.f === 'staff' ? -26 : -24, l = w.id === 'sling4' ? 54 : 44; c.strokeStyle = p; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 10, y + l * .6, x + 8, y + l); c.moveTo(x, y); c.quadraticCurveTo(x + 32, y + l * .5, x + 26, y + l); c.stroke();
      c.fillStyle = q; c.beginPath(); c.ellipse(x + 17, y + l + 2, 15, 9, 0, 0, 3.15); c.fill(); c.fillStyle = p; c.beginPath(); c.ellipse(x + 17, y + l + 2, 15, 4, 0, 0, 7); c.fill(); stone(c, D.STONES[1], x + 17, y + l - 2, 7, .1); if (w.f === 'sling') { c.strokeStyle = q; c.lineWidth = 3; c.beginPath(); c.arc(x, y - 4, 5, 0, 7); c.stroke(); }
    } else if (w.f === 'shot') {
      c.save(); c.rotate(t * .5); L([[0, 34], [0, 4]], 11, q); L([[0, 34], [0, 4]], 7, p); [[-16, 11], [16, 11]].forEach(function (o) { c.strokeStyle = q; c.lineWidth = o[1]; c.beginPath(); c.moveTo(0, 6); c.quadraticCurveTo(o[0], 0, o[0], -24); c.stroke(); c.strokeStyle = p; c.lineWidth = o[1] - 4; c.stroke(); });
      var n = w.n2 || 1; for (var i = 0; i < n; i++) { c.strokeStyle = '#6E3B30'; c.lineWidth = 3; c.beginPath(); c.moveTo(-16, -20 + i * 8); c.quadraticCurveTo(-6, -4 + i * 9, 0, -2 + i * 9); c.quadraticCurveTo(6, -4 + i * 9, 16, -20 + i * 8); c.stroke(); stone(c, D.STONES[1], 0, -5 + i * 9, 5.5, .1); } c.restore();
    } else if (w.f === 'cat') {
      L([[-34, 30], [34, 30]], 9, q); L([[-34, 30], [34, 30]], 5, p); L([[-16, 28], [4, -8], [22, 28]], 8, q); L([[-16, 28], [4, -8], [22, 28]], 4.5, p); c.save(); c.translate(4, -6); c.rotate(-.5 - (a - 30) / 90); L([[22, 12], [-40, -18]], 8, q); L([[22, 12], [-40, -18]], 4.5, p); c.fillStyle = '#5b5f66'; rr(c, 14, 6, 20, 18, 3); c.fill(); stone(c, D.STONES[3], -40, -25, 9, .1); c.restore(); [-24, 24].forEach(function (x) { c.fillStyle = q; c.beginPath(); c.arc(x, 36, 9, 0, 7); c.fill(); c.fillStyle = p; c.beginPath(); c.arc(x, 36, 4, 0, 7); c.fill(); });
    } else {
      c.save(); c.translate(-4, 8); c.rotate(t); var g = c.createLinearGradient(0, -13, 0, 13); g.addColorStop(0, hex(p, .35)); g.addColorStop(.4, p); g.addColorStop(1, q); c.fillStyle = g; c.beginPath(); c.moveTo(-22, -13); c.lineTo(42, -9); c.lineTo(42, 9); c.lineTo(-22, 13); c.arc(-22, 0, 13, 1.57, 4.71); c.fill(); c.fillStyle = q; c.fillRect(36, -12, 8, 24); c.fillRect(2, -12, 5, 24); c.fillStyle = '#15171a'; c.beginPath(); c.ellipse(44, 0, 3, 7, 0, 0, 7); c.fill(); if (w.id === 'can3') { c.fillStyle = '#FFF2B8'; c.beginPath(); c.arc(18, 0, 6, 0, 7); c.fill(); c.fillStyle = q; c.beginPath(); c.arc(18, 0, 3, 0, 7); c.fill(); } c.restore();
      c.fillStyle = '#6B4526'; c.beginPath(); c.moveTo(-28, 14); c.lineTo(12, 14); c.lineTo(-10, 30); c.lineTo(-40, 32); c.closePath(); c.fill(); c.fillStyle = '#4A2D16'; c.beginPath(); c.arc(-4, 26, 15, 0, 7); c.fill(); c.strokeStyle = '#A8743F'; c.lineWidth = 3; c.beginPath(); c.arc(-4, 26, 11, 0, 7); for (var j = 0; j < 4; j++) { var b = j * .785; c.moveTo(-4 + Math.cos(b) * 11, 26 + Math.sin(b) * 11); c.lineTo(-4 - Math.cos(b) * 11, 26 - Math.sin(b) * 11); } c.stroke();
    }
    c.restore();
  }
  function gearIcon(c, g, x, y, k) {
    c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; var F = function (pts, col) { c.fillStyle = col; c.beginPath(); pts.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); c.closePath(); c.fill(); };
    if (g === 'vest') { F([[-12, -28], [12, -28], [34, -12], [26, 2], [18, -4], [20, 30], [-20, 30], [-18, -4], [-26, 2], [-34, -12]], '#4E84A8'); F([[-20, 8], [20, 8], [20, 15], [-20, 15]], '#8A5A34'); }
    if (g === 'shoes') [-16, 16].forEach(function (x) { c.fillStyle = '#8A5A34'; c.beginPath(); c.ellipse(x, 4, 10, 25, 0, 0, 7); c.fill(); c.strokeStyle = '#D8B07A'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 9, -2); c.lineTo(x + 9, 6); c.moveTo(x + 9, -2); c.lineTo(x - 9, 6); c.moveTo(x - 9, 16); c.lineTo(x + 9, 16); c.stroke(); });
    if (g === 'shield') { c.fillStyle = '#9A6A3C'; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.strokeStyle = '#5E3A1B'; c.lineWidth = 5; c.stroke(); c.lineWidth = 2; c.beginPath(); [-12, 0, 12].forEach(function (x) { c.moveTo(x, -26); c.lineTo(x, 26); }); c.stroke(); c.fillStyle = '#C9A35A'; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); }
    if (g === 'staff') { c.strokeStyle = '#8A5A34'; c.lineWidth = 7; c.beginPath(); c.moveTo(-16, 34); c.lineTo(6, -14); c.arc(15, -18, 10, 2.8, 7); c.stroke(); }
    if (g === 'bag') { c.fillStyle = '#A9743F'; c.beginPath(); c.moveTo(-12, -20); c.bezierCurveTo(-44, 10, -26, 32, 0, 32); c.bezierCurveTo(26, 32, 44, 10, 12, -20); c.fill(); c.strokeStyle = '#5E3A1B'; c.lineWidth = 5; c.beginPath(); c.moveTo(-13, -18); c.lineTo(13, -18); c.stroke(); stone(c, D.STONES[1], -7, -27, 7, .1); stone(c, D.STONES[0], 8, -27, 6, .1); }
    if (g === 'eye') { c.fillStyle = '#fff'; c.strokeStyle = '#3A2A1C'; c.lineWidth = 5; c.beginPath(); c.moveTo(-32, 0); c.quadraticCurveTo(0, -32, 32, 0); c.quadraticCurveTo(0, 32, -32, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#6B4526'; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-4, -4, 3.5, 0, 7); c.fill(); }
    c.restore();
  }

  function obj(c, o) {
    var x = o.x - o.w / 2, y = o.y - o.h, w = o.w, h = o.h, hurt = 1 - o.hp / o.max, i, j, L = function (a, b, d, e) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }; c.save(); if (o.shake) c.translate(Math.sin(o.shake * 40) * 3 * o.shake, 0);
    var R = function (a, b, d, e, col) { c.fillStyle = col; c.fillRect(a, b, d, e); };
    if (o.t === 'jar') { c.fillStyle = '#C2703A'; c.beginPath(); c.moveTo(x + 9, y + 6); c.bezierCurveTo(x - 6, y + 18, x + 2, y + h, x + 11, y + h); c.lineTo(x + w - 11, y + h); c.bezierCurveTo(x + w - 2, y + h, x + w + 6, y + 18, x + w - 9, y + 6); c.fill(); R(x + 6, y, w - 12, 7, '#9A4F22'); R(x + 3, y + 18, w - 6, 3, '#F0CF98'); }
    else if (o.t === 'fence') { for (i = 0; i < 4; i++) { R(x + i * 17, y, 9, h, '#A87442'); R(x + i * 17 + 6, y, 3, h, '#7B5029'); } R(x - 2, y + 11, w + 2, 7, '#B98550'); R(x - 2, y + 29, w + 2, 7, '#B98550'); }
    else if (o.t === 'crate') { R(x, y, w, h, '#B5813F'); c.strokeStyle = '#6E4518'; c.lineWidth = 5; c.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5); c.lineWidth = 4; L(x + 6, y + 6, x + w - 6, y + h - 6); }
    else if (o.t === 'hay') { c.fillStyle = '#E0B94E'; rr(c, x, y, w, h, 12); c.fill(); c.strokeStyle = '#B58C28'; c.lineWidth = 2; for (i = 0; i < 9; i++) L(x + 6 + i * 6, y + 6 + (i * 7) % 11, x + 4 + i * 6.4, y + h - 5 - (i * 5) % 9); c.strokeStyle = '#8F5F2A'; c.lineWidth = 4; L(x + 18, y, x + 18, y + h); L(x + w - 18, y, x + w - 18, y + h); }
    else if (o.t === 'tent') { c.fillStyle = '#E9DCC2'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w * .5, y); c.lineTo(x + w, y + h); c.fill(); c.fillStyle = '#C9574A'; [.16, .62].forEach(function (k) { c.beginPath(); c.moveTo(x + w * .5, y); c.lineTo(x + w * k, y + h); c.lineTo(x + w * (k + .16), y + h); c.fill(); }); c.fillStyle = '#4A3526'; c.beginPath(); c.moveTo(x + w * .5, y + h * .38); c.lineTo(x + w * .4, y + h); c.lineTo(x + w * .6, y + h); c.fill(); }
    else if (o.t === 'brick') { R(x, y, w, h, '#C6A173'); c.strokeStyle = '#87673E'; c.lineWidth = 2.5; c.strokeRect(x + 1, y + 1, w - 2, h - 2); L(x, y + h / 2, x + w, y + h / 2); L(x + w * .5, y, x + w * .5, y + h / 2); L(x + w * .25, y + h / 2, x + w * .25, y + h); L(x + w * .75, y + h / 2, x + w * .75, y + h); }
    else if (o.t === 'log') { for (i = 0; i < 3; i++) { var lx = x + i * w / 3; R(lx, y + 9, w / 3 - 1, h - 9, i % 2 ? '#8E6235' : '#9E7040'); c.fillStyle = '#D9B27A'; c.beginPath(); c.moveTo(lx, y + 11); c.lineTo(lx + w / 6, y - 3); c.lineTo(lx + w / 3 - 1, y + 11); c.fill(); } R(x - 2, y + h * .3, w + 4, 6, '#5E3F1E'); R(x - 2, y + h * .72, w + 4, 6, '#5E3F1E'); }
    else if (o.t === 'ice') { c.fillStyle = 'rgba(176,220,242,.92)'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + 5, y + 16); c.lineTo(x + w * .4, y); c.lineTo(x + w - 6, y + 12); c.lineTo(x + w, y + h); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; L(x + 13, y + h - 16, x + 18, y + 20); L(x + 24, y + h - 34, x + 27, y + 24); }
    else if (o.t === 'pillar') { R(x + 4, y + 10, w - 8, h - 18, '#CDBFA3'); c.strokeStyle = '#A2916F'; c.lineWidth = 2; [11, 17, 23].forEach(function (k) { L(x + k, y + 12, x + k, y + h - 10); }); R(x, y, w, 11, '#DDD1B8'); R(x - 2, y + h - 9, w + 4, 9, '#B6A684'); }
    else {   // stone tower gate
      var big = o.t !== 'stone', A = o.t === 'gate' ? '#B3A283' : '#A9A294', B = '#7C7566', rows = Math.round(h / 20); R(x, y, w, h, A); c.strokeStyle = B; c.lineWidth = 2; for (i = 0; i <= rows; i++) { var yy = y + i * h / rows; L(x, yy, x + w, yy); for (j = 0; j < 3; j++) { var xx = x + (j + (i % 2 ? .5 : 0)) * w / 2.5; if (xx > x && xx < x + w && i < rows) L(xx, yy, xx, yy + h / rows); } }
      if (big) for (i = 0; i < 3; i++) R(x - 4 + i * (w + 8) * .375, y - 13, (w + 8) * .25, 14, A); if (o.t === 'tower') { R(x + w / 2 - 6, y + 34, 12, 26, '#3A332A'); R(x - 4, y, w + 8, 7, B); }
      if (o.t === 'gate') { c.fillStyle = '#6B4526'; c.beginPath(); c.moveTo(x + 16, y + h); c.lineTo(x + 16, y + 62); c.quadraticCurveTo(x + w / 2, y + 18, x + w - 16, y + 62); c.lineTo(x + w - 16, y + h); c.fill(); c.strokeStyle = '#3F2712'; c.lineWidth = 3; L(x + w / 2, y + 42, x + w / 2, y + h); L(x + 16, y + 84, x + w - 16, y + 84); L(x + 16, y + 118, x + w - 16, y + 118); }
    }
    if (hurt > .05) { c.strokeStyle = 'rgba(30,20,10,.75)'; c.lineWidth = 2; c.beginPath(); for (i = 0; i < Math.ceil(hurt * 4); i++) { var sx = x + w * (.25 + .5 * ((i * 37 + o.w) % 10) / 10), sy = y + h * (.1 + .22 * i); c.moveTo(sx, sy); c.lineTo(sx + w * .12, sy + h * .09); c.lineTo(sx - w * .06, sy + h * .16); c.lineTo(sx + w * .09, sy + h * .26); } c.stroke(); }
    c.restore();
  }

  /* 땅 그림 한 장 */
  function land(m) {
    var M = m.map, W = E.W, H = E.H, cv = mk(W, H), c = cv.getContext('2d'), R = E.rng(7), i, x, top = function () { c.beginPath(); for (i = 0; i < m.top.length; i++) c[i ? 'lineTo' : 'moveTo'](i * 2, m.top[i]); };
    var g = c.createLinearGradient(0, 380, 0, H); g.addColorStop(0, M.soil[0]); g.addColorStop(1, M.soil[1]); c.fillStyle = g; top(); c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
    if (m.ceil) { c.beginPath(); m.ceil.forEach(function (y, i) { c[i ? 'lineTo' : 'moveTo'](i * 2, y); }); c.lineTo(W, 0); c.lineTo(0, 0); c.closePath(); c.fillStyle = M.soil[1]; c.fill(); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = M.soil[0]; c.lineWidth = 14; c.beginPath(); m.ceil.forEach(function (y, i) { c[i ? 'lineTo' : 'moveTo'](i * 2, y); }); c.stroke(); c.globalCompositeOperation = 'source-over'; }
    (M.add || []).forEach(function (e) { c.fillStyle = g; c.beginPath(); c.ellipse(e[0], e[1], e[2], e[3], 0, 0, 7); c.fill(); });
    c.globalCompositeOperation = 'source-atop'; [46, 104, 180, 270].forEach(function (d, k) { c.strokeStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'; c.lineWidth = 16 + k * 6; c.beginPath(); for (i = 0; i < m.top.length; i += 4) c[i ? 'lineTo' : 'moveTo'](i * 2, m.top[i] * .86 + 110 + d + Math.sin(i * .012 + k) * 12); c.stroke(); });
    for (i = 0; i < 520; i++) { x = R() * W; var y = m.top[x / 2 | 0] + 24 + R() * 420, s = 3 + R() * 9; c.fillStyle = R() < .5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.12)'; c.beginPath(); c.ellipse(x, y, s * 1.3, s, R() * 3, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'source-over'; c.lineJoin = 'round'; c.lineCap = 'round'; c.save(); c.translate(0, 3); c.strokeStyle = hex(M.top === '#FFFFFF' ? '#C9D8E6' : M.top, -.28); c.lineWidth = 17; top(); c.stroke(); c.strokeStyle = M.top; c.lineWidth = 11; c.translate(0, -3); top(); c.stroke(); c.restore();
    (M.add || []).forEach(function (e) { c.strokeStyle = M.top; c.lineWidth = 9; c.beginPath(); c.ellipse(e[0], e[1] + 2, e[2] - 3, e[3] - 2, 0, 3.3, 6.12); c.stroke(); });
    if (!M.dark && M.id !== 'hermon') { c.strokeStyle = hex(M.top, -.15); c.lineWidth = 2; for (i = 0; i < 300; i++) { x = R() * W; var ty = m.top[x / 2 | 0]; c.beginPath(); c.moveTo(x, ty); c.lineTo(x - 3 + R() * 6, ty - 5 - R() * 8); c.stroke(); } }
    (M.cut || []).forEach(function (e) { c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.ellipse(e[0], e[1], e[2], e[3], 0, 0, 7); c.fill(); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 12; c.stroke(); c.globalCompositeOperation = 'source-over'; });
    return cv;
  }
  function carve(cv, x, y, r) { var c = cv.getContext('2d'); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(25,14,6,.34)'; c.lineWidth = Math.min(16, r * .3); c.beginPath(); c.arc(x, y, r + 3, 0, 7); c.stroke(); c.globalCompositeOperation = 'source-over'; }
  function mud(cv, x, y, r) { var c = cv.getContext('2d'); c.fillStyle = '#7A5536'; c.beginPath(); c.ellipse(x, y, r * 1.15, r * .8, 0, 0, 7); c.fill(); c.strokeStyle = '#5A3C23'; c.lineWidth = 5; c.beginPath(); c.ellipse(x, y, r * 1.15 - 3, r * .8 - 3, 0, 0, 7); c.stroke(); }
  /* 먼 배경: 화면에 바로. cx 는 카메라 가운데 */
  function sky(c, M, w, h, cx, t) {
    var g = c.createLinearGradient(0, 0, 0, h), i, x; g.addColorStop(0, M.sky[0]); g.addColorStop(.85, M.sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (M.night) { c.fillStyle = '#fff'; for (i = 0; i < 90; i++) { c.globalAlpha = .35 + .5 * ((i * 13 % 10) / 10); var s = i % 11 ? 1.1 : 2; c.fillRect((i * 97.3 - cx * .03 + 4000) % w, (i * 61.7) % (h * .6), s, s); } c.globalAlpha = 1; c.fillStyle = '#FFF6D8'; c.beginPath(); c.arc(w * .78 - cx * .01, h * .2, h * .045, 0, 7); c.fill(); }
    else if (!M.dark) { c.fillStyle = 'rgba(255,255,255,.7)'; for (i = 0; i < 5; i++) { x = ((i * 430 - cx * .1 + t * 5) % 2000 + 2000) % 2000 - 200; var y = h * (.16 + .07 * (i % 3)), k = h / 700 * (i % 2 ? .8 : 1.1); c.beginPath(); c.ellipse(x, y, 62 * k, 15 * k, 0, 0, 7); c.ellipse(x - 20 * k, y - 11 * k, 27 * k, 17 * k, 0, 0, 7); c.ellipse(x + 17 * k, y - 15 * k, 32 * k, 23 * k, 0, 0, 7); c.fill(); } }
    [[M.far, .15, .5, .12, .0031], [M.mid, .3, .64, .085, .0052]].forEach(function (l, n) { c.fillStyle = l[0]; c.beginPath(); c.moveTo(0, h); for (x = 0; x <= w + 12; x += 12) { var u = (x + cx * l[1]) * (700 / h); c.lineTo(x, h * (l[2] - l[3] * (Math.sin(u * l[4] + n * 2) * .6 + Math.sin(u * l[4] * 2.3 + n) * .3 + Math.sin(u * l[4] * 5.1) * .1))); } c.lineTo(w + 12, h); c.fill(); });
  }
  function thumb(cv, mi) {   // 맵 고르기 그림
    var M = D.MAPS[mi], m = new E.Match({ map: mi, seed: 1, players: [0, 1].map(function () { return { w: 'sling1', st: ['pebble'] }; }) }), w = cv.width = 420, h = cv.height = 210, c = cv.getContext('2d'); sky(c, M, w, h, 300, 0); var k = w / E.W; c.save(); c.scale(k, k); c.translate(0, h / k - E.H); back(c, m); if (M.water) { c.fillStyle = 'rgba(70,150,200,.75)'; c.fillRect(0, M.water, E.W, E.H); } c.drawImage(land(m), 0, 0); m.objs.forEach(function (o) { obj(c, o); }); man(c, 'david', M.sp[0], m.P[0].y, 120, 1, 1); man(c, 'red', M.sp[1], m.P[1].y, 120, -1, 1); c.restore();
  }
  function back(c, m) { (m.map.cut || []).forEach(function (e) { c.fillStyle = hex(m.map.soil[1], -.45); c.beginPath(); c.ellipse(e[0], e[1], e[2] + 8, e[3] + 8, 0, 0, 7); c.fill(); }); }
  window.DuelArt = { load: load, IM: IM, man: man, stone: stone, weapon: weapon, gear: gearIcon, obj: obj, land: land, carve: carve, mud: mud, sky: sky, thumb: thumb, back: back, hex: hex };
})();
