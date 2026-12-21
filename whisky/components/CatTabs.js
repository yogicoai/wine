// 술 고르기 줄 — 보틀렌즈 홈(와인 · 사케)과 같은 칩. 위스키 화면은 따로 된 레이아웃이라 링크로 넘어간다.
import Link from "next/link";

export default function CatTabs() {
  return (
    <nav className="chips cat-tabs" aria-label="술 고르기">
      <Link href="/" className="chip">전체</Link>
      <Link href="/?c=wine" className="chip">와인</Link>
      <Link href="/?c=sake" className="chip">사케</Link>
      <Link href="/whisky" className="chip is-on" aria-current="page">위스키</Link>
    </nav>
  );
}
