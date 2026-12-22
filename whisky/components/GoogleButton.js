"use client";

// 구글 로그인 단추 — 로그인 화면 · 와인 · 사케 서랍 · 위스키 서랍이 같이 쓴다.
// 모양은 구글 규정대로: 흰 바탕 · #747775 선 · #1f1f1f 글자 · 원래 색의 로고(public/img/google-g.png).
// 누르면 바로 구글로 간다. 카카오톡 같은 앱 안의 브라우저는 구글이 막으니(403) 로그인 화면으로 보내 바깥 브라우저로 여는 길을 보여 준다.
// Link 가 아니라 a — 미리 불러오면 로그인이 저절로 시작된다.

import { useEffect, useState } from "react";
import { googleHref, insideApp, loginHref } from "@/whisky/lib/member";

export default function GoogleButton({ next, direct = false }) {
  const [app, setApp] = useState(false);
  useEffect(() => setApp(!direct && !!insideApp(navigator.userAgent)), [direct]);
  return (
    <a href={app ? loginHref(next) : googleHref(next)} className="auth-btn google">
      <img src="/img/google-g.png" alt="" width={20} height={20} />
      Google 계정으로 계속하기
    </a>
  );
}
