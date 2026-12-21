// 술 카탈로그 — 분석 결과를 축적해 재분석 없이 재사용하는 저장소
// 스캔할수록 자체 DB가 두꺼워지고, 미리 선적재해두면 첫날부터 AI 호출 없이 응답한다.
import { getDb } from "./mongodb";
import { splitName, displayName } from "./nameClean";
import { scopeQuery, inScope, APP, BOTTLE, ESTIMATE_ONLY } from "./appProfile";
import { findLooseMatch } from "./match";

/**
 * 술이 아닌 것은 화면에 내지 않는다.
 *
 * 뼈대는 쇼핑몰 목록에서 긁어 만들어서, 산지 이름으로 검색할 때 딸려 온 것들이
 * 섞여 있다 — 리오하의 호스텔, 나파의 모텔, 보르도라는 색 이름의 가방,
 * 메를로라는 색 이름의 운동화. 241 종을 찾아 표시해 두었다
 * (scripts/_catalog-junk.mjs).
 *
 * 지우지 않고 표시만 한 이유는 되돌릴 길을 남기기 위해서다. 대신 사람 눈에
 * 닿는 조회에서는 모두 뺀다 — 검색 · 둘러보기 · 이름 색인 · 통계.
 *
 * dupeOf는 다른 뜻이다. 쇼핑몰 제목이 "수량)와일드터키 롱브랜치"처럼 깨져 들어와
 * 같은 술이 두 칸을 차지한 경우다. 술이 아닌 게 아니라 이미 있는 술이라, 사라질
 * 쪽에 원래 이름을 적어 둔다. 조회에서 빼는 것은 같다.
 */
export const REAL_DRINK = { notDrink: { $ne: true }, dupeOf: { $in: [null, ""] } };

// 표기 흔들림(공백·괄호·대소문자·특수문자)을 흡수하는 조회 키
// 예) "샤또 딸보 2018 (Château Talbot)" + 2018  →  "샤또딸보|2018"
export function catalogKey(name, vintage) {
  const base = displayName(name) // 괄호로 붙은 원어를 떼야 같은 술이 한 칸에 모인다
    .toLowerCase()
    .replace(/\b(19|20)\d{2}\b/g, "") // 연도는 별도 필드로 분리
    .replace(/[^\p{L}\p{N}]/gu, "") // 한글·라틴·숫자만 남김
    .normalize("NFKC");
  return `${base}|${vintage || ""}`;
}

// 캐시에서 제외할 필드 — 시세는 계속 변하므로 저장하지 않고 매번 실시간 조회한다
const VOLATILE = ["priceRange", "priceNote", "priceTier"];

// ── 다국어 ──────────────────────────────────────────────
// 한국어 원문(result)이 기준이다. 번역은 문서의 i18n.{en,ja} 에 글 필드만 겹쳐 둔다.
// 맛 축·키·가격대·이미지는 언어와 무관하므로 번역층에 두지 않는다.
// (i18n 은 seed 재적재가 건드리지 않는 최상단 필드라 번역이 증발하지 않는다)

// 번역이 겹칠 수 있는 글 필드들
const TEXT_FIELDS = [
  "name", "type", "region", "country", "basis", "tastingNotes", "story", "winery",
  "pairingTip", "avoidPairing", "trivia", "servingTemp", "servingNote", "aging",
];
// similar 는 번역하지 않는다 — 카탈로그의 다른 항목 이름과 이어지는 연결 고리라
// 번역하면 유사주 카드의 상호 링크가 끊긴다.
const TEXT_ARRAYS = ["tips"]; // 문자열 배열
// specs/history/foodPairing 은 구조를 유지한 채 통째로 겹친다

/**
 * 요청한 언어의 번역층을 결과에 겹친다. 번역이 없는 필드는 원문이 그대로 남는다
 * — 반쯤 번역된 항목도 화면이 깨지지 않는다.
 */
export function localizeResult(result, i18n, locale) {
  if (!locale || locale === "ko" || !i18n?.[locale]) return result;
  const layer = i18n[locale];
  const out = { ...result };
  for (const f of TEXT_FIELDS) if (layer[f] != null) out[f] = layer[f];
  for (const f of TEXT_ARRAYS) if (Array.isArray(layer[f]) && layer[f].length) out[f] = layer[f];
  for (const f of ["specs", "history", "foodPairing"]) {
    if (Array.isArray(layer[f]) && layer[f].length) out[f] = layer[f];
  }
  return out;
}

/**
 * 이 요청이 원하는 술 정보 언어.
 * 내 정보에서 고른 선택(쿠키 bl_locale)이 앱 기본값(APP.locale)보다 우선한다.
 * 요청 밖(스크립트·빌드)에서 불리면 next/headers 가 없거나 실패하므로 조용히 기본값으로.
 */
async function requestLocale() {
  try {
    const { cookies } = await import("next/headers");
    const store = await cookies();
    const v = store.get("bl_locale")?.value;
    if (v === "ko" || v === "en" || v === "ja") return v;
  } catch {
    // 요청 컨텍스트가 아니다 — 앱 기본값으로
  }
  return APP.locale;
}

function stripVolatile(result) {
  const copy = { ...result };
  for (const f of VOLATILE) delete copy[f];
  return copy;
}

/**
 * 카탈로그 조회.
 *
 * 항목에는 두 단계가 있다.
 *   full — 분석을 마친 항목. 결과 화면을 그대로 채울 수 있다.
 *   stub — 이름·산지·품종·맛 축만 있는 뼈대. 검색·추천·리스트 대조에는 충분하지만
 *          결과 화면을 채우기에는 모자라다.
 *
 * 뼈대를 둔 이유는 규모 때문이다. 한 병마다 스토리와 역사까지 쓰면 수백 종을 넣을 수 없다.
 * 뼈대는 열 줄이면 되므로 훨씬 많이 담을 수 있고, 누군가 실제로 그 술을 찍는 순간
 * 한 번만 분석해서 full 로 올린다.
 *
 * @param {object} opts
 * @param {boolean} opts.allowStub 뼈대도 받아들일지 (검색·리스트 대조용)
 */
export async function lookupCatalog(name, vintage, { allowStub = false } = {}) {
  const db = await getDb();
  if (!db || !name) return null;

  const key = catalogKey(name, vintage);
  const doc = await db.collection("catalog").findOneAndUpdate(
    { key },
    { $inc: { hits: 1 }, $set: { lastHitAt: new Date() } },
    { returnDocument: "after" }
  );
  const found = doc?.value ?? doc; // 드라이버 버전에 따라 반환 형태가 다름
  if (!found?.result) return null;

  // 뼈대를 분석 결과인 척 돌려주면 빈 화면이 나온다.
  // 분석 경로에서는 없는 것으로 보아 정식 분석을 받게 한다.
  const isStub = found.tier === "stub";
  if (isStub && !allowStub) return null;

  // 사용자가 고른 언어(쿠키) > 앱 기본 언어 순으로 번역층을 겹친다 (한국어는 원문 그대로)
  const localized = localizeResult(found.result, found.i18n, await requestLocale());

  return {
    // 가격대는 문서 최상단(큐레이션)에 산다 — 화면이 쓰는 result 에 얹어 준다.
    // 이게 빠지면 카탈로그로 연 술은 "예상 가격" 카드가 통째로 사라진다.
    result: {
      ...localized,
      priceBand: found.result.priceBand ?? found.priceBand ?? null,
      // 시세도 문서 최상단에 산다 — 화면이 쓰는 result 에 얹어 준다
      priceInfo: found.priceInfo ?? null,
      // 일본 현지 맛 좌표·인기 순위 (さけのわ). 사케 중에서도 맞춘 것에만 있다.
      sakenowa: found.sakenowa ?? null,
      // 일본 현지 가격 · 구매처 (웹 조사). 사케 중 찾은 술에만 있다.
      japan: found.sourceFacts?.japan ?? null,
      // 이어 둔 데일리샷 상품 번호 — 구매 정보가 이름으로 다시 찾지 않고 이 번호로 바로 묻는다(2026-10-29)
      dailyshotId: found.sourceFacts?.dailyshot?.id ?? null,
    },
    id: String(found._id),
    tier: found.tier || "full",
    stub: isStub,
    source: found.source || "scan",
    usedWeb: !!found.usedWeb,
    hits: found.hits || 1,
    cachedAt: found.createdAt,
    // 판매처 상품 이미지 주소 (원본을 복제하지 않고 연결만 한다)
    image: found.image || null,
  };
}

export async function saveCatalog(result, { usedWeb = false, model = null, source = "scan" } = {}) {
  const db = await getDb();
  if (!db || !result?.name || result.found === false) return false;

  // AI는 "샤또 딸보 (Château Talbot)"처럼 원어를 괄호로 붙여 온다.
  // 이름은 짧게 두되, 원어로도 찾을 수 있게 검색어에는 남긴다.
  const { name, original } = splitName(result.name);
  const key = catalogKey(name, result.vintage);
  const set = {
    key,
    name,
    category: result.category || null,
    vintage: result.vintage || null,
    producer: result.producer || null,
    searchKeyword: result.searchKeyword || [name, original].filter(Boolean).join(" "),
    result: { ...stripVolatile(result), name },
    usedWeb,
    model,
    updatedAt: new Date(),
    // 분석을 거친 것은 full. 뼈대로 넣은 것만 stub 으로 표시한다.
    // 뼈대였던 술을 누군가 실제로 찍으면 여기서 full 로 올라간다.
    tier: result.tier === "stub" ? "stub" : "full",
  };

  // 큐레이션 값 — 추천·가격대 분류에 쓰므로 문서 최상단에 둔다(정렬·필터가 필요하다).
  // 실시간 시세가 아니라 우리가 매긴 대역이므로 VOLATILE 대상이 아니다.
  // AI 결과에는 없고 우리가 직접 넣은 데이터에만 있으므로, 있을 때만 덮어쓴다.
  if (result.priceBand) set.priceBand = Number(result.priceBand);
  if (typeof result.beginner === "number") set.beginner = result.beginner;
  if (Array.isArray(result.tags)) set.tags = result.tags;
  // 시세 — 실시간 판매가가 아니라 우리가 조사해 둔 시장가 범위다(lib/priceInfo.js).
  // 네이버 쇼핑 검색이 문을 닫은 뒤로 "이 술이 얼마짜리인가"에 답하는 것은 이 값이다.
  // 큐레이션과 같은 성격이라 문서 최상단에 두고, seed 재적재에도 살아남는다.
  if (result.priceInfo) set.priceInfo = result.priceInfo;
  // 판매처 이미지 주소 (수확 경로에서 함께 들어온다 — 복제가 아니라 연결)
  if (result.image) set.image = result.image;

  const before = await db.collection("catalog").updateOne(
    { key },
    { $set: set, $setOnInsert: { source, hits: 0, createdAt: new Date() } },
    { upsert: true }
  );
  // 새 술이 들어왔으면 이름 색인을 다시 읽게 한다 (수정은 이름이 그대로라 상관없다)
  if (before.upsertedCount) clearNameIndexCache();
  return true;
}

/**
 * 느슨한 매칭용 이름 색인 — 이름·생산자만 가볍게 전부 내린다.
 * 수천 건 수준이라 요청마다 읽어도 부담이 없고, 실제 조회는
 * 매칭된 이름으로 lookupCatalog 를 다시 부르므로 여기서는 이름만 있으면 된다.
 */
// 이름 색인은 촬영·바코드·와인 리스트 요청마다 필요한데, 지금 4,000건이 넘는다.
// 매번 전부 읽으면 카탈로그가 커질수록 느려진다. 몇 분 묵혀 두고 쓴다 —
// 새로 들어온 술이 몇 분 뒤에 잡히는 것은 문제가 되지 않는다.
const INDEX_TTL = 5 * 60 * 1000;
// 범위를 씌운 것과 씌우지 않은 것을 따로 담는다. 화면이 쓰는 색인은 이 앱의
// 주종만 담아야 하고, 수확은 중복을 가리려고 카탈로그 전체를 봐야 한다.
// 한 칸에 담으면 먼저 부른 쪽이 뒤엣것을 덮어쓴다.
let indexCache = { scoped: { at: 0, rows: null }, all: { at: 0, rows: null } };

/**
 * 이름 → 지금 카탈로그 사진. 읽기만 한다.
 *
 * 스캔 기록은 저장하던 순간의 사진만 들고 있다. 7~8월 기록 상당수는 그때 카탈로그에 사진이 없어 빈칸으로
 * 저장됐는데, 지금은 사진이 생겼어도 기록을 열면 예전 빈칸이 그대로 보였다(2026-10-29 사용자 "기록에 남겨서
 * 갔을 때 이미지가 없다"). 기록을 보여 줄 때 빈칸만 이것으로 채운다 — 기록 자체는 고치지 않는다.
 * @param {string[]} names
 * @returns {Promise<Map<string, string>>}
 */
export async function catalogImagesByName(names) {
  const want = [...new Set(names.filter(Boolean))];
  const db = await getDb();
  if (!db || !want.length) return new Map();
  // 7~8월 기록은 "칸티 모스카토 다스티 (Canti Moscato d'Asti)"처럼 영문 이름이 괄호로 붙어 있다 — 떼고도 찾는다
  const bare = (n) => n.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const keys = [...new Set(want.flatMap((n) => [n, bare(n)]))];
  const docs = await db
    .collection("catalog")
    .find(
      { $or: [{ name: { $in: keys } }, { "result.name": { $in: keys } }], image: { $nin: [null, ""] } },
      { projection: { name: 1, "result.name": 1, image: 1 } }
    )
    .toArray();
  const byName = new Map();
  for (const d of docs) for (const n of [d.name, d.result?.name]) if (n && !byName.has(n)) byName.set(n, d.image);
  const out = new Map();
  for (const n of want) {
    const img = byName.get(n) || byName.get(bare(n));
    if (img) out.set(n, img);
  }
  return out;
}

export function clearNameIndexCache() {
  indexCache = { scoped: { at: 0, rows: null }, all: { at: 0, rows: null } };
  originalCache = { at: 0, rows: null };
}

/**
 * 이름 색인.
 *
 * 기본은 이 앱이 다루는 주종만 담는다. 사케 앱이 와인 이름까지 들고 있으면
 * 라벨과 메뉴판을 읽을 때 엉뚱한 술에 붙는다.
 *
 * @param {object}  opts
 * @param {boolean} opts.all 카탈로그 전체를 본다 — 수확의 중복 검사처럼
 *                           앱 범위와 무관한 일에만 쓴다.
 */
export async function catalogNameIndex({ all = false } = {}) {
  const slot = all ? indexCache.all : indexCache.scoped;
  if (slot.rows && Date.now() - slot.at < INDEX_TTL) return slot.rows;

  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .collection("catalog")
    // searchKeyword 에는 원어 표기가 들어 있는 경우가 있다 (獺祭, Château Talbot).
    // 메뉴판을 옮긴 이름이 한 글자 어긋나도 원어는 그대로라, 이 칸이 마지막 연결 고리가 된다.
    .find(
      { ...REAL_DRINK, ...(all ? {} : { category: scopeQuery() }) },
      { projection: { name: 1, vintage: 1, producer: 1, category: 1, tier: 1, searchKeyword: 1 } }
    )
    .limit(20000)
    .toArray();

  const fresh = { at: Date.now(), rows };
  if (all) indexCache.all = fresh;
  else indexCache.scoped = fresh;
  return rows;
}

// ── 라벨의 원어 이름으로 찾기 (2026-11-30) ─────────────────────
// 한글 표기는 사람마다 갈린다 — 군트룸/군트럼 · 샤를/찰스 · 와레스/와레즈 · 말바지아/말바시아.
// 판독이 맞게 읽어도 한글 이름이 카탈로그 표기와 어긋나 본 분석으로 새거나(새 문서 = 중복) 이름 일부만
// 겹치는 다른 술에 붙었다(판매처 사진 10장 중 5장). 라벨에 찍힌 로마자는 하나라, 그것으로 먼저 찾는다.
// 영문 이름은 번역층(i18n.en.name)과 판매처 영문명(sourceFacts.dailyshot.enName)에 있다 — 와인 정식 1,308종 중 1,193종.
const LATIN_NAME = /[A-Za-z]{2,}/;
let originalCache = { at: 0, rows: null };

/** 원어 이름을 견주기 좋게 — 악센트를 떼고(Mâcon → Macon), 아포스트로피를 붙이고(Warre's → Warres), "12 Years Old" 꼴을 "12yo" 로 */
export function foldOriginal(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/(?<=[A-Za-z])\p{M}+/gu, "")
    .normalize("NFKC")
    .replace(/[’'`´]/g, "")
    .replace(/(\d{1,2})\s*(?:years?\s*old|yrs?\.?\s*old|y\.?\s*o\.?|years?|yrs?)(?![a-z])/gi, "$1yo");
}
const compactOriginal = (s) => foldOriginal(s).toLowerCase().replace(/[^a-z0-9]/g, "");

async function originalIndex() {
  if (originalCache.rows && Date.now() - originalCache.at < INDEX_TTL) return originalCache.rows;
  const db = await getDb();
  if (!db) return [];
  const docs = await db
    .collection("catalog")
    .find(
      { ...REAL_DRINK, category: scopeQuery(), tier: { $ne: "stub" } },
      { projection: { name: 1, vintage: 1, category: 1, "i18n.en.name": 1, "sourceFacts.dailyshot.enName": 1 } }
    )
    .limit(20000)
    .toArray();
  const rows = [];
  for (const d of docs) {
    for (const en of new Set([d.i18n?.en?.name, d.sourceFacts?.dailyshot?.enName])) {
      if (!LATIN_NAME.test(en || "")) continue;
      rows.push({ name: foldOriginal(en), compact: compactOriginal(en), ko: d.name, vintage: d.vintage ?? null, category: d.category });
    }
  }
  originalCache = { at: Date.now(), rows };
  return rows;
}

/**
 * 라벨의 원어 이름 → 카탈로그의 술 (정확히 같은 것 → 느슨하게). 읽기만 한다.
 * 같은 영문 이름이 여러 문서(빈티지별)에 있으면 라벨의 빈티지 → 빈티지 없는 것 → 첫 것.
 * @param {string|null} category 판독이 말한 술(보틀렌즈) — 그 술 안에서만 찾는다. "other"(세 술이 아님)면 똑같은 이름만 본다
 * @returns {Promise<{ name: string, vintage: string|null } | null>} lookupCatalog 에 그대로 넘기는 이름 · 빈티지
 */
export async function findByOriginalName(original, vintage = null, category = null) {
  const q = compactOriginal(original);
  if (q.length < 4) return null;
  const other = category === "other";
  const rows = (await originalIndex()).filter((r) => !category || other || r.category === category);
  let same = rows.filter((r) => r.compact === q);
  if (!same.length && other) return null;
  if (!same.length) {
    const loose = findLooseMatch(foldOriginal(original), rows, { latin: true });
    if (!loose) return null;
    same = rows.filter((r) => r.compact === loose.candidate.compact);
  }
  const v = vintage ? String(vintage) : null;
  const pick = (v && same.find((r) => String(r.vintage) === v)) || same.find((r) => !r.vintage) || same[0];
  return pick ? { name: pick.ko, vintage: pick.vintage } : null;
}

/**
 * 라벨 판독 결과 → 카탈로그의 어느 술인가. 읽기만 한다(조회수는 lookupCatalog 가 올린다).
 *   ① 한글 이름 그대로(정확한 키) ② 라벨의 원어 이름(정확 → 느슨) ③ 한글 이름 느슨
 * app/api/analyze 와 scripts/_label-model-test.mjs 가 같은 길을 쓴다.
 * 보틀렌즈는 세 술을 함께 들고 있어, ② ③ 은 판독이 말한 술(category) 안에서만 찾는다 — 사케 라벨이 이름이 비슷한 위스키에 붙지 않게.
 * @param {{ name: string, original?: string|null, vintage?: string|null, category?: string|null }} read lib/identify.js 의 판독
 * @returns {Promise<{ name: string, vintage: string|null, how: "name"|"original"|"loose" } | null>}
 */
export async function resolveLabel({ name, original = null, vintage = null, category = null }) {
  const db = await getDb();
  if (!db || !name) return null;
  const exact = await db
    .collection("catalog")
    .findOne({ key: catalogKey(name, vintage) }, { projection: { tier: 1 } });
  if (exact && exact.tier !== "stub") return { name, vintage: vintage || null, how: "name" };

  const cat = BOTTLE && (category === "other" || APP.scope.includes(category)) ? category : null;
  if (original) {
    const byOriginal = await findByOriginalName(original, vintage, cat);
    if (byOriginal) return { ...byOriginal, how: "original" };
  }

  if (cat === "other") return null;
  const index = (await catalogNameIndex()).filter((d) => d.tier !== "stub" && (!cat || d.category === cat));
  const loose = findLooseMatch(name, index);
  if (loose) return { name: loose.candidate.name, vintage: loose.candidate.vintage ?? null, how: "loose" };
  return null;
}

/**
 * 이름으로 카탈로그를 찾는다 — 사진 없이도 술을 열어볼 수 있게 한다.
 * DB만 읽으므로 비용이 들지 않는다.
 */
export async function searchCatalog(q, { limit = 20, category = null, all = false } = {}) {
  const db = await getDb();
  const term = String(q || "").trim();
  if (!db || term.length < 1) return [];

  // 정규식 특수문자를 그대로 넣으면 검색이 깨지거나 느려진다
  const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(safe, "i");
  // 띄어쓰기·괄호를 무시하고도 찾히도록 정규화 키로도 본다 ("샤또딸보" → "샤또 딸보")
  const normalized = catalogKey(term, "").replace(/\|$/, "");

  const query = {
    ...REAL_DRINK,
    $or: [
      { name: rx },
      { producer: rx },
      { searchKeyword: rx },
      // 이름을 정확히 모를 때 "칠레", "보르도"처럼 산지로 찾는 경우가 많다
      { "result.country": rx },
      { "result.region": rx },
      { "result.type": rx },
      ...(normalized ? [{ key: new RegExp(normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }] : []),
    ],
  };
  // 이 앱이 다루는 주종만 보여 준다.
  // 거르지 않으면 사케 렌즈에서 "와인"을 찾았을 때 카베르네 소비뇽이 줄줄이 나온다.
  // 실제로 그랬다. 주종을 콕 집어 물으면 그것을 쓰되, 앱 범위 밖이면 빈 손으로 둔다.
  if (category) query.category = inScope(category) ? category : "__밖__";
  else if (!all) query.category = scopeQuery();

  if (ESTIMATE_ONLY) query.$nor = [{ name: /데일리샷/ }];

  const docs = await db
    .collection("catalog")
    .find(query, {
      projection: {
        name: 1, category: 1, vintage: 1, producer: 1, key: 1, hits: 1,
        priceBand: 1, tags: 1, image: 1, tier: 1, "sourceFacts.dailyshot.id": 1, source: 1,
        "result.region": 1, "result.country": 1, "result.type": 1, "result.liquidColor": 1,
      },
    })
    .limit(limit * 2)
    .toArray();

  // 이름이 검색어로 시작하는 것을 먼저, 그다음 많이 조회된 순
  const starts = (d) => (d.name || "").toLowerCase().startsWith(term.toLowerCase());
  docs.sort((a, b) => starts(b) - starts(a) || (b.hits || 0) - (a.hits || 0));

  return docs.slice(0, limit).map((d) => ({
    key: d.key,
    name: d.name,
    category: d.category,
    vintage: d.vintage || null,
    producer: d.producer || null,
    region: d.result?.region || null,
    country: d.result?.country || null,
    type: d.result?.type || null,
    liquidColor: d.result?.liquidColor || null,
    priceBand: d.priceBand || null,
    tags: d.tags || [],
    // 판매처가 제공하는 이미지 주소 (복제하지 않고 연결만 한다)
    image: d.image || null,
    // 판매처(데일리샷) 정보로 넣은 술 — 찾기에서 열어도 AI 를 부르지 않는다(목록과 같다, 2026-10-29).
    // 이름만 있는 예전 색인 술은 그대로 둔다(열면 분석)
    // さけのわ 인기 브랜드(source "sakenowa")도 같다 — 브랜드 단위 정보뿐이라 AI 에게 물을 것이 아니다
    ...(d.tier === "stub" && (d.sourceFacts?.dailyshot?.id || d.source === "sakenowa") ? { stub: true } : {}),
  }));
}

export async function catalogStats() {
  const db = await getDb();
  if (!db) return null;
  const col = db.collection("catalog");

  const [total, full, fullWine, byCategory, bySource, topHits] = await Promise.all([
    col.countDocuments(REAL_DRINK),
    // 스토리·페어링까지 갖춘 항목 — "정보가 얼마나 깊은가"를 보여 준다
    col.countDocuments({ ...REAL_DRINK, tier: { $ne: "stub" } }),
    // 이 앱이 다루는 주종을 먼저 채운다. 그 진척을 따로 보여 준다
    col.countDocuments({ ...REAL_DRINK, tier: { $ne: "stub" }, category: scopeQuery() }),
    col.aggregate([{ $match: REAL_DRINK }, { $group: { _id: "$category", n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray(),
    col.aggregate([{ $match: REAL_DRINK }, { $group: { _id: "$source", n: { $sum: 1 } } }]).toArray(),
    col
      .find({ ...REAL_DRINK, hits: { $gt: 0 } }, { projection: { name: 1, hits: 1, category: 1 } })
      .sort({ hits: -1 })
      .limit(10)
      .toArray(),
  ]);

  const hitTotal = await col
    .aggregate([{ $group: { _id: null, sum: { $sum: "$hits" } } }])
    .toArray();

  return {
    total,
    full,
    fullWine,
    byCategory: byCategory.map((c) => ({ category: c._id, count: c.n })),
    bySource: Object.fromEntries(bySource.map((s) => [s._id || "unknown", s.n])),
    totalHits: hitTotal[0]?.sum || 0,
    topHits: topHits.map((t) => ({ ...t, _id: t._id.toString() })),
  };
}
