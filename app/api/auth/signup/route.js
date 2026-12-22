// 가입하는 중 — 지금 어느 단계인지(GET) · 약관 동의(POST {agreements}) · 본인인증 결과 확인(PUT).
// 마지막 프로필 단계는 POST /api/members. 순서와 규칙은 whisky/lib/server/signups.js.

import { NextResponse } from "next/server";
import { InputError, publicMember } from "@/whisky/lib/server/members";
import { signupOpen } from "@/whisky/lib/server/login";
import { COOKIE, putCookie } from "@/whisky/lib/server/session";
import { UnderageError, confirmIdentity, enter, saveAgreements, signupOf, signupView } from "@/whisky/lib/server/signups";

export const dynamic = "force-dynamic";

const json = (body, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** 가입하는 중인 사람만 — 아니면 404(화면은 로그인으로 돌아간다) */
async function withSignup(request, run) {
  try {
    if (!(await signupOpen())) return json({ error: "회원 가입은 준비 중이에요" }, 503);
    const doc = await signupOf(request);
    if (!doc) return json({ error: "시간이 지났어요. 처음부터 다시 로그인해 주세요" }, 404);
    return await run(doc);
  } catch (e) {
    if (e instanceof UnderageError) return putCookie(json({ error: e.message, underage: true }, 403), COOKIE.signup, "");
    if (e instanceof InputError) return json({ error: e.message }, 400);
    console.error("[auth/signup]", e.message);
    return json({ error: "지금은 확인할 수 없어요. 잠시 뒤 다시 눌러 주세요" }, 503);
  }
}

export async function GET(request) {
  return withSignup(request, async (doc) => json(signupView(doc)));
}

export async function POST(request) {
  return withSignup(request, async (doc) => json(signupView(await saveAgreements(doc, (await request.json()).agreements))));
}

export async function PUT(request) {
  return withSignup(request, async (doc) => {
    const r = await confirmIdentity(doc);
    // 이미 회원인 사람이 다른 계정으로 들어왔다 — 새로 만들지 않고 그 회원으로 로그인시킨다
    if (r.member) return enter(request, json({ member: publicMember(r.member), next: doc.next }), r.member);
    return json(signupView(r.doc));
  });
}
