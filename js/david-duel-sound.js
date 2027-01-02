/* david-duel-sound.js — 다윗의 돌 던지기 대결의 소리.
 * 모두 계산으로 만든다(내려받는 소리 파일 없음, 남의 소리나 곡을 쓰지 않음). 수금 · 피리 · 손북이 중심.
 *   DuelSound.fx(이름)   → Float32Array 효과음 한 번    · DuelSound.fx.names 이름들
 *   DuelSound.tune(이름) → Float32Array 이어서 되풀이되는 곡(home 쉬는 곳 · field 들판 · dark 굴과 밤 · giant 골리앗)
 *   DuelSound.tune(이름, true) → 잘게 나누어 만들고 Promise 로 준다
 *   DuelSound.RATE 한 초의 표본 수 */
(function () {
  'use strict';
  var R = 24000, TAU = 6.283185307;
  function rnd(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function buf(t) { return new Float32Array(Math.ceil(t * R)); }
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  /* 더하기. wrap 이면 끝을 넘는 여운을 앞에 이어 붙여 되풀이할 때 끊기지 않는다 */
  function mix(out, s, at, v, wrap) { var i = Math.round(at * R), n = out.length; for (var j = 0; j < s.length; j++) { var k = i + j; if (k >= n) { if (!wrap) break; k %= n; } out[k] += s[j] * v; } }
  function peak(b, top) { var m = 0, i; for (i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); if (m) for (i = 0; i < b.length; i++) b[i] *= top / m; return b; }
  /* 곡마다 평균 크기를 같게 하고, 튀는 곳은 .8 안으로 부드럽게 눌러 준다 */
  function even(b, v) { var q = 0, i; for (i = 0; i < b.length; i++) q += b[i] * b[i]; q = v / (Math.sqrt(q / b.length) || 1); for (i = 0; i < b.length; i++) { var x = b[i] * q, a = Math.abs(x); if (a > .5) x = (x < 0 ? -1 : 1) * (.5 + .3 * Math.tanh((a - .5) / .3)); b[i] = x; } return b; }
  function low(b, f, f2) { var y = 0, n = b.length; for (var i = 0; i < n; i++) { var c = f2 ? f * Math.pow(f2 / f, i / n) : f; y += (1 - Math.exp(-TAU * c / R)) * (b[i] - y); b[i] = y; } return b; }
  function high(b, f) { var y = 0, a = 1 - Math.exp(-TAU * f / R); for (var i = 0; i < b.length; i++) { y += a * (b[i] - y); b[i] -= y; } return b; }

  /* 악기 */
  function pluck(f, t, soft, seed) {   // 줄을 뜯는 소리(수금)
    var b = buf(t), p = R / f - .5, n = Math.floor(p), fr = p - n, c = (1 - fr) / (1 + fr), d = new Float32Array(n), r = rnd(seed || f * 97), i, y = 0, ax = 0, ay = 0, last = 0, k = 0, g = Math.pow(.001, 1 / (f * t * .95));
    for (i = 0; i < n; i++) { y += soft * (r() * 2 - 1 - y); d[i] = y; } var m = 0; for (i = 0; i < n; i++) m += d[i] / n; for (i = 0; i < n; i++) d[i] -= m;
    for (i = 0; i < b.length; i++) { var x = d[k], s = (x + last) * .5 * g; last = x; var o = c * s + ax - c * ay; ax = s; ay = o; d[k] = o; if (++k === n) k = 0; b[i] = x; }
    var e = Math.min(b.length, R * .03 | 0); for (i = 0; i < e; i++) b[b.length - 1 - i] *= i / e; return peak(b, 1);
  }
  function flute(f, t, seed) { var b = buf(t + .12), r = rnd(seed || 7), ph = 0, y = 0; for (var i = 0; i < b.length; i++) { var s = i / R, a = Math.min(1, s / .07) * Math.min(1, Math.max(0, (t + .12 - s) / .14)), vib = 1 + .005 * Math.sin(TAU * 5 * s) * Math.min(1, s / .4); ph += TAU * f * vib / R; y += .25 * (r() * 2 - 1 - y); b[i] = a * (Math.sin(ph) + .22 * Math.sin(2 * ph) + .09 * Math.sin(3 * ph) + y * .16) * .75; } return b; }
  function horn(f, t, bend) { var b = buf(t + .1), ph = 0; for (var i = 0; i < b.length; i++) { var s = i / R, a = Math.min(1, s / .05) * Math.min(1, Math.max(0, (t + .1 - s) / .16)), q = bend ? 1 - .22 * Math.exp(-s * 16) : 1, v = 0; ph += TAU * f * q * (1 + .004 * Math.sin(TAU * 5.5 * s)) / R; for (var h = 1; h < 8; h++) v += Math.sin(ph * h) / h * Math.exp(-h * (.5 - .22 * a)); b[i] = a * v; } return peak(b, 1); }
  function drum(f, t, slap, seed) { var b = buf(t), r = rnd(seed || 11), ph = 0, y = 0; for (var i = 0; i < b.length; i++) { var s = i / R; ph += TAU * f * (1 + .9 * Math.exp(-s * 45)) / R; y += .5 * (r() * 2 - 1 - y); b[i] = Math.sin(ph) * Math.exp(-s * 4.6 / t) * (1 - slap) + y * Math.exp(-s * 42) * (.25 + slap); } return peak(b, 1); }
  function tam(t, seed) { var b = buf(t), r = rnd(seed || 5), fs = [5210, 6330, 7480, 8910]; for (var i = 0; i < b.length; i++) { var s = i / R, v = (r() * 2 - 1) * .5; for (var j = 0; j < 4; j++) v += Math.sin(TAU * fs[j] * s + j) * .22; b[i] = v * Math.min(1, s / .004) * Math.exp(-s * 5 / t); } return high(b, 2500); }
  function noise(t, seed, pow) { var b = buf(t), r = rnd(seed), n = b.length; for (var i = 0; i < n; i++) b[i] = (r() * 2 - 1) * Math.pow(1 - i / n, pow == null ? 2 : pow); return b; }
  function slide(f, g, t, h, pow) { var b = buf(t), ph = 0, n = b.length; for (var i = 0; i < n; i++) { var k = i / n; ph += TAU * f * Math.pow(g / f, k) / R; b[i] = (Math.sin(ph) + (h || 0) * Math.sin(ph * 2.01)) * Math.min(1, i / 90) * Math.pow(1 - k, pow == null ? 1.6 : pow); } return b; }
  function whoosh(t, f, g, seed) { var b = noise(t, seed, 0), n = b.length; low(b, f, g); high(b, f * .4); for (var i = 0; i < n; i++) b[i] *= Math.pow(Math.sin(Math.PI * i / n), 1.5); return peak(b, 1); }
  function set(t, top, parts) { var b = buf(t); parts.forEach(function (p) { mix(b, p[1], p[0], p[2]); }); var e = R * .012 | 0; for (var i = 0; i < e; i++) b[b.length - 1 - i] *= i / e; return peak(b, top); }
  function harp(l, gap, t, top) { return set(gap * l.length + t, top, l.map(function (n, i) { return [i * gap, pluck(hz(n), t, .55), .8]; })); }
  function bits(n, t, seed, make) { var r = rnd(seed), a = []; for (var i = 0; i < n; i++) a.push([Math.pow(r(), 1.7) * t, make(r, i), .25 + r() * .6]); return a; }
  function bell(f, t) { var b = buf(t); [1, 2.76, 5.4].forEach(function (m, j) { for (var i = 0; i < b.length; i++) b[i] += Math.sin(TAU * f * m * i / R) * Math.exp(-i / R * (5 + j * 5) / t) / (j + 1.3); }); return b; }

  var FX = {
    tap: function () { return set(.14, .3, [[0, pluck(hz(74), .13, .35), 1]]); },
    pick: function () { return set(.16, .34, [[0, drum(210, .09, .5), .7], [.01, pluck(hz(67), .13, .4), .5]]); },
    good: function () { return harp([67, 71, 74, 79], .07, .7, .5); },
    buy: function () { return set(1.1, .5, [[0, bell(2100, .3), .35], [.07, bell(2650, .4), .4], [.14, harp([62, 69, 74, 78], .06, .6, 1), .8]]); },
    level: function () { return harp([62, 66, 69, 74, 78, 81, 86], .075, 1, .55); },
    turn: function () { return set(.75, .42, [[0, pluck(hz(69), .6, .5), .8], [.11, pluck(hz(74), .6, .5), 1]]); },
    tick: function () { return set(.1, .4, [[0, drum(520, .08, .35), 1]]); },
    step: function () { return set(.11, .2, [[0, low(noise(.1, 31, 3), 900), 1]]); },
    pull: function () { var b = buf(2.1), ph = 0, r = rnd(3), y = 0; for (var i = 0; i < b.length; i++) { var k = i / b.length; ph += TAU * (110 + 190 * k) / R; y += .2 * (r() * 2 - 1 - y); var c = Math.pow(.5 + .5 * Math.sin(TAU * (5 * i / R + 9 * k * i / R)), 6); b[i] = (Math.sin(ph) * .35 + y * c * 1.5) * (.25 + .75 * k) * Math.min(1, i / 900); } return peak(b, .22); },   // 당기는 동안 줄이 조이는 소리
    sling: function () { return set(.62, .6, [[0, whoosh(.17, 700, 1500, 1), .45], [.13, whoosh(.15, 900, 2100, 2), .65], [.25, whoosh(.36, 2600, 700, 4), 1], [.25, slide(190, 90, .08), .4]]); },
    shot: function () { return set(.5, .6, [[0, pluck(155, .32, .9), .9], [0, pluck(163, .25, .9, 9), .5], [.02, whoosh(.34, 3200, 900, 6), .7]]); },
    staff: function () { return set(.6, .6, [[0, whoosh(.22, 500, 1400, 8), .6], [.17, drum(170, .14, .5), .6], [.18, whoosh(.38, 2400, 600, 9), 1]]); },
    cat: function () { return set(.85, .7, [[0, slide(95, 140, .16, .8, .4), .25], [.13, drum(85, .35, .35), 1], [.16, pluck(68, .5, .9), .45], [.17, whoosh(.5, 1700, 400, 12), .6]]); },
    can: function () { return set(1.15, .95, [[0, low(noise(1.1, 14, 3.2), 2600, 130), 2.4], [0, slide(120, 34, .55, .3), 1], [0, noise(.03, 15), .5]]); },
    thud: function () { return set(.42, .6, [[0, slide(120, 48, .26, .2), 1], [0, low(noise(.38, 21, 3), 1300, 250), 1.5]]); },
    boom: function () { return set(.85, .8, [[0, slide(105, 36, .5, .25), 1], [0, low(noise(.8, 22, 2.6), 2200, 140), 2.1], [.05, set(.6, 1, bits(9, .5, 23, function (r) { return low(noise(.05 + r() * .06, r() * 999 | 1, 2), 900 + r() * 1500); })), .35]]); },
    quake: function () { return set(1.5, .95, [[0, slide(88, 27, .95, .3), 1], [0, low(noise(1.45, 24, 2.4), 1700, 80), 2.6], [.08, set(1.3, 1, bits(18, 1.1, 25, function (r) { return low(noise(.06 + r() * .1, r() * 999 | 1, 2), 500 + r() * 1400); })), .45]]); },
    wood: function () { return set(.6, .65, bits(9, .28, 41, function (r) { return drum(190 + r() * 420, .07 + r() * .07, .45, r() * 999 | 1); }).concat([[0, low(noise(.2, 42, 3), 3000), .9], [0, drum(130, .2, .4), .9]])); },
    stone: function () { return set(.8, .7, bits(14, .48, 51, function (r) { return low(noise(.04 + r() * .08, r() * 999 | 1, 3), 700 + r() * 2200); }).concat([[0, slide(110, 50, .22), .7], [0, low(noise(.3, 52, 3), 1900), 1.1]])); },
    jar: function () { return set(.6, .5, bits(9, .25, 61, function (r) { return bell(1300 + r() * 2600, .1 + r() * .16); }).concat([[0, high(noise(.09, 62, 3), 1200), .6]])); },
    ice: function () { return set(.75, .5, bits(13, .34, 71, function (r) { return bell(2600 + r() * 3800, .1 + r() * .25); }).concat([[0, high(noise(.14, 72, 3), 2200), .7]])); },
    hurt: function () { return set(.34, .6, [[0, drum(150, .22, .3), 1], [.02, slide(330, 150, .24, .4), .5]]); },
    head: function () { return set(.8, .7, [[0, drum(230, .12, .5), 1], [.03, bell(880, .7), .55], [.03, bell(1174, .6), .35]]); },
    hop: function () { return set(.2, .45, [[0, slide(240, 560, .15, .2), 1]]); },
    split: function () { return set(.3, .45, [[0, slide(500, 980, .1, .2), .7], [.08, slide(620, 1240, .14, .2), .8]]); },
    pierce: function () { return set(.3, .5, [[0, high(noise(.1, 81, 2), 1500), .7], [0, slide(900, 260, .24, .3), .6]]); },
    splash: function () { return set(.95, .6, bits(12, .6, 91, function (r) { return slide(380 + r() * 500, 800 + r() * 1100, .05 + r() * .05); }).map(function (p) { return [p[0] + .16, p[1], p[2] * .4]; }).concat([[0, low(noise(.75, 92, 2), 2600, 500), 2], [0, slide(150, 60, .2), .6]])); },
    fire: function () { return set(.95, .5, bits(24, .8, 101, function (r) { return high(noise(.012 + r() * .03, r() * 999 | 1, 3), 900); }).concat([[0, whoosh(.9, 700, 1100, 102), .8]])); },
    mud: function () { return set(.45, .5, [[0, slide(170, 70, .2, .5), .8], [.03, low(noise(.35, 111, 2), 700, 250), 2], [.12, slide(260, 120, .1, .4), .4]]); },
    heal: function () { return set(1.5, .45, [[0, slide(420, 760, .09), .3], [.12, slide(470, 850, .09), .3], [.24, harp([74, 76, 79, 81, 86], .1, .8, 1), .9]]); },
    horn: function () { return set(1.15, .6, [[0, horn(233, .28, 1), .8], [.27, horn(349, .75, 1), 1]]); },   // 양각 나팔
    lion: function () { var b = buf(1.1), r = rnd(121), y = 0, ph = 0; for (var i = 0; i < b.length; i++) { var s = i / R, k = s / 1.1, f = 70 + 75 * Math.sin(Math.PI * Math.pow(k, .6)); ph += TAU * f / R; y += .22 * (r() * 2 - 1 - y); b[i] = Math.pow(Math.sin(Math.PI * Math.pow(k, .55)), 1.3) * ((ph % TAU) / TAU - .5 + y * 1.3) * (.7 + .3 * Math.sin(TAU * 27 * s)); } low(b, 900); return peak(b, .7); },
    eagle: function () { return set(.75, .35, [[0, slide(2500, 1500, .32, .3, .5), 1], [.3, slide(2250, 1250, .42, .3, .7), .8]]); },
    sheep: function () { var b = buf(.55), ph = 0; for (var i = 0; i < b.length; i++) { var s = i / R, a = Math.sin(Math.PI * Math.min(1, s / .55)); ph += TAU * (345 + 18 * Math.sin(TAU * 11 * s)) / R; var v = 0; for (var h = 1; h < 7; h++) v += Math.sin(ph * h) * [0, .5, .9, 1, .5, .3, .15][h]; b[i] = a * v * (.75 + .25 * Math.sin(TAU * 11 * s)); } return peak(low(b, 1900), .35); },
    rocks: function () { return set(1.3, .65, bits(22, 1, 131, function (r) { return drum(70 + r() * 130, .12 + r() * .12, .4, r() * 999 | 1); }).concat([[0, low(noise(1.25, 132, 1.2), 420), 2]])); },
    dust: function () { return set(.9, .4, [[0, whoosh(.85, 900, 2300, 141), 1]]); },
    out: function () { return set(.7, .3, [[0, slide(1250, 420, .65, .1, .8), 1]]); },
    win: function () { return set(3.1, .75, [[0, horn(hz(62), .16, 1), .5], [.19, horn(hz(62), .16, 1), .5], [.38, horn(hz(69), .5, 1), .65], [.9, horn(hz(66), .2, 1), .5], [1.12, horn(hz(74), .95, 1), .7], [.38, harp([50, 57, 62, 66, 69, 74], .07, 1, 1), .5], [1.12, harp([62, 66, 69, 74, 78, 81, 86], .07, 1.2, 1), .7], [0, drum(95, .3, .2), .7], [.38, drum(95, .4, .2), .8], [1.12, drum(80, .5, .2), 1], [1.12, tam(.7), .3]]); },
    lose: function () { return set(2.6, .5, [[0, pluck(hz(69), .9, .45), .8], [.28, pluck(hz(65), .9, .45), .8], [.56, pluck(hz(64), .9, .45), .8], [.9, pluck(hz(57), 1.5, .45), 1], [.9, pluck(hz(50), 1.6, .45), .8], [.9, flute(hz(69), .9), .25]]); },
    draw: function () { return harp([62, 69, 67, 69], .16, 1, .5); }
  };

  /* 곡 — 줄마다 한 악기. 수는 음높이(60 = 가운데 도), 점은 이어서 쉼. 모두 이 게임을 위해 새로 지음 */
  function seq(s) { return s.trim().split(/\s+/).filter(function (x) { return x !== '|'; }); }
  var TUNES = {
    home: {   // 양 떼 곁의 저녁, 느린 여섯 박
      step: .29, v: .1, harp: '43 50 55 59 62 59 | 40 47 52 55 59 55 | 48 52 55 60 64 60 | 50 57 62 66 69 62 | 43 50 55 59 62 59 | 45 52 57 60 64 57 | 50 57 60 62 66 62 | 43 50 55 59 55 50 | 48 55 60 64 60 55 | 47 50 55 59 62 55 | 45 52 57 60 64 60 | 50 57 62 66 62 57 | 48 52 55 60 64 60 | 43 50 55 59 62 59 | 45 52 57 50 57 62 | 43 50 55 59 62 67',
      flute: '. . . . . . | . . . . . . | . . . . . . | . . . . . . | 74 - - 71 - 74 | 76 - - - . 74 | 72 - 71 69 - 66 | 67 - - - - . | 76 - - 79 - 76 | 74 - - 71 - . | 72 - 74 76 - 72 | 69 - - - - . | 79 - - 76 - 72 | 74 - 71 67 - - | 69 - 72 71 - 69 | 67 - - - - .'
    },
    field: {   // 들판의 겨루기, 여덟으로 나눈 네 박
      step: .245, v: .1, drum: 'D . t D . t D t', tam: '. . x . . . x .',
      bass: '38 . 38 45 . 38 43 45 | 38 . 38 45 . 38 43 45 | 36 . 36 43 . 36 41 43 | 38 . 38 45 . 45 43 41 | 34 . 34 41 . 34 38 41 | 36 . 36 43 . 36 40 43 | 38 . 38 45 . 38 43 45 | 33 . 33 40 . 45 43 40 | 38 . 38 45 . 38 43 45 | 43 . 43 50 . 43 46 50 | 36 . 36 43 . 36 41 43 | 41 . 41 48 . 41 45 48 | 34 . 34 41 . 34 38 41 | 43 . 43 50 . 43 46 50 | 33 . 33 40 . 33 37 40 | 38 . 38 45 . 45 43 40',
      harp: '62 . 65 67 69 . 67 65 | 67 65 62 . 62 64 65 . | 60 . 64 65 67 . 65 64 | 65 64 62 . . . 57 60 | 62 . 65 70 69 . 67 65 | 67 . 64 60 67 . 69 70 | 69 67 65 64 62 . 65 . | 64 61 57 . 57 61 64 . | 74 . 69 . 65 69 74 . | 70 . 67 . 62 67 70 . | 72 . 67 . 64 67 72 . | 69 . 65 . 60 65 69 . | 70 69 65 . 62 65 70 . | 67 70 74 . 70 67 62 . | 69 . 67 64 61 64 67 69 | 65 64 62 . 62 . . .',
      flute: '. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | 81 - - 79 77 - 76 77 | 79 - - 77 74 - - . | 76 - - 77 79 - 76 72 | 77 - - - 81 - - . | 82 - 81 - 77 - 74 - | 79 - 77 - 74 - 70 - | 76 - - 77 76 - 73 - | 74 - - - - - . .'
    },
    dark: {   // 굴과 밤, 낮고 성기게
      step: .3, v: .085, drum: 'D . . . t . D .', tam: '. . . . . . x .',
      bass: '40 . . 40 . . 47 . | 40 . . 40 . . 41 . | 38 . . 38 . . 45 . | 40 . . 40 . . 35 . | 36 . . 36 . . 43 . | 38 . . 38 . . 45 . | 41 . . 41 . . 36 . | 40 . . 40 . . 47 .',
      harp: '. . 64 65 . 64 59 . | . . 64 65 68 65 64 . | . . 62 65 . 62 57 . | 59 . . 56 . . 52 . | . . 67 64 . 60 64 . | . . 69 65 . 62 65 . | 65 64 62 60 . 57 60 . | 59 . 56 . 52 . . .',
      flute: '. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | 71 - - - 72 - 71 - | 69 - - - 65 - - . | 67 - 65 - 64 - 60 - | 64 - - - - - . .'
    },
    giant: {   // 골리앗, 무겁고 빠르게
      step: .215, v: .1, drum: 'D . D t D . D t', tam: 'x . x . x . x x', horn: '50 - - - . . . . | . . . . . . . . | 50 - - - 51 - - - | 50 - - - . . . . | 55 - - - . . . . | 57 - - - 58 - - - | 57 - - - 55 - 51 - | 50 - - - - - . .',
      bass: '38 38 . 38 38 . 39 38 | 38 38 . 38 42 . 39 38 | 38 38 . 38 38 . 39 42 | 38 38 . 38 45 43 42 39 | 43 43 . 43 43 . 46 43 | 45 45 . 45 46 . 45 42 | 45 45 . 43 42 . 39 . | 38 38 . 38 38 . 38 .',
      harp: '62 . 63 . 66 . 63 62 | 66 67 69 . 67 66 63 . | 62 . 66 69 70 . 69 67 | 66 63 62 . 57 . 62 . | 67 . 70 74 75 . 74 70 | 69 . 73 76 75 73 70 69 | 69 67 66 63 66 63 62 60 | 62 . 62 . 74 . . .'
    }
  };
  function tune(id, later) {
    var t = TUNES[id], h = seq(t.harp), st = t.step, out = buf(h.length * st), c = {}, job = [];
    function bar(l, f) { for (var i = 0; i < l.length; i += 8) (function (i) { job.push(function () { for (var j = i; j < Math.min(l.length, i + 8); j++) f(l[j], j); }); })(i); }   // 여덟 음씩 나누어 화면이 멈추지 않게
    function one(k, f) { return c[k] || (c[k] = f()); }
    bar(h, function (n, i) { if (n !== '.') mix(out, one('h' + n, function () { return pluck(hz(+n), 1.9, .5); }), i * st, (i % 8 ? .42 : .52) + ((i * 7) % 5) * .015, true); });
    if (t.bass) bar(seq(t.bass), function (n, i) { if (n !== '.') mix(out, one('b' + n, function () { return pluck(hz(+n), 1.1, .3); }), i * st, .5, true); });
    ['flute', 'horn'].forEach(function (w) { if (!t[w]) return; var l = seq(t[w]); for (var i = 0; i < l.length; i++) { if (l[i] === '.' || l[i] === '-') continue; var k = 1; while (l[i + k] === '-') k++; (function (n, len, at) { job.push(function () { var s = w === 'flute' ? flute(hz(n), len * st - .03, n) : horn(hz(n), len * st - .05); mix(out, s, at, .2, true); mix(out, s, at + st * 1.5, .05, true); }); })(+l[i], k, i * st); } });
    if (t.drum) { var d = seq(t.drum), D = drum(78, .5, .08), T = drum(330, .1, .5), J = tam(.16), x = seq(t.tam); bar(h, function (n, i) { var a = d[i % 8], m = .9 + ((i * 5) % 7) * .02; if (a === 'D') mix(out, D, i * st, .5 * m, true); if (a === 't') mix(out, T, i * st, .2 * m, true); if (x[i % 8] === 'x') mix(out, J, i * st, .05 * m, true); }); }
    if (!later) { job.forEach(function (f) { f(); }); return even(out, t.v); }
    return new Promise(function (ok) { (function go() { var t0 = Date.now(); while (job.length && Date.now() - t0 < 8) job.shift()(); if (job.length) setTimeout(go, 0); else ok(even(out, t.v)); })(); });
  }
  function fx(id) { return FX[id] && FX[id](); } fx.names = Object.keys(FX);
  window.DuelSound = { RATE: R, fx: fx, tune: tune, tunes: Object.keys(TUNES) };
})();
