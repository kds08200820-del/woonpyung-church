// 말씀 게임 들어가는 단추: 대시보드(자녀 · 학생 본인)는 열렸거나 관리자일 때만 — jsdom · 가짜 서버
import { JSDOM } from 'jsdom'; import fs from 'fs';
const SRC = fs.readFileSync((process.argv[2] || '.') + '/js/dashboard.js', 'utf8').replace(/\r\n/g, '\n');
let fail = 0; const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const i = SRC.indexOf('    ssGameP = ssGameP ||'), j = SRC.indexOf('    var yr = todayStr()', i); if (i < 0 || j < 0) throw new Error('단추 코드를 찾지 못함');
for (const [name, res, want] of [['열림', { open: true, admin: false, week_max: 10 }, /한 주에 10달란트/], ['관리자(열기 전)', { open: false, admin: true }, /관리자에게만/], ['열기 전 정회원', { open: false, admin: false }, null], ['서버 거절', new Error('no'), null]]) {
  const w = new JSDOM('<div id="c"><div id="kbGame"></div></div>', { runScripts: 'outside-only' }).window; w.RES = res; w.ERR = res instanceof Error;
  w.eval(`var N=0,ssGameP=null;function brFetch(p){N++;return ERR?Promise.reject(RES):Promise.resolve(RES);}function draw(el){${SRC.slice(i, j)}}draw(document.querySelector('#c'));draw(document.querySelector('#c'));`);
  await new Promise((r) => setTimeout(r, 15));
  const t = w.document.querySelector('#kbGame'); ok(want ? want.test(t.textContent) && t.querySelector('a').getAttribute('href') === 'ss-game.html' : !t.innerHTML, name, t.innerHTML);
  ok(w.eval('N') === 1, name + ': 한 번만 물음');
}
process.exit(fail ? 1 : 0);
