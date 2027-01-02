// 주보 편집실 — 저장한 주보에서 이어서 자동생성, 새벽기도회 자율 시간 (2027-01-02) 시험. 가짜 자료만.
//   node tools/sqltest/run-all.mjs studio_keep_saved
import fs from 'fs';
const root = process.argv[2], s = fs.readFileSync(root + '/studio.html', 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const order = s.match(/^const giftOrder=.*$/m)[0];
const { merge, times } = new Function(order + '\n' + cut('function orderedGifts(', '\nfunction orderBulletinGifts') + '\n' + cut('function splitItems(', '\n// 주중 모임 표') + '\n' + cut('const dawnTimes=', '\n// 2027년부터 주일학교') + '\nreturn {merge:mergeItems,times:dawnTimes}')();

const was = '십일조 (2명)\n가 나\n감사헌금 (1명)\n다', now = '십일조 (3명)\n가 나 라\n감사헌금 (1명)\n다\n선교헌금 (1명)\n마';
ok('고치지 않은 칸은 새 자료로', merge('offering', was, was, now).text === now);
ok('자료가 그대로면 고친 글 그대로', merge('offering', was, '십일조 (1명)\n가', was).text === '십일조 (1명)\n가');
let m = merge('offering', was, '십일조 (2명)\n가 나', now);
ok('지운 항목은 돌아오지 않고 바뀐 항목만', /가 나 라/.test(m.text) && /선교헌금/.test(m.text) && !/감사헌금/.test(m.text), m);
m = merge('offering', was, '십일조 (2명)\n가 나 (손)\n감사헌금 (1명)\n다', now);
ok('손으로 고친 항목은 자료가 바뀌어도 그대로 두고 알림', /가 나 \(손\)/.test(m.text) && /선교헌금/.test(m.text) && m.clash.length === 1, m);
m = merge('news', '01　하나\n02　둘', '01　하나 손봄\n02　둘\n03　내가 씀', '01　하나\n02　둘\n03　셋');
ok('소식: 고친 줄과 더한 줄을 지키고 새 소식만 더함', /하나 손봄/.test(m.text) && /내가 씀/.test(m.text) && /셋/.test(m.text) && m.text.split('\n').length === 4, m);

const info = '주일예배 · LORD\'S DAY\nⅠ　오전 11:00　Morning Worship\n주중 모임 · WEEKDAYS\n주일　화　수　목\n-　새벽기도회　새벽기도회 / 수요기도회　새벽기도회 / 양육반\n-　5:00　5:00 / 11:00　5:00 / 5:00';
const rest = times(info, true);
ok('자율 기간: 새벽기도회만 자율', rest.endsWith('-　자율　자율 / 11:00　자율 / 5:00') && rest.includes('오전 11:00'), rest);
ok('거듭해도 같고, 평소대로면 5:00', times(rest, true) === rest && times(rest, false) === info);
ok('모르는 모양은 그대로', times('새벽기도회　안내\n한 줄', true) === '새벽기도회　안내\n한 줄');
// 빈 칸에 바로 쓴 글은 text 가 아니라 words 에 있다 — 빈 칸으로 보면 책 소개가 덮는다
const blank = (b) => new Function('doc', cut('const typedIn=', '\nlet publishHome') + '\nreturn blankBox')({ date: '2027-01-03' })(b);
const w = (date, t) => ({ text: '', words: { 'normal|plain|1': { orig: '', date, runs: [{ t }] } } });
ok('빈 칸에 바로 쓴 글은 쓴 글로 봄', !blank(w('2027-01-03', '너는 내 것이라')));
ok('지난 주에 쓴 글 · 지운 글 · 빈 칸은 빈 칸', blank(w('2026-12-27', '지난 글')) && blank(w('2027-01-03', ' ')) && blank({ text: '' }) && blank(undefined));
// 이름만 있고 내용이 빈 순서는 새 자료로 채우고, 적어 둔 내용은 그대로
const fill = new Function(order + '\n' + cut('function orderedGifts(', '\nfunction orderBulletinGifts') + '\n' + cut('function splitItems(', '\nfunction mergeItems') + '\n' + cut('function fillOrderBlanks(', '\n// 이번에 읽은 자료') + '\nreturn fillOrderBlanks')();
const got = fill('제목\n \n01　송영\n02　찬송　손찬송\n03　목회 기도\n04　찬송', '제목\n \n01　송영　1장\n02　찬송　90장\n03　목회 기도\n04　찬송　53장');
ok('빈 곡 이름만 채움', got.endsWith('01　송영　1장\n02　찬송　손찬송\n03　목회 기도\n04　찬송　53장'), got);
// 예배 순서는 설교 매니저를 따르고, 비어 있는 것만 적어 둔 글을 남긴다
const follow = new Function('doc', 'keepWords', order + '\n' + cut('function orderedGifts(', '\nfunction orderBulletinGifts') + '\n' + cut('function splitItems(', '\nfunction mergeItems') + '\n' + cut('function followOrder(', '\nfunction fitOrder') + '\nreturn followOrder')({ date: '2027-01-03' }, () => {});
const ob = { text: '제목\n사 43:1 · 목사\n \n01　찬양　28장, 79장\n02　목회 기도　손글\n03　광고　손으로 더함', words: { a: { date: '2027-01-03', orig: '28장', runs: [{ t: '손' }] }, b: { date: '2027-01-03', orig: '목회 기도', runs: [{ t: '목회 기도' }] } } };
const lead = { title: '제목', scripture: '사 43:1-7', preacher: '', lines: ['01　찬양　28장, «힘들고 지쳐»', '02　송영　1장', '03　목회 기도'] }, told = follow(ob, lead);
ok('예배 순서는 설교 매니저대로', ob.text === '제목\n사 43:1-7 · 목사\n \n01　찬양　28장, «힘들고 지쳐»\n02　송영　1장\n03　목회 기도　손글', ob.text);
ok('무엇이 바뀌었는지 알림', ['본문과 설교자', '찬양', '송영 더함', '광고 뺌'].every((x) => told.includes(x)) && !told.includes('차례'), told);
ok('바로 고친 글자만 거둠', !ob.words.a && !!ob.words.b, ob.words);
ok('거듭하면 바뀌는 것 없음', !follow(ob, lead).length);
const school = new Function(cut('const SCHOOL=', '\nconst infoNow') + '\nreturn [SCHOOL,schoolTimes]')(), olds = (x) => '주일학교 · SUNDAY SCHOOL\n' + x.join('\n') + '\n주중 모임 · WEEKDAYS';
ok('주일학교: 2027-01-03 주보부터 새 시간', school[1](olds(school[0].old), '2027-01-03') === olds(school[0].now) && school[1](olds(school[0].old), '2026-12-27') === olds(school[0].old));
ok('주일학교: 새 시간을 손으로 고친 것은 그대로', school[1](olds(['유초등부　오전 10시']), '2027-01-10') === olds(['유초등부　오전 10시']));
const ends = new Function(cut('function weekTimes(', '\n// 2027년부터 주일학교') + '\n' + cut('const CLASS_END=', '\nconst infoNow') + '\nreturn classTimes')();
const wk = (t) => '주일　화　수　목　금　토\n양육반　새벽기도회　새벽기도회 / 수요기도회　새벽기도회 / 양육반　새벽기도회　양육반\n' + t;
ok('양육반 시간만 종강', ends(wk('2:30　자율　자율 / 11:00　자율 / 10:00　자율　종강'), '2027-01-03') === wk('종강　자율　자율 / 11:00　자율 / 종강　자율　종강'));
ok('양육반: 뒤에 다시 적은 시간은 그대로', ends(wk('2:30　자율　자율　자율　자율　-'), '2027-03-07') === wk('2:30　자율　자율　자율　자율　-'));
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
