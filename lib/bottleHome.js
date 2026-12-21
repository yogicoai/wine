// 보틀렌즈 홈(전체) — 와인 · 사케 · 위스키를 나란히. 읽기만 한다.
import { homeData } from "./browse";
import { browseWhiskies, todayWhisky, brief } from "../whisky/lib/whiskies.js";

const whisky = (w) =>
  w && { key: w.id, whiskyId: w.id, category: "whisky", name: w.name, type: w.type, country: w.country, image: w.cut || w.image, cut: !!w.cut, liquidColor: w.liquidColor, priceBand: w.priceBand };

export async function bottleHome() {
  const [wine, sake] = await Promise.all([homeData("wine"), homeData("sake")]);
  const list = browseWhiskies({ limit: 8 });
  const cats = {
    wine: { total: wine.total, today: wine.today, popular: wine.popular },
    sake: { total: sake.total, today: sake.today, popular: sake.popular },
    whisky: { total: list.total, today: whisky(todayWhisky()), popular: list.items.map(brief).map(whisky) },
  };
  return { total: wine.total + sake.total + list.total, cats };
}
