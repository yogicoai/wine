// 손님 화면 맨 아래 사업자 정보(푸터) — 서버에서 사업자 정보와 시행 중인 약관을 읽어 그린다(components/SiteFooterView.js).
// 보이스 동화처럼 레이아웃 전역이 아니라 화면마다 넣는다: 홈 · 약관 화면 · 로그인 · 내 레시피 · 회원정보.
// 전체 · 와인 · 사케 홈은 브라우저에서 그리는 화면이라 레이아웃이 만들어 넘긴다(components/HomeFooter.js).

import SiteFooterView from "./SiteFooterView";
import { getBusiness, liveVersions } from "@/whisky/lib/server/legal";

export default async function SiteFooter() {
  const [info, live] = await Promise.all([getBusiness(), liveVersions()]);
  return <SiteFooterView info={info} live={live} />;
}
