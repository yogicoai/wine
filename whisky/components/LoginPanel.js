"use client";

// 로그인 단추 — 지금은 Google 하나. 마치면 보던 화면(?next=)으로 돌아간다.
//
// 단추는 구글 규정대로(GoogleButton.js — 로고 public/img/google-g.png 는 구글이 나눠 주는 단추 그림에서 잘라 낸 것).
// 카카오톡 같은 앱 안의 브라우저는 구글이 로그인을 막는다(403) — 바깥 브라우저로 여는 길을 먼저 보여 준다.

import { useEffect, useState } from "react";
import Link from "next/link";
import { insideApp, loadMember } from "@/whisky/lib/member";
import GoogleButton from "./GoogleButton";

const WHY = {
  cancel: "로그인을 그만두셨어요. 다시 하려면 아래 단추를 눌러 주세요.",
  retry: "로그인이 끝까지 이어지지 않았어요. 한 번 더 눌러 주세요.",
  expired: "시간이 지나 처음부터 다시 해야 해요. 아래 단추를 눌러 주세요.",
  error: "지금은 로그인할 수 없어요. 잠시 뒤 다시 눌러 주세요.",
};

export default function LoginPanel() {
  const [at, setAt] = useState({ next: null, why: "", app: null });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const next = sp.get("next");
    setAt({ next, why: WHY[sp.get("m")] || "", app: insideApp(navigator.userAgent) });
    // 이미 로그인했으면 보던 화면으로(주소는 이 앱 안의 것만)
    loadMember().then((m) => m && window.location.replace(/^\/(?![/\\])/.test(next || "") ? next : "/account"));
  }, []);

  const here = () => window.location.href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(here());
      setCopied(true);
    } catch {
      window.prompt("주소를 길게 눌러 복사해 주세요", here());
    }
  }

  return (
    <>
      {at.why && <p className="note warn" role="status">{at.why}</p>}
      {at.app && (
        <div className="panel inapp">
          <strong>다른 브라우저에서 열어 주세요</strong>
          <p className="note">{at.app === "kakao" ? "카카오톡" : "이 앱"} 안에서는 Google 이 로그인을 막아 두어 이어지지 않을 수 있어요.</p>
          <div className="inapp-go">
            {at.app === "kakao" && (
              <button type="button" className="btn-primary" onClick={() => { window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(here())}`; }}>
                다른 브라우저로 열기
              </button>
            )}
            <button type="button" className="btn-ghost" onClick={copy}>{copied ? "복사했어요" : "주소 복사"}</button>
          </div>
        </div>
      )}
      <div className="auth-buttons">
        {/* 앱 안의 브라우저 안내는 위에서 따로 한다 — 단추는 늘 구글로 바로 간다 */}
        <GoogleButton next={at.next} direct />
      </div>
      <Link href="/" className="auth-skip">둘러보기만 할게요</Link>
    </>
  );
}
