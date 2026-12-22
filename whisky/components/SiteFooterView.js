// 푸터 그리기만 — 사업자 정보와 시행 중인 약관을 받아 그린다. 손님 화면(SiteFooter)과 어드민 미리보기가 같이 쓴다.
// 순서: 로고 · 약관 링크 → 상호 → 대표 · 사업자등록번호 · (통신판매업) · 주소 · 고객센터 · 이메일 · 책임자 · 호스팅 → 음주 경고 · 저작권.
// 빈 칸은 "(등록 예정)", 아직 시행 전인 문서는 링크 대신 "(준비 중)". 개인정보처리방침은 굵게(법에서 눈에 띄게 하라고 한다).
// 모양(2026-12-22 다시 그림): 폰은 화면 끝까지 닿는 회색 띠, 넓은 화면은 둥근 회색 판. 색은 앱의 판과 같은 --tile.
// CSS 는 두 곳 — app/(whisky)/globals.css · app/(lens)/light.css "사업자 정보(푸터)". 고칠 때 함께 고친다.

import Link from "next/link";
import { BottleMark } from "@/components/BottleMark";
import { LEGAL_KINDS, infoText, kstToday } from "@/whisky/lib/legal";

export default function SiteFooterView({ info, live = {}, preview = false }) {
  const Doc = ({ kind }) => {
    const { title, path } = LEGAL_KINDS[kind];
    const label = kind === "privacy" ? <b>{title}</b> : title;
    if (!live[kind]) return <span className="foot-soon">{label} (준비 중)</span>;
    return preview ? <span>{label}</span> : <Link href={path}>{label}</Link>;
  };
  return (
    <footer className="site-footer">
      <div className="foot-head">
        <span className="foot-brand">
          <BottleMark size={22} />
          Bottle <b>Lens</b>
        </span>
        <nav className="foot-links" aria-label="약관과 정책">
          <Doc kind="terms" />
          <Doc kind="privacy" />
          <Doc kind="youth" />
        </nav>
      </div>
      <div className="foot-biz">
        <strong>{infoText(info.name)}</strong>
        <ul className="foot-list">
          <li>대표 {infoText(info.ceo)}</li>
          <li>사업자등록번호 {infoText(info.bizNo)}</li>
          {info.mailOrderNo && <li>통신판매업 신고번호 {info.mailOrderNo}</li>}
          <li>주소 {infoText(info.address)}</li>
          <li>
            고객센터 {infoText(info.phone)}
            {info.hours ? ` (${info.hours})` : ""}
          </li>
          <li>이메일 {infoText(info.email)}</li>
          <li>개인정보 보호책임자 {infoText(info.privacyOfficer)}</li>
          <li>청소년 보호책임자 {infoText(info.youthOfficer)}</li>
          <li>호스팅 제공 {infoText(info.hosting)}</li>
        </ul>
      </div>
      <div className="foot-end">
        <p className="foot-warn">
          <i aria-hidden="true">19</i>
          <span>지나친 음주는 건강을 해칩니다. 만 19세 미만은 이용할 수 없어요.</span>
        </p>
        <small className="foot-copy">© {kstToday().slice(0, 4)} Bottle Lens</small>
      </div>
    </footer>
  );
}
