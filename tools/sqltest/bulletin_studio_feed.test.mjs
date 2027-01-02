// 주보 편집실에 넘기는 자료(2026-12-26) 시험 — 성경봉독 · 말씀강해 · 축도 칸 채우기, 그 주 광고 · 새벽 안내 · 교육 안내.
// js/affairs.js 의 함수를 그대로 떼어 돌린다. 가짜 자료만.
//   node tools/sqltest/run-all.mjs bulletin_studio_feed
import fs from 'fs';
const root = process.argv[2], rd = (f) => fs.readFileSync(root + '/js/' + f, 'utf8').replace(/\r\n/g, '\n');
const s = rd('affairs.js'), cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const W = '　';
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const { BULLETIN_NOTES, BulletinDawn, BulletinSpecial } = new Function(rd('bulletin-notes.js') + 'return { BULLETIN_NOTES, BulletinDawn, BulletinSpecial }')();
const BULLETINS = [{ date: '2026-12-20', news: [{ title: '지난 안내', detail: '' }], fixed: { info: '지난 교육 안내 양육반' } }];
const block = (label, detail, aud) => ({ label, detail: detail || '', aud: aud || 'all' });
let sermons = [], setting = null, settingFails = false, spec = null, specWrites = 0, sermonWrites = 0;   // setting = 가짜 church_settings.bulletin_dawn
const api = async (m, p, body) => {
  if (m === 'POST' && body && body.key === 'bulletin_special') { spec = JSON.parse(JSON.stringify(body.data)); specWrites++; return null; }
  if (p.includes('eq.bulletin_special')) { if (settingFails) throw new Error('끊김'); return spec ? [{ data: spec }] : []; }
  if (m === 'POST' && p.startsWith('church_settings')) { if (body.key !== 'bulletin_dawn') throw new Error('다른 설정을 건드림'); setting = JSON.parse(JSON.stringify(body.data)); return null; }
  if (p.includes('eq.bulletin_dawn')) { if (settingFails) throw new Error('끊김'); return setting ? [{ data: setting }] : []; }
  if (m === 'PATCH' && p.startsWith('sermons?id=eq.')) { sermonWrites++; Object.assign(sermons.find((x) => String(x.id) === p.slice(14)), body); return null; }
  return reply(p);
};
let gifts = [];
const reply = (p) => (p.startsWith('sermons?') ? sermons : p.startsWith('offerings?') ? gifts : p.startsWith('rpc/fellowship_board') ? { days: [] } : p.startsWith('rpc/') ? null : []);
const tax = { news: () => '기부금영수증 신청　시험' };
const make = (notes, dawn) => new Function('BULLETINS', 'BULLETIN_NOTES', 'BulletinDawn', 'BulletinSpecial', 'WPCTaxSeason', 'addDays', 'api', 'annualDirectory', 'parkingOn', 'today', 'pvFindSong', 'localStorage',
  cut('  function normItems(', '  function songLabel(') + cut('  function joySlotKey(', '  /* ── 주일 예배 순서의 보는 사람') + cut('  function audOf(', '  var JOY_SLOTS = ') + cut('  function homepageFixed(', '  // 기존 주보 및 게시 내역') + 'return Object.assign(readBulletinSermons, { save: saveBulletinDawn, saveSpecial: saveBulletinSpecial, special: readBulletinSpecial, spText, spBlocks })')(BULLETINS, notes, dawn, dawn && BulletinSpecial, tax, addDays, api, async () => ({ source: '시험' }), () => '', () => '2026-12-26', (t) => (t === '예수 사랑해요' ? { kind: 'c', n: 77 } : null), { setItem() {} });
const read = make(BULLETIN_NOTES, BulletinDawn), plain = make(undefined, undefined);

const sunday = (order, x) => [{ sermon_date: '2026-12-27', service: '주일 낮 예배', title: '시험 설교(同床異夢)', scripture: '미가 6:6-8', preacher: '시험 목사', worship_order: JSON.stringify(order), ...x }];
sermons = sunday([block('목회 기도', '사회자', 'pastor'), block('성경봉독'), block('성가대 찬양', '«시험»'), block('설교 전 기도', '', 'pastor'), block('말씀강해'), block('헌금 기도', '', 'pastor'), block('축도', '맡은 목사', 'pastor'), block('반주', 'x', 'accomp')]);
let r = await read('2026-12-27'), o = r.rows[0].order;
ok('성경봉독 = 본문', o.includes('성경봉독' + W + '미가 6:6-8'), o);
ok('말씀강해 = 제목', o.includes('말씀강해' + W + '시험 설교(同床異夢)'), o);
ok('축도 = 맡은 분', o.includes('축도' + W + '맡은 목사'), o);
ok('목회 기도 · 설교 전 기도 · 헌금 기도는 빈칸 그대로', ['목회 기도', '설교 전 기도', '헌금 기도'].every((k) => o.includes(k)), o);
ok('반주자 블록은 싣지 않음', o.length === 7, o);
sermons = sunday([block('성경봉독', '직접 적은 본문'), block('말씀(설교)'), block('축도', '', 'pastor')]);
o = (await read('2026-12-27')).rows[0].order;
ok('직접 적은 칸은 그대로', o[0] === '성경봉독' + W + '직접 적은 본문', o);
ok('말씀(설교)도 제목', o[1] === '말씀(설교)' + W + '시험 설교(同床異夢)', o);
ok('축도 맡은 분이 없으면 설교자', o[2] === '축도' + W + '시험 목사', o);
sermons = sunday([block('성경봉독'), block('말씀강해'), block('축도', '', 'pastor')], { title: null, scripture: '', preacher: null });
o = (await read('2026-12-27')).rows[0].order;
ok('자료가 없으면 이름만', o.join() === '성경봉독,말씀강해,축도', o);

gifts = [['감사헌금', '가'], ['감사헌금', '나'], ['주일헌금', '주일헌금'], ['주일 헌금', '다'], ['유년부', '라']].map(([category, giver]) => ({ category, giver }));
ok('주일헌금은 싣지 않고 다른 헌금은 그대로', (await read('2026-12-27')).names === '감사헌금 (2명)\n가 나\n유년부 (1명)\n라', gifts);
gifts = [];
ok('이번 주 광고 6건', r.news.lines.length === 6 && r.news.source === '이번 주 광고', r.news);
ok('송구영신 · 이취임식 날짜', /^송구영신예배 안내　31일\(목\) 오후 7시 30분$/.test(r.news.lines[0]) && /28일\(월\) 오전 11시 서신교회/.test(r.news.lines[3]), r.news.lines);
ok('날짜와 요일이 맞음', new Date('2026-12-31T00:00:00Z').getUTCDay() === 4 && new Date('2026-12-28T00:00:00Z').getUTCDay() === 1);
ok('연말정산 광고가 있으면 기부금영수증 자동 광고는 겹치지 않음', !r.news.lines.some((t) => /기부금/.test(t)), r.news.lines);
ok('광고 표시', r.notes && r.notes.count === 6 && r.notes.id === BULLETIN_NOTES[0].id, r.notes);
ok('새벽 안내 두 줄', r.dawn.mode === 'winter' && r.dawn.lines.length === 2 && /자율/.test(r.dawn.lines[0]) && /QT/.test(r.dawn.lines[1]) && r.dawn.lines.every((t) => !t.includes(W)), r.dawn);
ok('교육 안내에 양육반 없음', !/양육반/.test(r.info) && /수요기도회/.test(r.info) && r.infoDate === '2026-12-27', r.info);
const L = r.info.split('\n').slice(-3).map((x) => x.split(W));
ok('요일 줄 · 모임 줄 · 시간 줄은 여섯 칸', L.every((x) => x.length === 6), L);

r = await read('2027-01-03');
ok('다음 주: 그 주에만 맞는 광고는 이월 안 함', !r.news.lines.some((t) => /송구영신|이취임식|금주부터|연말정산은/.test(t)), r.news.lines);
ok('다음 주: 늘 하는 안내는 이월', r.news.lines.some((t) => /봉투/.test(t)), r.news.lines);
ok('다음 주: 새벽 자율 안내는 이어짐 · 새 광고 표시는 없음', r.dawn.lines.length === 2 && r.dawn.news === '' && r.notes === null, r);
ok('다음 주: 교육 안내는 양육반 뺀 것', !/양육반/.test(r.info) && r.infoDate === '2026-12-27', r.info);
r = await read('2026-12-20');
ok('지난 주에는 영향 없음', r.dawn.mode === '' && !r.dawn.lines.length && r.notes === null && r.infoDate === '' && /양육반/.test(r.info) && r.news.lines.includes('지난 안내'), r);
r = await plain('2026-12-27');
ok('자료 파일이 없어도 돌아감', r.dawn === null && r.notes === null && r.infoDate === '', r);

// 새벽기도회 자율 기간 — 해마다 켜고 끈다
const mode = async (d) => (await read(d)).dawn.mode;
await read.save('2027-03-07', '');
ok('평소대로로 바꾸면 그 주부터 안내가 빠짐', (await mode('2027-02-28')) === 'winter' && (await mode('2027-03-07')) === '' && (await mode('2027-06-06')) === '', setting);
let now = await read.save('2027-07-25', 'summer', { lines: ['새벽기도회는 8월 한 달' + W + '자율로 합니다.', '  ', 'QT는 계속합니다.'], news: '금주부터 새벽기도회는 한 달간 자율로 합니다.' });
ok('여름 휴가기: 고친 글이 정돈되어 저장됨', now.mode === 'summer' && now.lines.join('|') === '새벽기도회는 8월 한 달 자율로 합니다.|QT는 계속합니다.', now);
r = await read('2027-07-25');
ok('첫 주에만 소식 한 줄', r.news.lines.filter((t) => /새벽기도회/.test(t)).length === 1 && !(await read('2027-08-01')).news.lines.some((t) => /새벽기도회/.test(t)), r.news);
await read.save('2027-08-01', 'summer');
ok('이어지는 주에 다시 적용해도 시작 주는 그대로', (await read('2027-08-01')).dawn.from === '2027-07-25' && setting.changes.length === 3, setting);
await read.save('2027-08-29', ''); await read.save('2027-12-26', 'winter');
r = await read('2027-12-26');
ok('다음 해 혹한기: 저장된 혹한기 글 그대로', r.dawn.mode === 'winter' && /혹한기/.test(r.dawn.lines[0]) && r.news.lines.some((t) => /혹한기/.test(t)), r.dawn);
now = await read.save('2028-07-30', 'summer');
ok('다음 해 여름: 지난여름에 고친 글이 남아 있음', /8월 한 달/.test(now.lines[0]), now);
ok('지난 주보의 상태는 바뀌지 않음', (await mode('2026-12-27')) === 'winter' && (await mode('2027-04-04')) === '' && (await mode('2027-08-15')) === 'summer', setting);
setting = null; await read.save('2026-12-27', '');
ok('이번 주를 평소대로로 바꾸면 기본값도 꺼짐', (await mode('2026-12-27')) === '' && (await mode('2027-01-03')) === '', setting);
// 믿음과 책 자리의 성탄 · 송구영신예배 순서 — 저장해 두고 해마다
const YE = '송구영신예배', XM = '성탄 감사예배', line = (o, k) => o.text.split('\n').find((l) => l.replace(/\s/g, '').startsWith(k));
r = await read('2026-12-27'); let y = r.special.orders[YE];
ok('올해 송구영신예배 순서: 머리줄과 14가지', r.special.week === YE && y.text.startsWith('31일 오후 7시 30분' + W + '인도: 김동석 목사\n묵도' + W) && y.text.split('\n').slice(1).filter((l) => l.includes(W)).length === 14, y);
ok('올해는 주신 본문 · 제목 그대로', line(y, '성경봉독') === '성경 봉독' + W + '시편 42:1-11' && line(y, '말씀선포') === '말씀 선포' + W + '『주님밖에 없습니다』', y.text);
ok('특별예배가 드는 주만', (await read('2026-12-20')).special.week === XM && (await read('2027-01-03')).special.week === '' && (await read('2026-12-13')).special.week === '');
ok('성탄절이 주일인 주는 송구영신', BulletinSpecial.week('2033-12-25') === YE && BulletinSpecial.week('2026-12-31') === '');
r = await read('2027-12-26'); y = r.special.orders[YE];
ok('다음 해: 설교 기록이 없으면 본문 · 제목은 빈칸, 나머지 순서는 그대로', line(y, '성경봉독') === '성경 봉독' + W && line(y, '말씀선포') === '말씀 선포' + W && line(y, '묵도').includes('감사함으로') && r.special.week === YE, y.text);
const keepS = sermons; sermons = [{ sermon_date: '2027-12-31', service: '송구영신예배', title: '새 제목', scripture: '시편 90:1-12', worship_order: null }];
y = (await read('2027-12-26')).special.orders[YE]; ok('다음 해: 그해 설교의 본문 · 제목', line(y, '성경봉독').endsWith('시편 90:1-12') && line(y, '말씀선포').endsWith('『새 제목』'), y.text); sermons = keepS;
ok('바뀐 것이 없으면 저장하지 않음', (await read.saveSpecial(YE, '2026-12-27', r.special && (await read('2026-12-27')).special.orders[YE].text, null)).order === false && specWrites === 0);
ok('고친 순서 저장', (await read.saveSpecial(YE, '2026-12-27', (await read('2026-12-27')).special.orders[YE].text.replace('552장', '550장'), null)).order === true && spec[YE].on === '2026-12-31');
await read.saveSpecial(XM, '2026-12-20', '25일 오전 11시' + W + '인도: 시험\n경배' + W + '시험', null);
r = await read('2027-12-26'); ok('다음 해에도 고친 순서 · 두 예배가 서로 안 지움', /550장/.test(r.special.orders[YE].text) && /인도: 시험/.test(r.special.orders[XM].text), spec);
await read.saveSpecial(YE, '2027-12-26', '31일 오후 11시' + W + '인도: 시험\n묵도' + W, null); const w0 = specWrites;
ok('지난해 주보를 다시 저장해도 새 순서를 덮지 않음', (await read.saveSpecial(YE, '2026-12-27', '옛 글', null)).order === false && specWrites === w0 && /오후 11시/.test(spec[YE].text));
// 설교 매니저의 그 예배 순서와 하나로 — 주보에서 고치면 설교 기록의 블록이, 설교 기록의 본문 · 제목을 고치면 주보가 따라온다
spec = null; specWrites = 0; const said = (await read('2026-12-27')).special.orders[YE], blocks = read.spBlocks(said.text, []), S = { title: '주님밖에 없습니다', scripture: '시편 42:1-11' };
ok('순서 글 → 블록 → 글이 같음', blocks.length === 14 && read.spText(blocks, said.text, S) === said.text, read.spText(blocks, said.text, S));
ok('블록: 여러 줄 내용 · 곡 · 목회자 칸 · 본문과 제목은 설교 칸', blocks[3].detail.split('\n').length === 3 && JSON.stringify(blocks[4].items) === '[{"b":"c","n":77},{"b":"h","n":314}]' && blocks[1].aud === 'pastor' && blocks[1].detail === '사회자' && !blocks[5].detail && !blocks[6].detail, blocks);
ok('곡을 고르면 주보에 적는 모양으로', read.spText([{ label: '찬송', detail: '254장 «가», «나»' }, { label: '성시교독', detail: '119. 성탄절 1' }], '머리', S) === '머리\n찬송' + W + '254장 “가”\n“나”\n성시교독' + W + '교독문 119번 (성탄절 1)');
sermons = [{ id: 9, sermon_date: '2026-12-31', service: YE, ...S, worship_order: null }];
let did = await read.saveSpecial(YE, '2026-12-27', said.text, null, { at: 1000 }), kept = () => JSON.parse(sermons[0].worship_order);
ok('순서가 빈 설교 기록에 주보의 순서가 들어감', did.sermon && !did.order && kept().length === 14 && kept()[0].spAt === 1000, sermons[0]);
ok('또 저장해도 그대로면 쓰지 않음', !(await read.saveSpecial(YE, '2026-12-27', said.text, null, { at: 1100 })).sermon && sermonWrites === 1);
const mine = kept(); mine[2].images = ['a.png']; mine[1].body = '적어 둔 기도문'; mine[12].images = ['b.png']; mine.splice(5, 0, { label: '기도송', aud: 'accomp', images: ['c.png'], detail: '' }); sermons[0].worship_order = JSON.stringify(mine);
const edited = said.text.replace('찬양' + W + '552장 “아침 해가 돋을 때”\n', '').replace('묵도' + W, '조용한 기도' + W).replace('314장', '315장');
did = await read.saveSpecial(YE, '2026-12-27', edited, null, { at: 2000 }); let now2 = kept();
ok('주보에서 고친 순서가 설교 기록에도', did.order && did.sermon && spec[YE].at === 2000 && read.spText(now2, edited, S) === edited, now2);
ok('기도문 · 악보 · 반주자 블록은 남음', now2.find((x) => x.label === '목회 기도').body === '적어 둔 기도문' && now2.find((x) => /254장/.test(x.detail)).images[0] === 'a.png' && now2[now2.findIndex((x) => x.aud === 'accomp') - 1].label === '찬송' && now2.find((x) => x.noexport).images[0] === 'b.png' && now2[4].items[1].n === 315, now2);
did = await read.saveSpecial(YE, '2026-12-27', said.text, null, { at: 3000, since: 1000, touched: false });
ok('설교 매니저에서 나중에 고친 순서를 옛 주보가 덮지 않음', !did.order && !did.sermon && spec[YE].at === 2000);
sermons[0].title = '바뀐 제목'; y = (await read.special('2026-12-27')).orders[YE]; ok('설교 제목을 바꾸면 주보도', line(y, '말씀선포').endsWith('『바뀐 제목』') && y.at === 2000, y.text);
sermons[0].title = S.title; await read.saveSpecial(YE, '2026-12-27', edited.replace('『주님밖에 없습니다』', '『주님 밖에 없습니다』'), null, { at: 4000 });
ok('주보에서 다듬은 제목은 설교 제목을 바꿀 때까지 그대로', line((await read.special('2026-12-27')).orders[YE], '말씀선포').endsWith('『주님 밖에 없습니다』'));
const cell = (n, i, orig, runs) => ({ ['normal|c' + i + '|' + n]: { orig, date: '2026-12-27', runs } });
await read.saveSpecial(YE, '2026-12-27', said.text, { ...cell(4, 1, '254장 “내 주의 보혈은”', [{ t: '255장', b: true }]), ...cell(2, 0, '묵도', [{ t: '침묵 기도' }]) }, { at: 5000 });
ok('화면에서 바로 고친 칸도 설교 기록에', kept()[0].label === '침묵 기도' && kept().find((x) => x.label === '찬송').detail === '255장' && /255장/.test(spec[YE].text) && Object.keys(spec[YE].words).join() === 'normal|c1|4', [spec[YE], kept()[0]]);
sermons = [{ id: 9, sermon_date: '2025-12-31', service: YE, ...S, worship_order: null }]; await read.saveSpecial(YE, '2025-12-28', said.text, null); ok('지난 예배의 설교 기록은 건드리지 않음', sermons[0].worship_order === null);
sermons = keepS; settingFails = true; r = await read('2026-12-27');
ok('설정을 못 읽으면 순서를 넣지 않음', r.special === null, r.special);
ok('설정을 못 읽으면 안내를 넣지 않고 알림', r.dawn === null && /새벽기도회 자율 설정 조회 실패/.test(r.status) && r.rows.length === 1, r.status);
let blocked = false; try { await read.save('2026-12-27', 'winter'); } catch { blocked = true; }
ok('설정을 못 읽었으면 저장도 하지 않음', blocked);
console.log('통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
