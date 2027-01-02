/* ss-game-play.js — 주일학교 말씀 게임: 게임 다섯 (2027-01-02 담임목사 지시)
 * 게임마다 window.SSG.games[id](ctx) 가 한 판을 그린다.
 *   ctx.el 그릴 자리 · ctx.stage 1~5 · ctx.snd 소리 · ctx.hud({hearts,combo,info,bar}) · ctx.toast(글) · ctx.end(이겼나, 별) · ctx.help([{label,n,fn}]) 찬스 단추
 *   돌려주는 것: { stop() } — 도중에 나가면 시계 · 그리기를 멈춘다.
 * 콘솔: [ss-game-play.js] v20270102wg1 */
console.log('[ss-game-play.js] v20270102wg1');
(function () {
  'use strict';
  var IMG = 'images/ssgame/', V = '.webp?v=1';
  var img = function (n) { return IMG + n + V; };
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function timers() {
    var l = []; return {
      later: function (f, ms) { var t = setTimeout(f, ms); l.push(t); return t; },
      every: function (f, ms) { var t = setInterval(f, ms); l.push(t); return t; },
      clear: function () { l.forEach(function (t) { clearTimeout(t); clearInterval(t); }); l = []; }
    };
  }
  function load(names) {
    var o = {}; names.forEach(function (n) { var i = new Image(); i.src = img(n); o[n] = i; }); return o;
  }
  var ready = function (i) { return i && i.complete && i.naturalWidth > 0; };

  /* ── 성경 인물: 짝 · 카드 · 문제 ── 성경 글은 개역개정(data/bible-gyr.json)에서 그대로 */
  var PEOPLE = [
    { id: 'noah', n: '노아', item: 'ark', it: '방주', fact: '하나님 말씀대로 방주를 지었어요', v: '노아가 그와 같이 하여 하나님이 자기에게 명하신 대로 다 준행하였더라', r: '창세기 6:22', q: '노아가 하나님 말씀대로 만든 것은?', a: ['방주', '성벽', '수레'] },
    { id: 'abraham', n: '아브라함', item: 'altar', it: '제단', fact: '하나님을 믿고 제단을 쌓았어요', v: '아브람이 여호와를 믿으니 여호와께서 이를 그의 의로 여기시고', r: '창세기 15:6', q: '하나님을 믿고 고향을 떠난 믿음의 조상은?', a: ['아브라함', '골리앗', '삭개오'] },
    { id: 'joseph', n: '요셉', item: 'coat', it: '채색옷', fact: '아버지가 채색옷을 지어 주었어요', v: '여호와께서 요셉과 함께 하심이라', r: '창세기 39:23', q: '아버지 야곱이 요셉에게 지어 준 것은?', a: ['채색옷', '물맷돌', '두루마리'] },
    { id: 'moses', n: '모세', item: 'redsea', it: '홍해', fact: '하나님이 홍해를 갈라 주셨어요', v: '여호와께서 너희를 위하여 싸우시리니 너희는 가만히 있을지니라', r: '출애굽기 14:14', q: '모세가 손을 내밀자 갈라진 바다는?', a: ['홍해', '갈릴리', '지중해'] },
    { id: 'joshua', n: '여호수아', item: 'wall', it: '여리고 성', fact: '외치자 여리고 성이 무너졌어요', v: '강하고 담대하라 두려워하지 말며 놀라지 말라', r: '여호수아 1:9', q: '백성이 크게 외치자 무너진 성은?', a: ['여리고', '예루살렘', '베들레헴'] },
    { id: 'ruth', n: '룻', item: 'wheat', it: '이삭', fact: '밭에서 이삭을 주웠어요', v: '어머니의 백성이 나의 백성이 되고 어머니의 하나님이 나의 하나님이 되시리니', r: '룻기 1:16', q: '룻이 보아스의 밭에서 주운 것은?', a: ['이삭', '돌', '물고기'] },
    { id: 'david', n: '다윗', item: 'goliath', it: '골리앗', fact: '하나님을 의지해 골리앗을 이겼어요', v: '여호와는 나의 목자시니 내게 부족함이 없으리로다', r: '시편 23:1', q: '다윗이 골리앗을 이길 때 쓴 것은?', a: ['물맷돌', '큰 칼', '활'] },
    { id: 'elijah', n: '엘리야', item: 'fire', it: '하늘의 불', fact: '기도하자 하늘에서 불이 내렸어요', v: '여호와 그는 하나님이시로다', r: '열왕기상 18:39', q: '엘리야가 기도하자 하늘에서 내린 것은?', a: ['불', '눈', '떡'] },
    { id: 'daniel', n: '다니엘', item: 'lion', it: '사자', fact: '하나님이 사자 굴에서 지켜 주셨어요', v: '그의 몸이 조금도 상하지 아니하였으니 이는 그가 자기의 하나님을 믿음이었더라', r: '다니엘 6:23', q: '다니엘이 던져진 곳은 어디인가요?', a: ['사자 굴', '우물', '방주'] },
    { id: 'jonah', n: '요나', item: 'fish', it: '큰 물고기', fact: '큰 물고기 배 속에서 기도했어요', v: '구원은 여호와께 속하였나이다', r: '요나 2:9', q: '요나가 물고기 배 속에 있었던 날은?', a: ['사흘', '하루', '한 달'] },
    { id: 'john', n: '세례 요한', item: 'jordan', it: '요단강', fact: '요단강에서 세례를 주었어요', v: '보라 세상 죄를 지고 가는 하나님의 어린 양이로다', r: '요한복음 1:29', q: '세례 요한이 세례를 준 강은?', a: ['요단강', '나일강', '한강'] },
    { id: 'peter', n: '베드로', item: 'water', it: '바다', fact: '예수님을 보고 물 위를 걸었어요', v: '믿음이 작은 자여 왜 의심하였느냐', r: '마태복음 14:31', q: '물 위를 걸어 예수님께 간 제자는?', a: ['베드로', '마태', '빌립'] },
    { id: 'nicodemus', n: '니고데모', item: 'night', it: '밤', fact: '밤에 예수님을 찾아왔어요', v: '하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니', r: '요한복음 3:16', q: '니고데모는 언제 예수님을 찾아왔나요?', a: ['밤', '새벽', '점심때'] },
    { id: 'zacchaeus', n: '삭개오', item: 'tree', it: '돌무화과나무', fact: '예수님을 보려고 나무에 올랐어요', v: '인자가 온 것은 잃어버린 자를 찾아 구원하려 함이니라', r: '누가복음 19:10', q: '삭개오가 예수님을 보려고 올라간 곳은?', a: ['나무', '지붕', '성벽'] },
    { id: 'martha', n: '마르다', item: 'kitchen', it: '부엌', fact: '예수님을 대접하느라 바빴어요', v: '마리아는 이 좋은 편을 택하였으니 빼앗기지 아니하리라', r: '누가복음 10:42', q: '마르다의 동생으로 말씀을 들은 사람은?', a: ['마리아', '룻', '에스더'] },
    { id: 'mary', n: '마리아', item: 'jar', it: '향유', fact: '귀한 향유를 예수님께 부었어요', v: '그는 힘을 다하여 내 몸에 향유를 부어 내 장례를 미리 준비하였느니라', r: '마가복음 14:8', q: '베다니에서 예수님께 부어 드린 것은?', a: ['향유', '우유', '포도즙'] },
    { id: 'thomas', n: '도마', item: 'nail', it: '못 자국', fact: '부활하신 예수님의 손을 보았어요', v: '나의 주님이시요 나의 하나님이시니이다', r: '요한복음 20:28', q: '도마가 보고 싶다고 한 것은?', a: ['못 자국', '무지개', '별'] },
    { id: 'stephen', n: '스데반', item: 'stones', it: '돌', fact: '돌에 맞으면서도 용서를 빌었어요', v: '주여 이 죄를 그들에게 돌리지 마옵소서', r: '사도행전 7:60', q: '스데반은 돌을 던진 사람들을 위해 무엇을 했나요?', a: ['용서를 빌었어요', '화를 냈어요', '도망갔어요'] },
    { id: 'philip', n: '빌립', item: 'chariot', it: '수레', fact: '수레에 올라 예수님을 전했어요', v: '빌립이 입을 열어 이 글에서 시작하여 예수를 가르쳐 복음을 전하니', r: '사도행전 8:35', q: '빌립이 수레에서 복음을 전한 사람은 어느 나라 사람?', a: ['에디오피아', '로마', '애굽'] },
    { id: 'paul', n: '바울', item: 'light', it: '밝은 빛', fact: '다메섹 길에서 예수님을 만났어요', v: '내게 능력 주시는 자 안에서 내가 모든 것을 할 수 있느니라', r: '빌립보서 4:13', q: '바울이 빛 가운데 예수님을 만난 길은?', a: ['다메섹 길', '엠마오 길', '여리고 길'] }
  ];
  var DISCIPLES = ['베드로', '안드레', '야고보', '요한', '빌립', '바돌로매', '도마', '마태', '작은 야고보', '다대오', '시몬', '가룟 유다'];

  /* ───────── 1. 말씀 짝꿍 ───────── */
  function pairs(ctx) {
    var S = [null, { n: 4, t: 70, c: 4 }, { n: 6, t: 100, c: 4 }, { n: 8, t: 125, c: 4 }, { n: 10, t: 150, c: 4 }, { n: 10, t: 125, c: 4, mix: 1 }][ctx.stage];
    var T = timers(), pick = shuffle(PEOPLE).slice(0, S.n), cards = [], open = [], left = S.n, combo = 0, lock = true, time = S.t, miss = 0, over = false, paused = true;
    pick.forEach(function (p, i) { cards.push({ k: i, im: 'p_' + p.id, t: p.n, p: p }, { k: i, im: 'p_' + p.item, t: p.it, p: p }); });
    cards = shuffle(cards);
    ctx.el.innerHTML = '<div class="pr-wrap"><div class="pr-grid pr-n' + S.n + '">' + cards.map(function (c, i) {
      return '<button type="button" class="pr-card" data-i="' + i + '" data-k="' + c.k + '" aria-label="뒤집힌 카드"><span class="pr-in"><span class="pr-back"></span>' +
        '<span class="pr-face" style="--c:' + (ctx.stage <= 2 ? 'hsl(' + (c.k * 360 / S.n) + ' 75% 52%)' : '#E8B33C') + '"><img src="' + img(c.im) + '" alt="" draggable="false"><b>' + c.t + '</b></span></span></button>';
    }).join('') + '</div></div>';
    var els = Array.prototype.slice.call(ctx.el.querySelectorAll('.pr-card'));
    function hud() { ctx.hud({ bar: time / S.t, info: Math.ceil(time) + '초', combo: combo }); }
    function face(e, on) { e.classList.toggle('on', on); e.setAttribute('aria-label', on ? e.querySelector('b').textContent : '뒤집힌 카드'); }
    function peek(ms) { lock = true; paused = true; els.forEach(function (e) { face(e, true); }); T.later(function () { els.forEach(function (e) { if (!e.classList.contains('ok')) face(e, false); }); open = []; lock = false; paused = false; }, ms); }
    ctx.toast('인물과 이야기를 짝지어요!'); peek([0, 3000, 3500, 3500, 4000, 4000][ctx.stage]);
    T.every(function () { if (paused || over) return; time -= .1; if (time <= 0) { time = 0; over = true; hud(); ctx.end(false); return; } hud(); }, 100); hud();
    function mix() {   // 도전 단계: 세 번 틀리면 남은 카드 두 장이 자리를 바꾼다
      var r = shuffle(els.filter(function (e) { return !e.classList.contains('ok'); })); if (r.length < 4) return;
      var a = r[0], b = r[1], m = document.createComment(''); a.parentNode.insertBefore(m, a); b.parentNode.insertBefore(a, b); m.parentNode.insertBefore(b, m); m.remove();
      a.classList.add('mv'); b.classList.add('mv'); T.later(function () { a.classList.remove('mv'); b.classList.remove('mv'); }, 500); ctx.toast('앗, 카드 두 장이 자리를 바꿨어요!');
    }
    ctx.el.firstChild.onclick = function (ev) {
      var e = ev.target.closest('.pr-card'); if (!e || lock || over || e.classList.contains('on')) return;
      face(e, true); ctx.snd('flip'); open.push(e); if (open.length < 2) return;
      var a = open[0], b = open[1]; open = [];
      if (a.dataset.k === b.dataset.k) {
        combo++; left--; a.classList.add('ok'); b.classList.add('ok'); ctx.snd('good', combo);
        var p = pick[a.dataset.k], plus = combo > 1 ? 2 * (combo - 1) : 0; time = Math.min(S.t, time + plus);
        ctx.toast(p.n + ': ' + p.fact + (plus ? ' (+' + plus + '초)' : '')); hud();
        if (!left) { over = true; T.later(function () { var r = time / S.t; ctx.end(true, r >= .5 ? 3 : r >= .22 ? 2 : 1); }, 900); }
      } else {
        combo = 0; miss++; lock = true; hud(); ctx.snd('bad');
        T.later(function () { face(a, false); face(b, false); lock = false; if (S.mix && miss % 3 === 0) mix(); }, 850);
      }
    };
    ctx.help([{ label: '모두 보기', n: 2, fn: function () { if (lock || over) return false; peek(1500); return true; } }]);
    return { stop: T.clear };
  }

  /* ───────── 2. 열두 등불 ───────── */
  function lamps(ctx) {
    var S = [null, { n: 4, to: 4, c: 2 }, { n: 6, to: 5, c: 3 }, { n: 9, to: 6, c: 3 }, { n: 9, to: 8, c: 3 }, { n: 12, to: 10, c: 3 }][ctx.stage];
    var T = timers(), seq = [], at = 0, hearts = 3, combo = 0, lock = true, over = false, who = shuffle(DISCIPLES.map(function (_, i) { return i; }).slice(0, S.n === 12 ? 12 : 11)).slice(0, S.n);
    ctx.el.innerHTML = '<div class="lp-wrap"><p class="lp-say" id="lpSay"></p><div class="lp-grid lp-' + S.n + '" style="--c:' + S.c + '">' + who.map(function (d, i) {
      return '<button type="button" class="lp" data-i="' + i + '"><img src="' + img('d' + d) + '" alt="" draggable="false"><b>' + DISCIPLES[d] + '</b></button>';
    }).join('') + '</div></div>';
    var els = ctx.el.querySelectorAll('.lp'), say = ctx.el.querySelector('#lpSay');
    function hud() { ctx.hud({ hearts: hearts, bar: (seq.length - (lock ? 1 : 0) + at / Math.max(1, seq.length) - 1) / S.to, info: Math.max(seq.length, 1) + ' / ' + S.to, combo: combo }); }
    function lit(i, ms) { els[i].classList.add('lit'); ctx.snd('lamp', i); T.later(function () { els[i].classList.remove('lit'); }, ms); }
    function show() {
      lock = true; at = 0; say.textContent = '불이 켜지는 차례를 잘 보세요'; ctx.el.firstChild.classList.add('dark'); hud();
      var gap = clamp(720 - seq.length * 30 - ctx.stage * 20, 380, 700);
      seq.forEach(function (x, k) { T.later(function () { lit(x, gap * .68); }, 600 + k * gap); });
      T.later(function () { lock = false; say.textContent = '이제 차례대로 눌러요!'; ctx.el.firstChild.classList.remove('dark'); }, 600 + seq.length * gap);
    }
    function next() { var x; do { x = Math.floor(Math.random() * S.n); } while (seq.length && x === seq[seq.length - 1]); seq.push(x); show(); }
    seq.push(Math.floor(Math.random() * S.n)); next();
    ctx.el.firstChild.onclick = function (ev) {
      var e = ev.target.closest('.lp'); if (!e || lock || over) return; var i = +e.dataset.i;
      if (i === seq[at]) {
        lit(i, 230); at++; hud();
        if (at === seq.length) {
          lock = true; combo++; T.later(function () { ctx.snd('good', combo); }, 250); hud();
          if (seq.length >= S.to) { over = true; T.later(function () { ctx.end(true, hearts); }, 1000); els.forEach(function (x, k) { T.later(function () { x.classList.add('lit'); }, k * 50); }); return; }
          say.textContent = ['좋아요!', '잘했어요!', '놀라워요!', '기억왕!'][seq.length % 4]; T.later(next, 900);
        }
      } else {
        hearts--; combo = 0; lock = true; e.classList.add('no'); ctx.snd('bad'); T.later(function () { e.classList.remove('no'); }, 500); hud();
        if (hearts <= 0) { over = true; T.later(function () { ctx.end(false); }, 700); return; }
        say.textContent = '괜찮아요, 다시 보여 줄게요'; T.later(show, 1100);
      }
    };
    ctx.help([{ label: '다시 보기', n: 2, fn: function () { if (lock || over) return false; show(); return true; } }]);
    return { stop: T.clear };
  }

  /* ───────── 3. 말씀 책장 ───────── */
  var BOOKS = [null,
    { t: '모세오경', b: '창세기 출애굽기 레위기 민수기 신명기' },
    { t: '역사서', b: '여호수아 사사기 룻기 사무엘상 사무엘하 열왕기상 열왕기하 역대상 역대하 에스라 느헤미야 에스더' },
    { t: '시가서와 대선지서', b: '욥기 시편 잠언 전도서 아가 이사야 예레미야 예레미야애가 에스겔 다니엘' },
    { t: '소선지서', b: '호세아 요엘 아모스 오바댜 요나 미가 나훔 하박국 스바냐 학개 스가랴 말라기' },
    { t: '신약 27권', b: '마태복음 마가복음 누가복음 요한복음 사도행전 로마서 고린도전서 고린도후서 갈라디아서 에베소서 빌립보서 골로새서 데살로니가전서 데살로니가후서 디모데전서 디모데후서 디도서 빌레몬서 히브리서 야고보서 베드로전서 베드로후서 요한일서 요한이서 요한삼서 유다서 요한계시록' }];
  function books(ctx) {
    var S = BOOKS[ctx.stage], all = S.b.split(' '), T = timers(), at = 0, hearts = 3, combo = 0, over = false, per = 6, fast = 0, t0 = 0;
    var COL = ['#C8473F', '#E07A2F', '#2E9C8A', '#6A4FC0', '#2F86D0', '#D9A21F', '#3E9E4F', '#A03FB0', '#7B9A2A', '#3457C4'];
    ctx.el.innerHTML = '<div class="bk-wrap"><div class="bk-study"><h3>' + S.t + '</h3><p>차례를 먼저 익혀요</p><ol>' + all.map(function (b) { return '<li>' + b + '</li>'; }).join('') + '</ol><button type="button" class="sg-btn big" id="bkGo">다 외웠어요, 시작!</button></div></div>';
    ctx.hud({ hearts: 3, info: '0 / ' + all.length, bar: 0 });
    function hud() { ctx.hud({ hearts: hearts, combo: combo, info: at + ' / ' + all.length, bar: at / all.length }); }
    function spine(i) { return '<i class="bk-sp" style="--c:' + COL[i % 10] + '"><span>' + all[i] + '</span></i>'; }
    function table() {
      var from = at, to = Math.min(all.length, at + per); var w = ctx.el.querySelector('.bk-table');
      w.innerHTML = shuffle(all.slice(from, to).map(function (b, i) { return from + i; })).map(function (i) { return '<button type="button" class="bk-book" data-n="' + i + '" style="--c:' + COL[i % 10] + '">' + all[i] + '</button>'; }).join('');
      t0 = Date.now();
    }
    function shelf() {
      var s = ctx.el.querySelector('.bk-shelf'); s.innerHTML = all.map(function (b, i) { return i < at ? spine(i) : '<i class="bk-sp empty' + (i === at ? ' now' : '') + '"><span>' + (i + 1) + '</span></i>'; }).join('');
      var n = s.querySelector('.now'); if (n) s.scrollTo({ left: n.offsetLeft - s.clientWidth / 2, behavior: 'smooth' });
    }
    function begin() {
      ctx.el.innerHTML = '<div class="bk-wrap play"><div class="bk-shelf"></div><p class="bk-ask" id="bkAsk"></p><div class="bk-table"></div><img class="bk-ez" src="' + img('ez') + '" alt=""></div>';
      table(); shelf(); ask(); hud();
      ctx.el.querySelector('.bk-table').onclick = function (ev) {
        var e = ev.target.closest('.bk-book'); if (!e || over || e.classList.contains('gone')) return;
        if (+e.dataset.n === at) {
          combo++; if (Date.now() - t0 < 2500) fast++; t0 = Date.now(); ctx.snd('good', combo); e.classList.add('gone'); at++; shelf(); hud();
          if (combo > 0 && combo % 5 === 0) { ctx.toast(combo + '권 연속! 대단해요'); if (hearts < 3) { hearts++; hud(); } }
          if (at === all.length) { over = true; ask(); T.later(function () { ctx.end(true, hearts); }, 900); return; }
          if (at % per === 0) T.later(table, 250); ask();
        } else { hearts--; combo = 0; ctx.snd('bad'); e.classList.add('no'); T.later(function () { e.classList.remove('no'); }, 450); hud(); if (hearts <= 0) { over = true; T.later(function () { ctx.end(false); }, 600); } }
      };
      ctx.help([{ label: '에스라 찬스', n: 2, fn: function () { var b = ctx.el.querySelector('.bk-book[data-n="' + at + '"]'); if (over || !b) return false; b.classList.add('hint'); return true; } }]);
    }
    function ask() { var p = ctx.el.querySelector('#bkAsk'); p.innerHTML = over ? S.t + ' 완성!' : at ? '<b>' + all[at - 1] + '</b> 다음 책은?' : S.t + '의 첫 번째 책은?'; }
    ctx.el.querySelector('#bkGo').onclick = function () { ctx.snd('tap'); begin(); };
    return { stop: T.clear };
  }

  /* ── 캔버스 공통 ── 가로 360 을 기준으로 그린다 */
  function canvas(ctx, step, draw) {
    var cv = document.createElement('canvas'); cv.className = 'sg-cv'; ctx.el.innerHTML = ''; ctx.el.appendChild(cv);
    var c = cv.getContext('2d'), w = { W: 360, H: 560, k: 1, cv: cv }, raf = 0, last = 0, on = true;
    function fit() { var r = ctx.el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); w.k = r.width / 360; w.H = r.height / w.k; cv.width = r.width * d; cv.height = r.height * d; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; c.setTransform(d * w.k, 0, 0, d * w.k, 0, 0); }
    fit(); addEventListener('resize', fit);
    function loop(t) { if (!on) return; var dt = Math.min(.034, (t - (last || t)) / 1000); last = t; step(dt, w); draw(c, w); raf = requestAnimationFrame(loop); }
    w.pt = function (e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / w.k, y: (e.clientY - r.top) / w.k }; };
    w.stop = function () { on = false; cancelAnimationFrame(raf); removeEventListener('resize', fit); };
    w.go = function () { raf = requestAnimationFrame(loop); };
    return w;
  }
  function cover(c, i, W, H, ay) { if (!ready(i)) { c.fillStyle = '#8CC8F0'; c.fillRect(0, 0, W, H); return; } var s = Math.max(W / i.naturalWidth, H / i.naturalHeight), w = i.naturalWidth * s, h = i.naturalHeight * s; c.drawImage(i, (W - w) / 2, (H - h) * (ay == null ? .5 : ay), w, h); }
  function put(c, i, x, y, h, flip) { if (!ready(i)) return; var w = h * i.naturalWidth / i.naturalHeight; c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.drawImage(i, -w / 2, -h, w, h); c.restore(); }
  function label(c, t, x, y, s, col) { c.font = s + 'px Jua, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = s * .28; c.strokeStyle = 'rgba(74,38,10,.9)'; c.strokeText(t, x, y); c.fillStyle = col || '#FFE27A'; c.fillText(t, x, y); }
  function sparks() {
    var l = []; return {
      add: function (x, y, n, col) { for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, v = 40 + Math.random() * 130; l.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: .7, c: col || '#FFE27A' }); } },
      step: function (d) { l = l.filter(function (p) { p.t -= d; p.x += p.vx * d; p.y += p.vy * d; p.vy += 300 * d; return p.t > 0; }); },
      draw: function (c) { l.forEach(function (p) { c.globalAlpha = clamp(p.t * 2, 0, 1); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, 3, 0, 7); c.fill(); }); c.globalAlpha = 1; }
    };
  }

  /* ───────── 4. 느헤미야 성벽 쌓기 ───────── */
  function wall(ctx) {
    var S = [null, { to: 6, v: 105 }, { to: 8, v: 125 }, { to: 10, v: 145, foe: 1 }, { to: 12, v: 165, foe: 1 }, { to: 15, v: 185, foe: 2 }][ctx.stage];
    var I = load(['bg_wall', 'neh', 'neh_cheer', 'crown', 'b011', 'b013', 'b015', 'b017', 'b019', 'b023', 'b025', 'b027']), TEX = ['b015', 'b013', 'b011', 'b019', 'b017', 'b023', 'b025', 'b027'];
    var BH = 34, st = [], hearts = 3, combo = 0, cur = null, fall = null, over = false, cam = 0, slow = 0, shake = 0, msg = null, sp = sparks(), T = timers(), baseW = 190, cheer = 0;
    var top = function () { return st.length ? st[st.length - 1] : { x: 180 - baseW / 2, w: baseW }; };
    function spawn() {
      var t = top(), l = st.length % 2 === 0; cur = { w: t.w, x: l ? -t.w * .6 : 360 - t.w * .4, d: l ? 1 : -1, v: S.v * (1 + st.length * .035), n: st.length };
      if (S.foe && st.length && st.length % (S.foe === 2 ? 3 : 4) === 0) { cur.foe = 1; say('훼방꾼 산발랏이 돌을 흔들어요!'); }
    }
    function say(t) { msg = { t: t, s: 1.5 }; }
    function hud() { ctx.hud({ hearts: hearts, combo: combo, info: st.length + ' / ' + S.to + '단', bar: st.length / S.to }); }
    function drop() {
      if (!cur || over) return; var t = top(), b = cur, L = Math.max(b.x, t.x), R = Math.min(b.x + b.w, t.x + t.w), o = R - L; cur = null;
      if (o < 12) { hearts--; combo = 0; fall = { x: b.x, w: b.w, y: 0, vy: 0, n: b.n }; shake = .3; ctx.snd('bad'); hud(); if (hearts <= 0) { over = true; T.later(function () { ctx.end(false); }, 900); } else { say('괜찮아요, 다시 쌓아요!'); T.later(spawn, 650); } return; }
      var off = Math.abs(b.x - t.x);
      if (off < 6) { combo++; var g = combo >= 2 ? 14 : 0, nw = Math.min(baseW, t.w + g); st.push({ x: clamp(t.x - (nw - t.w) / 2, 0, 360 - nw), w: nw, n: b.n }); ctx.snd('good', combo); say(combo > 1 ? '딱 맞음 ' + combo + '번 연속! 돌이 넓어져요' : '딱 맞아요!'); }
      else { combo = 0; fall = { x: b.x < t.x ? b.x : R, w: b.w - o, y: 0, vy: 0, n: b.n }; st.push({ x: L, w: o, n: b.n }); ctx.snd('stone'); }
      st[st.length - 1].land = .18; w.land = 1; hud();
      if (st.length >= S.to) { over = true; cheer = 1; say('성벽 완성!'); ctx.snd('good', 6); T.later(function () { ctx.end(true, hearts); }, 1500); } else T.later(spawn, 260);
    }
    var w = canvas(ctx, function (d) {
      if (slow > 0) slow -= d; if (shake > 0) shake -= d; if (msg && (msg.s -= d) < 0) msg = null;
      if (cur) { cur.x += cur.d * cur.v * d * (slow > 0 ? .45 : 1) * (cur.foe ? 1 + .55 * Math.sin(performance.now() / 170) : 1); if (cur.d > 0 && cur.x > 360 - cur.w * .4) cur.d = -1; if (cur.d < 0 && cur.x < -cur.w * .6) cur.d = 1; }
      if (fall) { fall.vy += 900 * d; fall.y += fall.vy * d; if (fall.y > 700) fall = null; }
      cam += (Math.max(0, st.length * BH - w.H * .34) - cam) * Math.min(1, d * 5); sp.step(d); st.forEach(function (s) { if (s.land > 0) s.land -= d; });
      if (over && cheer && Math.random() < .3) sp.add(40 + Math.random() * 280, w.H * .3 * Math.random() + 40, 6, ['#FFE27A', '#FF8F6B', '#8BE0FF'][Math.floor(Math.random() * 3)]);
    }, function (c, w) {
      var H = w.H, gy = H - 74; cover(c, I.bg_wall, 360, H, .35); c.save(); if (shake > 0) c.translate((Math.random() - .5) * 8, 0);
      function block(b, y) { var tx = I[TEX[b.n % TEX.length]], x = 0; c.save(); c.beginPath(); c.rect(b.x, y, b.w, BH - 1); c.clip(); for (x = Math.floor(b.x / BH) * BH; x < b.x + b.w; x += BH) { if (ready(tx)) c.drawImage(tx, x, y, BH, BH); else { c.fillStyle = '#D9B978'; c.fillRect(x, y, BH, BH); } } c.restore(); c.strokeStyle = 'rgba(90,55,20,.75)'; c.lineWidth = 2; c.strokeRect(b.x + 1, y + 1, b.w - 2, BH - 3); }
      c.fillStyle = '#9B8055'; c.fillRect(180 - baseW / 2 - 14, gy + cam, baseW + 28, 200); c.fillStyle = '#B89B6A'; c.fillRect(180 - baseW / 2 - 14, gy + cam, baseW + 28, 7);
      st.forEach(function (b, i) { block(b, gy - (i + 1) * BH + cam + (b.land > 0 ? -b.land * 20 : 0)); });
      var ty = gy - (st.length + 1) * BH + cam; if (cur) block(cur, ty - 12); if (fall) block(fall, ty + fall.y);
      c.restore(); put(c, over && cheer ? I.neh_cheer : I.neh, 44, H - 6, 120); if (over && cheer && ready(I.crown)) c.drawImage(I.crown, 180 - 40, ty - 62, 80, 78);
      sp.draw(c); if (slow > 0) label(c, '기도 찬스: 천천히', 180, H * .2 + 30, 17, '#CFF3FF'); if (msg) label(c, msg.t, 180, H * .2, 20);
    });
    w.cv.addEventListener('pointerdown', function (e) { e.preventDefault(); drop(); });
    var key = function (e) { if (e.code === 'Space' && !/BUTTON/.test((e.target || {}).tagName)) { e.preventDefault(); drop(); } }; addEventListener('keydown', key);
    say('화면을 눌러 돌을 내려놓아요'); hud(); T.later(spawn, 500); w.go();
    ctx.help([{ label: '기도 찬스', n: 2, fn: function () { if (over) return false; slow = 5; return true; } }]);
    if (ctx.dev) ctx.dev.state = function () { return { cur: cur, top: top(), n: st.length, over: over }; };
    return { stop: function () { T.clear(); w.stop(); removeEventListener('keydown', key); } };
  }

  /* ───────── 5. 다윗의 물맷돌 ───────── */
  function david(ctx) {
    var S = [null, { s: 6, say: '당겼다 놓아 항아리를 맞혀요' }, { s: 7, say: '양은 맞히지 말고 사자를 쫓아요' }, { s: 7, say: '사자가 빨라졌어요!' }, { s: 9, wind: 1, say: '바람이 불어요. 화살표를 보세요' }, { s: 9, boss: 1, say: '골리앗의 이마를 세 번 맞혀요' }][ctx.stage];
    var I = load(['bg_field', 'd_idle', 'd_aim', 'd_release', 'd_cheer', 'g_stand', 'g_hit', 'g_laugh', 'g_down', 'stone', 'shield', 'lion', 'sheep', 'p_jar']);
    var T = timers(), sp = sparks(), left = S.s, combo = 0, drag = null, ball = null, tg = [], over = false, msg = { t: S.say, s: 2.6 }, wind = 0, G = 420, hitT = 0, throwT = 0, hp = 3, clock = 0, guide = 0, laugh = 0;
    var lay = function () { var g = w.H - 92; return { g: g, ox: 78, oy: g - 62 }; };
    function build() {
      var a = function (k, x, y, r, mv) { tg.push({ k: k, x: x, y: y, x0: x, y0: y, r: r, mv: mv || 0, p: Math.random() * 6 }); };
      if (ctx.stage === 1) { a('jar', 215, 30, 27); a('jar', 290, 110, 27); a('jar', 320, 215, 27); }
      if (ctx.stage === 2) { a('lion', 230, 28, 27, 1); a('lion', 315, 120, 27, 2); a('lion', 250, 220, 27); a('sheep', 300, 28, 22); }
      if (ctx.stage === 3) { a('lion', 250, 28, 25, 1.7); a('lion', 315, 130, 25, 2.6); a('lion', 225, 215, 25, 1.4); a('lion', 300, 270, 25, 1.8); a('sheep', 315, 28, 22); }
      if (ctx.stage === 4) { a('jar', 215, 30, 24, 2); a('lion', 315, 30, 24, 1); a('jar', 310, 150, 24, 2); a('lion', 235, 235, 24, 1.6); a('sheep', 305, 88, 20); }
    }
    function gust() { wind = S.wind ? Math.round((Math.random() * 2 - 1) * 5) * 22 : 0; }
    function hud() { ctx.hud({ info: '돌 ' + left + '개', combo: combo, bar: S.boss ? (3 - hp) / 3 : 1 - goals() / total }); }
    function goals() { return tg.filter(function (t) { return t.k !== 'sheep' && !t.gone; }).length; }
    var total = 1;
    function pos(t) { var s = Math.sin(clock * 1.3 * (t.mv > 2 ? 1.25 : 1) + t.p); return { x: t.x0 + (t.mv && t.mv <= 1 || t.mv > 1 && t.mv < 2 ? s * 22 * t.mv : 0), y: lay().g - t.y0 - (t.mv >= 2 ? s * 24 * (t.mv / 2) : 0) }; }
    function boss() { var g = lay().g; return { x: 285, g: g, h: 235, head: { x: 281, y: g - 207, r: 21 }, sh: { x: 262, y: g - 150 - (Math.sin(clock * (1.5 + (3 - hp) * .5)) * .5 + .5) * 75, h: 62 } }; }
    function vel(d) { var l = lay(), dx = l.ox - d.x, dy = l.oy - d.y, m = Math.hypot(dx, dy), k = Math.min(m, 110) / (m || 1); return { x: dx * k * 5.6, y: dy * k * 5.6, m: Math.min(m, 110) }; }
    function win() { over = true; var st = left >= 3 ? 3 : left >= 1 ? 2 : 1; T.later(function () { ctx.end(true, st); }, 1500); }
    function gone(ok) {
      ball = null; if (!ok) combo = 0; gust(); hud();
      if (over) return; if (left <= 0) { over = true; T.later(function () { ctx.end(false); }, 800); }
    }
    function say(t) { msg = { t: t, s: 1.4 }; }
    var w = canvas(ctx, function (d, w) {
      clock += d; sp.step(d); if (msg && (msg.s -= d) < 0) msg = null; if (hitT > 0) hitT -= d; if (throwT > 0) throwT -= d; if (guide > 0 && !drag && !ball) { } if (laugh > 0) laugh -= d;
      tg.forEach(function (t) { if (t.gone) t.gone += d; });
      for (var n = 0; ball && n < 3; n++) {
        var q = d / 3, l = lay(); ball.vy += G * q; ball.vx += wind * q; ball.x += ball.vx * q; ball.y += ball.vy * q; ball.a += q * 9;
        var hit = false;
        if (S.boss && !over) {
          var b = boss();
          if (Math.hypot(ball.x - b.head.x, ball.y - b.head.y) < b.head.r + 7) { hp--; combo++; hitT = .8; sp.add(ball.x, ball.y, 18); ctx.snd('good', 3 - hp + 1); say(hp ? '명중! 앞으로 ' + hp + '번' : '하나님이 이기게 하셨어요!'); hit = true; if (hp <= 0) { ball = null; hud(); win(); return; } }
          else if (ball.x > b.sh.x - 16 && ball.x < b.sh.x + 16 && Math.abs(ball.y - b.sh.y) < b.sh.h / 2 + 4) { ctx.snd('stone'); sp.add(ball.x, ball.y, 6, '#DDD'); say('방패에 막혔어요'); laugh = 1; gone(false); return; }
          else if (ball.x > 262 && ball.x < 318 && ball.y > b.head.y + 24) { ctx.snd('stone'); say('이마를 노려요!'); laugh = 1; gone(false); return; }
        } else for (var i = 0; i < tg.length && !hit; i++) {
          var t = tg[i], p = pos(t); if (t.gone || Math.hypot(ball.x - p.x, ball.y - p.y) > t.r + 6) continue;
          if (t.k === 'sheep') { ctx.snd('bad'); say('앗, 양은 지켜 줘야 해요!'); left = Math.max(0, left - 1); gone(false); return; }
          t.gone = .01; t.px = p.x; t.py = p.y; combo++; hit = true; sp.add(p.x, p.y, 16); ctx.snd('good', combo); say(combo > 1 ? combo + '번 연속 명중!' : '명중!'); if (combo === 3) { left++; say('3번 연속! 돌을 하나 더 받아요'); }
          if (!goals()) { ball = null; hud(); win(); return; }
        }
        if (hit) { gone(true); return; }
        if (ball.y > l.g + 4 || ball.x > 385 || ball.x < -40) { ctx.snd('stone'); gone(false); return; }
      }
    }, function (c, w) {
      var l = lay(), H = w.H; cover(c, I.bg_field, 360, H, 1); c.fillStyle = 'rgba(70,120,30,.25)'; c.fillRect(0, l.g, 360, H - l.g);
      tg.forEach(function (t) {
        var p = t.gone ? { x: t.px + t.gone * 160, y: t.py - t.gone * 120 + t.gone * t.gone * 420 } : pos(t); if (t.gone > 1.2) return; if (!t.gone && t.y0 > 40) { c.fillStyle = '#A9783F'; c.fillRect(p.x - 32, p.y + t.r - 3, 64, 8); c.fillStyle = '#7E5526'; c.fillRect(p.x - 32, p.y + t.r + 5, 64, 3); }
        c.save(); c.translate(p.x, p.y); if (t.gone) c.rotate(t.gone * 6);
        if (t.k === 'jar') { c.fillStyle = '#C9743A'; c.strokeStyle = '#7A3E17'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 4, t.r * .85, t.r * .9, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.rect(-t.r * .42, -t.r * 1.02, t.r * .84, t.r * .34); c.fill(); c.stroke(); c.strokeStyle = '#F3D9A0'; c.lineWidth = 3; c.beginPath(); c.moveTo(-t.r * .74, 2); c.lineTo(t.r * .74, 2); c.stroke(); }
        else { var im = I[t.k], h = t.r * 2.3; if (ready(im)) { var ww = h * im.naturalWidth / im.naturalHeight; c.drawImage(im, -ww / 2, -h / 2, ww, h); } }
        c.restore();
      });
      if (S.boss) {
        var b = boss(); if (over && hp <= 0) put(c, I.g_down, 240, l.g + 14, 46); else { put(c, hitT > 0 ? I.g_hit : laugh > 0 ? I.g_laugh : I.g_stand, b.x, b.g + 10, hitT > 0 ? 243 : b.h); if (hitT <= 0) { if (ready(I.shield)) c.drawImage(I.shield, b.sh.x - 17, b.sh.y - 33, 34, 66); c.strokeStyle = 'rgba(255,226,122,' + (.55 + .35 * Math.sin(clock * 6)) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(b.head.x, b.head.y, b.head.r + 3, 0, 7); c.stroke(); } }
        for (var i = 0; i < 3; i++) { c.fillStyle = i < hp ? '#E2483D' : 'rgba(0,0,0,.25)'; c.fillRect(236 + i * 34, l.g - 262, 30, 9); }
      }
      var im = over && (S.boss ? hp <= 0 : !goals()) ? I.d_cheer : throwT > 0 ? I.d_release : drag ? I.d_aim : I.d_idle; put(c, im, 64, l.g + 26, 138);
      if (drag) {
        var v = vel(drag), x = l.ox, y = l.oy, vx = v.x, vy = v.y, far = guide > 0 ? 60 : 26; c.strokeStyle = '#6B3E1C'; c.lineWidth = 4; c.beginPath(); c.moveTo(l.ox, l.oy); var k = v.m / (Math.hypot(l.ox - drag.x, l.oy - drag.y) || 1), sx = l.ox - (l.ox - drag.x) * k, sy = l.oy - (l.oy - drag.y) * k; c.lineTo(sx, sy); c.stroke(); if (ready(I.stone)) c.drawImage(I.stone, sx - 11, sy - 8, 22, 16);
        c.fillStyle = '#fff'; for (var j = 0; j < far; j++) { vy += G * .025; vx += wind * .025; x += vx * .025; y += vy * .025; if (j % 2) { c.globalAlpha = 1 - j / far * .8; c.beginPath(); c.arc(x, y, 3.6, 0, 7); c.fill(); } } c.globalAlpha = 1;
      }
      if (ball && ready(I.stone)) { c.save(); c.translate(ball.x, ball.y); c.rotate(ball.a); c.drawImage(I.stone, -12, -9, 24, 18); c.restore(); }
      for (var s = 0; s < left; s++) if (ready(I.stone)) c.drawImage(I.stone, 14 + s * 25, H - 34, 21, 15);
      if (S.wind) label(c, wind ? (wind > 0 ? '바람 ' + '→'.repeat(Math.ceil(Math.abs(wind) / 44)) : '바람 ' + '←'.repeat(Math.ceil(Math.abs(wind) / 44))) : '바람 없음', 180, H * .2 + 28, 17, '#CFF3FF');
      sp.draw(c); if (msg) label(c, msg.t, 180, H * .17, 20);
    });
    build(); total = Math.max(1, goals()); gust(); hud();
    w.cv.addEventListener('pointerdown', function (e) { if (over || ball) return; e.preventDefault(); try { w.cv.setPointerCapture(e.pointerId); } catch (x) { } drag = w.pt(e); var l = lay(); drag.sx = drag.x; drag.sy = drag.y; drag.x = l.ox; drag.y = l.oy; });
    w.cv.addEventListener('pointermove', function (e) { if (!drag) return; var p = w.pt(e), l = lay(); drag.x = l.ox + p.x - drag.sx; drag.y = l.oy + p.y - drag.sy; });
    w.cv.addEventListener('pointerup', function () { if (!drag) return; var v = vel(drag), l = lay(); drag = null; if (v.m < 14 || over) return; ball = { x: l.ox, y: l.oy, vx: v.x, vy: v.y, a: 0 }; left--; guide = Math.max(0, guide - 1); throwT = .4; ctx.snd('throw'); hud(); });
    w.cv.addEventListener('pointercancel', function () { drag = null; });
    w.go();
    ctx.help([{ label: '길 보기', n: 2, fn: function () { if (over || guide) return false; guide = 1; say('이번 돌은 날아갈 길이 끝까지 보여요'); return true; } }]);
    if (ctx.dev) ctx.dev.state = function () { var l = lay(); return { l: l, k: w.k, wind: wind, G: G, over: over, busy: !!ball, left: left, hp: hp, t: S.boss ? [boss().head] : tg.filter(function (t) { return t.k !== 'sheep' && !t.gone; }).map(pos) }; };
    return { stop: function () { T.clear(); w.stop(); } };
  }

  window.SSG = { games: { pairs: pairs, lamps: lamps, books: books, wall: wall, david: david }, PEOPLE: PEOPLE, img: img, shuffle: shuffle, load: load };
})();
