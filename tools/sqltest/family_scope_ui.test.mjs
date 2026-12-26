// 영수증 신청 창: 미리 고르지 않고, 고른 가족만 보낸다(20261226_2000). 가짜 자료만(jsdom)
import { JSDOM } from 'jsdom'; import fs from 'fs';
const root = process.argv[2] || '.'; let fail = 0; const ok = (n, c, x) => { if (!c) { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const dom = new JSDOM('<div id="b"></div>', { runScripts: 'outside-only', url: 'https://x.test/' }), w = dom.window, sent = [];
w.SUPABASE_URL = 'https://db.test'; w.SUPABASE_ANON_KEY = 'k'; w.WPF = { token: () => 'a.' + Buffer.from('{"sub":"u1"}').toString('base64') + '.c' };
w.fetch = (u, o) => { const m = (o && o.method) || 'GET'; if (m === 'POST' && /tax_requests$/.test(u)) { sent.push(JSON.parse(o.body)); return Promise.resolve({ ok: true, text: async () => '' }); }
  return Promise.resolve({ ok: true, text: async () => JSON.stringify(/my_tax_family/.test(u) ? [{ key: '아빠|1', name: '아빠', rel: '부모' }, { key: '엄마|1', name: '엄마', rel: '부모' }] : /profiles/.test(u) ? [{ name: '큰애', phone: '010', birth: '2000-01-01', address: '주소' }] : []) }); };
w.eval(fs.readFileSync(root + '/js/tax-request.js', 'utf8')); const el = w.document.getElementById('b'), wait = () => new Promise((r) => setTimeout(r, 30));
w.WPCTax.mount(el, { memberName: '큰애' }); await wait(); el.querySelector('.tx-open').click();
const f = el.querySelector('.tx-form'), box = [...f.querySelectorAll('[name=fam]')], send = async () => { f.dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(); };
ok('부모 두 분이 보이고 미리 고르지 않음', box.length === 2 && box.every((c) => !c.checked) && f.querySelector('.tx-fam').hidden);
const r = f.querySelector('[value=family]'); r.checked = true; r.dispatchEvent(new w.Event('change')); ok('가족 합산을 누르면 펼쳐짐', !f.querySelector('.tx-fam').hidden);
f.elements.rrn.value = '3'; await send(); ok('아무도 안 고르면 보내지 않음', !sent.length && /한 사람 이상/.test(el.querySelector('.tx-err').textContent));
box[1].checked = true; await send(); ok('고른 어머니만 보냄', sent.length === 1 && sent[0].scope === 'family' && sent[0].family_keys.join() === '엄마|1' && sent[0].spouse_name === '엄마', sent);
console.log(fail ? '실패 ' + fail : '모두 통과'); process.exit(fail ? 1 : 0);
