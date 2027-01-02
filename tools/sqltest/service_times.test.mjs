// 예배 시간표를 주보 한 곳에서 받는 길 — js/bulletins-live.js → js/service-times.js (2027-01-02). 가짜 자료만 쓴다
import fs from 'fs'; import vm from 'vm';
let bad = 0; const ok = (n, c) => { console.log((c ? 'ok  ' : 'FAIL ') + n); if (!c) bad++; };
const root = new URL('../../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const SS = { sunday_school: [{ session: '유초등부', time: '오전 11시 교육관 2층', place: '' }, { session: '중등부', time: '오후 1시 30분 교육관 1층' }, { session: '고등부', time: '오후 1:00', place: '교육관 2층' }],
  week_default: { 화: ['새벽기도회', '자율'], 목: ['새벽기도회', '자율', '양육반', '종강'], 토: ['양육반', '종강'] } };
async function run(data, rows) {
  const w = { SUPABASE_URL: 'https://x', SUPABASE_ANON_KEY: 'k', dispatchEvent() {} };
  const c = vm.createContext({ window: w, CustomEvent: class {}, Date, console, Promise,
    fetch: async () => ({ ok: true, json: async () => rows || [{ bdate: '2027-01-03', title: '시험', data }] }) });
  w.fetch = c.fetch;
  vm.runInContext("var BULLETINS=[{date:'2026-12-20',dawn:'새벽기도회 · 미가'},{date:'2026-12-13'}];", c);
  vm.runInContext(read('js/bulletins-live.js'), c); vm.runInContext(read('js/service-times.js'), c);
  await w.BULLETINS_LIVE; c.NOW = new Date(2027, 0, 2, 20);
  return JSON.parse(vm.runInContext('JSON.stringify(WPCTimes.from(BULLETINS, NOW))', c));
}
let t = await run({ studio: true, service_schedule: SS, dawn: '새벽기도회는 혹한기 동안 자율로 합니다.' });
ok('시간과 장소를 나눈다', JSON.stringify(t.school) === JSON.stringify([{ name: '유초등부', time: '오전 11:00', place: '교육관 2층' }, { name: '중등부', time: '오후 1:30', place: '교육관 1층' }, { name: '고등부', time: '오후 1:00', place: '교육관 2층' }]));
ok('새벽기도회 자율 · 양육반 종강', t.dawnRest === true && t.classEnd === true);
t = await run({ studio: true, service_schedule: { ...SS, week_default: { 주일: ['양육반', '2:30'], 토: ['양육반', '종강'] } }, dawn: '새벽기도회 · 누가복음' });
ok('평소대로 돌리면 따라 바뀐다', t.dawnRest === false && t.classEnd === false);
t = await run({ studio: true, service_schedule: { sunday_school: [SS.sunday_school[0], { session: 'Ⅱ', time: '오후 1시 본당' }] }, dawn: '' });
ok('모르는 모양은 쓰지 않는다', t.school === null && t.dawnRest === null && t.classEnd === null);
ok('편집실에서 올리지 않은 주보의 시간표는 쓰지 않는다', await run({ service_schedule: SS }) === null);
ok('주보를 못 읽으면 화면 글을 그대로 둔다', await run(null, []) === null);
process.exit(bad ? 1 : 0);
