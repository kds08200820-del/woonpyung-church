// 주보 편집실 — 오른쪽 도구 상자의 새 배치(2027-01-02) 시험. 옮겨 담는 칸과 단추가 모두 화면 글에 있는지 본다
//   node tools/sqltest/run-all.mjs studio_toolbox
import fs from 'fs';
const s = fs.readFileSync(process.argv[2] + '/studio.html', 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const at = s.indexOf('// 오른쪽 도구 상자 (2027-01-02'), block = s.slice(at, s.indexOf('</script>', at)), head = s.slice(0, at);
ok('새 배치가 있다', at > 0);
const ids = [...new Set([...block.matchAll(/(?:\$|panel)\('(\w+)'\)/g)].map(m => m[1]))], gone = ids.filter(i => !new RegExp('id="?' + i + '\\b').test(head));
ok('옮기는 칸이 모두 있다', ids.length > 30 && !gone.length, gone);
try { new Function(block.replace(/^.*\n/, '')); ok('문법', true); } catch (e) { ok('문법', false, e.message); }
// aside 바로 아래에 새로 넣고 새 배치에 옮기지 않으면 화면에서 사라진다
const aside = head.slice(head.indexOf('<aside>'), head.indexOf('</aside>')), lost = ['result', 'boxFresh', 'pull', 'fetchBtn', 'weekly', 'remove', 'flip', 'dawnApply', 'applyService', 'clip'].filter(i => !aside.includes('id="' + i + '"'));
ok('단추가 그대로 있다', !lost.length, lost);
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
