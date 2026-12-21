// 읽은 라벨 이름 → 우리 위스키 목록(whisky/data/whiskies.json)에서 찾기.
// 라벨 판독은 와인 · 사케와 함께 lib/identify.js 하나가 맡고(app/api/analyze), 위스키로 읽히면 여기서 고른다.

import { allWhiskies } from "./whiskies.js";

// 이것만 겹쳐서는 같은 위스키라고 볼 수 없는 낱말
const WEAK = new Set([
  "the", "whisky", "whiskey", "scotch", "single", "malt", "blended", "straight", "bourbon", "kentucky", "tennessee",
  "rye", "irish", "japanese", "american", "pure", "grain", "aged", "year", "years", "old", "yo", "distillery", "distilled",
  "of", "and", "co", "company", "ml", "cl", "abv", "proof", "vol",
  "위스키", "싱글", "몰트", "싱글몰트", "스카치", "블렌디드", "버번", "스트레이트", "켄터키", "테네시", "라이",
  "아이리시", "아이리쉬", "재패니즈", "그레인", "숙성", "년", "년산", "증류소", "더",
]);

const norm = (s) => String(s || "").toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
const tokens = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^0-9a-z가-힣]+/)
    .map((t) => t.replace(/^(\d{1,2})(년|년산|yo|y)$/, "$1"))
    .filter((t) => t && !WEAK.has(t) && !/^\d{3,4}$/.test(t)); // 700 · 750(ml) 같은 용량은 이름이 아니다

/** 숙성 연수 — 이름 · 숙성 칸에서 "12년 · 12 years · 12yo" */
const ageOf = (s) => Number(String(s || "").match(/(\d{1,2})\s*(?:년|yo\b|y\.?o\b|years?\b)/i)?.[1] || 0) || null;

let index = null;
function getIndex() {
  if (index) return index;
  index = allWhiskies().map((w) => {
    const words = [w.name, w.nameEn, ...(w.aliases || [])];
    return {
      w,
      bag: new Set(words.flatMap(tokens)),
      own: new Set(tokens(w.name)), // 이 병 이름의 핵심 낱말 — 덜 덧붙은(기본) 제품을 앞에 세울 때 쓴다
      joined: words.map(norm).join("|"),
      age: ageOf(`${w.name} ${w.nameEn || ""} ${w.aging || ""}`),
    };
  });
  return index;
}

/** 읽은 라벨 → { best, candidates } — best 는 자신 있게 고를 수 있을 때만 */
export function matchLabel(read) {
  const qKo = tokens(read.name);
  const qEn = tokens(read.nameEn);
  const qAll = new Set([...qKo, ...qEn]);
  const age = read.age || ageOf(`${read.name} ${read.nameEn}`);
  const exactKeys = [norm(read.name), norm(read.nameEn)].filter((k) => k.length >= 3);

  // 낱말 하나가 이 병 이름들에 들어 있는가 — 띄어쓰기가 달라도("잭다니엘" · "잭 다니엘") 잡히게 3글자 이상은 붙여 쓴 이름 안에서도 찾는다
  const hit = (e, t) => e.bag.has(t) || (t.length >= 3 && !/^\d+$/.test(t) && e.joined.includes(t));
  const cover = (e, q) => (q.length ? q.filter((t) => hit(e, t)).length / q.length : 0);

  const scored = [];
  for (const e of getIndex()) {
    if (age && e.age && age !== e.age) continue; // 숙성 연수가 서로 다르면 다른 술
    const exact = exactKeys.some((k) => e.joined.split("|").includes(k));
    const q = Math.max(cover(e, qKo), cover(e, qEn)); // 읽은 이름이 이 병에 얼마나 들어 있나
    if (!exact && q < 0.5) continue;
    // 이 병 이름의 낱말이 읽은 이름에 얼마나 들어 있나 — "글렌피딕 12년"을 찍었는데 "글렌피딕 12년 셰리 캐스크 에디션"이 먼저 오지 않게
    const own = e.own.size ? [...e.own].filter((t) => qAll.has(t) || [...qAll].some((x) => x.length >= 3 && (x.includes(t) || t.includes(x)))).length / e.own.size : 0;
    const ageBonus = age && e.age === age ? 0.1 : !age && e.age ? -0.05 : 0;
    scored.push({ e, s: (exact ? 1 : 0) + q * 0.6 + own * 0.4 + ageBonus });
  }
  scored.sort((a, b) => b.s - a.s || b.e.w.popularity - a.e.w.popularity);

  const top = scored[0];
  const second = scored[1];
  // 자신 있게 고르는 때: 판독 확신 70 이상(보틀 렌즈와 같은 선) + 점수가 높고 + 다음 후보와 차이가 난다
  const sure = top && read.confidence >= 70 && top.s >= 0.85 && (!second || top.s - second.s >= 0.08);
  return { best: sure ? top.e.w : null, candidates: scored.slice(0, 6).map((x) => x.e.w) };
}
