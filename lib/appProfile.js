// 앱 프로필 — 엔진은 하나, 껍데기는 여섯.
//
// 스캔·분석·카탈로그·추천·셀러는 여섯 앱이 똑같이 쓴다(엔진).
// 다른 것은 껍데기다 — 색과 서체(theme), 앱이 쓰는 말(copy), 화면 구성(layout).
// 그래서 코드를 여섯으로 복사하지 않고 lib/apps/<키>.js 만 갈아끼운다.
//
// 고르는 법 — 환경변수 NEXT_PUBLIC_APP 에 아래 키를 넣고 각각 배포한다.
//   wine · sake · beer · tradition · whisky · spirits
// 값을 주지 않으면 와인으로 동작한다. 10-27 에 대표 앱을 위스키로 바꿨다가, 위스키가 따로 저장소(바탕화면 whisky)로
// 나가면서 10-29 에 되돌렸다 — 이 저장소를 배포하는 Vercel "wine" 프로젝트에 위스키가 뜨지 않게.

// .js 확장자 필수 — scripts/dev.mjs 가 이 파일을 번들러 없이 Node 로 직접 읽는다
import wine from "./apps/wine.js";
import sake from "./apps/sake.js";
import beer from "./apps/beer.js";
import tradition from "./apps/tradition.js";
import whisky from "./apps/whisky.js";
import spirits from "./apps/spirits.js";
import bottle from "./apps/bottle.js";

export const PROFILES = { wine, sake, beer, tradition, whisky, spirits, bottle };

/** 대표 앱 — 환경변수가 없거나 모르는 값일 때 뜨는 앱 */
export const DEFAULT_APP = "wine";

const KEY = (process.env.NEXT_PUBLIC_APP || DEFAULT_APP).trim();

/** 지금 배포된 앱의 프로필. 모르는 값이면 대표 앱으로 떨어뜨린다. */
export const APP = PROFILES[KEY] || PROFILES[DEFAULT_APP];

/** 이 앱의 색·서체 설정 */
export const THEME_CFG = APP.theme;

/** 이 앱이 쓰는 말 (와인 기준 문구 → 이 앱의 문구) */
export const COPY = APP.copy || {};

/** 화면 구성 */
export const LAYOUT = APP.layout || {};

/** 값을 "N만원대"로만 보이고 판매처 링크를 걸지 않는 앱인가 (lib/apps/wine.js priceMode) */
export const PRICE_BAND_ONLY = APP.priceMode === "band";

// ── 보틀렌즈(와인 · 사케 · 위스키를 하나로, 2026-12-21) ──────────

/** 세 술을 한 앱에서 다루는가 — 술마다 색 · 종류 · 화면 순서 · 말이 다르므로 아래 함수로 그 술의 것을 꺼낸다 */
export const BOTTLE = APP.key === "bottle";

/** 가격은 추정 가격대만, 판매처(데일리샷) 별점 · 후기 · 이름은 내보내지 않고 판매처에 묻지도 않는가 */
export const ESTIMATE_ONLY = !!APP.estimateOnly;

/** 그 술의 밝은 디자인 설정(색 · 종류 · 대표 병 · 홈 문구). 한 술만 다루는 앱은 늘 제 것 */
export const lightOf = (category) => (BOTTLE && PROFILES[category]?.theme.light) || APP.theme.light;

/** 그 술의 결과 화면 순서 */
export const resultLayout = (category) => (BOTTLE && PROFILES[category]?.layout?.result) || LAYOUT.result;

/** 그 술이 쓰는 말 — 지금 보고 있는 술을 화면(app/(lens)/page.js)이 정해 준다. 서버에서는 바꾸지 않는다 */
let copyCategory = null;
export function setCopyCategory(category) {
  if (BOTTLE && typeof window !== "undefined") copyCategory = category || null;
}

/** 지금 보고 있는 술 — 아이콘처럼 술마다 모양이 다른 곳이 본다. 한 술만 다루는 앱은 늘 null */
export const viewCategory = () => copyCategory;

// 보관함은 세 술이 함께 쓴다 — 술마다 이름을 바꾸면(술창고 · 진열장) 같은 곳이 다른 곳처럼 보여 "셀러" 하나로 부른다
const SHELF = /셀러|술창고|진열장/;
const COPIES = BOTTLE
  ? Object.fromEntries(APP.scope.map((c) => [c, { ...Object.fromEntries(Object.entries(PROFILES[c].copy || {}).filter(([k, v]) => !SHELF.test(k + v))), ...APP.copyAll }]))
  : {};
const COPY_ANY = { ...COPY, ...APP.copyAll };
export const copyNow = () => COPIES[copyCategory] || COPY_ANY;

// ── 범위 ────────────────────────────────────────────────

/** 이 앱이 다루는 주종인가 — 검색·추천·수확이 범위를 벗어나지 않게 한다 */
export function inScope(category) {
  return !category || APP.scope.includes(category);
}

/** DB 조회에 바로 넣는 조건. 주종이 하나면 문자열, 여럿이면 $in 을 쓴다. */
export function scopeQuery() {
  return APP.scope.length === 1 ? APP.scope[0] : { $in: APP.scope };
}

/**
 * 이 앱의 기록만 고르는 조건 — 스캔 기록·셀러처럼 사용자마다 쌓이는 것에 쓴다.
 *
 * 앱 여섯이 DB 하나를 함께 쓴다. 거르지 않으면 맥주 앱에서 와인 스캔 기록이
 * 보이고, 셀러의 와인이 맥주 취향으로 학습된다. 실제로 그랬다.
 *
 * 세 갈래로 본다.
 *   1. 주종이 이 앱 범위인 기록
 *   2. 이 앱에서 남긴 기록 (판독 실패처럼 주종이 없는 것도 남는다)
 *   3. 앱 표시가 없던 시절의 기록은 결과 안의 주종으로 가른다
 *
 * @param {string} categoryField 주종이 담긴 필드 이름 (기본 "category")
 * @param {string|null} legacyField 옛 기록에서 주종을 찾을 자리 (예: "result.category")
 */
export function ownScope(categoryField = "category", legacyField = null) {
  const or = [
    { [categoryField]: { $in: APP.scope } },
    // 이 앱에서 남겼더라도 주종을 읽어 낸 기록은 그 주종의 앱으로 간다.
    // 여기를 "이 앱에서 남긴 것 전부"로 두면, 와인 앱에서 사케를 한 번 찍었을 때
    // 그 사케가 와인 히스토리에 계속 남는다. 실제로 그랬다.
    // 주종을 못 읽은 기록(판독 실패)만 남긴 앱을 따라간다 — 그것마저 사라지면
    // 방금 찍은 것이 어디에도 없게 된다.
    { app: APP.key, [categoryField]: null },
  ];
  if (legacyField) {
    or.push({
      app: { $exists: false },
      [categoryField]: { $exists: false },
      [legacyField]: { $in: APP.scope },
    });
  }
  return { $or: or };
}

/** 기록을 남길 때 함께 찍는 표시 — 어느 앱에서 나온 것인지 남긴다 */
export function stamp(category = null) {
  return { app: APP.key, ...(category ? { category } : {}) };
}

/**
 * 이 앱이 내놓는 화면 언어.
 *
 * MULTILINGUAL 은 여섯 앱 전체를 한꺼번에 여는 스위치라, 술 정보 번역이 다
 * 끝나기 전에는 켤 수 없다. 그런데 앱마다 사정이 다르다 — 전통술 앱은 처음부터
 * 한국어와 영어를 함께 내놓아야 하는 앱이다.
 *
 * 그래서 앱이 제 목록을 가질 수 있게 했다. 적지 않으면 제 언어 하나뿐이고,
 * 전체 스위치가 켜지면 그때는 셋 다 열린다.
 */
export const APP_LOCALES = APP.locales?.length ? APP.locales : [APP.locale];

/** 기본 주종 — 문답·안내 문구처럼 하나를 골라야 할 때 쓴다 */
export const DEFAULT_CATEGORY = APP.categories[0];

/** 이 앱이 둘러보기·추천에서 훑는 주종 전부 */
export const APP_CATEGORIES = APP.categories;

// ── 색 ──────────────────────────────────────────────────

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(hex, target, ratio) {
  // target: 255(밝게) 또는 0(어둡게) 쪽으로 ratio 만큼 섞는다
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const out = rgb.map((v) => Math.round(v + (target - v) * ratio));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function alpha(hex, a) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
}

/**
 * <style> 로 주입할 :root 변수 — 수백 곳의 var() 사용처가 한 번에 갈아입는다.
 *
 * 선(--line)은 앱 색으로 물들이지 않는다. 테두리까지 앱 색이면 무엇을 넣어도
 * 2010년대 "럭셔리 흉내"가 된다 — 선은 빛(흰색 알파), 앱 색은 강조에만.
 */
// 전통 문양 — 화면 전체에 아주 옅게 까는 반복 무늬 (data URI).
// 사진 한 장보다 이런 무늬가 "그 나라"를 조용히, 그러나 확실하게 말한다.
const PATTERNS = {
  // 세이가이하(青海波) — 겹치는 부채꼴 물결. 일본 전통 문양의 대표.
  seigaiha(color) {
    const c = encodeURIComponent(color);
    const arcs = (cx) =>
      [40, 30, 20, 10]
        .map((r) => `<path d='M${cx - r} 20a${r} ${r} 0 0 1 ${r * 2} 0'/>`)
        .join("");
    const svg =
      `<svg xmlns='http://www.w3.org/2000/svg' width='80' height='20'>` +
      `<g fill='none' stroke='${c}' stroke-width='1.1'>${arcs(40)}${arcs(0)}${arcs(80)}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%25/g, "%")}")`;
  },
};

export function themeCss() {
  const t = APP.theme;
  const g = t.accent;
  const w = t.wineish;
  // 배경 사진을 덮는 장막 — 위는 사진이 비치고 아래로 갈수록 글자가 읽히도록 잠긴다.
  // 앱마다 배경이 달라 밝기도 다르므로 시작 농도를 앱이 정한다.
  const veil = (n) => alpha(t.bg, Math.min(0.995, t.bgVeil + n));
  const pattern = t.pattern && PATTERNS[t.pattern] ? PATTERNS[t.pattern](g) : "none";
  return `:root{
--gold:${g};--gold-hi:${mix(g, 255, 0.35)};--gold-lo:${mix(g, 0, 0.32)};--gold-soft:${alpha(g, 0.12)};
--wine:${w};--tint:${w};--wine-glow:${alpha(w, 0.16)};--gold-glow:${alpha(g, 0.05)};
--bg:${t.bg};--bg-2:${t.bg2};--bg-3:${t.bg3};--ink:${t.ink};--ink-dim:${t.inkDim};
--radius:${t.radius};--radius-sm:${t.radiusSm};
--bg-image:url("${t.bgImage}");--grain:${t.grain};--pattern:${pattern};
--seal:${t.sealColor || "#c73e3a"};
--veil-1:${veil(0)};--veil-2:${veil(0.18)};--veil-3:${veil(0.32)};--veil-4:${veil(0.38)};
--veil-edge:${alpha(t.bg, 0.55)};
}`.replace(/\n/g, "");
}

/** 화면 디자인 — "light" 면 위스키 렌즈와 같은 밝은 디자인(app/light.css), 없으면 예전 어두운 디자인 */
export const UI = APP.theme.ui === "light" ? "light" : "dark";

/**
 * 밝은 디자인의 앱 색 — html[data-ui="light"] 에 건다.
 * themeCss() 의 :root 값보다 우선한다(선택자가 더 구체적이다). 금색 계열 변수 이름은 그대로 두고 값만 앱 색으로 바꾼다 —
 * 화면 곳곳의 var(--gold…) 200여 곳을 고치지 않고 한 번에 갈아입히려는 것이다.
 *   --gold      앱 색(점 · 막대 · 지금 탭)
 *   --gold-hi   어두운 화면에서는 "더 밝은 금색 글자"였다 → 흰 바탕에서는 더 진한 앱 색 글자
 *   --gold-soft 옅은 앱 색 바탕
 */
export function lightCss() {
  const l = APP.theme.light;
  if (UI !== "light" || !l) return "";
  return [[`html[data-ui="light"]`, l], ...(BOTTLE ? ["wine", "sake"].map((c) => [`html[data-ui="light"][data-cat="${c}"]`, PROFILES[c].theme.light]) : [])]
    .map(([sel, v]) => lightVars(sel, v))
    .join("");
}

function lightVars(sel, l) {
  return `${sel}{
--gold:${l.accent};--gold-hi:${l.accentText};--gold-lo:${l.accentDeep};--gold-soft:${l.accentSoft};
--wine:${l.accentDeep};--tint:${l.accent};--accent-text:${l.accentText};--accent-soft:${l.accentSoft};
--btn:${l.button};--tile:${l.tile};--tile-2:${l.tile2};
${l.heroPhoto ? `--hero-photo:url("${l.heroPhoto}");` : ""}
}`.replace(/\n/g, "");
}

/**
 * 사진이 없는 술의 종류 대표 병(밝은 디자인만, 힉스필드 2026-10-29).
 * 와인 535종(17%)은 판매처에 없어 사진을 구할 곳이 없다 — 엠블럼 대신 그 종류의 병을 보여 준다.
 * 실제 상품 사진이 아니므로 화면에 "종류 대표 이미지"라고 밝힌다(ResultScreen).
 * theme.light.bottles 를 위에서부터 보고 종류 · 이름에 처음 걸리는 것. 없으면 null(엠블럼).
 */
export function kindBottle(result) {
  if (UI !== "light" || !result) return null;
  const text = `${result.type || ""} ${result.name || ""}`;
  const hit = (lightOf(result.category).bottles || []).find((b) => new RegExp(b.match).test(text));
  return hit?.img || null;
}

/** SVG·캔버스처럼 CSS 변수를 못 쓰는 곳을 위한 파생색 */
// 밝은 디자인이면 금색 대신 앱 색 — 흰 바탕에서 금색 선은 거의 보이지 않는다
const SVG_ACCENT = UI === "light" ? APP.theme.light.accent : APP.theme.accent;
export const THEME = {
  accent: SVG_ACCENT,
  accentDim: alpha(SVG_ACCENT, 0.35),
  accentLine: alpha(SVG_ACCENT, 0.16),
  accentFill: alpha(SVG_ACCENT, 0.22),
  wineish: UI === "light" ? APP.theme.light.accentDeep : APP.theme.wineish,
};
