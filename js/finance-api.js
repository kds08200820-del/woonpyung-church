/* finance-api.js — 재정/교적 데이터 계층 (Supabase 어댑터)
 * 기존 Apps Script(WPF.call)를 그대로 대체: 같은 action 이름·반환 형태를 Supabase로 처리.
 * → finance.js / gyojeok.js / affairs.js 는 수정 없이 동작.
 * 콘솔: [finance-api.js] v20260701di (Supabase)
 */
console.log('[finance-api.js] v20261025reg (Supabase + 교적 삭제/복원 + 등록일·학습일)');

window.WPF = (function () {
  var SB = function () { return window.SUPABASE_URL || ''; };
  var AK = function () { return window.SUPABASE_ANON_KEY || ''; };
  function ref() { try { return SB().match(/https:\/\/([^.]+)\./)[1]; } catch (e) { return ''; } }
  function token() {
    try {
      var raw = localStorage.getItem('sb-' + ref() + '-auth-token');
      if (!raw) return null;
      var s = JSON.parse(raw);
      return (s && (s.access_token || (s.currentSession && s.currentSession.access_token))) || null;
    } catch (e) { return null; }
  }
  function loggedIn() { return !!token(); }
  function num(x) { return Number(String(x == null ? '' : x).replace(/[^\d.-]/g, '')) || 0; }

  // ── Supabase REST / RPC ──
  function headers(prefer) {
    var h = { apikey: AK(), 'Content-Type': 'application/json' };
    var t = token(); if (t) h.Authorization = 'Bearer ' + t;
    if (prefer) h.Prefer = prefer;
    return h;
  }
  function rest(method, path, body, prefer) {
    var opt = { method: method, headers: headers(prefer) };
    if (body != null) opt.body = JSON.stringify(body);
    return fetch(SB() + '/rest/v1/' + path, opt).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); });
      return (r.status === 204) ? null : r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function rpc(fn, params) {
    return fetch(SB() + '/rest/v1/rpc/' + fn, { method: 'POST', headers: headers(), body: JSON.stringify(params || {}) })
      .then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); });
        return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
      });
  }
  // PostgREST는 요청당 최대 1000행 → offset 으로 전부 가져옴(안정 정렬: order=id 필요)
  function restAll(path) {
    var PAGE = 1000, all = [];
    function next(off) {
      var sep = path.indexOf('?') >= 0 ? '&' : '?';
      return rest('GET', path + sep + 'limit=' + PAGE + '&offset=' + off).then(function (rows) {
        rows = rows || []; all = all.concat(rows);
        return rows.length < PAGE ? all : next(off + PAGE);
      });
    }
    return next(0);
  }

  // ── Apps Script(/exec) 직접 호출 ──
  // Supabase로 대체 불가한 기능(구글드라이브 PDF 생성 등)은 기존 Apps Script 백엔드를 그대로 사용.
  // Content-Type: text/plain 으로 프리플라이트(OPTIONS) 회피. 토큰은 Supabase access_token.
  function appsScript(action, params) {
    var url = window.FINANCE_API_URL || '';
    if (!url) return Promise.reject(new Error('FINANCE_API_URL 미설정'));
    var payload = { action: action, token: token() };
    if (params) { for (var k in params) { if (Object.prototype.hasOwnProperty.call(params, k)) payload[k] = params[k]; } }
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.text(); })
      .then(function (t) {
        var j; try { j = JSON.parse(t); } catch (e) { throw new Error('서버 응답을 해석할 수 없습니다.'); }
        if (!j || !j.ok) throw new Error((j && j.error) || '요청이 실패했습니다.');
        return j;
      });
  }

  // ── 매핑 헬퍼 (Supabase 컬럼 ↔ 기존 한글 키) ──
  function gjOut(r) {
    var o = {
      '교적ID': r.id, '교적번호': r.gyojeok_id, '이름': r.name, '생년월일': r.birth, '매칭키': r.member_key,
      '세대주': r.head, '관계': r.relation, '배우자': r.spouse, '배우자매칭키': r.spouse_key,
      '그룹': r.groups, '직책': r.role, '신급': r.grade, '성별': r.sex, '휴대폰': r.phone,
      '주소': r.address, '회원상태': r.status, '사진': r.photo, '세례일': r.baptism_date,
      '임직일': r.ordination_date, '소속그룹': r.belong_groups, '부모세대': r.origin_head, '주일학교': r.ss_role
    };
    // 등록일·학습일(20261025_1700, 학습·세례 대상 기준) — 칼럼이 있을 때만 키를 둔다(화면이 이 키로 칸을 보일지 정한다)
    if ('reg_date' in r) o['등록일'] = r.reg_date;
    if ('learn_date' in r) o['학습일'] = r.learn_date;
    o['최초입력일'] = r.created_at ? String(r.created_at).slice(0, 10) : '';
    // 오직 교적처럼(20261201_0900) — 칼럼이 있을 때만 키를 둔다(SQL 실행 전에는 화면이 새 칸을 숨긴다)
    Object.keys(GJ_MAP).forEach(function (k) { var c = GJ_MAP[k]; if (c === 'member_type' || ['email', 'eng_name', 'blood', 'tel', 'marriage', 'wedding_date', 'welcome_date', 'inducer', 'ordain_church', 'baptism_church', 'baptism_by', 'prev_church', 'job', 'school', 'car', 'memo', 'memo_secure'].indexOf(c) >= 0) { if (c in r) o[k] = r[c] == null ? '' : r[c]; } });
    return o;
  }
  var GJ_MAP = { '이름': 'name', '생년월일': 'birth', '매칭키': 'member_key', '세대주': 'head', '관계': 'relation', '배우자': 'spouse', '배우자매칭키': 'spouse_key', '그룹': 'groups', '직책': 'role', '신급': 'grade', '성별': 'sex', '휴대폰': 'phone', '주소': 'address', '회원상태': 'status', '사진': 'photo', '세례일': 'baptism_date', '임직일': 'ordination_date', '소속그룹': 'belong_groups', '부모세대': 'origin_head', '주일학교': 'ss_role', '등록일': 'reg_date', '학습일': 'learn_date',
    /* 오직 교적처럼(20261201_0900) */ '교인구분': 'member_type', '이메일': 'email', '영문이름': 'eng_name', '혈액형': 'blood', '전화번호': 'tel', '결혼상태': 'marriage', '결혼기념일': 'wedding_date', '환영일': 'welcome_date', '인도자': 'inducer', '임직교회': 'ordain_church', '집례교회': 'baptism_church', '집례자': 'baptism_by', '이전교회': 'prev_church', '직장': 'job', '학교': 'school', '차량': 'car', '특이사항': 'memo', '보안특이사항': 'memo_secure' };
  var GJ_DATECOLS = { birth: 1, baptism_date: 1, ordination_date: 1, reg_date: 1, learn_date: 1, wedding_date: 1, welcome_date: 1 };
  // 교적 QR 고유번호(supabase/20261207_1300_gyojeok_qr.sql) — { 교적 행 번호: 번호 }. 못 읽으면 빈 표(예전 방식으로 계산)
  function qrCodes() {
    return rest('GET', 'gyojeok_qr?select=gj_id,code&limit=20000').then(function (rows) { var m = {}; (rows || []).forEach(function (r) { m[r.gj_id] = r.code; }); return m; }, function () { return {}; });
  }
  function memOut(r) { return { id: r.id, belong: r.belong_groups, sex: r.sex, grade: r.grade, status: r.status, name: r.name, key: r.member_key, birth: r.birth, group: r.groups, role: r.role, ss: r.ss_role, type: r.member_type, spouse: r.spouse, spouseKey: r.spouse_key, head: r.head, rel: r.relation, address: r.address || '' }; }
  function recOut(r) { return { id: r.id, no: r.receipt_no, fy: r.fy, key: r.member_key, name: r.donor_name, birth: r.donor_birth, rrn: r.donor_rrn, addr: r.donor_addr, includedKeys: r.included_keys || [], detail: r.detail, spouse: r.spouse, period: r.period_label, amount: r.amount, cnt: r.cnt, method: r.method, status: r.status, issuedBy: r.issued_by, issuedAt: r.issued_at, mailedTo: r.mailed_to || '', mailedAt: r.mailed_at || '', cancelledAt: r.cancelled_at }; }
  function accOut(r) { return { '구분': r.atype, '분류': (r.atype === '수입' ? '헌금' : (r.category || '')), '계정명': r.name, '계정코드': r.code, '상위': r.category }; }
  function offOut(r) { return { '전표ID': 'O' + r.id, '일자': r.offer_date, '구분': '수입', '종류': '헌금', '계정': r.category || '', '예배': r.service || '', '헌금자': r.giver || '', '매칭키': r.member_key || '', '금액': r.amount, '수단': r.method || '', '적요': r.memo || '', '입력자': r.created_by || '', '입력일': r.created_at || '', '수정자': r.updated_by || '', '수정일': r.updated_at || '', '출처': r.source || '' }; }
  function expOut(r) { return { '전표ID': 'E' + r.id, '일자': r.exp_date, '구분': '지출', '종류': '일반', '계정': r.account || '', '예배': '', '헌금자': r.payee || '', '매칭키': '', '금액': r.amount, '수단': r.method || '', '적요': r.memo || '', '입력자': r.created_by || '', '입력일': r.created_at || '', '수정자': r.updated_by || '', '수정일': r.updated_at || '', '연결': r.category || '' }; }
  function budOut(r) { return { '계정코드': r.code, '계정이름': r.name, '구분': r.atype, '예산': r.budget, '전년예산': r.prev_budget, '전년결산': r.prev_actual }; }
  // source = 어디서 넣었는지(excel 엑셀 · bank 은행 파일 · envelope 봉투 스캔, 2026-12-13). 넘기지 않으면 고칠 때 건드리지 않는다.
  function toOffering(v) { var o = { offer_date: v.date || null, category: v.account || null, service: v.service || null, giver: v.payer || null, member_key: v.memberKey || null, amount: num(v.amount), method: v.method || null, memo: v.memo || null }; if (v.source !== undefined) o.source = v.source || null; return o; }
  // category = 지출결의서 줄과 잇는 표(wk:주일|줄열쇠, 2026-11-29). v.link 를 넘기지 않으면 고칠 때 건드리지 않는다.
  function toExpense(v) { var o = { exp_date: v.date || null, account: v.account || null, payee: v.payer || null, amount: num(v.amount), method: v.method || null, memo: v.memo || null }; if (v.link !== undefined) o.category = v.link || null; return o; }

  // ── 액션 라우팅 (Apps Script 호환) ──
  function call(action, params) {
    params = params || {};
    switch (action) {
      case 'me':
        return rpc('my_profile').then(function (m) { m = m || {}; m.ok = true; return m; });
      case 'match':
        return rpc('match_member', { p_name: params.name, p_birth: params.birth });
      case 'myOfferings':
        return rpc('my_profile').then(function (me) {
          me = me || {};
          var keys = [me.memberKey, me.spouseKey].filter(Boolean);
          if (!keys.length) return { ok: true, offerings: [], total: 0, spouse: me.spouse || '' };
          var inlist = keys.map(function (k) { return '"' + encodeURIComponent(k) + '"'; }).join(',');
          return restAll('offerings?select=offer_date,category,service,giver,member_key,amount&member_key=in.(' + inlist + ')&order=id').then(function (rows) {
            var list = (rows || []).map(function (o) { return { date: o.offer_date, account: o.category || '', service: o.service || '', amount: o.amount, giver: o.giver || '', who: (me.spouseKey && o.member_key === me.spouseKey) ? 'spouse' : 'self' }; });
            return { ok: true, offerings: list, total: list.reduce(function (s, o) { return s + (Number(o.amount) || 0); }, 0), spouse: me.spouse || '' };
          });
        });
      case 'myFamily':
        return rpc('my_family').then(function (rows) { return { ok: true, members: rows || [] }; });
      case 'masters':
        return Promise.all([
          rest('GET', 'gyojeok?select=*&order=name&limit=20000'),
          rest('GET', 'budget?select=code,name,atype&order=code&limit=5000'),
          rest('GET', 'services?select=*&order=sort&limit=500'),
          qrCodes()
        ]).then(function (res) {
          // 계정과목(드롭다운)은 budget 테이블 단일 소스에서 파생: 0000(항) 제외, 목만.
          var bud = res[1] || [], nameByCode = {};
          bud.forEach(function (b) { nameByCode[b.code] = b.name; });
          var accounts = bud.filter(function (b) { return String(b.code || '').slice(-4) !== '0000'; }).map(function (b) {
            var parent = String(b.code || '').slice(0, 3) + '0000';
            return { '구분': b.atype, '분류': (b.atype === '수입' ? '헌금' : (nameByCode[parent] || '')), '계정명': b.name, '계정코드': b.code, '상위': nameByCode[parent] || '' };
          });
          return {
            ok: true,
            members: (res[0] || []).map(function (r) { var o = memOut(r); o.qr = res[3][r.id] || ''; return o; }),
            accounts: accounts,
            services: (res[2] || []).filter(function (s) { return s.active !== false; }).map(function (s) { return { '예배명': s.name }; })
          };
        });
      // 예배코드관리(2026-12-07): services 표 — 지우지 않고 active 로 숨긴다
      case 'listServices':
        return rest('GET', 'services?select=*&order=sort&limit=500').then(function (rows) { return { ok: true, services: rows || [] }; });
      case 'addService':
        return rest('POST', 'services', { name: params.name, sort: num(params.sort), active: true }, 'return=minimal').then(function () { return { ok: true }; });
      case 'updateService': {
        var sf = params.fields || {}, sp = {};
        if (sf.name != null) sp.name = String(sf.name); if (sf.sort != null) sp.sort = num(sf.sort); if (sf.active != null) sp.active = !!sf.active;
        return rest('PATCH', 'services?id=eq.' + encodeURIComponent(params.id), sp, 'return=minimal').then(function () { return { ok: true }; });
      }
      case 'addAccount':
        return rest('POST', 'budget', { code: params.code, name: params.name, atype: params.atype, budget: num(params.budget), prev_budget: 0, prev_actual: 0 }, 'return=minimal').then(function () { return { ok: true }; });
      case 'updateAccount':
        return rest('PATCH', 'budget?code=eq.' + encodeURIComponent(params.code), params.fields || {}, 'return=minimal').then(function () { return { ok: true }; });
      case 'deleteAccount':
        return rest('DELETE', 'budget?code=eq.' + encodeURIComponent(params.code), null, 'return=representation').then(function (rows) { return { ok: true, deleted: (rows || []).length }; });
      case 'deleteAccountTree': // 항 + 하위 목(같은 앞 3자리)을 한 번에 삭제
        return rest('DELETE', 'budget?code=like.' + String(params.code || '').slice(0, 3) + '*', null, 'return=representation').then(function (rows) { return { ok: true, deleted: (rows || []).length }; });
      case 'listGyojeok':
        return Promise.all([rest('GET', 'gyojeok?select=*&order=name&limit=20000'), qrCodes()]).then(function (a) { return { ok: true, members: (a[0] || []).map(function (r) { var o = gjOut(r); o['QR번호'] = a[1][r.id] || ''; return o; }) }; });
      // 계정 연결 점검·복구 (supabase/20260930_0900_gyojeok_rekey.sql). SQL 을 아직 안 돌렸으면 PGRST202 오류가 난다.
      case 'ssLinkCheck':
        return rpc('ss_link_check').then(function (rows) { return { ok: true, rows: rows || [] }; });
      case 'rekeyMember':
        return rpc('rekey_member', { p_old: params.oldKey, p_new: params.newKey });
      case 'addGyojeok': {
        var nm = String(params.name || '').trim();
        var bd = String(params.birth || '').replace(/[^0-9]/g, '');
        var ins = { name: nm, member_key: nm + '|' + bd, status: '정회원후보' };
        if (bd.length === 8) ins.birth = bd.slice(0, 4) + '-' + bd.slice(4, 6) + '-' + bd.slice(6, 8);
        // 교적 추가 폼의 부가 필드(성별·휴대폰·직책 등)를 GJ_MAP 으로 매핑해 함께 저장
        var xf = params.fields || {};
        Object.keys(xf).forEach(function (k) {
          var col = GJ_MAP[k];
          if (!col || col === 'name' || col === 'birth' || col === 'member_key') return;
          var val = xf[k];
          if (val === '' || val == null) return;
          ins[col] = val;
        });
        return rest('POST', 'gyojeok', ins, 'return=representation').then(function (rows) {
          var row = (rows && rows[0]) || {};
          return { ok: true, key: nm + '|' + bd, name: nm, id: row.id };
        });
      }
      // 교적 삭제 — 행을 지우지 않고 gyojeok_deleted 보관표로 옮긴다(supabase/20260817_2330_gyojeok_delete_archive.sql).
      // 1차 호출(force 없음)에서 헌금·계정연결·가족 등 걸림돌이 있으면 {ok:false,needConfirm:true,…건수}
      // 를 돌려주므로, 호출한 쪽이 관리자에게 보여준 뒤 force:true 로 다시 부른다.
      case 'deleteGyojeok':
        return rpc('delete_gyojeok', { p_id: params.id, p_reason: params.reason || null, p_force: !!params.force });
      case 'restoreGyojeok':
        return rpc('restore_gyojeok', { p_id: params.id });
      case 'listDeletedGyojeok':
        return rest('GET', 'gyojeok_deleted?select=*&order=deleted_at.desc&limit=2000').then(function (rows) {
          return { ok: true, members: (rows || []).map(function (r) { var o = gjOut(r); o['삭제일시'] = r.deleted_at; o['삭제사유'] = r.delete_reason || ''; return o; }) };
        });
      case 'linkSpouse': {   // 2026-12-06: 헌금전표입력에서 「배우자 (부부)」로 함께 넣으면 교적에서 서로 배우자로 잇는다
        var A = params.a || {}, B = params.b || {};
        if (!A.key || !B.key || A.key === B.key) return Promise.reject(new Error('부부로 이을 두 분을 교적에서 골라 주세요.'));
        return Promise.all([
          rest('PATCH', 'gyojeok?member_key=eq.' + encodeURIComponent(A.key), { spouse: B.name, spouse_key: B.key }, 'return=representation'),
          rest('PATCH', 'gyojeok?member_key=eq.' + encodeURIComponent(B.key), { spouse: A.name, spouse_key: A.key }, 'return=representation')
        ]).then(function (r) { return { ok: true, count: ((r[0] || []).length) + ((r[1] || []).length) }; });
      }
      case 'updateGyojeok': {
        var f = params.fields || {}, patch = {};
        Object.keys(f).forEach(function (k) {
          var col = GJ_MAP[k]; if (!col) return;
          var val = f[k];
          if (GJ_DATECOLS[col] && (val === '' || val == null)) val = null;
          patch[col] = val;
        });
        if (f['이름'] && f['생년월일']) patch.member_key = f['이름'] + '|' + String(f['생년월일']).replace(/[^0-9]/g, '').slice(0, 8);
        return rest('PATCH', 'gyojeok?id=eq.' + encodeURIComponent(params.id), patch, 'return=minimal').then(function () { return { ok: true }; });
      }
      case 'listVouchers':
        return Promise.all([
          restAll('offerings?select=*&order=id'),
          restAll('expenses?select=*&order=id')
        ]).then(function (res) { return { ok: true, vouchers: (res[0] || []).map(offOut).concat((res[1] || []).map(expOut)) }; });
      case 'listWeekExpenses':   // 지출결의서 → 지출입력 맞추기: 그 주(주일 ~ 토요일) 지출만 서버에서 새로
        return restAll('expenses?select=*&exp_date=gte.' + encodeURIComponent(params.from) + '&exp_date=lte.' + encodeURIComponent(params.to) + '&order=id')
          .then(function (rows) { return { ok: true, rows: (rows || []).map(expOut) }; });
      case 'addVoucher': {
        var v = params.voucher || {};
        // 넣은 전표를 돌려받는다(2026-12-06: 화면이 장부 전체를 다시 받지 않고 이것만 끼워 넣게)
        if (v.type === '지출') return rest('POST', 'expenses', toExpense(v), 'return=representation').then(function (rows) { return { ok: true, voucher: rows && rows[0] ? expOut(rows[0]) : null }; });
        return rest('POST', 'offerings', toOffering(v), 'return=representation').then(function (rows) { return { ok: true, voucher: rows && rows[0] ? offOut(rows[0]) : null }; });
      }
      case 'addVouchersBulk': {
        var vs = params.vouchers || [];
        var offs = vs.filter(function (v) { return v.type !== '지출'; }).map(toOffering);
        if (offs.some(function (o) { return 'source' in o; })) offs.forEach(function (o) { if (!('source' in o)) o.source = null; });   // 한 번에 넣는 줄은 칸이 같아야 한다
        var exps = vs.filter(function (v) { return v.type === '지출'; }).map(toExpense);
        var tasks = [];
        if (offs.length) tasks.push(rest('POST', 'offerings', offs, 'return=minimal'));
        if (exps.length) tasks.push(rest('POST', 'expenses', exps, 'return=minimal'));
        return Promise.all(tasks).then(function () { return { ok: true, count: vs.length }; });
      }
      case 'updateVoucher': {
        var id = String(params.id || ''), vv = params.voucher || {};
        if (id.charAt(0) === 'E') return rest('PATCH', 'expenses?id=eq.' + id.slice(1), toExpense(vv), 'return=representation').then(function (rows) { return { ok: true, voucher: rows && rows[0] ? expOut(rows[0]) : null }; });
        return rest('PATCH', 'offerings?id=eq.' + id.slice(1), toOffering(vv), 'return=representation').then(function (rows) { return { ok: true, voucher: rows && rows[0] ? offOut(rows[0]) : null }; });
      }
      case 'deleteVoucher': {
        var did = String(params.id || '');
        var tbl = did.charAt(0) === 'E' ? 'expenses' : 'offerings';
        return rest('DELETE', tbl + '?id=eq.' + did.slice(1), null, 'return=minimal').then(function () { return { ok: true }; });
      }
      // 재정 수정 기록(2026-12-13, supabase/20261213_1530_fin_edit_log.sql) — tbl: offerings | expenses, day 또는 ids
      //   SQL 실행 전에는 표가 없다 → { ok:true, rows:[], missing:true } 로 조용히
      case 'editLog': {
        var lq = 'fin_edit_log?select=*&tbl=eq.' + (params.tbl === 'expenses' ? 'expenses' : 'offerings');
        if (params.day) lq += '&day=eq.' + encodeURIComponent(params.day);
        if (params.ids) lq += '&row_id=in.(' + (params.ids || []).map(function (x) { return String(x).replace(/\D/g, ''); }).filter(Boolean).join(',') + ')';
        return rest('GET', lq + '&order=at.asc&limit=3000').then(function (rows) { return { ok: true, rows: rows || [] }; }, function (e) {
          if (/fin_edit_log|PGRST205|42P01|does not exist|schema cache/i.test(String(e && e.message))) return { ok: true, rows: [], missing: true };
          throw e;
        });
      }
      // 지출결의서 저장 이력(누가 · 언제 · 그때 값) — 결의서 줄마다 고친 내용을 보여 주려고
      case 'settingHistory':
        return rpc('fin_setting_history', { p_key: params.key, p_limit: params.limit || 200 }).then(function (r) { return r || { ok: false }; }, function (e) {
          if (/fin_setting_history|PGRST202|42883|does not exist|schema cache/i.test(String(e && e.message))) return { ok: false, missing: true };
          throw e;
        });
      case 'clearVouchers':   // 전체 삭제 — 지우기 전에 DB 가 보관 표에 옮겨 둔다(2026-11-25, supabase/20261125_1200_fin_db_guards.sql)
        return rpc('fin_clear_vouchers', { p_type: params.type === '지출' ? '지출' : '수입' }).then(function (r) { r = r || {}; return { ok: true, deleted: r.deleted || 0, kept: r.kept }; });
      case 'budget': {   // 회기별: 지난 회기는 보관본(fin_budget_snap, 20261129_2300), 없으면 지금 예산(budget 표)
        var live = function () { return rest('GET', 'budget?select=*&order=code&limit=5000').then(function (rows) { return { ok: true, budget: (rows || []).map(budOut) }; }); };
        if (!params.fy) return live();
        return rest('GET', 'fin_budget_snap?select=*&fy=eq.' + encodeURIComponent(params.fy) + '&order=code&limit=5000').then(function (rows) {
          if (rows && rows.length) return { ok: true, snap: true, budget: rows.map(budOut) };
          return live();
        }, live);
      }
      case 'updateBudget':
        return rest('PATCH', 'budget?code=eq.' + encodeURIComponent(params.code), { budget: num(params.amount) }, 'return=minimal').then(function () { return { ok: true }; });
      case 'listAccess':
        return rpc('list_access').then(function (arr) { return { ok: true, users: arr || [] }; });
      case 'setAccess':
        return rpc('set_access', {
          p_uid: params.targetUid,
          p_is_admin: (typeof params.isAdmin === 'boolean') ? params.isAdmin : null,
          p_can_finance: (typeof params.canFinance === 'boolean') ? params.canFinance : null
        });
      case 'setBroadcast':
        return rpc('set_broadcast', { p_uid: params.targetUid, p_on: !!params.on });
      case 'setWorshipRole':   // 반주자(accompany)·목회자(pastor) — 20261009_1900_worship_roles.sql
        return rpc('set_worship_role', { p_uid: params.targetUid, p_role: params.role, p_on: !!params.on });
      case 'getSettings':
        return rest('GET', 'app_settings?select=key,value,updated_at&limit=2000').then(function (rows) {
          var s = {}, at = {}; (rows || []).forEach(function (r) { s[r.key] = r.value; at[r.key] = r.updated_at || null; }); return { ok: true, settings: s, at: at };
        });
      // 읽은 뒤 남이 고치지 않았을 때만 저장(2026-11-25, supabase/20261125_1100_fin_save_guard.sql) → { ok, updated_at } 또는 { ok:false, conflict:true }
      case 'saveSettingIf':
        return rpc('setting_save_if', { p_key: params.key, p_value: String(params.value == null ? '' : params.value), p_base: params.base || null });
      case 'setSetting':
        return rest('POST', 'app_settings?on_conflict=key', { key: params.key, value: String(params.value == null ? '' : params.value), updated_at: new Date().toISOString() }, 'resolution=merge-duplicates,return=minimal').then(function () { return { ok: true }; });
      case 'adminSetMember':
        return rpc('admin_set_member', { p_uid: params.uid, p_status: params.status, p_member_key: params.memberKey || '', p_member_name: params.memberName || '' });
      // 교적 인증 신청 → 관리자 승인 (20261124_2330_member_match_approval.sql). SQL 실행 전에는 404 → 부르는 쪽이 조용히 넘어간다
      case 'myMatchRequest':
        return rpc('my_match_request');
      case 'listMatchRequests':
        return rpc('list_match_requests').then(function (arr) { return { ok: true, requests: arr || [] }; });
      case 'decideMatchRequest':
        return rpc('decide_match_request', { p_id: params.id, p_approve: !!params.approve });
      case 'listReceipts':
        return restAll('donation_receipts?select=*&order=id').then(function (rows) { return { ok: true, receipts: (rows || []).map(recOut) }; });
      case 'listTaxRequests':   // 기부금영수증 신청 (supabase/20261224_1400_finance_tax_requests.sql)
        return rpc('finance_tax_requests').then(function (rows) { return { ok: true, requests: rows || [] }; });
      case 'addReceipt': {
        var rc = params.receipt || {};
        var body = {
          receipt_no: rc.no, fy: rc.fy, member_key: rc.key || null, donor_name: rc.name,
          donor_birth: rc.birth || null, donor_rrn: rc.rrn || null, donor_addr: rc.addr || null,
          included_keys: rc.includedKeys || [], detail: rc.detail || 'sum', spouse: !!rc.spouse,
          period_label: rc.period || null, amount: num(rc.amount), cnt: Number(rc.cnt) || 0,
          method: rc.method || 'print', status: 'issued'
        };
        return rest('POST', 'donation_receipts', body, 'return=representation').then(function (rows) { return { ok: true, receipt: recOut((rows || [])[0] || body) }; });
      }
      // 영수증 메일(2026-12-24) — 재정 Apps Script 가 보낸다. 아직 새 판을 배포하지 않았으면 unknown action
      case 'mailReady':
      case 'sendReceipt':
        return appsScript(action, params).catch(function (e) {
          throw new Error(/unknown action|해석할 수 없|Failed to fetch/i.test(e.message) ? '메일 보내기가 아직 준비되지 않았습니다(재정 Apps Script 새 버전 배포 필요). 인쇄나 PDF 저장을 이용해 주세요.' : e.message);
        });
      case 'receiptMailed':
        return rest('PATCH', 'donation_receipts?id=eq.' + encodeURIComponent(params.id), { mailed_to: params.to, mailed_at: new Date().toISOString() }, 'return=minimal').then(function () { return { ok: true }; });
      case 'cancelReceipt':
        return rest('PATCH', 'donation_receipts?id=eq.' + encodeURIComponent(params.id), { status: 'cancelled', cancelled_at: new Date().toISOString() }, 'return=minimal').then(function () { return { ok: true }; });
      // ── 부서 부장 온라인 청원 (supabase/20261124_0800_fin_petitions.sql) ──
      case 'listPetitions': {   // 확인 대기 전부 + 그 주일 결의서로 올라온 것 전부(금주 청구 내역)
        var sun = String(params.sunday || '').slice(0, 10);
        return rest('GET', 'fin_petitions?select=*&or=(status.eq.submitted,week_sunday.eq.' + encodeURIComponent(sun) + ',and(status.eq.approved,paid_at.is.null))&order=id&limit=500')
          .then(function (rows) { return { ok: true, rows: rows || [] }; });
      }
      case 'listPetitionReceipts': {   // 영수증 모아보기: 기간 안 결의서의 청원(거둔 것 빼고)
        var f0 = String(params.from || '').slice(0, 10), t0 = String(params.to || '').slice(0, 10);
        return rest('GET', 'fin_petitions?select=id,dept,requester_name,gwan,hang,item,amount,receipts,week_sunday,status,paid_at,created_at' +
          '&week_sunday=gte.' + encodeURIComponent(f0) + '&week_sunday=lte.' + encodeURIComponent(t0) + '&status=neq.cancelled&order=week_sunday.desc,id.desc&limit=3000')
          .then(function (rows) { return { ok: true, rows: rows || [] }; });
      }
      // ── 봉투 스캔 입력 (2026-12-06): AI 키(supabase/20261206_2100_fin_ai_key.sql) · 봉투 읽기(supabase/functions/envelope-ocr) ──
      case 'aiKeyStatus':
        return rpc('fin_ai_key_status', {});
      case 'aiKeySet':
        return rpc('fin_ai_key_set', { p_provider: params.provider, p_key: params.key || '', p_model: params.model || null });
      // 봉투 글씨 학습(supabase/20261206_2300_fin_env_learn.sql)
      case 'envLearnList':
        return rpc('fin_env_learn_list', {});
      case 'envLearnSave':
        return rpc('fin_env_learn_save', { p_learn: params.learn || [], p_log: params.log || [] });
      case 'readEnvelope':
        return fetch(SB() + '/functions/v1/envelope-ocr', { method: 'POST', headers: headers(), body: JSON.stringify({ image: params.image }) })
          .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
            if (!r.ok || !j || !j.ok) { var er = new Error((j && j.error) || t || ('HTTP ' + r.status)); er.needKey = !!(j && j.needKey); throw er; }
            return j; }); });
      case 'listMissing':   // 헌금누락확인요청 (supabase/20261206_1900_fin_missing_reqs.sql)
        return rest('GET', 'fin_missing_reqs?select=*&order=created_at.desc&limit=500').then(function (rows) { return { ok: true, rows: rows || [] }; });
      case 'handleMissing':
        return rpc('fin_missing_handle', { p_id: Number(params.id), p_status: params.status, p_reply: params.reply || '' }).then(function (r) { return r || { ok: true }; });
      case 'listEnvReqs':   // 헌금봉투 신청 (supabase/20261207_1000_fin_env_reqs.sql · 1100 회비)
        return rest('GET', 'fin_env_reqs?select=*&order=created_at.desc&limit=1000').then(function (rows) { return { ok: true, rows: rows || [] }; });
      case 'handleEnvReq':
        return rpc('fin_envreq_handle', { p_id: Number(params.id), p_status: params.status, p_reply: params.reply || '' }).then(function (r) { return r || { ok: true }; });
      case 'movePetition':   // 온라인 청원을 다른 주 결의서로 (supabase/20261206_1700_fin_petition_move.sql)
        return rpc('fin_petition_move', { p_id: Number(params.id), p_week: params.week }).then(function (r) { return r || { ok: true }; });
      case 'reviewPetition':
        return rpc('fin_petition_review', { p_id: Number(params.id), p_status: params.status, p_note: params.note || '' }).then(function () { return { ok: true }; });
      case 'markPetitionsPaid':   // 당회장 도장 찍힌 지출결의서 인쇄 → 지급 완료 (supabase/20261124_1000_fin_petition_paid.sql)
        return rpc('fin_petition_mark_paid', { p_ids: (params.ids || []).map(Number) }).then(function (n) { return { ok: true, count: n }; });
      case 'unmarkPetitionsPaid':   // 잘못 적힌 지급 완료 지우기 (supabase/20261125_0900_fin_petition_unpay.sql)
        return rpc('fin_petition_unpay', { p_ids: (params.ids || []).map(Number) }).then(function (n) { return { ok: true, count: n }; });
      // 장부 원본 PDF 보관함 (supabase/20261227_1400_fin_ledger_docs.sql) — SQL 실행 전에는 { missing: true }
      case 'listLedgerDocs':
        return restAll('fin_ledger_docs?select=*&order=id').then(function (rows) { return { ok: true, rows: rows }; }, function (e) {
          if (/PGRST205|42P01|does not exist|schema cache/i.test(String(e && e.message))) return { ok: true, rows: [], missing: true };
          throw e;
        });
      case 'addLedgerDoc':
        return rest('POST', 'fin_ledger_docs', params.row, 'return=representation').then(function (rows) { return { ok: true, row: (rows || [])[0] }; });
      case 'updateLedgerDoc':
        return rest('PATCH', 'fin_ledger_docs?id=eq.' + Number(params.id), params.row, 'return=representation').then(function (rows) {
          if (!rows || !rows.length) throw new Error('바꿀 파일을 찾지 못했습니다.');
          return { ok: true, row: rows[0] };
        });
      case 'listDeptHeads':
        return rest('GET', 'fin_dept_heads?select=*&order=dept,id&limit=500').then(function (rows) { return { ok: true, rows: rows || [] }; });
      case 'saveDeptHead': {
        var dh = params.row || {}, body2 = { dept: dh.dept, head_name: dh.head_name || '', member_key: dh.member_key || null, accounts: dh.accounts || [], active: dh.active !== false, updated_at: new Date().toISOString() };
        if (dh.id) return rest('PATCH', 'fin_dept_heads?id=eq.' + encodeURIComponent(dh.id), body2, 'return=minimal').then(function () { return { ok: true }; });
        return rest('POST', 'fin_dept_heads', body2, 'return=minimal').then(function () { return { ok: true }; });
      }
      case 'exportSermonPdf':
        return appsScript('exportSermonPdf', params);
      default:
        return Promise.reject(new Error('unknown action: ' + action));
    }
  }

  return { token: token, loggedIn: loggedIn, call: call };
})();
