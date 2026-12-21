// 계절 — 한국 날짜로 본다(서버는 UTC). 홈의 계절 배너 · 겨울 판이 쓴다. 문구는 lib/apps/<술>.js 의 home.banners

const monthKst = (now) => new Date(now + 9 * 3600 * 1000).getUTCMonth() + 1;

/** 3~5월 봄 · 6~8월 여름 · 9~11월 가을 · 12~2월 겨울 */
export function season(now = Date.now()) {
  const m = monthKst(now);
  return m < 3 || m === 12 ? "winter" : m < 6 ? "spring" : m < 9 ? "summer" : "autumn";
}

/** 따뜻한 술을 권할 만한 때 — 11월부터 2월까지 */
export const isCold = (now = Date.now()) => [11, 12, 1, 2].includes(monthKst(now));
