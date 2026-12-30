// 구글에서 돌아오는 곳 — 회원이면 로그인시키고, 처음 온 사람이면 가입하는 중으로 적어 두고 약관 동의(/signup)로 보낸다.
// 여기까지만으로는 회원이 아니다. 만 19세 본인인증을 지나야 한다(whisky/lib/server/signups.js).

import { NextResponse } from "next/server";
import { googleCallbackUrl, googleReady, googleFinish, originOf, signupOpen } from "@/whisky/lib/server/login";
import { COOKIE, putCookie, readCookie } from "@/whisky/lib/server/session";
import { memberByLogin } from "@/whisky/lib/server/members";
import { beginSignup, enter } from "@/whisky/lib/server/signups";

export const dynamic = "force-dynamic";

function readCheck(request) {
  try {
    return JSON.parse(readCookie(request, COOKIE.google) || "null");
  } catch {
    return null;
  }
}

export async function GET(request) {
  const sp = new URL(request.url).searchParams;
  const check = readCheck(request);
  // 한 번 쓴 값은 어떻게 끝나든 지운다
  const go = (path) => putCookie(NextResponse.redirect(new URL(path, originOf(request)), 303), COOKIE.google, "", { path: "/api/auth/google" });
  const again = (why) => go(`/login?m=${why}${check?.next ? `&next=${encodeURIComponent(check.next)}` : ""}`);

  if (sp.get("error")) return again(sp.get("error") === "access_denied" ? "cancel" : "error");
  if (!check?.state || sp.get("state") !== check.state || !sp.get("code")) return again("retry");

  try {
    if (!googleReady() || !(await signupOpen())) return go("/login");
    const who = await googleFinish({ code: sp.get("code"), redirectUri: googleCallbackUrl(request), check });
    const member = await memberByLogin(who.login, who.email);
    if (member) return await enter(request, go(check.next || "/"), member);
    return await beginSignup(request, go("/signup"), { ...who, next: check.next || null });
  } catch (e) {
    console.error("[auth/google]", e.message);
    return again("error");
  }
}
