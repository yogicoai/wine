"use client";
// 홈 맨 아래의 사업자 정보 · 약관 줄(보틀렌즈만) — 위스키 화면과 같은 것(whisky/components/SiteFooter.js)을 쓴다.
//
// 홈은 브라우저에서 그리는 화면이라 DB 를 읽지 못한다. 서버가 그리는 레이아웃(app/(lens)/layout.js)이 만들어 넘기고, 여기서는 받은 것을 놓기만 한다.
// 회원 정보를 받는 앱은 첫 화면에서 개인정보처리방침으로 갈 수 있어야 한다.
import { createContext, useContext } from "react";

const Footer = createContext(null);

export function FooterProvider({ footer, children }) {
  return <Footer.Provider value={footer}>{children}</Footer.Provider>;
}

/** 넘겨받은 것이 없는 앱(와인 · 사케를 따로 띄울 때)에서는 아무것도 그리지 않는다 */
export default function HomeFooter() {
  return useContext(Footer);
}
