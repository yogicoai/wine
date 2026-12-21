// 위스키 데이터에서 판매처(데일리샷) 값을 지운다 — export-whiskies.mjs 로 새로 뽑은 뒤 꼭 한 번 돌린다.
//   node scripts/whisky/strip-source.mjs
// 가격은 추정 가격대(priceBand)로만 남기고, 별점 · 후기 · 가격 · 주소는 파일에 남기지 않는다. 목록 순서는 popularity 로 남는다.
import fs from "node:fs";
import { scrubSource } from "../../lib/scrub.js";
const FILE = new URL("../../whisky/data/whiskies.json", import.meta.url);
const bandOf = (won) => (won <= 20000 ? 1 : won < 50000 ? 2 : won < 100000 ? 3 : won < 300000 ? 4 : 5);
const list = JSON.parse(fs.readFileSync(FILE, "utf8"));
const out = list.map(({ dailyshot, ...w }) => {
  const c = scrubSource(w);
  if (dailyshot?.price) c.priceBand = bandOf(dailyshot.price);
  if (dailyshot && c.popularity == null) c.popularity = dailyshot.reviews || 0;
  return c;
});
fs.writeFileSync(FILE, JSON.stringify(out));
console.log(`${out.length}종 · 남은 판매처 낱말 ${(JSON.stringify(out).match(/데일리샷|dailyshot/gi) || []).length}개`);
