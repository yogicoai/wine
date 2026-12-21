// 보틀렌즈 — 판매처(데일리샷)에서 온 말을 내보낼 때 지운다(2026-12-21 클라이언트 요청 "데일리샷에서 나오는 리뷰 같은 것 다 빼 줘").
//   ① 판매처 후기 · 별점을 옮긴 문장은 통째로 뺀다("판매처 후기에서는 라즈베리 잼 향이 언급됩니다")
//   ② 남은 이름은 "판매처"로 바꾼다 — 받침이 없어지므로 뒤따르는 조사도 맞춘다(데일리샷은 → 판매처는)
// DB 원문은 그대로 두고 내보낼 때만 바꾼다. 상품 이름(name)은 바꾸지 않는다 — "… 데일리샷 에디션"은 실제 제품명이다.
import { ESTIMATE_ONLY } from "./appProfile";

const KEEP = new Set(["name", "searchKeyword", "image", "key", "url", "dailyshotId"]);

const SELLER = "(?:데일리샷|dailyshot|판매처)";
const REVIEW = "(?:후기|리뷰(?!어)|별점|평점|평에)";
const ANY = new RegExp(SELLER, "i");
// "판매처 · 리뷰 자료"처럼 나란히 적은 출처는 후기를 옮긴 것이 아니라 가운뎃점 · 쉼표를 넘지 않게 본다
const QUOTE = new RegExp(`${SELLER}[^.!?·;,]{0,14}${REVIEW}`, "i");
const QUOTE_NOTE = new RegExp(`\\s*\\([^()]*(?:${SELLER}[^()]*${REVIEW}|${REVIEW}[^()]*${SELLER})[^()]*\\)`, "gi");
// 후기 문장 바로 뒤에 이어지는 "…라는 평입니다" 도 같은 후기를 옮긴 것이다
const TAIL = /(평입니다|평이다|평도 있습니다|평이 많습니다)\.?$/;

// 데일리샷(받침 있음) → 판매처(받침 없음). 따옴표 · 괄호가 닫힌 뒤에 붙은 조사도 본다
const JOSA = { 은: "는", 이: "가", 을: "를", 과: "와", 으로: "로", 이라: "라", 이나: "나", 이며: "며", 이고: "고", 이다: "다" };
const NAME = /데일리샷(['’"”]?)(으로|이라|이나|이며|이고|이다|은|이|을|과)?(?![가-힣])|데일리샷|dailyshot/gi;

function dropQuotes(s) {
  const bare = s.replace(QUOTE_NOTE, ""); // "(판매처 · 리뷰 설명 기준)" 은 괄호만
  if (!QUOTE.test(bare)) return bare;
  let quoted = false;
  return bare
    .split(/(?<=[.!?])\s+/)
    .filter((line) => {
      const drop = QUOTE.test(line) || (quoted && TAIL.test(line));
      quoted = drop;
      return !drop;
    })
    .join(" ")
    .trim();
}

function rename(s) {
  const one = s.replace(/판매처\s*\(\s*데일리샷\s*\)|데일리샷\s*\(\s*판매처\s*\)|판매처\s+데일리샷/g, "데일리샷");
  if (!/데일리샷|dailyshot/i.test(one)) return one;
  // 다른 판매처와 나란히 적힌 문장은 어느 쪽인지 갈라 적는다 — "여러 판매처 표기. 국내 판매처는 18~20%"
  const rest = one.replace(NAME, "");
  const noun = /(국내|한국)\s*판매처/.test(rest) ? "다른 판매처" : /판매처/.test(rest) ? "국내 판매처" : "판매처";
  return one
    .replace(/\s*\([\d,]{4,}원\)/g, "") // 판매처가 판 값 — 가격은 추정 가격대로만 보인다
    .replace(NAME, (_, close = "", j = "") => noun + close + (j && (JOSA[j] || j)))
    .replace(/(국내|한국)\s+(?:국내|다른) 판매처/g, "$1 판매처");
}

export function scrubSource(value, key = "") {
  if (typeof value === "string") {
    if (KEEP.has(key) || !ANY.test(value)) return value;
    // 근거(basis)의 "리뷰"는 디캔터 같은 매체라 문장을 빼지 않고 이름만 바꾼다
    return rename(key === "basis" ? value : dropQuotes(value));
  }
  if (Array.isArray(value)) return value.map((v) => scrubSource(v, key)).filter((v, i) => !emptied(value[i], v));
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubSource(v, k)]));
  }
  return value;
}

/** API 가 내보낼 내용 — 보틀렌즈에서만 판매처 말을 지운다. 저장해 둔 옛 기록 · 셀러도 이것을 거쳐 나간다 */
export const outgoing = (body) => (ESTIMATE_ONLY ? scrubSource(body) : body);

/** 후기 문장뿐이라 통째로 빈 칸이 된 줄 — 이름표만 남지 않게 목록에서 뺀다 */
const emptied = (before, after) =>
  typeof after === "string" ? after === "" && before !== "" : !!after && typeof after === "object" && "value" in after && after.value === "" && before.value !== "";
