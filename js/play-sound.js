/* play-sound.js — 성경 놀이터의 게임이 함께 쓰는 소리 (2027-01-03 담임목사 지시: 게임에 사운드)
 * 음원 파일 없이 모두 그 자리에서 만든다(남의 곡 · 남의 소리 없음). 배경 음악은 한 번 만들어 두고 되풀이해 틀어 놀이 중에는 부담이 없다.
 *   PlaySound.button(단추)             누르면 「배경 음악」「효과음」 두 스위치가 뜬다. 설정은 모든 게임이 함께 쓰고 이 기기에 남는다
 *   PlaySound.add('이름', { bpm, parts: [{ i: 'pluck'|'flute'|'bass'|'drum', v: 크기, n: 'D4 F#4 G4:2 -:2 D3+A3:4' }] })
 *                                      곡 적기. 숫자는 8분음표 길이(없으면 1), - 는 쉼, + 는 함께 울림. drum 은 D(쿵) T(딱) t(약한 딱)
 *   PlaySound.add('이름', { make: 함수, rate })   이미 셈해 둔 곡: 처음 틀 때 한 번 불러 Float32Array 를 받아 되풀이한다
 *   PlaySound.sample(Float32Array, rate, { v: 크기, speed: 빠르기 })   셈해 둔 효과음 한 번. { stop } 또는 꺼져 있으면 null
 *   PlaySound.music(곡)                이름 · AudioBuffer · AudioBuffer 를 주는 Promise. 다른 곡이면 부드럽게 넘어간다. null 이면 멈춘다
 *   PlaySound.hurry(true)              곡이 조금 빨라진다(위험할 때)
 *   PlaySound.fx(function (s) { … })   효과음이 켜져 있을 때만. s.tone(주파수, 언제, 길이, 종류, 크기, 끝주파수) · s.noise(언제, 길이, 크기, 자르는 주파수) · s.pluck('D5', 언제, 크기)
 *   PlaySound.play(버퍼, { v: 크기, rate: 빠르기 })   만들어 둔 효과음 한 번
 *   PlaySound.ready(f)                 첫 손짓으로 소리가 열리면 f(AudioContext)
 * 휴대폰은 손가락이 닿은 뒤에야 소리를 허락하므로 첫 손짓에 연다. 화면을 벗어나면 멈춘다. 아이폰의 무음 스위치는 그대로 따른다.
 * 콘솔: [play-sound.js] v20270103ps1 */
console.log('[play-sound.js] v20270103ps1');
window.PlaySound = (function () {
  'use strict';
  var RATE = 44100, AC = null, musicBus, fxBus, tracks = {}, made = {}, order = [], want = null, now = null, fast = false, poked = 0, waiting = [], scales = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function load(k) { try { var v = localStorage.getItem('play_' + k); return v === null ? localStorage.getItem('ssg_mute') !== '1' : v === '1'; } catch (e) { return true; } }
  var on = { music: load('music'), fx: load('fx') };
  function hz(n) { var m = /^([A-G])([#b]?)(\d)$/.exec(n); if (!m) throw new Error('모르는 음 ' + n); return 440 * Math.pow(2, (scales[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (m[3] - 4) - 9) / 12); }

  /* ── 악기 ── c: 소리를 만들 곳(실시간 또는 미리 만들기), to: 나갈 곳, t: 때 */
  var strings = {}, bufs = new Map(), hiss = null;
  function string(f, dull) {   // 줄을 뜯는 소리(Karplus-Strong)
    var k = f.toFixed(1) + dull; if (strings[k]) return strings[k];
    var len = Math.round(RATE * (dull ? 1.3 : 1.7)), d = new Float32Array(len), p = RATE / f - .5, n = Math.floor(p), fr = p - n, line = new Float32Array(n + 1), i, x = 0, r = 1;
    for (i = 0; i <= n; i++) { r = (r * 16807) % 2147483647; x += (r / 1073741824 - 1 - x) * (dull ? .22 : .55); line[i] = x; }
    var at = 0, damp = Math.pow(.001, 1 / (f * (dull ? 1.3 : 1.9))), old = 0, top = 0;
    for (i = 0; i < len; i++) { var a = line[at], nx = at === n ? 0 : at + 1, v = a * fr + line[nx] * (1 - fr); d[i] = v * Math.min(1, i / 50, (len - i) / 3000); line[at] = damp * .5 * (v + old); old = v; at = nx; top = Math.max(top, Math.abs(d[i])); }
    for (i = 0; i < len; i++) d[i] /= top || 1; return strings[k] = d;
  }
  function wrap(d, rate) { var b = bufs.get(d); if (!b) { b = AC.createBuffer(1, d.length, rate || RATE); b.getChannelData(0).set(d); bufs.set(d, b); } return b; }
  function buf(c, to, b, t, v, rate) { var s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate || 1; g.gain.value = v; s.connect(g); g.connect(to); s.start(t); return s; }
  function tone(c, to, f, t, len, type, v, end) {
    var o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (end) o.frequency.exponentialRampToValueAtTime(end, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0006, t + len); o.connect(g); g.connect(to); o.start(t); o.stop(t + len + .02);
  }
  function noise(c, to, t, len, v, cut, type) {
    if (!hiss) { hiss = c.createBuffer(1, RATE, RATE); var d = hiss.getChannelData(0); for (var i = 0; i < RATE; i++) d[i] = Math.random() * 2 - 1; }
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss; s.loop = true; f.type = type || 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0006, t + len); s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random() * .5); s.stop(t + len + .02);
  }
  /* 곡에 쓰는 악기는 셈으로 배열에 바로 적는다. 끝을 넘는 울림은 처음으로 돌려 이음매가 없다 */
  var SIN = new Float32Array(4096); for (var si = 0; si < 4096; si++) SIN[si] = Math.sin(si / 4096 * 2 * Math.PI);
  function put(z, at, d, v) { var n = z.length, k = at % n; for (var i = 0; i < d.length; i++) { z[k] += d[i] * v; if (++k === n) k = 0; } }
  function wave(sec, f, end, shape) { var n = Math.round(sec * RATE), d = new Float32Array(n), ph = 0, r = end ? Math.pow(end / f, 1 / n) : 1; for (var i = 0; i < n; i++) { ph += f / RATE * 4096; f *= r; d[i] = SIN[ph & 4095] * shape(i / RATE, i / n); } return d; }
  function flute(f, sec) {
    var n = Math.round((sec + .1) * RATE), d = new Float32Array(n), ph = 0, lf = 0;
    for (var i = 0; i < n; i++) { var t = i / RATE; lf += 5.1 / RATE * 4096; ph += f * (1 + .005 * Math.min(1, t / .5) * SIN[lf & 4095]) / RATE * 4096; d[i] = (SIN[ph & 4095] + .2 * SIN[ph * 2 & 4095] + .09 * SIN[ph * 3 & 4095]) * Math.min(1, t / .07) * Math.min(1, (n - i) / RATE / .14); }
    return d;
  }
  function beat(k) {
    if (k === 'D') return wave(.34, 128, 56, function (t) { return Math.min(1, t / .004) * Math.exp(-t * 11); });
    var d = wave(.09, 430, 300, function (t) { return .35 * Math.exp(-t * 50); }), x = 0, y = 0, g = k === 'T' ? 1 : .45; for (var i = 0; i < d.length; i++) { var w = Math.random() * 2 - 1; x += (w - x) * .45; y += (x - y) * .12; d[i] = g * (d[i] + (x - y) * .9 * Math.exp(-i / RATE * 55)); } return d;
  }
  /* ── 곡 ── */
  function read(n) { var at = 0, out = []; n.trim().split(/\s+/).forEach(function (w) { if (w === '|') return; var p = w.split(':'), l = +(p[1] || 1); if (p[0] !== '-') out.push([at, l, p[0].split('+')]); at += l; }); return { len: at, notes: out }; }
  function rest() { return new Promise(function (ok) { setTimeout(ok, 0); }); }
  function render(name) {
    if (made[name]) return made[name]; order.push(name); if (order.length > 3) delete made[order.shift()];   // 오래된 곡은 버려 메모리를 아낀다
    return made[name] = (tracks[name].make ? rest().then(function () { return tracks[name].make(); }) : compose(tracks[name])).catch(function (e) { delete made[name]; order.splice(order.indexOf(name), 1); throw e; });
  }
  async function compose(T) {   // 화면이 끊기지 않게 조금씩 나누어 만든다
    var e = 30 / T.bpm, parts = T.parts.map(function (p) { var x = read(p.n); x.p = p; return x; }), beats = Math.max.apply(null, parts.map(function (p) { return p.len; })), size = Math.round(beats * e * RATE), z = new Float32Array(size), kept = {}, mark = performance.now(), i;
    function keep(k, f) { return kept[k] || (kept[k] = f()); }
    for (var P of parts) for (var from = 0; from < beats; from += P.len) for (var o of P.notes) {   // 짧은 가락은 곡 끝까지 되풀이한다
      var b = from + o[0], q = P.p.i; if (b >= beats) break; var at = Math.round(b * e * RATE), v = P.p.v * (b % 8 === 0 ? 1.12 : b % 2 ? .84 : 1);
      o[2].forEach(function (n, j) {
        if (q === 'drum') put(z, at, keep(n, function () { return beat(n); }), v);
        else if (q === 'flute') put(z, at, keep(n + o[1], function () { return flute(hz(n), o[1] * e); }), v);
        else { put(z, at + j * 530, string(hz(n), q === 'bass' ? 1 : 0), v); if (q === 'bass') put(z, at, keep('b' + n + o[1], function () { var s = Math.min(1, o[1] * e + .1); return wave(s, hz(n), 0, function (t, k) { return Math.min(1, t / .006) * (1 - k) * (1 - k); }); }), v * .7); }
      });
      if (performance.now() - mark > 10) { await rest(); mark = performance.now(); }
    }
    // 방의 울림: 되먹임 넷. 두 바퀴 돌려 처음에도 끝의 울림이 이어지게 한다
    var out = new Float32Array(size), L = [1557, 1617, 1491, 1422].map(function (n) { return { d: new Float32Array(n), i: 0, lp: 0 }; }), top = 0;
    for (var pass = 0; pass < 2; pass++) for (i = pass ? 0 : Math.max(0, size - RATE * 2); i < size; i++) {
      var wet = 0; for (var c = 0; c < 4; c++) { var l = L[c], y = l.d[l.i]; wet += y; l.lp += (y - l.lp) * .6; l.d[l.i] = z[i] + l.lp * .78; if (++l.i === l.d.length) l.i = 0; }
      if (pass) { var s = out[i] = z[i] + wet * .055; if (s < 0) s = -s; if (s > top) top = s; }
      if (!(i & 65535) && performance.now() - mark > 10) { await rest(); mark = performance.now(); }
    }
    for (i = 0; i < size; i++) out[i] *= .8 / (top || 1); return out;
  }
  function fade(n, v, s) { var t = AC.currentTime; n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(v, t + s); }
  function tune() {
    if (!AC) return; var id = on.music ? want : null; if (now && now.id === id) return;
    if (now) { var old = now; now = null; if (old.s) { fade(old, 0, .5); old.s.stop(AC.currentTime + .55); } } if (!id) return;
    var me = now = { id: id }; (typeof id === 'string' ? (tracks[id] ? render(id) : Promise.reject()) : Promise.resolve(id)).then(function (b) {
      if (now !== me) return; if (b instanceof Float32Array) { var d = b; b = AC.createBuffer(1, d.length, tracks[id].rate || RATE); b.getChannelData(0).set(d); } me.g = AC.createGain(); me.g.gain.value = 0; me.g.connect(musicBus); me.s = AC.createBufferSource(); me.s.buffer = b; me.s.loop = true; me.s.playbackRate.value = fast ? 1.12 : 1; me.s.connect(me.g); me.s.start(); fade(me, 1, .6);
    }).catch(function () { });
  }

  /* ── 여닫기 ── */
  function wake() {
    poked = Date.now();
    try {
      if (!AC) {
        AC = new (window.AudioContext || window.webkitAudioContext)(); var c = AC.createDynamicsCompressor(); c.threshold.value = -14; c.connect(AC.destination); musicBus = AC.createGain(); musicBus.gain.value = .42; musicBus.connect(c); fxBus = AC.createGain(); fxBus.gain.value = .9; fxBus.connect(c);
        AC.createBufferSource().start(); waiting.splice(0).forEach(function (f) { f(AC); });
      }
      if (AC.state !== 'running') AC.resume().catch(function () { });
      tune();
    } catch (e) { }
  }
  ['pointerup', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (k) { window.addEventListener(k, function () { if (!AC || AC.state !== 'running') wake(); }, true); });
  document.addEventListener('visibilitychange', function () { if (!AC) return; if (document.hidden) AC.suspend().catch(function () { }); else AC.resume().catch(function () { }); });
  function can() { return AC && on.fx && !document.hidden && (AC.state === 'running' || Date.now() - poked < 400); }
  function fx(f) {
    if (!can()) return; var t0 = AC.currentTime + .005;
    try { f({ tone: function (q, at, len, type, v, end) { tone(AC, fxBus, q, t0 + at, len, type, v, end); }, noise: function (at, len, v, cut, type) { noise(AC, fxBus, t0 + at, len, v, cut, type); }, pluck: function (n, at, v) { buf(AC, fxBus, wrap(string(hz(n), 0)), t0 + at, v); } }); } catch (e) { }
  }

  function sample(d, rate, o) { if (!can()) return null; o = o || {}; var s = buf(AC, fxBus, wrap(d, rate), AC.currentTime, o.v != null ? o.v : 1, o.speed); return { stop: function () { try { s.stop(); } catch (e) { } } }; }

  /* ── 켜고 끄는 단추 ── */
  var card = null;
  function set(k, v) { on[k] = v; try { localStorage.setItem('play_' + k, v ? '1' : '0'); } catch (e) { } if (k === 'music') tune(); else fx(function (s) { s.pluck('D5', 0, .4); }); }
  function open(from) {
    if (card) return close(); var css = document.getElementById('psnd') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'psnd' }));
    css.textContent = '.psnd{position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.12);display:flex;align-items:center;justify-content:center}.psnd>div{width:264px;background:#fff;color:#1d1d1f;border-radius:18px;padding:8px 20px;font-size:17px}.psnd button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:space-between;width:100%;min-height:56px;-webkit-tap-highlight-color:transparent}.psnd button+button{border-top:1px solid #e3e3e6}.psnd button:focus-visible{outline:2px solid #1d1d1f;outline-offset:2px}.psnd i{width:50px;height:30px;border-radius:15px;background:#d9d9de;position:relative;transition:background .15s}.psnd i::after{content:"";position:absolute;left:2px;top:2px;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .15s}.psnd [aria-checked=true] i{background:#1d1d1f}.psnd [aria-checked=true] i::after{transform:translateX(20px)}';
    card = document.createElement('div'); card.className = 'psnd'; var box = document.createElement('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '소리'); card.appendChild(box);
    [['music', '배경 음악'], ['fx', '효과음']].forEach(function (x) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on[x[0]]); b.append(x[1], document.createElement('i')); b.onclick = function () { set(x[0], !on[x[0]]); b.setAttribute('aria-checked', on[x[0]]); }; box.appendChild(b); });
    card.addEventListener('click', function (e) { if (e.target === card) close(); }); card.from = from; document.body.appendChild(card); box.firstChild.focus({ preventScroll: true });
  }
  function close() { if (!card) return; var f = card.from; card.remove(); card = null; if (f && f.focus) f.focus({ preventScroll: true }); }
  window.addEventListener('keydown', function (e) { if (card && e.key === 'Escape') close(); });

  return {
    add: function (n, t) { tracks[n] = t; }, music: function (x) { want = x || null; tune(); }, hurry: function (v) { if (fast === !!v) return; fast = !!v; if (now && now.s) now.s.playbackRate.setTargetAtTime(fast ? 1.12 : 1, AC.currentTime, .3); },
    fx: fx, sample: sample, play: function (b, o) { if (can() && b) buf(AC, fxBus, b, AC.currentTime, o && o.v != null ? o.v : 1, o && o.rate); }, ready: function (f) { if (AC) f(AC); else waiting.push(f); },
    button: function (b) { b.textContent = '소리'; b.setAttribute('aria-haspopup', 'dialog'); b.onclick = function () { open(b); }; }, on: on, _read: read, _string: string, _hz: hz, _render: render, _tracks: tracks
  };
})();
