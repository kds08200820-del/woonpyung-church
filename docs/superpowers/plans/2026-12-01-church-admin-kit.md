# 교회행정 설치꾸러미(교적 · 재정 · 개인 대시보드) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운평 저장소의 교적 · 재정 · 개인 대시보드를 그대로 옮긴 「교회행정 설치꾸러미」를 생성 도구로 만들어 `agent\church-admin-kit` 에 내놓는다. 받는 교회의 Claude Code 가 꾸러미 `CLAUDE.md` 만 보고 설치할 수 있어야 한다.

**Architecture:** 운평 운영 파일은 읽기만 한다. `tools/kit/build.mjs` 가 운평 화면 · SQL 을 복사하고, 치환 규칙을 적용한 뒤 꾸러미 전용 덮어쓰기 파일(`tools/kit/overrides/`)을 얹는다. 그다음 금지어 검사, PGlite SQL 검사, jsdom 화면 검사를 거쳐 판 번호를 붙여 출력한다. 꾸러미의 확인 도구(`check-sql` · `check-site` · `check-db` · `backup`)도 운평 쪽 `tools/kit/kit-tools/` 에서 함께 복사된다. 운평 시험(`tools/sqltest/kit_*.test.mjs`)은 임시 폴더에 꾸러미를 만들고 그 도구들을 돌린다.

**Tech Stack:** Node 22 ESM, PGlite(`@electric-sql/pglite@0.2`, Postgres WASM), jsdom 25, 정적 HTML/JS, Supabase(Postgres · RLS · Auth · Storage).

**Spec:** `docs/superpowers/specs/2026-12-01-church-admin-kit-design.md`

## Global Constraints

- 운평 운영 파일은 읽기만 하고 고치지 않는다. 새 파일은 `tools/kit/**` 와 `tools/sqltest/kit_*.test.mjs` 에만 만든다.
- 운평 운영 DB 에서 가져오는 것은 구조(이름 · 함수 정의 · 규칙)뿐이다. 자료 행은 읽지 않는다. 운영 DB 쪽 확인은 `node tools/schema-check.mjs`(이름만)로만 한다.
- 시험 자료는 전부 가짜다(가짜 교회 「새빛교회」, 가짜 교인, 메일은 `@example.test`).
- 금지어 0건: `운평`, `k-logos`, 운평 Supabase 프로젝트 주소, R2 워커 주소, OneSignal ID, FormSubmit 별칭, 카카오 채널 ID, 실제 메일 · 전화번호 · 주소가 출력물에 하나라도 있으면 생성을 멈춘다.
- 받는 목사님 컴퓨터는 Windows · Mac 둘 다 고려한다. 꾸러미 도구는 Node 만 쓰고, 셸에 기대는 것은 예약 등록 스크립트 두 개(ps1 · sh)뿐이다.
- 파일(영수증 · 교인 사진)은 그 교회 Supabase Storage 의 **비공개 버킷 + 서명 주소**로 연다.
- 로그인은 카카오(닉네임만)를 기본으로 한다. 이메일 로그인은 `CHURCH.emailLogin === true` 일 때만 보인다.
- 연말정산 신청 알림 메일은 `CHURCH.notifyEmail` 이 비어 있으면 보내지 않는다.
- 계정과목은 운평 `20261110_1700_budget_sync_ohjic.sql` 의 관 · 항 · 목 **이름만** 넣고 금액은 모두 0이다. 예배 목록은 일반 이름(주일 낮 예배 · 주일 오후 예배 · 수요 예배 · 새벽 기도회 · 금요 기도회)으로 넣는다. 부서 · 부장(`fin_dept_heads`) · 정기 청구(`DEFAULT_CLAIMS`)는 비운다.
- 판 번호 형식은 `YYYY.M.D`(예: `2026.12.1`)이다. 같은 날 두 번째 판이면 `2026.12.1-2`.
- 업데이트 SQL(`sql/updates/`)은 비파괴만 넣고, 파일마다 되돌리는 법을 주석으로 단다.
- 꾸러미 화면에 안내 문단을 넣지 않는다. 제목 · 단추 · 한 줄 이하로 쓴다(동석님 "설명하고자 하는 의지가 과합니다"). 설계도 문서(`CLAUDE.md` · `설치-안내.md`)는 예외로 쉬운 말로 자세히 쓴다.
- 꾸러미 출력물에 `site/js/church.config.js` 는 넣지 않는다. 예시 파일(`church.config.example.js`)만 넣는다. 업데이트 때 그 교회 설정을 덮어쓰지 않기 위해서다.
- 커밋 메시지는 파일로 써서 `git commit -F` 로 커밋한다. 다른 세션의 파일(`tools/kakao_*.py` 등)은 함께 올리지 않는다.

## Review Focus

1. **카카오로만 가입한 목사님(이메일 없음)을 첫 관리자로 지정할 때.** 메일로 찾으면 한 명도 안 잡힌다. 가입 때 이름으로 찾고, 정확히 한 명일 때만 지정해야 한다. → Task 9 `first_admin` 시험
2. **업데이트로 새 `site/` 를 덮어쓸 때 그 교회의 `church.config.js` 가 지워지거나 바뀌는 것.** → Task 10 출력물 시험(`site/js/church.config.js` 없음)과 `CLAUDE.md` 업데이트 절차 시험
3. **공개 키(anon)로 자료가 새는 것.** `kit_status()` 는 이름 · 개수 · 판만 돌려줘야 한다. 모든 public 표는 RLS 가 켜져 있고, 로그인 안 한 사람은 교적 · 헌금을 한 줄도 못 읽어야 한다. → Task 5 시험
4. **하위 폴더(`/church/`)에 올렸을 때의 카카오 로그인.** 돌아오는 주소가 그 하위 폴더 페이지여야 한다. → Task 3 시험
5. **한글 · 공백이 든 파일 이름(`영수증 1.JPG`)을 올릴 때.** 저장 경로는 영문 · 숫자뿐이어야 하고 확장자는 소문자로 바뀐다. → Task 4 시험

---

## 파일 지도

운평 저장소(`woonpyung-church`)에 새로 만드는 것:

| 파일 | 책임 |
|---|---|
| `tools/kit/build.mjs` | 생성 순서 전체(복사 → 치환 → 덮어쓰기 → SQL 묶기 → 검사 → 출력). CLI 겸 `build()` 내보내기 |
| `tools/kit/forbidden.mjs` | 금지어 규칙 만들기 · 폴더 검사 |
| `tools/kit/files.mjs` | 복사 목록 `COPY`, 치환 규칙 `RULES` |
| `tools/kit/extract.mjs` | JS 소스에서 이름으로 함수 · 변수 문장 뽑기(대시보드용) |
| `tools/kit/sql.mjs` | 설치 SQL 묶기(`SQL_PARTS`, `bundleSql`, 마지막 정의 점검) |
| `tools/kit/overrides/site/**` | 꾸러미 전용 화면 파일(머리글 · 설정 예시 · Storage 판 upload.js · 대시보드 틀) |
| `tools/kit/overrides/sql/*.sql` | 꾸러미 전용 SQL(`kit_status` · 권한 함수 꾸러미 판 · Storage · 기본 틀 자료 · 판 기록) |
| `tools/kit/kit-tools/**` | 꾸러미에 그대로 들어가는 확인 도구(`check-sql.mjs` · `check-site/` · `check-db.mjs` · `backup/` · `package.json`) |
| `tools/kit/templates/**` | `CLAUDE.md` · `설치-안내.md` · `CHANGELOG.md` · `sql/first_admin.sql` · `sql/demo_seed.sql` |
| `tools/sqltest/kit_*.test.mjs` | 운평 쪽 시험(`run-all.mjs` · CI 가 저절로 돌린다) |

꾸러미 출력(`agent\church-admin-kit`)의 모양은 spec 6절을 따른다.

---

### Task 1: 시험 준비와 금지어 검사

**Files:**
- Create: `tools/kit/forbidden.mjs`
- Test: `tools/sqltest/kit_forbidden.test.mjs`

**Interfaces:**
- Produces:
  - `forbiddenRules(repo: string): Rule[]`, 여기서 `Rule = { id: string, re: RegExp }`
  - `scanForbidden(dir: string, rules: Rule[]): Hit[]`, 여기서 `Hit = { file: string /* dir 기준 상대 경로 */, line: number, rule: string /* Rule.id */ }`
  - 검사 결과를 화면에 찍을 때는 `file:line rule` 만 찍는다. 맞은 글자는 찍지 않는다(비밀 값이 화면에 나오지 않게).

규칙 목록:
- 고정: `운평`, `/woonpyung/i`, `/k-logos/i`, `동석`
- `js/config.js` 에서 읽은 값: `SUPABASE_URL` 의 프로젝트 ref, `R2_UPLOAD_URL` 의 호스트, `ONESIGNAL_APP_ID`, `FORMSUBMIT_EMAIL`, `FINANCE_API_URL` 의 호스트, `LIBRARY_FOLDER_ID`. 빈 값은 건너뛴다.
- `js/auth.js` 에서 읽은 값: `KAKAO_CHANNEL` 의 값
- 일반 모양
  - 메일 주소. 다만 `example.test` · `example.com` 도메인은 허용한다.
  - 전화번호 `0\d{1,2}-\d{3,4}-\d{4}`. 다만 `010-0000-0000` · `010-1234-5678` 은 허용한다.
  - 사업자 · 고유번호 `\d{3}-\d{2}-\d{5}`. 다만 `000-00-00000` 은 허용한다.
- 검사 대상: 글 파일(`.html .js .mjs .css .sql .md .json .txt .ps1 .sh`)만 본다. `node_modules` · `.git` 은 건너뛴다.

- [ ] **Step 1: 시험 도구 준비(한 번)**

```bash
mkdir -p "$TEMP/kitdeps" && cd "$TEMP/kitdeps" && npm init -y >/dev/null && npm i --no-audit --no-fund @electric-sql/pglite@0.2 jsdom@25
```
저장소 맨 위에 `node_modules` 연결을 만든다(`.gitignore` 42줄이 이미 무시한다). PowerShell: `New-Item -ItemType Junction -Path node_modules -Target "$env:TEMP\kitdeps\node_modules"`
확인: `node -e "import('@electric-sql/pglite').then(()=>console.log('ok'))"` → `ok`

- [ ] **Step 2: 실패하는 시험 쓰기** — `kit_forbidden.test.mjs`. 기존 `tools/sqltest/*.test.mjs` 의 `ok(c, m)` 모양을 따른다. 임시 폴더에 파일을 심고 검사한다.

```js
const rules = forbiddenRules(repo);
ok(rules.some(r => r.id === 'config:SUPABASE_URL'), 'config.js 에서 프로젝트 주소 규칙을 만든다');
// 심은 파일: a.js "운평장로교회", b.html 실제 같은 메일 "pastor@gmail.com", c.sql "tel 031-555-1234",
//           ok.js "x@example.test 010-1234-5678 000-00-00000", node_modules/x.js "운평"
const hits = scanForbidden(tmp, rules);
ok(hits.some(h => h.file === 'a.js' && h.rule === 'fixed:운평'), '운평 글자를 잡는다');
ok(hits.some(h => h.file === 'b.html' && h.rule === 'shape:email'), '실제 메일 모양을 잡는다');
ok(hits.some(h => h.file === 'c.sql' && h.rule === 'shape:phone'), '전화번호를 잡는다');
ok(!hits.some(h => h.file === 'ok.js'), '예시 메일 · 예시 번호는 통과');
ok(!hits.some(h => h.file.includes('node_modules')), 'node_modules 는 건너뜀');
ok(hits.every(h => !('text' in h)), '맞은 글자는 결과에 담지 않는다');
```

- [ ] **Step 3: 돌려서 실패 확인** — `node tools/sqltest/run-all.mjs kit_forbidden` → `✖ 실패` (모듈 없음)
- [ ] **Step 4: `tools/kit/forbidden.mjs` 구현** — `js/config.js` · `js/auth.js` 값은 정규식으로 읽는다(`window.X = "…"`, `const KAKAO_CHANNEL = "…"`). 읽은 값은 `RegExp` 특수문자를 이스케이프한다.
- [ ] **Step 5: 통과 확인** — `node tools/sqltest/run-all.mjs kit_forbidden` → `✔ 통과`
- [ ] **Step 6: 커밋** — `git add tools/kit/forbidden.mjs tools/sqltest/kit_forbidden.test.mjs` → 메시지 「설치꾸러미: 금지어 검사」

---

### Task 2: 생성 도구 뼈대와 화면 복사 · 치환

**Files:**
- Create: `tools/kit/build.mjs`, `tools/kit/files.mjs`
- Test: `tools/sqltest/kit_build.test.mjs`

**Interfaces:**
- Consumes: Task 1 `forbiddenRules`, `scanForbidden`
- Produces:
  - `build({ repo: string, out: string, version: string, steps?: string[] }): Promise<{ files: number, hits: Hit[] }>`
    - `steps` 는 시험용이고 기본값은 전부다. 이름은 `'site' | 'sql' | 'tools' | 'docs' | 'check'`.
    - 뒤 Task 들이 `build.mjs` 에 단계 함수를 하나씩 더한다.
  - CLI: `node tools/kit/build.mjs --out <폴더> --version <YYYY.M.D>`. 실패하면 끝 코드 1.
  - `COPY: { from: string, to: string }[]`
  - `RULES: { id: string, file: string, find: string | RegExp, replace: string, min?: number }[]`

동작:
1. `out` 이 운평 저장소 안이면 거절한다(`출력 폴더가 운평 저장소 안입니다`).
2. `<out>.building` 에 만든다. 금지어가 1건이라도 있거나 규칙이 맞지 않으면, `.building` 을 남긴 채(살펴볼 수 있게) 끝 코드 1로 멈춘다.
3. 성공하면 `<out>` 안의 `.git` 을 뺀 내용을 새것으로 바꾸고 `VERSION` 을 쓴다.

`COPY` 는 spec 5.1 의 화면 파일을 다룬다.
- 페이지: `gyojeok.html` · `finance.html` · `admin.html` · `petition.html` · `reset.html` · `withdraw.html` · `terms.html` · `privacy.html`
- 스크립트: `js/gyojeok.js` · `finance.js` · `finance-weekly.js` · `fin-petition.js` · `finance-api.js` · `admin.js` · `finance-member.js` · `auth.js` · `account.js` · `jszip.min.js`
- 스타일 · 그림: `css/style.css` · `css/admin-workspace.css`, 그리고 페이지와 CSS 가 실제로 부르는 `images/` 파일(운평 로고 · 사진은 빼고 꾸러미 덮어쓰기 그림으로)

`RULES` 는 이 Task 에서 아래를 넣는다. 규칙마다 최소 한 번은 맞아야 한다(`min` 기본 1). 맞지 않으면 「규칙이 맞지 않음: <id>」로 멈춰서, 운평 코드가 바뀐 것을 알린다.
- 「운평장로교회」 · 「운평」 문구
  - JS 문자열 안은 `(window.CHURCH&&CHURCH.name||'')` 를 이어 붙이는 식으로 바꾼다.
  - HTML 은 `<span data-church-name></span>`(Task 3 머리글이 채운다)으로, `<title>` 안은 빈칸으로 두고 머리글이 `document.title` 끝에 붙인다.
  - 지금 운평 글자가 있는 곳: `finance.js` 6곳, `finance-weekly.js` 8곳, `fin-petition.js` 1곳, `admin.js` 2곳, `auth.js` 1곳, `account.js` 1곳, `css/style.css` 2곳(주석), 페이지마다 2~9곳.
- `finance-weekly.js` 의 `var DEFAULT_CLAIMS = [ … ];`(778줄 부근) → `var DEFAULT_CLAIMS = [];`
  - 운평 실제 사례비 · 할부 금액이 들어 있는 줄이다. 치환은 `DEFAULT_CLAIMS = [` 부터 짝이 맞는 `];` 까지를 통째로 바꾸는 함수로 한다. 이 Task 에서는 그 줄을 화면에 출력하지 않는다.
- `gyojeok.js` 의 주일학교 연결 점검(`ssLinkCheck`) 단추는 그리지 않게 한다.
- `finance-api.js` 에서 `exportSermonPdf` · `setBroadcast` · `setWorshipRole` 분기를 뺀다. `setWorshipRole` 은 `'petition'` 만 남기고, Task 5 의 꾸러미 판 함수로 보낸다.
- HTML 의 `<script src="js/config.js…">` 부터 `main.js` 줄까지(사이의 `bulletins*.js` · `layout.js` · `counsel.js` 포함)를 `<script src="js/church.config.js"></script><script src="js/kit-layout.js"></script>` 로 바꾼다. `?v=` 꼬리표는 `?v=<version>` 으로 통일한다.
- `terms.html` · `privacy.html` 의 운평 주소 · 전화 · `k-logos` 는 `data-church-*` 칸으로 바꾼다(머리글이 `CHURCH` 에서 채운다).

- [ ] **Step 1: 실패하는 시험 쓰기** — `kit_build.test.mjs`. `build({ repo, out: tmp, version: '2026.12.1', steps: ['site'] })`.

```js
const r = await build({ repo, out, version: '2026.12.1', steps: ['site', 'check'] });
ok(r.hits.length === 0, '금지어 0건');
ok(fs.readFileSync(out + '/VERSION', 'utf8').trim() === '2026.12.1', 'VERSION');
for (const f of ['gyojeok.html','finance.html','admin.html','petition.html','js/finance.js','js/finance-weekly.js'])
  ok(fs.existsSync(`${out}/site/${f}`), f + ' 있음');
ok(/var DEFAULT_CLAIMS = \[\];/.test(read('site/js/finance-weekly.js')), '정기 청구 목록은 비어 있음');
ok(!/js\/main\.js|js\/layout\.js|counsel\.js|bulletins/.test(read('site/finance.html')), '운평 공통 스크립트 빠짐');
for (const js of allJs(out + '/site')) ok(spawnSync(process.execPath, ['--check', js]).status === 0, 'node --check ' + js);
await assertRejects(() => build({ repo, out: repo + '/tmp/x', version: '1' }), /운평 저장소 안/, '저장소 안 출력 거절');
// 규칙이 안 맞으면 멈춘다: 운평 파일 대신 일부러 바꾼 사본을 repo 로 넘겨 확인
```

- [ ] **Step 2: 실패 확인** — `node tools/sqltest/run-all.mjs kit_build` → `✖ 실패`
- [ ] **Step 3: `files.mjs` · `build.mjs` 구현** — 각 단계는 `build.mjs` 안의 `async function stepSite(ctx)`, `stepCheck(ctx)` 처럼 나눈다. `ctx = { repo, dir /* .building 폴더 */, version, log }`.
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_build` → `✔ 통과`. 금지어가 걸리면 `file:line rule` 목록을 보고 `RULES` 에 규칙을 더한다(검사를 느슨하게 하지 않는다).
- [ ] **Step 5: 커밋** — 「설치꾸러미: 생성 도구 뼈대 · 화면 복사 · 치환」

---

### Task 3: 꾸러미 머리글 · 설정 · 로그인

**Files:**
- Create: `tools/kit/overrides/site/js/kit-layout.js`, `tools/kit/overrides/site/church.config.example.js`(출력 위치는 꾸러미 맨 위), `tools/kit/overrides/site/index.html`(내 대시보드로 보내는 한 줄짜리)
- Modify: `tools/kit/files.mjs`(`auth.js` 규칙 추가), `tools/kit/build.mjs`(`stepSite` 끝에 덮어쓰기 복사)
- Test: `tools/sqltest/kit_layout.test.mjs` (jsdom)

**Interfaces:**
- Produces:
  - 설정 모양(`church.config.example.js`, 받는 쪽에서 `site/js/church.config.js` 로 복사해 채운다):
    ```js
    window.CHURCH = { name: "", shortName: "", pastor: "", homeUrl: "", address: "", phone: "",
      emailLogin: false, kakaoChannel: "", notifyEmail: "", privacyOfficer: "" };
    window.SUPABASE_URL = ""; window.SUPABASE_ANON_KEY = "";
    ```
  - `kit-layout.js` 가 하는 일:
    - `window.FORMSUBMIT_EMAIL = CHURCH.notifyEmail || ""`, `window.FINANCE_API_URL = ""`, `window.R2_UPLOAD_URL = ""` 를 정한다.
    - `[data-church-name]` · `[data-church-address]` · `[data-church-phone]` · `[data-church-officer]` 를 `textContent` 로 채운다.
    - `document.title` 에 ` · ${CHURCH.name}` 을 붙인다.
    - 머리글을 그린다. 메뉴는 내 대시보드(`dashboard.html`) · 교적(`gyojeok.html`) · 재정(`finance.html`) · 재정 청원(`petition.html`) · 관리(`admin.html`)이고, 오른쪽에 로그인 칸 `#authSlot` 이 있다. 권한에 따른 메뉴 보이기는 운평 `layout.js` 와 같은 출처를 쓴다.
      - 관리 · 교적: `GET /rest/v1/admins?uid=eq.<uid>&select=uid` 가 한 줄 이상이면 보인다.
      - 재정 청원: `POST /rest/v1/rpc/broadcast_access` 의 `canPetition || isDeptHead || isAdmin` 이면 보인다.
      - 재정: `WPF.call('me')`(`my_profile`)의 `canFinance` 가 참이면 보인다. 관리자도 보인다.
      - 로그인 안 했으면 내 대시보드만 보인다.
    - `auth.js` 가 찾는 id 를 모두 가진 로그인 창을 그린다: `authModal authForm authMsg authTitle authSubtitle nameField channelField authSubmit authToggle kakaoLogin termsField kakaoNote`.
    - `CHURCH.emailLogin !== true` 이면 이메일 칸 · 가입 전환은 숨기고 카카오 단추만 보인다.
    - `window.ModalNav` 를 정의한다. 운평 `js/layout.js` 의 정의(30줄 남짓)를 이 파일에 옮겨 적는다.
    - `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2` 를 불러온 뒤 `js/auth.js` 를 붙인다.
  - `auth.js` 규칙: `const KAKAO_CHANNEL = "…"` → `const KAKAO_CHANNEL = (window.CHURCH && CHURCH.kakaoChannel) || ""`. 카카오 로그인 `redirectTo` 는 `location.href` 의 경로를 그대로 쓰는지 확인하고, 아니면 규칙으로 고친다.

- [ ] **Step 1: 실패하는 시험 쓰기** — jsdom 으로 `church.config.example.js` 에 값을 채운 사본, `kit-layout.js` 를 `runScripts: 'outside-only'` 로 차례로 돌린다. `supabase` 와 `WPF` 는 가짜로 둔다.

```js
// 1) 기본(이메일 로그인 꺼짐)
ok(doc.querySelector('#kakaoLogin') && !doc.querySelector('#kakaoLogin').hidden, '카카오 단추 보임');
ok(doc.querySelector('#authForm').hidden === true, '이메일 칸 숨김(emailLogin=false)');
for (const id of AUTH_IDS) ok(doc.getElementById(id), id + ' 있음');
// 2) 교회 이름에 꺾쇠가 있어도 글자로만
//    CHURCH.name = '새빛<b>교회</b>' → [data-church-name] 의 innerHTML 에 <b> 요소가 없다
ok(doc.querySelector('[data-church-name] b') === null && doc.querySelector('[data-church-name]').textContent === '새빛<b>교회</b>', '이름은 글자로만');
// 3) 권한별 메뉴: admins 0줄 · broadcast_access {canPetition:false, isDeptHead:false} · me.canFinance=true
//    → 재정 보임, 관리 · 교적 · 청원 숨김 / admins 1줄 → 전부 보임 / 로그인 없음 → 내 대시보드만
// 4) Review Focus 4 — 하위 폴더: url 'https://example.test/church/finance.html' 에서 카카오 단추를 누르면
//    가짜 sb.auth.signInWithOAuth 가 받은 redirectTo 가 'https://example.test/church/' 로 시작
// 5) emailLogin=true 면 이메일 칸 보임
```

- [ ] **Step 2: 실패 확인** — `node tools/sqltest/run-all.mjs kit_layout` → `✖ 실패`
- [ ] **Step 3: 구현** — 머리글 모양은 운평 머리글의 CSS 클래스(`style.css` 의 머리글 클래스)를 그대로 쓴다. 로고 그림 자리에는 교회 이름 글자를 둔다.
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_layout kit_build` → 둘 다 `✔ 통과`
- [ ] **Step 5: 커밋** — 「설치꾸러미: 머리글 · 설정 · 카카오 기본 로그인」

---

### Task 4: 파일 올리기 — Supabase Storage 판 `upload.js`

**Files:**
- Create: `tools/kit/overrides/site/js/upload.js`
- Test: `tools/sqltest/kit_upload.test.mjs` (jsdom + 가짜 fetch)

**Interfaces:**
- Consumes: `window.SUPABASE_URL`, `window.SUPABASE_ANON_KEY`, 로그인 토큰(`localStorage['sb-<ref>-auth-token']`, 운평 `upload.js` 의 `token()` 과 같은 방식)
- Produces: `window.ChurchUpload` 를 운평과 같은 모양으로 내놓는다.
  - `isReady(): boolean` — `SUPABASE_URL` 이 있으면 true
  - `compressImage(file, maxDim?, quality?): Promise<File>` — 운평 몸통을 그대로 옮긴다
  - `upload(file, { folder, compress?, onProgress? }): Promise<{ url: string, key: string }>`
  - `remove(key): Promise<void>`
  - `receiptUrls(urls: string[]): Promise<string[]>`
  - `signReceiptRows(rows): Promise<rows>`
  - `signUrls(urls: string[]): Promise<string[]>`
  - `signHtml(html: string): Promise<string>`
- 버킷: `church-files`(비공개)
  - `key` 는 `<folder>/<YYYYMM>/<uuid>.<소문자 확장자>` 이다.
  - `url` 은 `${SUPABASE_URL}/storage/v1/object/church-files/<key>` 이다. 이 주소는 DB 에 저장되는 값이고, 그대로는 열리지 않는다.
- 서명은 `POST ${SUPABASE_URL}/storage/v1/object/sign/church-files` 에 `{ expiresIn: 3600, paths: [...] }` 를 보내 한 번에 받는다. `church-files` 주소가 아닌 것은 그대로 돌려준다.
- 운평 호출부가 쓰는 폴더는 `fin-receipts`, `finance/receipt`, `gyojeok` 이다. Task 5 의 Storage 규칙이 이 셋을 다룬다.

- [ ] **Step 1: 실패하는 시험 쓰기**

```js
const r = await ChurchUpload.upload(new File(['x'], '영수증 1.JPG', { type: 'image/jpeg' }), { folder: 'fin-receipts', compress: false });
ok(/^fin-receipts\/\d{6}\/[0-9a-f-]{36}\.jpg$/.test(r.key), 'Review Focus 5: 한글 · 공백 이름 → 영문 경로, 소문자 확장자');
ok(log[0].method === 'POST' && log[0].url.endsWith('/storage/v1/object/church-files/' + r.key) && log[0].auth === 'Bearer USER-TOKEN', '로그인 토큰으로 올린다');
const signed = await ChurchUpload.receiptUrls([r.url, 'https://other.example.test/a.png']);
ok(signed[0].includes('/storage/v1/object/sign/church-files/') && signed[1] === 'https://other.example.test/a.png', '내 버킷 주소만 서명');
ok(log.filter(x => x.url.endsWith('/object/sign/church-files')).length === 1, '서명은 한 번에 묶어서');
ok((await ChurchUpload.signHtml(`<img src="${r.url}">`)).includes('token='), 'HTML 안 주소도 서명');
```

- [ ] **Step 2: 실패 확인** → `✖ 실패`
- [ ] **Step 3: 구현** — `compressImage` 와 `loadImage` 는 운평 `js/upload.js` 23~61줄을 그대로 옮긴다. 나머지는 위 인터페이스대로 새로 쓴다.
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_upload` → `✔ 통과`
- [ ] **Step 5: 커밋** — 「설치꾸러미: Storage 판 파일 올리기」

---

### Task 5: 설치 SQL 묶기 · `kit_status()` · 기본 틀 자료 · `check-sql`

**Files:**
- Create: `tools/kit/sql.mjs`
- Create: `tools/kit/overrides/sql/` 아래
  - `000_prelude.sql`: 확장, `kit_meta` 표(판 기록)
  - `profiles_kit.sql`: 꾸러미에 필요한 칸만 가진 `profiles`, `admins`, `handle_new_user`
  - `access_kit.sql`: `list_access` · `broadcast_access` · `set_worship_role` 의 꾸러미 판(관리자 · 재정 · 청원 칸만)
  - `storage_kit.sql`: `church-files` 버킷과 규칙
  - `base_data.sql`: 생성물
  - `kit_status.sql`
- Create: `tools/kit/kit-tools/check-sql.mjs`, `tools/kit/kit-tools/package.json`, `tools/kit/templates/sql/demo_seed.sql`
- Modify: `tools/kit/build.mjs`(`stepSql` · `stepTools`)
- Test: `tools/sqltest/kit_install_sql.test.mjs`

**Interfaces:**
- Produces:
  - `SQL_PARTS: { file: string, from?: string, to?: string }[]` — 순서가 곧 실행 순서다. `from` · `to` 는 잘라 낼 시작 · 끝 표지 글이고, 못 찾으면 생성이 멈춘다.
  - `bundleSql(repo: string, version: string): string` — `001_install.sql` 의 전체 글을 만든다. 머리 주석에 「빈 프로젝트에 처음 한 번만 실행」과 판 번호를 단다.
  - `KIT_FUNCTIONS: string[]` — spec 5.2 「함수」 목록 전부, 그리고 `is_finance` · `kit_status` · `handle_new_user`.
  - `lastDatedDefiner(repo: string, fn: string): string | null` — 날짜 붙은 `supabase/YYYYMMDD_HHMM_*.sql` 가운데 그 함수를 정의한 마지막 파일을 찾는다. `bundleSql` 은 `KIT_FUNCTIONS` 마다 이 파일(또는 꾸러미 판 override)이 `SQL_PARTS` 에 들어 있는지 확인하고, 없으면 멈춘다.
  - `kit_status()`: `security definer`, `anon` · `authenticated` 실행 가능. 돌려주는 값(jsonb)은 다음뿐이고 자료 행은 없다.
    `{ version: text, tables: text[], functions: text[], policies: int, rls_off: text[] }`
  - `check-sql.mjs` CLI:
    - `node tools/check-sql.mjs [--write-expected <파일>]` — 끝 코드 0/1. `--write-expected` 면 `kit_status()` 결과를 JSON 으로 저장한다(Task 8 `check-db` 가 견줄 기준). 꾸러미 안에서는 `../sql/001_install.sql` · `../sql/demo_seed.sql` 을 읽는다.
    - 맨 앞에 Supabase 흉내 세트를 둔다(아래 Step 1).
  - `kit-tools/package.json`: `{ "private": true, "type": "module", "dependencies": { "@electric-sql/pglite": "^0.2.0", "jsdom": "^25.0.0" } }`
  - `stepSql` 은 `sql/updates/` 폴더를 늘 만든다. 운평 쪽 `tools/kit/updates/*.sql`(첫 판에는 없음)을 그리로 복사하고, 파일 이름이 `YYYYMMDD_HHMM_설명.sql` 이 아니거나 `drop ` · `delete ` · `truncate ` 가 주석 밖에 있으면 멈춘다. 빈 폴더가 git 에 남도록 `sql/updates/README.md` 한 줄을 넣는다.
- 기본 틀 자료(`base_data.sql`)는 생성할 때 운평 `20261110_1700_budget_sync_ohjic.sql` 에서 계정과목 관 · 항 · 목 **이름과 순서만** 파싱해 만든다. 금액 칸은 모두 0이다. 예배 목록은 Global Constraints 의 다섯 이름이다. 운평 SQL 의 금액 · 비고 글은 출력하지도 옮기지도 않는다.
- `demo_seed.sql`: 「새빛교회」 가짜 교인 6명이다.
  - 부부 한 쌍(`김하늘|19700101` · `이바다|19720202`, 서로 `spouse_key`), 자녀 1명, 혼자인 교인 3명
  - 가짜 헌금 20건, 가짜 지출 5건, 청원 부서 1개(`교육부`), 가짜 `auth.users` 5명(`@example.test`)

- [ ] **Step 1: 실패하는 시험 쓰기**
  - `kit_install_sql.test.mjs` 는 임시 폴더에 `build({ steps: ['sql','tools'] })` 를 한다.
  - 그 폴더의 `tools/node_modules` 를 저장소 `node_modules` 에 연결한다(`fs.symlinkSync(…, 'junction')`).
  - 그다음 `node <out>/tools/check-sql.mjs` 를 돌려 끝 코드 0 과 `FAIL` 없음을 본다.
  - 실제 검사 내용은 `check-sql.mjs` 안에 있다(받는 쪽에서도 같은 검사를 돌리기 위해서).

  흉내 세트(기존 `member_match_approval.test.mjs` 머리와 같은 방식):
  - `create role anon; create role authenticated;`
  - `auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now())`
  - `auth.uid()` = `nullif(current_setting('t.uid', true), '')::uuid`
  - `storage.buckets(id text primary key, name text, public boolean)`, `storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid)` 와 `storage.foldername(text) returns text[]`

  `check-sql.mjs` 의 검사:
```js
await run(install); await run(install);                       ok(true, '설치 SQL 두 번 실행(멱등)');
const st = (await q(`select kit_status() s`)).rows[0].s;
ok(st.version === VERSION && st.rls_off.length === 0, 'Review Focus 3: 판 번호 · 모든 public 표 RLS 켜짐');
ok(Object.keys(st).sort().join() === 'functions,policies,rls_off,tables,version', 'kit_status 는 이름 · 개수만');
ok(KIT_FUNCTIONS.every(f => st.functions.includes(f)), '함수 전부 있음');
ok(+(await q(`select count(*) from accounts where coalesce(amount,0) <> 0`)).rows[0].count === 0, '계정과목 금액은 모두 0');
ok(+(await q(`select count(*) from accounts`)).rows[0].count > 0 && +(await q(`select count(*) from services`)).rows[0].count === 5, '기본 틀 자료');
ok(+(await q(`select count(*) from gyojeok`)).rows[0].count === 0, '설치만 하면 교인 자료 0');
await run(seed);
// 역할별(set role + t.uid) — spec 9.1
ok((await asAnon(`select count(*) n from gyojeok`)).n === 0 && (await asAnon(`select count(*) n from offerings`)).n === 0, '로그인 안 하면 교적 · 헌금 0줄(또는 권한 거절)');
ok((await asUser(MEMBER_A, `select count(*) n from offerings`)).n === 0, '승인 전 교인 A 는 헌금 0줄');
await asUser(MEMBER_A, `select match_member('김하늘','19700101')`);
await asUser(ADMIN, `select decide_match_request((select id from member_match_requests where status='대기' limit 1), '승인')`);
ok((await asUser(MEMBER_A, `select count(*) n from offerings`)).n === OWN_PLUS_SPOUSE, '승인 뒤 내 헌금 + 배우자 헌금만 보임');
ok((await asUser(MEMBER_B, `select count(*) n from gyojeok`)).n === 0, '남의 교적은 못 봄');
await rejects(asUser(MEMBER_A, `insert into offerings(...) values (...)`), '재정 권한 없으면 헌금 입력 거절');
ok((await asUser(FINANCE, `insert into offerings(...) values (...) returning 1`)).length === 1, '재정 권한자는 입력');
ok((await asUser(MEMBER_A, `select set_access('${MEMBER_B}', true, true) r`)).r.ok === false, '관리자 아니면 권한 주기 거절');
ok((await asUser(ADMIN, `select set_access('${FINANCE2}', false, true) r`)).r.ok === true, '관리자는 권한 주기');
// Storage: 교인 A 는 fin-receipts 를 서명 못 함(select 규칙), 재정 권한자는 됨
```
  - `decide_match_request` · `set_access` · `match_member` 의 정확한 인자 모양은 운평 정의(spec 5.2 의 파일)를 그대로 따른다. 위 코드는 뜻을 보이는 것이다.
  - `OWN_PLUS_SPOUSE` 는 `demo_seed.sql` 에서 부부 두 사람 헌금 줄 수의 합이다.

- [ ] **Step 2: 실패 확인** — `node tools/sqltest/run-all.mjs kit_install_sql` → `✖ 실패`
- [ ] **Step 3: `sql.mjs` 와 override SQL 구현**
  - `SQL_PARTS` 는 spec 5.2 의 파일을 「표 → 함수 → 규칙 · 트리거 → 꾸러미 판 함수 → Storage → 기본 틀 자료 → `kit_status` → 판 기록」 순서로 담는다.
  - 운평 파일 가운데 범위 밖 기능을 함께 만드는 것은 `from` · `to` 로 필요한 부분만 자른다. 예: `finance_migration.sql` 은 `match_member` 앞부분까지.
  - 운평 `-- ★ 운영 참고` 아래(운영 메모)는 자른다.
  - `profiles` 칸 고르기: 꾸러미에 복사되는 JS 와 `KIT_FUNCTIONS` 몸통이 읽고 쓰는 칸만 넣는다. `grep -ohE "profiles[^;]*" ` 로 모은 칸 목록을 `profiles_kit.sql` 머리 주석에 적는다.
  - `gyojeok` 의 주일학교 칸(`ss_role` 등)은 표에 남긴다(spec 12절 권장).
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_install_sql` → `✔ 통과`
- [ ] **Step 5: 운영 구조와 견주기(이름만)** — `node tools/schema-check.mjs` 를 돌린다. `SQL_PARTS` 에 든 운평 파일이 모두 「실행됨」인지 본다. 「일부만 · 안 된 듯」이 있으면 그 파일을 설치 SQL 에 넣은 채로 멈추고 동석님께 알린다(운영에 없는 정의를 남의 교회에 심지 않기 위해서).
- [ ] **Step 6: 커밋** — 「설치꾸러미: 설치 SQL · kit_status · 기본 틀 자료 · PGlite 검사」

---

### Task 6: `check-site` 하네스 — 교적 · 재정 · 청원 · 관리 화면

**Files:**
- Create: `tools/kit/kit-tools/check-site/fake-api.js`(브라우저 · jsdom 공용), `tools/kit/kit-tools/check-site/run.mjs`, `tools/kit/kit-tools/check-site/serve.mjs`
- Modify: 필요하면 `tools/kit/files.mjs`(누락 전역을 채우는 규칙), `tools/kit/overrides/site/js/kit-layout.js`
- Test: `tools/sqltest/kit_site.test.mjs`

**Interfaces:**
- Produces:
  - `fake-api.js`: `window.KitFake.install(as: 'admin' | 'finance' | 'member' | 'pending' | 'petitioner' | 'guest')` — `window.fetch` 를 가로채 `/rest/v1/*`, `/rest/v1/rpc/*`, `/auth/v1/*`, `/storage/v1/*` 를 새빛교회 가짜 자료로 답한다.
    - 로그인 토큰은 `localStorage` 에 가짜로 넣는다.
    - 모르는 요청은 404 로 답하고 `KitFake.unhandled` 에 `"<METHOD> <path>"` 로 쌓는다.
    - 204 는 `new Response(null, { status: 204 })` 로 답한다.
  - `run.mjs` CLI: `node tools/check-site/run.mjs [페이지 이름 일부]`
    - 시나리오마다 jsdom 에 `site/<page>` 를 띄운다(`runScripts: 'dangerously'`, `resources: 'usable'`, 같은 폴더 파일만 불러오고 외부 CDN 은 막는다).
    - `fake-api.js` 를 먼저 심고 `KitFake.install(as)` 를 한다. supabase-js 대신 `auth.js` 가 쓸 만큼만 만든 가짜 `window.supabase.createClient` 를 둔다.
    - 3초 안에 기대 선택자가 나타나는지, 콘솔 오류(`ReferenceError` 등)가 0인지, `KitFake.unhandled` 가 0인지 본다.
    - 줄마다 `✔/✖ <page>?as=<as> <설명>` 을 찍고, 실패가 있으면 끝 코드 1.
  - `serve.mjs` CLI: `node tools/check-site/serve.mjs [포트=8123]` — `site/` 를 띄운다. `?as=` 가 붙으면 HTML 에 `fake-api.js` 를 심는다. 사람이 진짜 브라우저로 볼 때 쓴다.

시나리오(기대 선택자 · 글자는 운평 화면에서 실제로 쓰는 id 를 찾아 넣는다):

| 페이지 | as | 기대 |
|---|---|---|
| `gyojeok.html` | admin | 가짜 교인 6명 목록, 「교인 추가」 단추 |
| `gyojeok.html` | member | 권한 없음 안내 카드 |
| `finance.html` | finance | 헌금 · 지출 · 지출결의서 탭, 가짜 전표 20건 합계 |
| `finance.html` | member | 권한 없음 안내 카드 |
| `petition.html` | petitioner | 청원 입력 양식, 부서 `교육부` |
| `admin.html` | pending | 교적 인증 신청 칸(이름 · 생년월일) |
| `admin.html` | admin | 권한 주기 목록 · 인증 승인 목록 · 연말정산 신청 목록 |
| `admin.html` | guest | 로그인 단추 |

- [ ] **Step 1: 실패하는 시험 쓰기** — `kit_site.test.mjs`
  - `build({ steps: ['site','tools'] })` 를 하고 `tools/node_modules` 를 연결한다.
  - `node <out>/tools/check-site/run.mjs` 가 끝 코드 0 이고, 출력에 위 표의 8개 시나리오 줄이 모두 `✔` 인지 본다.
- [ ] **Step 2: 실패 확인** → `✖ 실패`
- [ ] **Step 3: 하네스 구현 후 화면을 통과시킨다**
  - `ReferenceError` 가 나면 그 전역이 운평 `main.js` · `layout.js` · `bulletins*.js` 에서 오는지 찾는다. 화면 동작에 필요한 것만 `kit-layout.js` 에 옮긴다. 주보처럼 범위 밖 기능을 부르는 줄은 `RULES` 로 끈다.
  - 숨길 것: `admin.html` 의 주일학교 · 자녀 교적 부분, `finance.js` 가 주보를 읽는 부분.
  - `KitFake.unhandled` 에 나온 요청은 가짜 답을 더한다. 요청 자체가 범위 밖 기능이면 `RULES` 로 끈다.
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_` → kit 시험 전부 `✔`
- [ ] **Step 5: 눈으로 한 번 보기** — `serve.mjs` 를 띄운다. ego-browser 로 `finance.html?as=finance`, `admin.html?as=admin` 을 열어 스크린샷을 찍고 깨진 모양이 없는지 본다.
- [ ] **Step 6: 커밋** — 「설치꾸러미: 화면 검사 하네스 · 교적 · 재정 · 청원 · 관리」

---

### Task 7: 개인 대시보드 꾸러미 판

**Files:**
- Create: `tools/kit/extract.mjs`, `tools/kit/overrides/site/dashboard.html`, `tools/kit/overrides/site/js/kit-dashboard.head.js`(머리: 부팅 · 잠금 · 틀 그리기)
- Modify: `tools/kit/build.mjs`(`stepSite` 에서 `kit-dashboard.js` 조립), `tools/kit/kit-tools/check-site/run.mjs`(시나리오 추가)
- Test: `tools/sqltest/kit_extract.test.mjs`, 그리고 `kit_site.test.mjs` 에 시나리오 2개

**Interfaces:**
- Produces:
  - `extractFunctions(src: string, names: string[]): string`
    - `function NAME(`, `async function NAME(`, `var NAME =` 로 시작하는 문장을 짝 맞춤으로 끝까지 뽑아, `names` 순서대로 잇는다.
    - 문자열(`'` `"` `` ` ``) · 주석 · 정규식 안의 괄호는 세지 않는다.
    - 못 찾으면 `Error('함수를 찾지 못함: ' + name)` 을 던진다.
  - 조립: `site/js/kit-dashboard.js` = `kit-dashboard.head.js` + `extractFunctions(운평 js/dashboard.js, DASH_NAMES)` + 꼬리(`boot()` 부르기)
    - `DASH_NAMES` 는 `loadWelcomeName`, `offeringsFromSupabase`, `spouseBanner`, `loadOfferings`, `fmtDate`, `anyService`, `statCard`, `whoOf`, `renderWithFilter`, `renderOfferingView`, `FAM_CACHE`, `famMembers`, `famBirth`, `famAge`, `famHeadOf`, `loadFamily`, `renderFamilyTree`, 그리고 이들이 부르는 도우미(`esc`, `freshToken` 등, 운평 `dashboard.js` 1~150줄에 있음)다.
    - `kit-dashboard.head.js` 의 `renderDashboard(me)` 는 환영 줄(`#dashWelcome`) · 가계도(`#familyTree`) · 헌금(`#offeringList`)만 그린다.
    - 정회원이 아니면 운평처럼 잠금 카드를 보이고, 단추는 「내 정보로 이동 →」(`admin.html`)이다.
- 운평 `dashboard.js` 에서 고친 것이 생기면 다시 생성하기만 하면 따라온다. 함수 이름이 바뀌면 생성이 멈춰서 알린다.

- [ ] **Step 1: 실패하는 시험 쓰기**

```js
const src = `var A = 1;\nfunction f(x){ return '{' + x + "}"; }\n/* } */ var B = [1,{a:2}];\nfunction g(){ return /\\}/.test('}') }\n`;
ok(extractFunctions(src, ['f', 'B']).trim() === `function f(x){ return '{' + x + "}"; }\nvar B = [1,{a:2}];`, '문자열 · 주석 속 괄호 무시');
ok(extractFunctions(src, ['g']).includes("/\\}/.test('}')"), '정규식 속 괄호 무시');
await assertThrows(() => extractFunctions(src, ['nope']), /함수를 찾지 못함: nope/);
ok(extractFunctions(dashSrc, DASH_NAMES).length > 0, '운평 dashboard.js 에서 대시보드 함수가 모두 뽑힘');
```
  `kit_site` 시나리오도 더한다.
  - `dashboard.html?as=member`(정회원 · 부부): 환영 줄, 가계도에 가족 3명, 헌금 표에 본인 + 배우자 줄, 배우자 합산 안내
  - `dashboard.html?as=pending`: 잠금 카드와 `admin.html` 단추
- [ ] **Step 2: 실패 확인** → `✖ 실패`
- [ ] **Step 3: 구현** — 뽑은 묶음은 `node --check` 를 통과해야 한다. 큐티 · 주일학교 · 대표기도 · 선교회비 · 신청서 · 자녀 · 교사 탭은 넣지 않는다.
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_` → 전부 `✔`
- [ ] **Step 5: 커밋** — 「설치꾸러미: 개인 대시보드(내 정보 · 가계도 · 헌금)」

---

### Task 8: `check-db` 와 주간 백업 도구

**Files:**
- Create: `tools/kit/kit-tools/check-db.mjs`
- Create: `tools/kit/kit-tools/backup/`
  - `db-export.mjs`
  - `backup.env.example`
  - `register-windows.ps1`
  - `register-mac.sh`
- Modify: `tools/kit/build.mjs`(`stepSql` 이 `check-sql --write-expected sql/expected-status.json` 실행)
- Test: `tools/sqltest/kit_tools.test.mjs`

**Interfaces:**
- `check-db.mjs` CLI: `node tools/check-db.mjs`
  - `site/js/church.config.js` 를 `vm` 으로 돌려 `SUPABASE_URL` · `SUPABASE_ANON_KEY` 만 꺼낸다.
  - `POST /rest/v1/rpc/kit_status` 를 공개 키로 부르고 `sql/expected-status.json` 과 견준다.
  - 찍는 것은 판 번호, 빠진 표 · 함수 이름, 남는 이름, 「RLS 꺼진 표」뿐이다. 맞으면 `✔ 설치 확인 완료 (판 X)`, 끝 코드 0이다.
  - 설정 파일이 없거나 비어 있으면 `church.config.js 를 먼저 채워 주세요` 를 찍고 끝 코드 2로 끝난다.
- `db-export.mjs`: 운평 `scripts/db-export.mjs` 를 옮긴 것이다. 바뀌는 점:
  - 값은 `tools/backup/backup.env`(`SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` · `BACKUP_DIR` · `BACKUP_KEEP`)에서 읽는다. 환경변수가 있으면 그쪽이 먼저다.
  - 운평 주소 기본값을 없앤다. 값이 없으면 멈춘다.
  - 보관 자리 점검(꾸러미 폴더 안 · 클라우드 동기화 폴더 거절)은 그대로 둔다.
  - 화면에는 표 이름과 줄 수만 찍는다.
- `backup.env` 는 목사님이 직접 채우는 파일이다. 꾸러미 `CLAUDE.md` 가 Claude Code 에게 「열지 말고 실행만」을 지시한다. 꾸러미 `.gitignore` 에 `tools/backup/backup.env` · `site/js/church.config.js` 를 넣는다.
- 예약 등록
  - `register-windows.ps1`: 작업 스케줄러에 매주 주일 03:00 실행을 등록한다.
  - `register-mac.sh`: `~/Library/LaunchAgents/church-admin-kit.backup.plist` 를 만든다.
  - 둘 다 이미 있으면 바꿔 쓴다.

- [ ] **Step 1: 실패하는 시험 쓰기** — 기존 `tools/sqltest/db_export.test.mjs` 처럼 가짜 REST 서버를 띄운다.

```js
// check-db: 같은 목록 → 끝 코드 0, 표 하나 빠진 목록 → 끝 코드 1 이고 출력에 그 표 이름, 행 자료 문자열은 출력에 없음
// check-db: church.config.js 없음 → 끝 코드 2
// db-export: backup.env 의 키로 표 2개를 받아 BACKUP_DIR/<시각>/ 에 json 2개 + _manifest.json, 출력에 '가짜1' 같은 자료 글자 없음
// db-export: BACKUP_DIR 이 꾸러미 폴더 안 → 거절, 'OneDrive' 가 든 경로 → 거절, URL 비어 있음 → 거절
// register-mac.sh: bash -n 문법 통과(셸이 있으면), register-windows.ps1: 금지어 0
```

- [ ] **Step 2: 실패 확인** → `✖ 실패`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_` → 전부 `✔`
- [ ] **Step 5: 커밋** — 「설치꾸러미: 설치 확인(kit_status) · 주간 백업」

---

### Task 9: 설계도 문서와 첫 관리자 SQL

**Files:**
- Create: `tools/kit/templates/CLAUDE.md`, `tools/kit/templates/설치-안내.md`, `tools/kit/templates/CHANGELOG.md`, `tools/kit/templates/sql/first_admin.sql`, `tools/kit/templates/.gitignore`
- Modify: `tools/kit/build.mjs`(`stepDocs`: 판 번호 · 날짜 채워 넣기), `tools/kit/kit-tools/check-sql.mjs`(첫 관리자 시험)
- Test: `tools/sqltest/kit_docs.test.mjs`

**Interfaces:**
- `CLAUDE.md` 차례는 spec 7절 그대로다. 설치 순서 1~11단계에 5-1 이 붙고, 사람 손 단계는 **[목사님 직접]** 표시를 단다. 차례는 다음 다섯 덩어리다.
  1. 이 꾸러미가 하는 일
  2. 절대 금지
  3. 설치 순서
  4. 업데이트 받는 법
  5. 문제가 생겼을 때
- 「절대 금지」에 들어갈 것:
  - 교인 자료 출력
  - DROP · DELETE · TRUNCATE 실행
  - `tools/backup/backup.env` 열기
  - 설치 SQL 을 즉석으로 고쳐 실행하기
  - `site/js/church.config.js` 를 업데이트 때 덮어쓰기
- 「업데이트 받는 법」:
  - 새 꾸러미 `VERSION` 과 `check-db` 가 알려 준 DB 판을 견준다.
  - `sql/updates/` 가운데 더 새 것만 차례로, 목사님이 붙여 넣어 실행한다.
  - `site/` 는 `church.config.js` 를 남기고 바꾼다.
- `first_admin.sql`: SQL Editor 에 그대로 붙여 넣는 `do $$ … $$` 블록 하나다. 목사님은 맨 위 `v_name text := '여기에 가입 때 이름';` 한 칸만 고친다.
  - 이름은 `profiles.name` 으로 찾는다(카카오 가입자는 메일이 없다).
  - 맞는 사람이 정확히 1명이면 `admins` 에 넣는다.
  - 0명이거나 2명 이상이면 `raise exception '…명이 맞습니다. 이름을 다시 확인해 주세요'` 를 낸다.
  - 이미 관리자면 아무것도 하지 않는다.
- `설치-안내.md`: 목사님이 읽는 한 쪽이다. 무엇이 설치되는지, 직접 할 일 목록(Supabase 가입 · SQL 붙여 넣기 · 카카오 앱 · 사이트 주소 설정 · 백업 키)과 걸리는 시간을 적는다.

- [ ] **Step 1: 실패하는 시험 쓰기**

```js
// kit_docs.test.mjs — build({ steps: ['site','sql','tools','docs','check'] }) 뒤
const md = read('CLAUDE.md');
for (const h of ['이 꾸러미가 하는 일','절대 금지','설치 순서','업데이트 받는 법','문제가 생겼을 때']) ok(md.includes(h), h);
ok((md.match(/\[목사님 직접/g) || []).length >= 6, '사람 손 단계 표시');
for (const p of pathsMentioned(md)) ok(fs.existsSync(path.join(out, p)), '설계도가 말한 파일 있음: ' + p);   // 백틱 안 상대 경로들
ok(/church\.config\.js[^\n]*(덮어쓰지|그대로)/.test(md), 'Review Focus 2: 업데이트 때 설정 파일 보존 지시');
ok(/backup\.env[^\n]*열지/.test(md), '백업 키 파일 열지 말 것');
ok(read('VERSION').trim() === '2026.12.1' && md.includes('2026.12.1'), '판 번호 채움');
```
  `check-sql.mjs` 에 더할 첫 관리자 시험(Review Focus 1):
  - 메일 없는 카카오 가입자 `profiles(name='박목자')` 1명 → `first_admin.sql`(이름 칸을 `박목자` 로 바꾼 글)을 실행하면 `admins` 1줄이 된다.
  - 같은 글을 다시 실행해도 1줄 그대로다.
  - 같은 이름 2명 → 예외가 나고 `admins` 는 그대로다.
  - 없는 이름 → 예외가 난다.
- [ ] **Step 2: 실패 확인** → `✖ 실패`
- [ ] **Step 3: 문서 · SQL 쓰기** — 개발 용어는 처음 나올 때 한 줄로 풀어 쓴다(예: 「SQL Editor — Supabase 화면 왼쪽의 글 입력 창」). Supabase 화면 위치 안내는 메뉴 이름으로 쓴다.
- [ ] **Step 4: 통과 확인** — `node tools/sqltest/run-all.mjs kit_` → 전부 `✔`
- [ ] **Step 5: 커밋** — 「설치꾸러미: 설계도 CLAUDE.md · 설치 안내 · 첫 관리자 SQL」

---

### Task 10: 첫 판 생성 · 꾸러미 저장소 · 운평 검사에 붙이기

**Files:**
- Modify: `tools/kit/build.mjs`(`makeZip` 과 CLI `--zip`)
- Test: `tools/sqltest/kit_build.test.mjs` 에 출력물 점검 추가
- 출력: `C:\Users\user\OneDrive\바탕 화면\agent\church-admin-kit\` (자체 git), 나눠 줄 zip `agent\church-admin-kit-<판>.zip`

**Interfaces:**
- Produces: `makeZip(dir: string, zipPath: string): Promise<string>`
  - zip 안 맨 위 폴더 이름은 `church-admin-kit/` 이다.
  - `.git` · `node_modules` · `site/js/church.config.js` · `tools/backup/backup.env` 는 넣지 않는다.
  - 운평 `js/jszip.min.js` 를 `createRequire` 로 불러 쓴다(새 의존성 없음).
  - CLI `--zip` 이면 생성 뒤 `<out>-<version>.zip` 을 만든다.

- [ ] **Step 1: 출력물 점검 시험 추가**

```js
const r = await build({ repo, out, version: '2026.12.1' });              // 전 단계
ok(r.hits.length === 0, '금지어 0건(전체)');
ok(!fs.existsSync(out + '/site/js/church.config.js'), 'Review Focus 2: 실제 설정 파일은 꾸러미에 없음');
ok(fs.existsSync(out + '/church.config.example.js') && fs.existsSync(out + '/sql/001_install.sql') && fs.existsSync(out + '/sql/expected-status.json'), '핵심 파일');
ok(fs.readdirSync(out + '/sql/updates').every(f => f === 'README.md' || /^\d{8}_\d{4}_.+\.sql$/.test(f)), '업데이트 파일 이름 규칙');
const zip = await makeZip(out, tmpZip);                                  // build.mjs 가 내보내는 함수
const names = Object.keys((await JSZip.loadAsync(fs.readFileSync(zip))).files);
ok(names.includes('church-admin-kit/CLAUDE.md') && !names.some(n => /\/\.git\/|node_modules|church\.config\.js$|backup\.env$/.test(n)), 'zip: 설계도 있음, git · node_modules · 실제 설정 · 키 파일 없음');
ok(!allFiles(out).some(f => /\.bak$|-동석이네집|-당회실PC/.test(f)), '사본 · 백업 파일 없음');
```
- [ ] **Step 2: 시험 전부** — `node tools/sqltest/run-all.mjs` → 실패 0(기존 시험 포함)
- [ ] **Step 3: 첫 판 생성** — `node tools/kit/build.mjs --out "../church-admin-kit" --version 2026.12.1 --zip` → `✔`, `agent\church-admin-kit-2026.12.1.zip` 생김
  - 출력 폴더에서 `git init` 뒤 첫 커밋(「2026.12.1 첫 판」)을 한다.
  - `tools/` 에서 `npm install` 뒤 `node tools/check-sql.mjs` 와 `node tools/check-site/run.mjs` 를 돌려 둘 다 `✔` 인지 본다(받는 쪽과 같은 경로로 한 번 더).
- [ ] **Step 4: 운평 커밋 · 올리기** — `git fetch origin && git merge origin/main`(충돌 풀기) → `node tools/sqltest/run-all.mjs` 통과 → `git push`
  - 운평 사이트 파일은 바뀌지 않았으므로 k-logos.com 캐시 버전 확인은 「해당 없음」으로 보고한다.
  - GitHub Actions `check` 가 kit 시험까지 통과하는지 본다(`gh run list --limit 1`).
- [ ] **Step 5: 메모리 갱신** — `church-admin-kit.md` 에 생성 명령, 출력 위치, 다음 단계(시험 설치)를 적는다.

---

### Task 11: [사람 손] 시험 설치와 설계도 고치기

이 Task 는 코드가 아니라 확인이다. spec 9절 2 · 3을 따른다.

- [ ] **Step 1: [동석님 직접]** 빈 시험용 Supabase 프로젝트를 만든다. 이름 예: `kit-test`, 무료 요금제.
- [ ] **Step 2:** 새 Claude Code 세션을 `church-admin-kit` 폴더에서 연다. 이 대화의 맥락은 넘기지 않는다. 그 세션에 「설치해 줘」만 말하고, 설계도만 보고 1~11단계를 끝까지 가게 한다.
  - 교회 이름은 「새빛교회(시험)」이다.
  - 시험 사이트는 `serve.mjs` 로컬 주소 또는 Cloudflare Pages 를 쓴다.
- [ ] **Step 3:** 가짜 교인 계정으로 처음부터 끝까지 확인한다. 하나라도 막히면 그 자리를 적는다.
  1. 가입
  2. 교적 인증 신청
  3. 관리자 승인
  4. 헌금 입력
  5. 대시보드에 보임
  6. 기부금영수증 발급
  7. 지출결의서 인쇄
- [ ] **Step 4:** 막힌 곳마다 `tools/kit/templates/CLAUDE.md`(또는 해당 코드)를 고치고 새 판(`2026.12.D`)을 만든다. 같은 세션 방식으로 막힌 단계부터 다시 확인한다.
- [ ] **Step 5:** 다 통과하면 동석님께 보고하고, C안(스킬로 감싸기)은 별도 계획으로 시작한다.

---

## 이 계획에 들어가지 않는 것
- C안(Claude Code 스킬로 감싸기): Task 11 통과 뒤 별도 계획으로 한다.
- spec 2절 「하지 않을 것」 전부(주일학교 · 큐티 · 주보 · 대표기도 · 정원 · 선교회비 · 신청서 · 출석 · 방송/반주 권한 · 설교 PDF · 푸시 · 엑셀 가져오기 · 여러 교회 호스팅 · 라이선스).
