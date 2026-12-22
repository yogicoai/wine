// 로그인 · 가입의 첫 화면 — 와인 · 사케 · 위스키 어디서 오든 여기로 온다.
//
// 지금 여는 것은 Google 하나다. 카카오는 카카오 심사가 끝나면 더한다(2026-12-21 클라이언트 결정).
// 처음 온 사람은 로그인한 뒤 약관 동의 → 만 19세 본인인증 → 프로필(/signup)을 지나야 회원이 된다.
// 구글 · 본인인증 값이나 게시한 약관이 없으면(docs/배포체크리스트.md "회원 가입 열기") 단추 대신 "준비 중"을 보인다.

import Link from "next/link";
import BackButton from "@/whisky/components/BackButton";
import LoginPanel from "@/whisky/components/LoginPanel";
import SiteFooter from "@/whisky/components/SiteFooter";
import { signupOpen } from "@/whisky/lib/server/login";

export const metadata = { title: "로그인 · 가입 — 보틀렌즈" };

// 열 때마다 새로 그린다 — 굳혀 두면 DB 가 잠깐 닿지 않던 때의 "준비 중"이 한 시간 동안 남는다
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const open = await signupOpen();
  return (
    <main className="page page-detail page-narrow">
      <BackButton fallback="/" />
      {/* 와인 · 사케 · 위스키 세 술 — 홈의 그림과 같은 것(docs/design/bottle-2026-12-21) */}
      <img className="auth-art" src="/img/bottle/trio-960.webp" srcSet="/img/bottle/trio-480.webp 480w, /img/bottle/trio-960.webp 960w" sizes="240px" width={960} height={829} alt="" />
      <h1 className="display">
        나만의 한 잔,
        <br />
        저장하고 나눠요
      </h1>
      <p className="lead">가입하면 내 셀러와 찍은 기록을 어느 기기에서나 보고, 레시피 공유방에 내 레시피를 올릴 수 있어요.</p>

      {open ? (
        <>
          <LoginPanel />
          <p className="note dim center">
            가입은 만 19세 이상만 할 수 있어요. 처음 한 번 본인인증을 해요.
            <br />
            카카오 로그인은 준비하고 있어요.
          </p>
        </>
      ) : (
        <div className="panel board-empty">
          <strong>회원 가입은 준비 중이에요</strong>
          <p className="note">만 19세 본인인증을 붙이는 대로 열어요. 술 정보 · 레시피 · 셀러는 가입하지 않아도 쓸 수 있어요.</p>
          <Link href="/" className="btn-primary">둘러보기</Link>
        </div>
      )}
      <SiteFooter />
    </main>
  );
}
