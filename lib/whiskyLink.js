// 보틀렌즈 — 와인 · 사케 엔진에서 위스키를 만나면 위스키 화면(/whisky/<id>)으로 잇는다. 서버에서만 쓴다.
import { BOTTLE } from "./appProfile";
import { getWhisky, findByName } from "../whisky/lib/whiskies.js";
import { matchLabel } from "../whisky/lib/match.js";

const pick = (w) =>
  w && { id: w.id, name: w.name, type: w.type, country: w.country, image: w.image, liquidColor: w.liquidColor, priceBand: w.priceBand };

/** 라벨 판독이 위스키라고 읽었을 때 — 우리 위스키 목록에서 자신 있게 고를 수 있으면 그 위스키 */
export function whiskyFor(read) {
  if (!BOTTLE || read?.category !== "whisky") return null;
  return pick(matchLabel({ name: read.name, nameEn: read.original, confidence: read.confidence }).best);
}

/** 이름으로 물었을 때 — 카탈로그에는 뼈대뿐이라 유료 분석으로 넘어갈 것도 우리 위스키 목록에 있으면 그리로 보낸다 */
export const whiskyByName = (name) => (BOTTLE ? pick(findByName(name)) : null);

/** 카탈로그에서 찾은 술이 위스키일 때 — 두 목록은 같은 문서 번호를 쓴다 */
export function whiskyFromHit(hit) {
  if (!BOTTLE || hit?.result?.category !== "whisky") return null;
  return pick(getWhisky(hit.id) || findByName(hit.result.name));
}
