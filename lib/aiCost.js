// AI 비용 — 관리 화면 "실제 가격리스트" 탭과 무료 횟수(lib/aiLimit.js)가 함께 본다.
// 화면(브라우저)에서도 불러 쓰므로 서버 것(DB)은 넣지 않는다. 실제로 쓴 토큰은 lib/aiMeter.js 가 ai_cost 에 모은다.
//
// 정책 (2026-12-30 사용자 "월 20회 무료로 푼다" — 회사 문서 "앱 5개 이름·상표·가격 요약 v1" 의 보틀렌즈 칸)
//   무료: 아이디마다 한 달 20번. 유료(제안): 한 달 100번 3,900원 — 정확도 시험을 통과한 뒤에 연다(아직 결제 없음).
//
// 값의 근거
//   요금: Claude Opus 5.5 — 100만 토큰당 입력 $4 · 출력 $20 · 캐시 읽기 $0.2 · 캐시 쓰기(5분) $5 (Anthropic 요금표 2026-12-30).
//   어림 토큰(실측 전): 사진(1280px) 약 1,600 토큰 + 프롬프트 길이(lib/prompts.js · identify.js · wineList.js) + 답 길이.
//   생각(effort) 토큰도 출력으로 센다. 운영에서 실측이 쌓이면 화면은 실측을 먼저 쓴다.
//   환율 1달러 = 1,450원, 스토어 수수료 15% — 회사 문서와 같은 값.

export const AI_FREE_PER_MONTH = 20; // 아이디(손님은 기기)마다 한 달 무료 분석 횟수

export const PAID_PLAN = { scans: 100, krw: 3900, storeFee: 0.15, docLeft: 2800 }; // docLeft: 회사 문서의 "남는 돈"(저렴한 AI 로 바꾼다는 전제)

export const PRICE = { krwPerUsd: 1450, asOf: "2026-12-30" };

// 모델별 요금(달러, 100만 토큰당). 여기 없는 모델은 화면이 "요금 확인 필요"로 둔다 — 모르는 값을 지어내지 않는다.
export const MODEL_PRICES = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};
export const DEFAULT_MODEL = "claude-opus-5-5";

// 한 번 부를 때의 어림 토큰 (단계: identify 라벨 읽기 · analyze 새로 정리 · menu 메뉴판 읽기)
export const TOKENS = {
  identify: { input: 2100, output: 700 }, // 이름만 읽기, effort low
  analyze: { input: 7500, output: 5000 }, // 우리 목록에 없는 술 — 설명 · 맛 · 이야기 · 가격대를 새로 씀, effort medium
  menu: { input: 2500, output: 3000 }, // 메뉴판 항목을 모두 읽기, effort low
};

/** 토큰 → 원. 요금을 모르는 모델이면 null */
export function wonOf(t, model = DEFAULT_MODEL) {
  const p = MODEL_PRICES[model];
  if (!p || !t) return null;
  const usd = ((t.input || 0) * p.input + (t.output || 0) * p.output + (t.cacheRead || 0) * p.cacheRead + (t.cacheWrite || 0) * p.cacheWrite) / 1e6;
  return usd * PRICE.krwPerUsd;
}

/** 어림 1회 비용(원) */
export const EST = {
  identify: wonOf(TOKENS.identify),
  analyze: wonOf(TOKENS.analyze),
  menu: wonOf(TOKENS.menu),
};

/**
 * 1회 비용표 — 단계마다 실측(있으면)이나 어림. measured: { identify: {n, won|null}, ... } (화면이 ai_cost 로 만든다)
 * hit: 목록에 있는 술의 사진 1장 · miss: 목록에 없는 술의 사진 1장 · menu: 메뉴판 1장
 */
export function unitCosts(measured = {}) {
  const pick = (k) => (measured[k]?.n && measured[k].won != null ? measured[k].won : EST[k]);
  return { identify: pick("identify"), analyze: pick("analyze"), menu: pick("menu"), hit: pick("identify"), miss: pick("identify") + pick("analyze") };
}

/** 사진 1장 평균(원) — hitRate: 찍은 술이 우리 목록에 있는 비율(0~1) */
export const avgPhoto = (u, hitRate) => u.hit * hitRate + u.miss * (1 - hitRate);

/** 한 달 어림 비용(원) — 한 달 찍는 사람 수 × 1인 평균 횟수(무료 한도까지) */
export function monthlyCost(u, { users, perUser, hitRate }) {
  return Math.round(users * Math.min(perUser, AI_FREE_PER_MONTH) * avgPhoto(u, hitRate));
}

/** 유료 제안 1건에서 남는 돈(원) — 값에서 부가세 · 스토어 수수료 · 지금 AI 비용(100번 다 쓸 때)을 뺀다 */
export function paidLeft(u, hitRate) {
  const net = PAID_PLAN.krw - PAID_PLAN.krw / 11 - PAID_PLAN.krw * PAID_PLAN.storeFee;
  const ai = PAID_PLAN.scans * avgPhoto(u, hitRate);
  return { net: Math.round(net), ai: Math.round(ai), left: Math.round(net - ai) };
}
