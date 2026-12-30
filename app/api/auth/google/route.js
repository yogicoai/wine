// 구글 로그인 시작 — 구글로 보낸다. ?next=<끝난 뒤 갈 화면>. 돌아오는 곳은 ./callback.
// 돌아왔을 때 맞춰 볼 값(state · nonce · PKCE)은 10분짜리 쿠키에 담는다. 화면의 자바스크립트는 읽지 못한다.

import { NextResponse } from "next/server";
import { googleCallbackUrl, googleReady, googleStart, originOf, safeNext, signupOpen } from "@/whisky/lib/server/login";
import { COOKIE, putCookie } from "@/whisky/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!googleReady() || !(await signupOpen())) return NextResponse.redirect(new URL("/login", originOf(request)), 303);
  const { url, check } = googleStart(googleCallbackUrl(request));
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  return putCookie(NextResponse.redirect(url, 302), COOKIE.google, JSON.stringify({ ...check, next }), { maxAge: 600, path: "/api/auth/google" });
}
