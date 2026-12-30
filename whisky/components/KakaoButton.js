// 카카오 로그인 단추 — 카카오 디자인 가이드대로: 바탕 #FEE500 · 검은 말풍선 · 글자 85% 검정 · "카카오 로그인".
// 로그인 화면 · 와인 · 사케 서랍 · 위스키 서랍이 같이 쓴다. 카카오톡 안의 브라우저에서도 로그인이 되니 늘 바로 카카오로 간다. Link 가 아니라 a — 미리 불러오면 로그인이 저절로 시작된다.

import { kakaoHref } from "@/whisky/lib/member";

export default function KakaoButton({ next }) {
  return (
    <a href={kakaoHref(next)} className="auth-btn kakao">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#000" d="M12 3.6c-5.13 0-9.3 3.28-9.3 7.33 0 2.6 1.73 4.89 4.33 6.19l-.88 3.23c-.08.29.25.52.5.35l3.85-2.55c.49.06.99.1 1.5.1 5.13 0 9.3-3.28 9.3-7.32S17.13 3.6 12 3.6z" />
      </svg>
      카카오 로그인
    </a>
  );
}
