"use client";

// 로그인 단추 — 카카오 + Google(값이 있을 때만, 2026-12-30). 마치면 보던 화면(?next=)으로 돌아간다.
// 카카오 로그인은 카카오톡 안의 브라우저에서도 된다. Google 단추는 그런 앱 안의 브라우저에서 숨는다(GoogleButton).

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadMember } from "@/whisky/lib/member";
import KakaoButton from "./KakaoButton";
import GoogleButton from "./GoogleButton";

const WHY = {
  cancel: "로그인을 그만두셨어요. 다시 하려면 아래 단추를 눌러 주세요.",
  retry: "로그인이 끝까지 이어지지 않았어요. 한 번 더 눌러 주세요.",
  expired: "시간이 지나 처음부터 다시 해야 해요. 아래 단추를 눌러 주세요.",
  error: "지금은 로그인할 수 없어요. 잠시 뒤 다시 눌러 주세요.",
};

export default function LoginPanel() {
  const [at, setAt] = useState({ next: null, why: "" });

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const next = sp.get("next");
    setAt({ next, why: WHY[sp.get("m")] || "" });
    // 이미 로그인했으면 보던 화면으로(주소는 이 앱 안의 것만)
    loadMember().then((m) => m && window.location.replace(/^\/(?![/\\])/.test(next || "") ? next : "/account"));
  }, []);

  return (
    <>
      {at.why && <p className="note warn" role="status">{at.why}</p>}
      <div className="auth-buttons">
        <KakaoButton next={at.next} />
        <GoogleButton next={at.next} />
      </div>
      <Link href="/" className="auth-skip">둘러보기만 할게요</Link>
    </>
  );
}
