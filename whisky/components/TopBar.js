"use client";

// 위쪽 이름 줄 — 와인 · 사케 화면(app/(lens)/page.js .topbar)과 같은 줄. 폰 · 태블릿에서 어느 화면이든 따라온다
// (2026-10-29 클라이언트 "어딜 들어가도 상단 로고 따라 다니게" — 합치면서 위스키 화면에도 같게, 2026-12-21).
// PC 는 위쪽 메뉴 줄(TabBar)이 대신한다. 화면마다 있는 뒤로 단추(.back)는 이 줄 왼쪽에 겹쳐 서고, 그때 로고가 비켜 선다(globals.css).
//
// 가입을 막 마치면 하던 화면으로 돌아온다(?welcome=1) — 어느 화면이든 여기서 인사한다.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Brand from "./Brand";
import Icon from "./Icon";
import { openAccount } from "./AccountDrawer";
import { getMember, refreshMember, AVATARS } from "@/whisky/lib/member";

export default function TopBar() {
  const path = usePathname();
  const [member, setMember] = useState(null);
  const [hello, setHello] = useState("");
  useEffect(() => {
    const read = () => setMember(getMember());
    read();
    refreshMember(); // 앱을 열 때 한 번 서버 것으로 맞춘다(로그인하지 않았으면 묻지 않는다)
    window.addEventListener("wl-storage", read);
    return () => window.removeEventListener("wl-storage", read);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("welcome")) return;
    url.searchParams.delete("welcome");
    window.history.replaceState(null, "", url.pathname + url.search);
    setHello(getMember()?.nickname || "");
  }, [path]);
  useEffect(() => {
    if (!hello) return;
    const id = setTimeout(() => setHello(""), 2600);
    return () => clearTimeout(id);
  }, [hello]);

  if (path.startsWith("/admin")) return null; // 어드민은 제 머리 줄이 있다
  return (
    <>
      {hello && <div className="toast" role="status">환영해요, {hello}님!</div>}
      <header className="topbar">
        <Link href="/" className="topbar-brand" aria-label="보틀렌즈 홈">
          <Brand size={28} className="home-brand" />
        </Link>
        <button
          type="button"
          className={`me-chip ${member ? "is-member" : ""}`}
          onClick={openAccount}
          aria-label={member ? `${member.nickname}님의 내 정보` : "내 정보"}
        >
          {member ? (
            <span className="avatar s" style={{ "--av": AVATARS[member.avatar] }}>{member.nickname.slice(0, 1)}</span>
          ) : (
            <Icon name="user" size={21} />
          )}
        </button>
      </header>
    </>
  );
}
