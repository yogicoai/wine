"use client";

// 구글 로그인 단추 — 로그인 화면 · 와인 · 사케 서랍 · 위스키 서랍이 카카오 단추 아래에 같이 쓴다.
// 구글 값(GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET)이 있을 때만 서버가 enabled 를 준다(NEXT_PUBLIC_GOOGLE_LOGIN=1).
// 모양은 구글 규정대로: 흰 바탕 · #747775 선 · #1f1f1f 글자 · 원래 색의 로고(public/img/google-g.png).
// 카카오톡 같은 앱 안의 브라우저는 구글이 막으니(403) 그곳에서는 숨긴다 — 카카오 단추가 있다.
// Link 가 아니라 a — 미리 불러오면 로그인이 저절로 시작된다.

import { useEffect, useState } from "react";
import { googleHref, insideApp } from "@/whisky/lib/member";

export const GOOGLE_ON = process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "1";

export default function GoogleButton({ next }) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(GOOGLE_ON && !insideApp(navigator.userAgent)), []);
  if (!show) return null;
  return (
    <a href={googleHref(next)} className="auth-btn google">
      <img src="/img/google-g.png" alt="" width={20} height={20} />
      Google 계정으로 계속하기
    </a>
  );
}
