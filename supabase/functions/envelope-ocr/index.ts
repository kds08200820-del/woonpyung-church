// ============================================================
//  운평장로교회 — 헌금봉투 읽기 Edge Function (2026-12-06)
//  재정관리 ▸ 전표입력 ▸ 봉투 스캔 입력 에서 봉투 한 장 그림(JPEG)을 보내면
//  손글씨 이름 · 배우자 · 드린 방법 · 항목별 금액 · 합계를 JSON 으로 돌려준다.
//  · 재정 권한자만(my_profile().canFinance).
//  · AI 키: 재정관리 ▸ 설정 ▸ AI 키 에서 넣은 것(fin_ai_keys, service role 로만 읽음).
//    없으면 서버 비밀키 ANTHROPIC_API_KEY / GEMINI_API_KEY (상담 AI 와 같은 키).
//  · 그림은 저장하지 않는다. 읽은 결과만 돌려준다.
//  · 월정 헌금봉투 v2(2026-12-07): 1년용 · 달마다 1주~5주 칸(매주 드려도 되게). kind=weekly, item, weeks[{month, week, amount, confirmed}].
//    예전 월정 봉투(달마다 한 줄)는 kind=yearly 로 그대로 읽는다.
//  · 월정 헌금봉투(2026-12-06): 1년용 · 항목마다 한 장(십일조 · 건축헌금 · 선교헌금). kind=yearly, item, months[{month, amount, paid_*, confirmed}].
//    이름 · 배우자는 「이름 · QR 스티커」(인쇄 글자)로 붙는다 — QR 은 화면(finance-sticker.js)이 따로 읽는다.
//  · 글씨 학습(2026-12-06): 이름을 달리 읽을 수 있는 후보(name_alts)도 돌려준다. 학습 · 맞추기는 화면(finance-envelope.js)과
//    fin_env_learn 표에서 한다 — 교적 이름은 AI 에 보내지 않는다.
//  · 재정부 확인 칸(2026-12-07): 감사 · 절기 · 세례교인 봉투는 checked(true/false, 칸이 없으면 null),
//    특별헌금 봉투는 kind=special, rows[{row, month, day, amount, confirmed}] 로 줄마다. 표시는 O 또는 V.
//  · 주일학교 헌금봉투(2026-12-07 담임목사: "개별 헌금 내역이 들어가게"): kind=sschool, dept, rows[{row, name, amount}] — 학생마다 한 줄.
//  배포: supabase functions deploy envelope-ocr --no-verify-jwt   (사람 확인은 아래에서 직접 한다)
// ============================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ENV_ANTHROPIC = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const ENV_GEMINI = Deno.env.get("GEMINI_API_KEY") ?? "";

const ALLOW_ORIGINS = ["https://k-logos.com", "https://www.k-logos.com", "http://localhost:8099", "http://127.0.0.1:8099"];
function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": ALLOW_ORIGINS.includes(origin) ? origin : ALLOW_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function json(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
}

// 봉투에 인쇄된 항목(헌금봉투_시안_봉투 · 소봉투 — 위에서부터). 2026-12-06 담임목사: 일반 · 특별 · 목적 · 절기 네 묶음
const ITEMS = ["십일조", "감사헌금", "생일감사헌금", "일천번예물", "특별헌금", "선교헌금", "건축헌금", "차량헌금",
  "부활절 감사헌금", "맥추절 감사헌금", "추수감사주일 감사 헌금", "성탄절 감사헌금", "신년감사헌금", "송구영신 감사 헌금", "명절 가정예배 헌금", "기타"];

const YEARLY_ITEMS = ["십일조", "건축헌금", "선교헌금"];

const PROMPT = `이것은 한국 교회 헌금봉투를 스캔한 그림입니다. 손으로 적은 내용을 읽어 JSON 하나만 돌려주세요(설명 글 없이).
봉투는 여섯 가지입니다.
 (가) 「감사헌금」 · 「절기헌금」 · 예전 「헌금봉투」 — 아래 짜임 그대로. kind 는 "common". 맨 위 글자가 어느 것인지 알려 줍니다.
 (나) 1년 동안 쓰는 「월정 헌금」 봉투 — 맨 위 검은 띠 「월정 헌금」, 큰 제목이 항목 하나(${YEARLY_ITEMS.join(" / ")}), 「□□년」,
     그 아래 「이름 · QR 스티커 붙이는 곳」 — 스티커에 인쇄된 「이름」과 그 아래 「(배우자)」를 name · spouse 로 읽습니다(스티커가 없으면 그 자리에 손으로 적은 이름(배우자)). QR 은 읽지 않아도 됩니다.
     표는 1월~12월 열두 줄 [월][금액(손글씨 숫자)][드린 날 □월 □일][확인(재정부 도장)] (예전 봉투).
     이 봉투면 kind 는 "yearly", item 에 제목 항목, year 에 적힌 해(두 자리면 그대로), months 에 금액이 적힌 달만
     [{"month":1,"amount":300000,"paid_month":1,"paid_day":5,"confirmed":true}] (confirmed = 확인 칸에 도장 · 서명이 있음). items 는 [] 로 둡니다.
 (다) 표가 주마다 나뉜 1년 봉투 — 맨 위 검은 띠 「월정 헌금」(또는 「매주 헌금」), 제목 · 「□□년」 · 이름 · QR 스티커 자리는 (나)와 같습니다.
     (나)와 띠가 같아도 표의 머리 줄이 [월][1주][2주][3주][4주][5주]이면 이 봉투입니다. 표는 [월(1월~12월)] 줄마다 [1주][2주][3주][4주][5주] 다섯 칸(그 달 몇째 주일). 칸 안에 손글씨 금액, 칸 오른쪽 위 작은 네모는 재정부 확인(✓ · 도장).
     이 봉투면 kind 는 "weekly", item 에 제목 항목, year 에 적힌 해, weeks 에 금액이 적힌 칸만 [{"month":1,"week":2,"amount":100000,"confirmed":false}]
     (confirmed = 그 칸의 작은 네모에 표시가 있음). items 와 months 는 [] 로 둡니다.
 (라) 맨 위 「세례교인 의무금」 — 이름 세 칸, 직분, 「드린 방법」, 「헌금액 : ____ 원」, 그 아래 「재정부 확인」 네모.
     kind 는 "baptism", items 는 [{"label":"세례교인 의무금","amount":10000,"other":""}], checked 는 아래 규칙.
 (마) 맨 위 「특별헌금」 — 제목(없을 수 있음), 이름 · 배우자, 「작정 금액」, 표 [드린 날 □월 □일][금액][재정부 확인 □] 여덟 줄과 「합 계」.
     kind 는 "special", item 에 인쇄된 제목(없으면 ""), rows 에 금액이 적힌 줄만 [{"row":1,"month":5,"day":3,"amount":100000,"confirmed":true}]
     (row = 위에서 몇째 줄인지 1~8, confirmed = 그 줄의 재정부 확인 칸에 표시가 있음). 합 계 · 작정 금액은 rows 에 넣지 않습니다. items 는 [] 로 둡니다.
 (바) 맨 위 「주일학교 헌금」 — 「부서」, 표 [번호][이름][금액] 열여덟 줄(이름은 인쇄되어 있거나 손으로 적음), 「합 계」, 「재정부 확인」 네모.
     kind 는 "sschool", dept 에 부서 글자, rows 에 금액이 손으로 적힌 줄만 [{"row":1,"name":"","amount":1000}] (row = 번호 칸의 숫자, name = 그 줄의 이름 그대로).
     금액 칸에 아무것도 안 적힌 줄(이름만 인쇄된 줄)은 넣지 않습니다. total 에는 「합 계」 칸에 적힌 금액(비었으면 null), checked 는 아래 규칙. items 는 [] 로 둡니다.
     이 봉투도 금액 칸은 한 칸에 숫자 하나이고, 끝 세 칸의 「000」은 미리 인쇄된 것입니다(손글씨가 없으면 금액 없음).
(가)의 짜임: 「이름」 칸(한 칸에 한 글자), 「배우자」 칸(부부가 함께 드릴 때), 「드린 방법 □현금 □온라인(계좌이체)」, 예전 봉투에는 「드린 날 □□월 □□일」도 있음.
그리고 표 — 줄마다 [✓칸][헌금 항목][금액: 한 칸에 숫자 하나 □,□□□,□□□원](예전 봉투는 앞에 구분 세로 글자). 표 아래에 「재정부 확인」 네모가 있을 수 있고, 「감사의 내용」 글은 읽지 않습니다.
인쇄될 수 있는 항목: ${ITEMS.join(", ")}. 새 절기 봉투는 「부활절」「맥추절」「추수감사주일」「성탄절」「신년」「송구영신」「명절 가정예배」처럼 절기 이름만 인쇄되어 있으니 인쇄된 그대로 label 에 적습니다.
규칙:
- 금액이 적힌 줄만 items 에 넣습니다(✓만 있고 금액이 없으면 amount 는 null). 금액은 쉼표 없는 정수(원).
- 금액 칸 끝의 「000」은 미리 인쇄된 것입니다. 손글씨가 없는 줄은 금액이 없는 줄이고, 손글씨가 있으면 인쇄된 000 까지 붙여 읽습니다.
- checked: 「재정부 확인」 네모 안에 O · V · ✓ · 동그라미 · 도장 등 손으로 한 표시가 있으면 true, 네모가 비어 있으면 false, 봉투에 「재정부 확인」 네모가 아예 없으면 null. 항목 줄의 ✓ 나 「드린 방법」의 ✓ 는 재정부 확인이 아닙니다. 옆에 인쇄된 「O 또는 V」 안내 글자도 표시가 아닙니다. 확신이 없으면 false 로 하고 unclear 에 적습니다.
- 「기타 (   )」 줄이면 label 은 "기타", other 에 괄호 안 글자.
- 이름 · 배우자는 칸의 글자를 그대로 이어 붙입니다. 비어 있으면 "".
- 사람마다 글씨체가 달라 헷갈리는 글자가 있으면, 이름 · 배우자를 달리 읽을 수 있는 경우를 name_alts · spouse_alts 에 최대 3개 적습니다(가장 그럴듯한 것은 name 에).
- method: 현금에 ✓ → "cash", 온라인에 ✓ → "online", 없으면 null.
- 확실하지 않은 글자 · 숫자가 있으면 unclear 배열에 무엇이 불확실한지 짧게 적습니다(예: "십일조 금액 둘째 자리").
- 봉투가 아니거나 비어 있으면 {"blank": true}.
형식(주일학교): {"kind":"sschool","dept":"유초등부","checked":true,"method":null,"items":[],"rows":[{"row":1,"name":"","amount":1000}],"total":1000,"unclear":[]}
형식(특별): {"kind":"special","item":"","name":"","name_alts":[],"spouse":"","spouse_alts":[],"method":null,"items":[],"rows":[{"row":1,"month":5,"day":3,"amount":100000,"confirmed":true}],"unclear":[]}
형식(감사 · 절기 — 세례교인은 같은 꼴에 kind 만 "baptism"): {"kind":"common","checked":true,"month":null,"day":null,"name":"","name_alts":[],"spouse":"","spouse_alts":[],"method":"cash","items":[{"label":"십일조","amount":100000,"other":""}],"total":100000,"unclear":[]}
형식(매주): {"kind":"weekly","item":"십일조","year":27,"name":"","name_alts":[],"spouse":"","spouse_alts":[],"method":null,"items":[],"months":[],"weeks":[{"month":1,"week":1,"amount":100000,"confirmed":true}],"unclear":[]}
형식(월정): {"kind":"yearly","item":"십일조","year":27,"name":"","name_alts":[],"spouse":"","spouse_alts":[],"method":null,"items":[],"months":[{"month":1,"amount":300000,"paid_month":1,"paid_day":5,"confirmed":true}],"unclear":[]}`;

async function getUser(token: string) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY } });
  return r.ok ? await r.json() : null;
}
async function canFinance(token: string) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/my_profile`, {
    method: "POST", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}",
  });
  if (!r.ok) return false;
  const p = await r.json();
  return !!(p && (p.canFinance || p.isAdmin));
}
async function aiKey(): Promise<{ provider: string; key: string; model: string } | null> {
  if (SERVICE_KEY) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/fin_ai_keys?id=eq.1&select=provider,api_key,model`, {
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
      });
      if (r.ok) { const rows = await r.json(); const k = rows && rows[0]; if (k && k.api_key) return { provider: k.provider, key: k.api_key, model: k.model || "" }; }
    } catch (_) { /* 아래 비밀키로 */ }
  }
  if (ENV_ANTHROPIC) return { provider: "anthropic", key: ENV_ANTHROPIC, model: "" };
  if (ENV_GEMINI) return { provider: "gemini", key: ENV_GEMINI, model: "" };
  return null;
}
function pickJson(text: string) {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s < 0 || e <= s) throw new Error("AI 답을 읽지 못했습니다.");
  return JSON.parse(text.slice(s, e + 1));
}

async function readAnthropic(key: string, model: string, b64: string) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: model || "claude-haiku-5-5", max_tokens: 3000,
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } },
        { type: "text", text: PROMPT },
      ] }],
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error((d && d.error && d.error.message) || `AI 오류 ${r.status}`);
  return pickJson((d.content || []).map((c: { text?: string }) => c.text || "").join(""));
}
async function readGemini(key: string, model: string, b64: string) {
  const m = model || "gemini-2.5-flash";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: b64 } }, { text: PROMPT }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error((d && d.error && d.error.message) || `AI 오류 ${r.status}`);
  const t = ((d.candidates || [])[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
  return pickJson(t);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ ok: false, error: "POST 만 받습니다." }, 405, origin);
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token || !(await getUser(token))) return json({ ok: false, error: "로그인이 필요합니다." }, 401, origin);
    if (!(await canFinance(token))) return json({ ok: false, error: "재정 권한이 필요합니다." }, 403, origin);
    const body = await req.json().catch(() => ({}));
    const b64 = String(body.image || "").replace(/^data:image\/\w+;base64,/, "");
    if (!b64 || b64.length > 6_000_000) return json({ ok: false, error: "봉투 그림이 없거나 너무 큽니다." }, 400, origin);
    const k = await aiKey();
    if (!k) return json({ ok: false, error: "AI 키가 없습니다. 재정관리 ▸ 설정 ▸ AI 키 에서 넣어 주세요.", needKey: true }, 400, origin);
    const result = k.provider === "gemini" ? await readGemini(k.key, k.model, b64) : await readAnthropic(k.key, k.model, b64);
    return json({ ok: true, provider: k.provider, result }, 200, origin);
  } catch (e) {
    return json({ ok: false, error: String((e as Error)?.message || e) }, 500, origin);
  }
});
